import {ORB} from './orbit.js';
import {radioConfig,radioSample,passSummaries} from './section3-extensions.js';
import {busOrbit} from './bus-model.js';
import {calculateWeek2Budgets} from './week2-data.js';
import {dot,cross,scale,unit,clamp,conj,multiply,turn,advanceQuaternion,
  advanceBody,nadirQuaternion,facePower,batteryStep,thermalStep,railOK,
  canRecover,wheelStep,rodDrive,pdTorque,seededNormal} from './bus-physics.js';

export const P=Object.freeze({
  capacity:22.5, soc0:80, eps:.9, charge:.9, discharge:.9,
  cellW:1.23, cells:2, J:.002, hmax:.00177, umax:.00023,
  mmax:.2, resistance:51, rodV:5, railMin:6.4, railMax:16.8,
  bias:.001, sigma:.0001, Cs:100, Cb:80, G:.1, alpha:.6,
  emissivity:.8, area:.01, S:1361, spaceK:3, Ts0:293.15,
  heatS:.8, heatB:.2, Kp:.0001, Kd:.0008, dt:1
});
const axes=['X','Y','Z'], zero=[0,0,0], identity=[1,0,0,0];
const rad=Math.PI/180, J=axes.map((_,i)=>axes.map((_,j)=>i===j?P.J:0));
const inv=J.map(row=>row.map(x=>x/P.J**2));
const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0]];
export const SCENARIOS=['Nominal nadir','Attitude and actuators','Fault and recovery','Thermal disturbance'];
const angle=(a,b)=>Math.acos(clamp(dot(unit(a),unit(b)),-1,1))/rad;
const error=(q,d)=>2*Math.acos(clamp(Math.abs(dot(q,d)),0,1))/rad;

// Exact lecture baseline; reject unsupported configurations rather than silently
// mapping premium P-series hardware to C-series electrical/actuator parameters.
export function referenceHardware(configuration={}) {
  const b=calculateWeek2Budgets(configuration), c=b.configuration;
  const required={C02:1,C03:1,C04:4,C05:1,C06:3,C07:3,C08:1};
  for(const [id,n] of Object.entries(required))
    if(Number(c.quantities[id])!==n)throw Error(`${id}: lecture baseline requires ${n}.`);
  if(!(c.batteryWh>0 && c.efficiency>0 && c.efficiency<=1))
    throw Error('Invalid reference capacity or efficiency.');
  return {capacity:c.batteryWh,eps:c.efficiency,loads:b.loadRows,configuration:c};
}
export function solar(q,s,eclipse) {
  const bodySun=turn(conj(q),s),cos=normals.map(n=>dot(n,bodySun));
  const faces=cos.map(v=>facePower(P.cells*P.cellW,v,eclipse));
  return {bodySun,cos,faces,array:faces.reduce((a,b)=>a+b,0)};
}
// Kinematic fixed-yaw LVLH reference. Body +X is along-track, +Z radial.
function referenceRate(q,next) {
  let d=multiply(conj(q),next);
  if(d[0]<0)d=scale(d,-1);
  const s=Math.hypot(...d.slice(1));
  return s<1e-12?[0,0,0]:scale(d.slice(1),2*Math.atan2(s,d[0])/s);
}
export function healthGuard(soc,healthy,explicit) {
  return Boolean(explicit && canRecover(soc,healthy));
}
export function wheelGuard(rail,safe,healthy) {
  return !safe && healthy && railOK(rail,P.railMin,P.railMax);
}
// Independent constant-torque saturation experiment; 1 s reporting cadence.
export function actuatorStudy() {
  let h=0, trace=[];
  for(let t=0;t<=12;t++){
    const step=wheelStep(h,P.umax,P.hmax,P.umax,1);
    trace.push({t,h,wheelTorque:-step.busTorque,busTorque:step.busTorque});
    h=step.next;
  }
  const rod=rodDrive(P.mmax,P.mmax,P.rodV,P.resistance);
  return {trace,saturationSeconds:P.hmax/P.umax,rod,
    magneticTorque:cross([P.mmax,0,0],[0,0,40e-6]),
    railTests:[6.3,6.4].map(v=>({v,allowed:wheelGuard(v,false,true)}))};
}

export function simulateSection3({orbit,configuration={},scenario=1,seed=42,
  tracking=false,thermalDisturbance=true,commands=[],limitSeconds,radio={}}={}) {
  if(!Number.isInteger(scenario)||scenario<1||scenario>4)throw Error('Invalid scenario');
  if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Invalid seed');
  const hw=referenceHardware(configuration), c=busOrbit(orbit), sgp=ORB.init(c);
  const period=2*Math.PI*60/sgp.n, offset=c.jumpTo;
  const link=radioConfig(hw.configuration,radio);
  let uptime=0,packets=0,downlinkBytes=0,commandCount=0,ackCount=0,nackCount=0;
  const duration=limitSeconds??(scenario===2?60:Math.ceil(2*period));
  if(!Number.isInteger(duration)||duration<1||duration>172800)throw Error('Invalid run length');
  const fixed=scenario===2&&!tracking, dynamic=scenario===2;
  const noise=seededNormal(seed), first=ORB.sample(sgp,offset);
  let q=fixed?advanceQuaternion(identity,[0,0,1],10*rad):nadirQuaternion(first.r,first.v);
  let w=dynamic?zero.slice():referenceRate(q,nadirQuaternion(
    ORB.sample(sgp,offset+1).r,ORB.sample(sgp,offset+1).v));
  let h=zero.slice(), E=hw.capacity*.8, Ts=P.Ts0,Tb=P.Ts0, safe=false;
  let rail=8, wheelRequested=true, cameraRequested=false, rodRequested=zero.slice(),
    disturbanceUntil=-1, fault=false;
  const startE=E, sums={solar:0,served:0,loss:0,curt:0,unserved:0,injected:0,bus:0,demand:0};
  const columns={},events=[],agenda=new Map();
  function add(cmd){
    if(!Number.isInteger(cmd.t)||cmd.t<0||cmd.t>duration)throw Error('Invalid command time');
    if(!agenda.has(cmd.t))agenda.set(cmd.t,[]);
    agenda.get(cmd.t).push(cmd);
  }
  if(scenario===3){
    [{t:0,type:'cameraOn',id:'S3-arm'},{t:10,type:'low',value:20},{t:20,type:'point'},{t:30,type:'low',value:29},
     {t:30,type:'recover'},{t:40,type:'low',value:30},{t:40,type:'recover'},
     {t:50,type:'clearPoint'},{t:50,type:'low',value:30},{t:50,type:'recover'}]
      .filter(x=>x.t<=duration).forEach((x,i)=>add({...x,id:x.id??'S3-'+i}));
  }
  if(scenario===4&&thermalDisturbance)add({t:Math.min(120,duration),id:'S4-heat',type:'heat'});
  commands.forEach(add);
  const soc=()=>100*E/hw.capacity;
  const inhibit=()=>safe?['camera','wheels','rods','ADCS','radio','antenna']:[];

  function log(t,id,status,reason){
    if(status==='ACK'||status==='NACK'){commandCount++;if(status==='ACK')ackCount++;else nackCount++;}
    events.push({t,utc:new Date(c.epoch+(offset+t)*1000).toISOString(),
      mode:safe?'SAFE':'NOMINAL',id,status,reason,inhibited:inhibit()});
  }
  function protect(t){
    if(!safe&&soc()<=20+1e-10){safe=true;log(t,'SOC','STATE','Low SOC; essential loads only');}
  }
  let previousQ=q;
  for(let t=0;t<=duration;t++){
    const env=ORB.sample(sgp,offset+t), next=ORB.sample(sgp,offset+t+1);
    const nominal=nadirQuaternion(env.r,env.v), nextQ=nadirQuaternion(next.r,next.v);
    const target=fixed?identity:nominal;
    const nadir=scale(unit(env.r),-1);
    function prescribe(){
      if(dynamic)return;
      q=fault?multiply(nominal,advanceQuaternion(identity,[0,1,0],25*rad)):nominal;
      if(dot(previousQ,q)<0)q=scale(q,-1);
      const end=fault?multiply(nextQ,advanceQuaternion(identity,[0,1,0],25*rad)):nextQ;
      w=referenceRate(q,end);
    }
    prescribe();
    const pointing=()=>angle(turn(q,[0,0,-1]),nadir);
    const thermalHealthy=()=>Ts>=253.15 && Ts<=343.15;
    const healthy=()=>!fault&&thermalHealthy()&&railOK(rail,P.railMin,P.railMax);
    protect(t);
    for(const cmd of agenda.get(t)??[]){
      let ok=true,reason='';
      switch(cmd.type){
        case 'low': {
          const value=Number(cmd.value??20);
          if(!Number.isFinite(value)||value<0||value>100){ok=false;reason='Invalid SOC';break;}
          const newE=hw.capacity*value/100;
          sums.injected+=newE-E;E=newE;protect(t);
          reason='External bench energy injection (A)';break;
        }
        case 'rail': {
          const value=Number(cmd.value);
          if(!Number.isFinite(value)||value<0){ok=false;reason='Invalid rail';break;}
          rail=value;reason='Assumed bench rail setpoint';break;
        }
        case 'point':
          fault=true;if(dynamic)q=multiply(q,advanceQuaternion(identity,[0,1,0],25*rad));
          prescribe();reason='Injected 25° pointing fault';break;
        case 'clearPoint':
          fault=false;prescribe();reason='Bench fault cleared';break;
        case 'heat':disturbanceUntil=t+600;reason='+2 W structure for 600 s';break;
        case 'recover':
          ok=healthGuard(soc()+1e-10,healthy()&&E>0,true);
          if(ok)safe=false;reason=ok?'Recovery authorized':'SOC ≥30%, healthy and explicit command required';break;
        case 'wheel':
          ok=wheelGuard(rail,safe,healthy()&&E>0);
          if(ok)wheelRequested=true;reason=ok?'Wheel requested (subject to power allocation)':safe?'Wheel rejected: SAFE mode':!railOK(rail,P.railMin,P.railMax)?'Wheel rejected: motor rail outside 6.4–16.8 V':fault?'Wheel rejected: pointing fault':!thermalHealthy()?'Wheel rejected: temperature proxy':'Wheel rejected: energy unavailable';break;
        case 'wheelOff':wheelRequested=false;reason='Wheel drive inhibited';break;
        case 'cameraOn':
          ok=!safe&&healthy()&&E>0;
          if(ok)cameraRequested=true;reason=ok?'Camera load armed':'Camera inhibited';break;
        case 'cameraOff':cameraRequested=false;reason='Camera inhibited';break;
        case 'rods':
          ok=!safe&&healthy()&&E>0;
          if(ok){
            const v=cmd.value??(rodRequested.some(Boolean)?zero:[P.mmax,0,0]);
            if(!Array.isArray(v)||v.length!==3||!v.every(Number.isFinite)){ok=false;reason='Invalid dipole vector';break;}
            rodRequested=v.map(x=>clamp(x,-P.mmax,P.mmax));
          }
          reason=ok?'Rod request changed':'Rod inhibited';break;
        default:ok=false;reason='Unknown command';
      }
      log(t,cmd.id??cmd.type,ok?'ACK':'NACK',reason);
    }
    const s=solar(q,env.s,env.eclipse), gen=s.array*hw.eps;
    const available=gen+E*P.discharge*3600;
    const requested=hw.loads.filter(x=>x.quantity>0);
    const load=(id,active=false)=>{
      const row=requested.find(x=>x.id===id);
      return row?(active?row.activeW:row.nominalW):0;
    };
    // Essential power first; only energize optional devices if their whole
    // requested load is available. Unpowered hardware cannot apply torque.
    let demand=load('C02')+load('C05'), allocated=Math.min(demand,available);
    function enable(W,allowed){
      if(!allowed)return false;
      demand+=W;
      if(allocated+W>available+1e-10)return false;
      allocated+=W;return true;
    }
    const coreOK=allocated>=demand-1e-10;
    const adcs=enable(load('C08'),coreOK&&!safe);
    const wheels=enable(load('C06'),adcs&&wheelRequested&&wheelGuard(rail,safe,healthy()));
    const rodLoads=rodRequested.map(v=>rodDrive(v,P.mmax,P.rodV,P.resistance));
    const rods=enable(rodLoads.reduce((a,b)=>a+b.power,0),adcs&&healthy()&&rodRequested.some(Boolean));
    const rfInstalled=hw.configuration.quantities.C09>0&&hw.configuration.quantities.C10>0;
    const txRequested=link.enabled&&env.contact&&rfInstalled&&coreOK&&!safe;
    const standbyW=load('C09')+load('C10');
    const txW=load('C09',true)+load('C10'); // antenna standby only; no deployment pulse
    const rf=enable(standbyW,coreOK&&!safe);
    const txOn=enable(Math.max(0,txW-standbyW),rf&&txRequested);
    const radioW=rf?standbyW+(txOn?Math.max(0,txW-standbyW):0):0;
    const linkNow=radioSample(env,next,link);
    const bytesPerSecond=txOn&&linkNow.margin>=0?link.rateBps*link.efficiency/8:0;
    const aux=enable(load('AUX'),coreOK&&!safe);
    const camera=enable(load('C11',true),coreOK&&!safe&&cameraRequested&&healthy());
    // EPS integrates actual served priority allocation, not rejected loads.
    const b=batteryStep(E,hw.capacity,s.array,allocated,hw.eps,P.charge,P.discharge);
    const unmet=Math.max(0,demand-b.served);
    const gyro=w.map(x=>x+P.bias+P.sigma*noise());
    const ref=fixed?zero:referenceRate(nominal,nextQ);
    const refBody=fixed?zero:turn(conj(q),turn(nominal,ref));
    const torque=pdTorque(q,target,fixed?w:gyro,refBody);
    const ws=h.map((x,i)=>wheelStep(x,dynamic&&wheels?-torque[i]:0,P.hmax,P.umax,1));
    // Centred aligned dipole model is an assumption, not measured IGRF data.
    const rhat=unit(env.r), fieldECI=scale(rhat.map((x,i)=>3*x*rhat[2]-(i===2?1:0)),
      30e-6*(ORB.A/Math.hypot(...env.r))**3);
    const field=turn(conj(q),fieldECI), dipole=rods?rodRequested:zero;
    const rod=dipole.map(v=>rodDrive(v,P.mmax,P.rodV,P.resistance));
    const mag=cross(dipole,field);
    const heatSolar=facePower(P.alpha*P.area*P.S,s.cos[0],env.eclipse);
    const disturbance=t<disturbanceUntil?2:0;
    // Fixed teaching heat inputs, not an electrical loss-derived thermal model.
    const th=thermalStep(Ts,Tb,heatSolar+P.heatS+disturbance,P.heatB,P.area,P.G,1);
    const residual=sums.solar-sums.served-(E-startE-sums.injected)-sums.loss-sums.curt;
    const row={time_s:t,utc_ms:env.ms,eclipse:+env.eclipse,station_visible:+env.contact,
      elevation_deg:env.el,azimuth_deg:env.az,range_km:env.range,
      latitude_deg:env.g[0],longitude_deg:env.g[1],altitude_km:env.g[2],
      array_W:s.array,bus_W:gen,demand_W:demand,served_W:b.served,
      loss_W:b.losses,unmet_W:unmet,curtailed_W:b.curtailed,
      battery_Wh:E,soc_pct:soc(),battery_rate_W:b.delta*3600,
      solar_Wh:sums.solar,served_Wh:sums.served,loss_Wh:sums.loss,
      unmet_Wh:sums.unserved,curtailed_Wh:sums.curt,injected_Wh:sums.injected,
      orbit_bus_Wh:sums.bus-sums.demand,residual_Wh:residual,
      structure_C:Ts-273.15,battery_C:Tb-273.15,solar_heat_W:heatSolar,
      internal_heat_W:P.heatS+disturbance,battery_heat_W:P.heatB,
      disturbance_W:disturbance,radiation_W:th.radiation,conduction_W:th.conduction,
      thermal_flag:+!thermalHealthy(),eps_limit_proxy:+!thermalHealthy(),
      panel_limit_proxy:+(Ts<233.15||Ts>353.15),obc_limit_proxy:+(Ts<248.15||Ts>338.15),
      safe:+safe,motor_V:rail,
      obc_uptime_s:coreOK?uptime:0,obc_packets:packets,obc_commands:commandCount,obc_acks:ackCount,obc_nacks:nackCount,
      radio_W:radioW,radio_extra_W:txOn?Math.max(0,txW-standbyW):0,rf_tx_on:+txOn,
      range_rate_km_s:linkNow.rate,doppler_Hz:linkNow.doppler,fspl_dB:linkNow.fspl,link_margin_dB:linkNow.margin,
      downlink_Bps:bytesPerSecond,downlink_bytes:downlinkBytes,
      wheel_enabled:+wheels,obc_online:+coreOK,camera_enabled:+camera,
      wheel_requested:+wheelRequested,rod_enabled:+rods,adcs_enabled:+adcs,rf_enabled:+rf,aux_enabled:+aux,
      health_ok:+healthy(),rail_ok:+railOK(rail,P.railMin,P.railMax),
      wheel_load_W:wheels?load('C06'):0,
      control_active:+(dynamic&&wheels),
      obc_rail_V:coreOK?3.3:0,obc_W:coreOK?load('C05'):0,
      pointing_deg:pointing(),target_error_deg:error(q,target),
      pointing_fault:+fault,gyro_valid:+adcs,sun_valid:+(adcs&&!env.eclipse),
      mag_valid:+adcs,rod_current_A:rod.reduce((a,b)=>a+Math.abs(b.current),0),
      rod_power_W:rod.reduce((a,b)=>a+b.power,0),
      quaternion_norm_error:Math.abs(Math.hypot(...q)-1),
      wheel_saturated:+h.some(x=>Math.abs(x)>=P.hmax-1e-12)};
    s.faces.forEach((v,i)=>{row[`face${i+1}_W`]=v;row[`cos${i+1}`]=s.cos[i];});
    q.forEach((v,i)=>row[`q${i}`]=v);
    axes.forEach((a,i)=>{
      row[`r_${a}_km`]=env.r[i];row[`v_${a}_km_s`]=env.v[i];
      row[`sun_eci_${a}`]=env.s[i];row[`sun_body_${a}`]=s.bodySun[i];
      row[`rate_${a}_rad_s`]=w[i];row[`gyro_${a}_rad_s`]=adcs?gyro[i]:NaN;
      row[`field_${a}_uT`]=adcs?field[i]*1e6:NaN;
      row[`sun_${a}`]=adcs&&!env.eclipse?s.bodySun[i]:NaN;
      row[`wheel_${a}_mNms`]=h[i]*1000;
      row[`wheel_bus_${a}_uNm`]=ws[i].busTorque*1e6;
      row[`wheel_torque_${a}_uNm`]=-ws[i].busTorque*1e6;
      row[`pd_requested_${a}_uNm`]=torque[i]*1e6;
      row[`rod_${a}_uNm`]=mag[i]*1e6;
      row[`dipole_${a}_Am2`]=dipole[i];
      row[`rod_${a}_A`]=rod[i].current;row[`rod_${a}_W`]=rod[i].power;
    });
    for(const [key,value] of Object.entries(row))
      (columns[key]??=new Float64Array(duration+1))[t]=value;
    if(t===duration)break;
    uptime=coreOK?uptime+1:0;packets+=+coreOK;downlinkBytes+=bytesPerSecond;
    previousQ=q;
    if(dynamic)({q,rate:w}=advanceBody(q,w,J,inv,h,ws.map(x=>x.busTorque),mag));
    h=ws.map(x=>x.next);Ts=th.structure;Tb=th.battery;E=b.next;
    sums.solar+=s.array/3600;sums.served+=b.served/3600;
    sums.loss+=b.losses/3600;sums.curt+=b.curtailed/3600;
    sums.unserved+=unmet/3600;sums.bus+=gen/3600;sums.demand+=demand/3600;
  }
  const result={columns,events,scenario,seed,radio:link,orbitConfig:{...c},commands:commands.map(c=>({...c})),thermalDisturbance:scenario===4&&thermalDisturbance,epoch:c.epoch+offset*1000,period,duration,
    capacity:hw.capacity,eps:hw.eps,hardware:hw.configuration,
    attitudeMode:dynamic?(fixed?'fixed-target PD':'dynamic nadir PD'):'prescribed nadir (ideal)',
    actuatorStudy:scenario===2?actuatorStudy():null};
  result.passes=passSummaries(result);return result;
}

// Immutable indices shared by all future chart series. Keep full columns for CSV.
export function chartIndices(duration,maxPoints=1000){
  const n=Math.min(duration+1,Math.max(2,Math.floor(maxPoints)));
  return Array.from({length:n},(_,i)=>n===1?0:Math.round(i*duration/(n-1)));
}
export function telemetryCSV(result){
  const keys=Object.keys(result.columns);
  return ['utc,'+keys.join(','),...Array.from({length:result.duration+1},(_,t)=>
    new Date(result.epoch+t*1000).toISOString()+','+
    keys.map(k=>Number.isFinite(result.columns[k][t])?result.columns[k][t]:'').join(',')
  )].join('\n');
}
