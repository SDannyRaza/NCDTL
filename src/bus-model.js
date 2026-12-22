import {ORB} from './orbit.js';
import {DEFAULT_CONFIG} from './academic-math.js';
import {regionalAccess} from './regional-access.js';
import {premiumInstances,premiumMetrics,rotate} from './premium-data.js';
import {selectedLink} from './selected-budgets.js';
import {freeSpaceLossDb,linkMarginDb} from './radio-budget.js';
import {createMission} from './ground-station/mission.js';
import {dot,cross,scale,unit,clamp,conj,multiply,turn,advanceQuaternion,advanceBody,nadirQuaternion,
  facePower,batteryStep,thermalStep,railOK,canRecover,wheelStep,pdTorque,inverseInertia,seededNormal} from './bus-physics.js';

export const busDefaults = {soc:80,charge:.9,discharge:.9,seed:42,noise:.0001,bias:0,
  rail:8,orbits:2,coreW:.4,capacity:null,control:'nadir',start:'epoch'};
const zero = [0,0,0], identity = [1,0,0,0], deg = 180/Math.PI;
const angle = (a,b) => Math.acos(clamp(dot(unit(a),unit(b)),-1,1))*deg;
export function busOrbit(input) {
  const c = {...DEFAULT_CONFIG};
  for (const k of Object.keys(c)) {
    if (input?.[k] == null || input[k] === '') continue;
    const v = k==='epoch' && typeof input[k]==='string'
      ? Date.parse(/(?:Z|[+-]\d\d:\d\d)$/i.test(input[k]) ? input[k] : input[k]+'Z') : Number(input[k]);
    if (Number.isFinite(v)) c[k]=v;
  }
  c.jumpTo=Math.max(0,Math.floor(Number(input?.jumpTo)||0));
  return c;
}

// Quantities at row k describe the state at t_k and applied inputs over [t_k,t_k+1).
// Column arrays also provide transferable worker output and a single source for the CSV.
export function simulateBus({orbit,configuration={},settings={},commands=[],mission},limitSeconds) {
  const c=busOrbit(orbit), sgp=ORB.init(c), period=2*Math.PI*60/sgp.n;
  const p={...busDefaults,...settings}, duration=limitSeconds??Math.ceil(p.orbits*period);
  const parts=premiumInstances(configuration), metrics=premiumMetrics(parts), budget=configuration.budget??{};
  const part=kind=>parts.find(x=>x.kind===kind), core=part('avionics'), adcs=part('adcs'), camera=part('camera');
  const panels=parts.filter(x=>x.kind==='solar').map(x=>({...x,normal:rotate(x.rotation,[0,-1,0])}));
  const capacity=part('battery') ? (p.capacity??part('battery').capacityWh) : 0;
  const eps=core ? (budget.eff??.9) : 0, coreW=budget.coreLoadW??p.coreW;
  const link=selectedLink(parts,budget), generateNoise=seededNormal(p.seed);
  const inverse=inverseInertia(metrics.inertia), station=ORB.station(c.lat,c.lon,c.height/1000);
  const startOffset=p.start==='cursor'?c.jumpTo:0;
  const fixed=p.control==='fixed', initial=ORB.prop(sgp,startOffset);
  let q=fixed ? advanceQuaternion(identity,[0,0,1],10/deg) : nadirQuaternion(initial.r,initial.v);
  let rate=[...zero], momentum=[...zero], energy=capacity*p.soc/100, ts=293.15,tb=293.15;
  let safe=false, wheelRequested=true, cameraRequested=true, heaterUntil=0, rodsRequested=false;
  let lossWh=0,unmetWh=0,curtWh=0,arrayWh=0,servedWh=0,injectedWh=0,uptime=0;
  const initialEnergy=energy, columns={}, events=[], flags={}, agenda=new Map();
  for(const command of commands) {
    if(!agenda.has(command.t)) agenda.set(command.t,[]);
    agenda.get(command.t).push(command);
  }
  function event(t,id,status,reason,details) {events.push({t,id,status,reason,...details});}
  const operation=mission ? createMission(mission,link,event) : null;
  function transition(t,key,value,on,off) {
    if(flags[key]!==value && (t>0 || value)) event(t,key,'STATE',value?on:off);
    flags[key]=value;
  }
  let nextEnvironment;
  for(let t=0;t<=duration;t++) {
    const env=nextEnvironment??ORB.sample(sgp,startOffset+t);
    nextEnvironment=operation&&t<duration?ORB.sample(sgp,startOffset+t+1):null;
    const target=fixed ? identity : nadirQuaternion(env.r,env.v);
    const nadir=scale(unit(env.r),-1);
    const geometry=regionalAccess(env.f,ORB.rot(env.s,ORB.gmst(env.ms)),env.eclipse,c.fov,c.tilt);
    const railValid=railOK(p.rail,7.6,8.4); // Assumed ±5% tolerance for the selected 8 V motor option.
    const soc=()=>capacity ? 100*energy/capacity : 0;
    const pointing=()=>angle(turn(q,[0,0,-1]),nadir);
    const targetError=()=>2*Math.acos(clamp(Math.abs(dot(q,target)),0,1))*deg;
    const pointingHealthy=()=> (fixed ? targetError() : pointing())<10;
    const screened=()=>ts-273.15 < -20 || ts-273.15 > 70;
    const supply=()=>{
      const bodySun=turn(conj(q),env.s), faceW=[0,0,0,0];
      for(const panel of panels)faceW[panel.index]=facePower(panel.peakW,dot(panel.normal,bodySun),env.eclipse);
      const arrayW=faceW.reduce((a,b)=>a+b,0), busW=eps*arrayW, availableW=busW+energy*p.discharge*3600;
      return {bodySun,faceW,arrayW,busW,availableW,obc:Boolean(core && availableW>0 && availableW>=coreW)};
    };
    const protect=()=>{
      if(!safe && (!capacity || soc()<=20+1e-9)){
        safe=true;
        event(t,'SOC','SAFE',capacity?'Battery reached the 20% SAFE threshold':'No modeled battery reserve');
      }
    };
    protect();
    for(const command of agenda.get(t)??[]) {
      let ok=true, reason='', details;
      switch(command.type) {
        case 'low': case 'restore': {
          if(!capacity){ok=false;reason='Battery absent';break;}
          const next=capacity*(command.type==='low'?.2:.3);
          injectedWh+=next-energy;energy=next;reason='Bench SOC setpoint applied';protect();break;
        }
        case 'point': q=multiply(q,advanceQuaternion(identity,[0,1,0],25/deg));reason='25° body-axis disturbance';break;
        case 'heat': heaterUntil=t+600;reason='+2 W for 600 s';break;
        case 'recover': {
          const guards=[
            {name:'Battery SOC ≥30%',pass:canRecover(soc()+1e-9,true),value:capacity?soc():null,unit:'%'},
            {name:'Onboard computer powered',pass:supply().obc},
            {name:'Motor rail 7.6–8.4 V',pass:railValid,value:p.rail,unit:'V'},
            {name:'Pointing error <10°',pass:pointingHealthy(),value:fixed?targetError():pointing(),unit:'°'},
            {name:'Structure −20 to +70 °C',pass:!screened(),value:ts-273.15,unit:'°C'}
          ];
          ok=guards.every(guard=>guard.pass);
          if(ok)safe=false;
          reason=ok?'NOMINAL authorized':guards.filter(guard=>!guard.pass).map(guard=>guard.name).join(' · ');
          details={guards};
          break;
        }
        case 'wheel': ok=Boolean(supply().obc && adcs && !safe && railValid);
          if(ok)wheelRequested=true;reason=ok?'Wheel drive requested':'Check ADCS, rail, energy and SAFE guards';break;
        case 'cameraOn': ok=Boolean(camera && supply().obc && !safe && !screened() && pointing()<10);
          if(ok)cameraRequested=true;reason=ok?'Imaging load armed':'Camera unavailable or health guard active';break;
        case 'cameraOff': ok=supply().obc && Boolean(camera);if(ok)cameraRequested=false;reason=ok?'Imaging load inhibited':'Camera or OBC unavailable';break;
        case 'rods': ok=Boolean(supply().obc && adcs && !safe);if(ok)rodsRequested=!rodsRequested;reason=ok?(rodsRequested?'X rod enabled':'X rod disabled'):'ADCS unavailable or SAFE';break;
        default: ok=false;reason='Unknown command';
      }
      event(t,command.id,ok?'ACK':'NACK',reason,{command:command.type,...details});
    }
    const {bodySun,faceW,arrayW,busW,availableW,obc}=supply(), error=pointing(), thermalFlag=screened();
    const adcsOn=Boolean(adcs && obc && !safe && availableW>=coreW+adcs.nominalLoadW);
    const wheels=adcsOn && railValid && wheelRequested;
    const cameraOn=Boolean(camera && geometry && cameraRequested && obc && !safe && !thermalFlag && error<10
      && availableW>=coreW+(adcsOn?adcs.nominalLoadW:0)+camera.activeLoadW);
    const baseW=(core?coreW:0)+(adcsOn?adcs.nominalLoadW:0);
    const siteECI=ORB.rot(station,-ORB.gmst(env.ms)), line=siteECI.map((x,i)=>x-env.r[i]);
    const antennaAngle=part('antenna') ? angle(turn(q,[0,0,-1]),line) : NaN;
    const missionStep=operation?.step({t,env,q,safe,health:obc,camera:cameraRequested&&!thermalFlag?camera:null,
      antennaAngle,availableW,baseW,fullContact:Boolean(env.contact&&nextEnvironment?.contact),dt:Number(t<duration)});
    const cameraPower=missionStep?.cameraPower??(cameraOn?camera.activeLoadW:0);
    const demand=baseW+cameraPower+(missionStep?.commsPower??0);
    const power=batteryStep(energy,capacity,arrayW,demand,eps,p.charge,p.discharge);
    const attitudeRate=rate.map(x=>x+p.bias+p.noise*generateNoise());
    const refRate=fixed?zero:turn(conj(q),scale(cross(env.r,env.v),1/dot(env.r,env.r)));
    const torque=pdTorque(q,target,attitudeRate,refRate);
    const wheel=momentum.map((h,i)=>wheelStep(h,wheels ? -torque[i] : 0,.0006,.0002,1));
    // Centred axial dipole, 30 µT equatorial surface field (assumed).
    const radial=unit(env.r), field=turn(conj(q),scale(radial.map((x,i)=>3*x*radial[2]-(i===2?1:0)),30e-6*(ORB.A/Math.hypot(...env.r))**3));
    const dipole=rodsRequested && adcsOn ? .27 : 0, magTorque=cross([dipole,0,0],field);
    const heatSun=facePower(.6*.01*1361,bodySun[0],env.eclipse);
    const disturbance=t<heaterUntil?2:0, batteryHeat=Math.max(0,power.losses-(arrayW-busW));
    const internalHeat=power.served+(core?arrayW-busW:0)+disturbance;
    const therm=thermalStep(ts,tb,heatSun+internalHeat,batteryHeat,.01,capacity ? .1 : 0);
    const margin=env.contact && link.available && obc ? linkMarginDb(env.range,link) : NaN;
    const sunEcef=ORB.rot(env.s,ORB.gmst(env.ms));
    const targetSunDeg=Math.asin(clamp(dot(unit(env.f),unit(sunEcef)),-1,1))*deg;
    transition(t,'eclipse',env.eclipse,'Eclipse entry','Sunlight entry');
    transition(t,'station',env.contact,'Station acquisition','Station loss');
    transition(t,'pointing',!pointingHealthy(),'Control pointing error reaches 10° screen','Pointing within screen');
    transition(t,'thermal',thermalFlag,'Structure outside teaching temperature screen','Structure within screen');
    transition(t,'power',!obc,'OBC offline','OBC online');
    const row={time_s:t, altitude_km:env.g[2], r_X_km:env.r[0], r_Y_km:env.r[1], r_Z_km:env.r[2],
      eclipse:+env.eclipse, station_visible:+env.contact, azimuth_deg:env.az,
      ground_lat_deg:env.g[0], ground_lon_deg:env.g[1], target_sun_deg:targetSunDeg,
      pakistan_window:+geometry, antenna_angle_deg:antennaAngle, elevation_deg:env.el, range_km:env.range, margin_dB:margin,
      path_loss_dB:env.contact && link.available?freeSpaceLossDb(link.frequencyMHz,env.range):NaN,
      camera_W:cameraPower, obc_served_W:core?Math.min(coreW,power.served):0, obc_online:+obc, uptime_s:uptime,
      safe:+safe, motor_V:obc?p.rail:0,wheel_enabled:+wheels, adcs_W:adcsOn?adcs.nominalLoadW:0,
      adcs_inhibited_by_safe:+Boolean(adcs&&safe),camera_inhibited_by_safe:+Boolean(camera&&safe),
      array_W:arrayW,bus_W:busW,demand_W:demand,served_W:power.served,loss_W:power.losses,unmet_W:power.unmet,curtailed_W:power.curtailed,
      battery_Wh:energy,soc_pct:capacity?soc():NaN,battery_rate_W:power.delta*3600,
      loss_Wh:lossWh,unmet_Wh:unmetWh,curtailed_Wh:curtWh,bench_injection_Wh:injectedWh,
      array_Wh:arrayWh,served_Wh:servedWh,residual_Wh:arrayWh-servedWh-(energy-initialEnergy-injectedWh)-lossWh-curtWh,
      structure_C:ts-273.15,battery_C:capacity?tb-273.15:NaN,solar_heat_W:heatSun,internal_heat_W:internalHeat,battery_heat_W:batteryHeat,
      radiation_W:therm.radiation,conduction_W:therm.conduction,thermal_flag:+thermalFlag,
      pointing_deg:error,target_error_deg:targetError(),
      gyro_valid:+adcsOn,sun_valid:+(adcsOn && !env.eclipse),dipole_X_Am2:dipole,
      wheel_saturated:+wheel.some(w=>Math.abs(w.next)>=.0006-1e-12),...missionStep?.row};
    faceW.forEach((w,i)=>{row['face'+(i+1)+'_W']=w;});
    q.forEach((x,i)=>{row['q'+i]=x;});
    for(const [i,axis] of ['X','Y','Z'].entries()) {
      row['rate_'+axis+'_rad_s']=rate[i];row['gyro_'+axis+'_rad_s']=adcsOn?attitudeRate[i]:NaN;
      row['wheel_'+axis+'_mNms']=1e3*momentum[i];row['wheel_bus_'+axis+'_uNm']=wheel[i].busTorque*1e6;
      row['field_'+axis+'_uT']=adcsOn?field[i]*1e6:NaN;row['rod_'+axis+'_uNm']=magTorque[i]*1e6;
      row['sun_'+axis]=adcsOn&&!env.eclipse?bodySun[i]:NaN;
    }
    for(const [key,value] of Object.entries(row)) (columns[key]??=new Float64Array(duration+1))[t]=value;
    if(t===duration)break;
    ({q,rate}=advanceBody(q,rate,metrics.inertia,inverse,momentum,wheel.map(w=>w.busTorque),magTorque));
    momentum=wheel.map(w=>w.next);
    ts=therm.structure;tb=therm.battery;energy=power.next;
    uptime=obc?uptime+1:0;arrayWh+=arrayW/3600;servedWh+=power.served/3600;
    lossWh+=power.losses/3600;curtWh+=power.curtailed/3600;unmetWh+=power.unmet/3600;
  }
  return {columns,events,epoch:c.epoch+startOffset*1000,period,duration,capacity,coreW,eps,
    link,orbit:c,stationMaskDeg:c.mask,mission:operation?.finish()};
}
