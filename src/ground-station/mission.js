import {ORB} from '../orbit.js';
import {dot, turn, unit} from '../bus-physics.js';
import {PAYLOAD, halfFov} from '../payload.js';
import {IST, mountDefaults, trackMount} from './access.js';
import {rfDefaults, stationLink} from './link.js';
import {PREVIEW, STORAGE_BYTES, createReceiver, representativeFrame, transferSecond} from './receiver.js';

export const targets = [
  {name: 'Islamabad', lat: 33.693, lon: 73.051},
  {name: 'Lahore', lat: 31.520, lon: 74.359},
  {name: 'Karachi', lat: 24.861, lon: 67.010},
  {name: 'Quetta', lat: 30.180, lon: 66.975},
  {name: 'Bahawalpur', lat: 29.395, lon: 71.683},
  {name: 'Punjab · archived imaging target', lat: 31.6359714064, lon: 73.8984021487},
  {name: 'Punjab · central track target', lat: 32.2515478558, lon: 73.7340971061},
  {name: 'Punjab · northern track target', lat: 33.0358422740, lon: 73.5222892609}
];
export const archiveTarget = targets.length - 3;
export const archiveQueue = [archiveTarget + 1, archiveTarget, archiveTarget + 2];
export const archiveOffset = 277760;

export const missionDefaults = {training: false, preload: false, auto: true, fullFrame: false, target: 0, storageBytes: STORAGE_BYTES,
  mount: mountDefaults, rf: rfDefaults, requests: []};
export function targetOrder(config) {
  const ids=Array.isArray(config.targetOrder) ? config.targetOrder : [config.target];
  const valid=[...new Set(ids.filter(i=>Number.isInteger(i)&&targets[i]))];
  return valid.length ? valid : [0];
}
const degrees = 180 / Math.PI;
const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, dot(unit(a), unit(b))))) * degrees;
const captureSeconds = 3;
const housekeepingBytes = 32;
const modeLabels = ['NOMINAL', 'IMAGING', 'DOWNLINK', 'SAFE'];

export function createMission(options, link, event) {
  const config = {...missionDefaults, ...options};
  const plan = targetOrder(config).map((index,i)=>({index,priority:i+1,...targets[index],
    fixed:ORB.station(targets[index].lat,targets[index].lon,0)}));
  const target = targets[plan[0].index];
  const mount = {...mountDefaults, ...config.mount};
  const rf = {...rfDefaults, ...config.rf};
  const dimensions = config.fullFrame ? PAYLOAD : PREVIEW;
  const size = dimensions.width * dimensions.height;
  const storage = Number.isFinite(config.storageBytes)?Math.min(STORAGE_BYTES,Math.max(0,Math.floor(config.storageBytes))):STORAGE_BYTES;
  const requests = new Map();
  for (const request of config.requests) {
    if (!requests.has(request.t)) requests.set(request.t, []);
    requests.get(request.t).push(request);
  }
  const seen = new Set();
  const products=new Map();
  let tracker = null, exposure = null, credit = 0, onboard = 0;
  let downlinkOverride = null, sent = 0, deleted = 0, priorEligible = false;
  let transmittingLast = null, passHousekeepingSent = false, housekeepingSent = 0;

  function loadImage(t, objective, origin, started=null) {
    const source = representativeFrame(dimensions.width, dimensions.height, objective.index);
    const id='IMAGE-'+String(products.size+1).padStart(2,'0');
    products.set(objective.index,{id,index:objective.index,priority:objective.priority,source,receiver:createReceiver(size),
      origin,imageTime:t,started,completion:null,deletedAt:null});
    onboard+=size;
    event(t,id,'CAPTURED', objective.name+' · '+size+' B queued');
  }

  function step({t, env, q, safe, health, camera, antennaAngle, fullContact, dt, availableW, baseW}) {
    if (t === 0 && config.preload && camera) for(const objective of plan){
      if(onboard+size>storage)break;
      loadImage(t,objective,'Preloaded synthetic teaching frame');
    }
    const tracked = env.el >= IST.mask;
    if (!tracked) passHousekeepingSent = false;
    tracker = trackMount(tracker, env.az, env.el, tracked, mount, t === 0 ? 0 : 1);
    const lp = tracked ? stationLink({rangeKm: env.range, error: tracker.error, angle: antennaAngle,
      link, rf, training: config.training}) : null;
    const linkPowered = Boolean(health && availableW >= baseW + rf.listenPowerW && lp);
    const uplink = Boolean(linkPowered && lp.uplink >= 0);
    const usableRF = Boolean(linkPowered && lp.downlink >= 0 && availableW >= baseW + rf.txPowerW);
    const theta=-ORB.gmst(env.ms), boresight=turn(q,[0,0,-1]), sun=unit(env.s);
    const geometry=plan.map(objective=>{
      const rawTarget=ORB.rot(objective.fixed,theta), line=rawTarget.map((x,i)=>x-env.r[i]);
      const visible=dot(rawTarget,line)<0;
      const sunEl=Math.asin(Math.max(-1,Math.min(1,dot(unit(rawTarget),sun))))*degrees;
      const pointing=angle(line,boresight), fits=visible&&pointing<=halfFov*degrees;
      const blocked=[!camera,safe,!health,!visible,env.eclipse||sunEl<10,!fits,
        pointing>1,Boolean(camera&&availableW<baseW+camera.activeLoadW),onboard+size>storage].findIndex(Boolean)+1;
      return {objective,visible,sunEl,pointing,fits,blocked};
    });
    const getGeometry=index=>geometry.find(x=>x.objective.index===index);
    let commandReplies = 0, capturePower = 0;
    for (const req of requests.get(t) ?? []) {
      if (seen.has(req.id)) {
        event(t, req.id, 'NACK', 'Duplicate command ID');
        continue;
      }
      seen.add(req.id);
      if (!uplink) {
        event(t, req.id, 'NACK', 'No eligible simulated uplink');
        continue;
      }
      commandReplies++;
      if (req.type === 'capture') {
        const aim=getGeometry(req.target??plan[0].index);
        if (!aim || aim.blocked || products.has(aim.objective.index) || exposure || !dt) {
          event(t, req.id, 'NACK', 'Capture guard or storage reservation failed'); continue;
        }
        exposure={aim:aim.objective,started:t,ready:t+captureSeconds};
      }
      if (req.type === 'start') {
        if (safe) {
          event(t, req.id, 'NACK', 'Image downlink inhibited in SAFE'); continue;
        }
        downlinkOverride = true;
      }
      if (req.type === 'stop') downlinkOverride = false;
      if (req.type === 'auto') downlinkOverride = null;
      if (req.type === 'delete') {
        const image=req.target===undefined ? [...products.values()].find(p=>p.deletedAt===null):products.get(req.target);
        if (!image || image.deletedAt!==null || safe) { event(t, req.id, 'NACK', 'No deletable image or SAFE active'); continue; }
        deleted += size;
        onboard -= size;
        image.deletedAt = t;
      }
      const reply = {health:'Housekeeping report requested',start:'Image downlink armed for the next eligible step',
        stop:'Image downlink held until START_DOWNLINK or RESUME_SCENARIO',auto:'Scenario now controls image downlink'};
      event(t, req.id, 'ACK', reply[req.type]??req.label);
    }
    if (config.auto && !exposure && dt) {
      const next=geometry.find(x=>!x.blocked&&!products.has(x.objective.index));
      if(next){
        exposure={aim:next.objective,started:t,ready:t+captureSeconds};
        event(t, 'AUTO-CAPTURE', 'ACK', next.objective.name+' · '+size+' B reserved',{target:next.objective.index});
      }
    }
    const focus=getGeometry(exposure?.aim.index)??geometry.find(x=>!products.has(x.objective.index))??geometry[0];
    if (exposure) {
      if (focus.blocked) {
        event(t,'IMAGE-CAPTURE','ABORTED',exposure.aim.name+' · capture guard lost');
        exposure=null;
      } else if (t >= exposure.ready) {
        loadImage(t,exposure.aim,'Representative image acquired in simulation',exposure.started);
        exposure=null;
      } else capturePower = camera.activeLoadW;
    }
    const downlinkRequested = downlinkOverride ?? config.auto;
    const downlink = Boolean(usableRF && fullContact && !safe && capturePower === 0 && downlinkRequested);
    const pending=plan.map(p=>products.get(p.index)).filter(p=>p&&p.deletedAt===null&&p.completion===null);
    const image=downlink?pending[0]:null;
    const transmitting=Boolean(image);
    const canReply = usableRF && fullContact && availableW >= baseW + rf.txPowerW + capturePower;
    const budgetBytes = Math.floor(link.rateBps * link.efficiency / 8);
    const commandBytes = canReply ? Math.min(budgetBytes, commandReplies * housekeepingBytes) : 0;
    const autoReport = Boolean(canReply && config.auto && !passHousekeepingSent && budgetBytes-commandBytes >= housekeepingBytes);
    const priority = commandBytes + (autoReport ? housekeepingBytes : 0);
    if (downlink !== priorEligible) {
      event(t, 'IMAGE-LINK', 'STATE', downlink ? 'Image link eligible' : 'Image link paused');
      priorEligible = downlink;
    }
    if (image && transmittingLast!==image) {
      const offset = image.receiver.offset;
      event(t, 'IMAGE-DOWNLINK', offset ? 'RESUMED' : 'STARTED',
        `${image.id} · ${downlinkOverride===true?'Manual arm':'Scenario'} · first missing offset ${offset} B`);
    } else if (!image && transmittingLast?.deletedAt===null && transmittingLast.completion===null) {
      event(t, 'IMAGE-DOWNLINK', 'PAUSED', `${transmittingLast.id} · first missing offset ${transmittingLast.receiver.offset} B retained`);
    }
    transmittingLast = image;
    // A row describes the committed state at t, before work over [t, t+1).
    const causes = [!tracked,!link.available,!linkPowered,lp?.downlink<0,!usableRF,safe,
      capturePower>0,!downlinkRequested,!fullContact];
    const block = causes.findIndex(Boolean);
    const row = {mount_az_deg: tracker.az, mount_el_deg: tracker.el, command_az_deg: tracker.azCommand,
      command_el_deg: tracker.elCommand, tracking_error_deg: tracker.error, slew_limited: +tracker.limited,
      zenith_flag: +tracker.zenith, ground_gain_dBic: lp?.downlinkGain ?? NaN, ground_vhf_gain_dBic: lp?.uplinkGain ?? NaN,
      ground_noise_K: lp?.noiseK ?? NaN, ground_GT_dB_K: lp?.gt ?? NaN, ground_CN0_dBHz: lp?.cn0 ?? NaN,
      ground_down_margin_dB: lp?.downlink ?? NaN, ground_up_margin_dB: lp?.uplink ?? NaN,
      ground_eirp_dBW: lp?.eirp ?? NaN, ground_fspl_dB: lp?.downPath ?? NaN,
      uplink_eligible: +uplink, health_eligible: +usableRF, image_eligible: +downlink, image_block: block+1,
      capture_eligible: +(focus.blocked===0), capture_block: focus.blocked, target_sun_deg: focus.sunEl, target_error_deg: focus.pointing,
      target_visible: +focus.visible, target_in_fov: +focus.fits, reserved_B: exposure ? size:0,
      capture_target: focus.objective.index, exposure_target: exposure?.aim.index??-1, transfer_target: image?.index??-1,
      onboard_B: onboard, sent_B: sent, received_B: sent, next_offset_B: pending[0]?.receiver.offset??0, deleted_B: deleted,
      downlink_policy: downlinkOverride===false?2:downlinkOverride===true?1:config.auto?0:3,
      automatic_housekeeping_B: housekeepingSent, priority_B: priority,
      mission_mode: safe ? 3 : capturePower ? 1 : transmitting ? 2 : 0};
    for(const aim of geometry){
      const index=aim.objective.index;
      row['target_'+index+'_block']=aim.blocked;
      row['target_'+index+'_received_B']=products.get(index)?.receiver.unique??0;
    }
    if (dt && autoReport) {
      passHousekeepingSent = true;
      housekeepingSent += housekeepingBytes;
      event(t+1,'AUTO-HK','RECEIVED',`Automatic housekeeping · ${housekeepingBytes} B received`);
    }
    if (dt && transmitting) {
      credit+=Math.max(0,link.rateBps*link.efficiency-priority*8);
      for(const product of pending){
        const before=product.receiver.unique;
        credit=transferSecond({source:product.source,receiver:product.receiver,bits:credit,
          rate:0,priority:0,enabled:true,keepRemainder:true});
        sent+=product.receiver.unique-before;
        if(product.receiver.unique<size)break;
        product.completion=t+1;
        event(t+1,product.id,'RECEIVED','All bytes received · SHA-256 validation pending');
      }
      if(pending.every(p=>p.completion!==null))credit=0;
    } else credit = 0;
    const radioPower = transmitting || priority ? rf.txPowerW : linkPowered ? rf.listenPowerW : 0;
    // The capture guard reserves camera power before the optional listen load.
    const commsPower = capturePower && availableW < baseW + capturePower + radioPower ? 0 : radioPower;
    return {row: {...row, radio_W: commsPower}, cameraPower: capturePower, commsPower};
  }

  function finish() {
    const images=[...products.values()].map(p=>({...p,receiver:p.completion===null?null:p.receiver.bytes}));
    const primary=images[0];
    return {options: config, target, dimensions: {width: dimensions.width, height: dimensions.height},
      plan:plan.map(({fixed,...p})=>p), products:images, storage, frameBytes:size,
      modeLabels, completion:primary?.completion??null, origin:primary?.origin, imageTime:primary?.imageTime,
      source:primary?.source,receiver:primary?.receiver??null,mount,rf};
  }
  return {step, finish};
}
