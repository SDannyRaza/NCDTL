import {thermalStep} from './bus-physics.js';
import {configFor} from './optimization.js';

// Archived Section 1 shortlist row 6 (278 revolutions / 19 days).
// Start shortly before a complete eclipse, retaining the original SGP4 epoch/phase.
export const pitchOrbit=Object.freeze({
  ...configFor({h:680.1886279893147,i:98.12054626055492,raan:219.48158649999823,ma:0,tilt:35.48},
    {epoch:'2026-11-23T00:00:00',horizon:30}),
  jumpTo:184440
});

// Run the decisions during the first sunlit interval of the archived pitch orbit.
export const safeDemoCommands=[
  {t:20,type:'low',id:'DEMO-01'},
  {t:35,type:'recover',id:'DEMO-02'},
  {t:50,type:'restore',id:'DEMO-03'},
  {t:65,type:'recover',id:'DEMO-04'}
];
export const safeDemoDuration=80;

// Row k holds the state at t_k and the forcing for [t_k, t_k + 1).
export function observedWindows(samples,duration) {
  const windows=[];
  for(let i=0;i<duration;i++){
    if(!samples[i])continue;
    const start=i;
    while(i<duration && samples[i])i++;
    windows.push({start,end:i,partialStart:start===0,partialEnd:i===duration && Boolean(samples[i])});
  }
  return windows;
}

export function representativeWindow(windows) {
  return windows.reduce((best,w)=>{
    const complete=!w.partialStart && !w.partialEnd;
    const bestComplete=best && !best.partialStart && !best.partialEnd;
    if(!best || (complete && !bestComplete))return w;
    if(complete===bestComplete && w.end-w.start>best.end-best.start)return w;
    return best;
  },null);
}

export function eclipseStudy(result,window=representativeWindow(observedWindows(result.columns.eclipse,result.duration))) {
  const c=result.columns;
  if(!window)return null;
  let withdrawal=0,served=0;
  for(let i=window.start;i<window.end;i++){
    withdrawal-=c.battery_rate_W[i]/3600;
    served+=c.served_W[i]/3600;
  }
  return {...window,withdrawal,served,meanLoad:served*3600/(window.end-window.start)};
}

export function stationStudy(result,window=representativeWindow(observedWindows(result.columns.station_visible,result.duration))) {
  const c=result.columns;
  if(!window)return null;
  let peak=window.start;
  for(let i=peak+1;i<window.end;i++)if(c.elevation_deg[i]>c.elevation_deg[peak])peak=i;
  return {...window,peak,elevation:c.elevation_deg[peak],range:c.range_km[peak],margin:c.margin_dB[peak]};
}

export function antennaPasses(result) {
  return observedWindows(result.columns.station_visible,result.duration).map(window=>stationStudy(result,window));
}

export function antennaSnapshot(result,time) {
  const c=result.columns;
  const visible=Boolean(c.station_visible[time]);
  const offAxis=c.antenna_angle_deg[time],margin=c.margin_dB[time],elevation=c.elevation_deg[time];
  let status;
  if(!Number.isFinite(offAxis))status='Antenna absent';
  else if(!visible)status='Below the station mask';
  else if(!Number.isFinite(margin))status='Radio chain or bus power unavailable';
  else if(margin<0)status='Below threshold in the boresight budget';
  else if(offAxis>=90)status='Station lies behind the antenna face';
  else status='Off-axis gain unresolved';
  return {visible,offAxis,margin,elevation,status};
}

export function pitchMilestones(result) {
  const complete=key=>observedWindows(result.columns[key],result.duration).filter(w=>!w.partialStart&&!w.partialEnd);
  const images=complete('pakistan_window'),passes=complete('station_visible');
  // Select a complete eclipse, then a distinct imaging window, then a pass.
  for(const eclipse of complete('eclipse')){
    for(const imaging of images){
      if(imaging.start<=eclipse.end)continue;
      const pass=passes.find(w=>w.start>imaging.end);
      if(pass)return {eclipse:eclipseStudy(result,eclipse),imaging,station:stationStudy(result,pass)};
    }
  }
  return null;
}

// Paired two-node experiment. Retain the run's orbital forcing, electrical
// dissipation and conductance. Change only structure heat in the second arm.
export function thermalExperiment(result,start) {
  const seconds=600,c=result.columns;
  if(!Number.isInteger(start)||start<0||start+seconds>result.duration)return null;
  const initialStructure=c.structure_C[start]+273.15;
  let ts=initialStructure,tb=result.capacity?c.battery_C[start]+273.15:293.15;
  const heated=[ts-273.15],control=Array.from(c.structure_C.subarray(start,start+seconds+1));
  for(let i=start;i<start+seconds;i++){
    const next=thermalStep(ts,tb,c.solar_heat_W[i]+c.internal_heat_W[i]+2,c.battery_heat_W[i],.01,result.capacity ? .1 : 0);
    ts=next.structure;tb=next.battery;heated.push(ts-273.15);
  }
  return {start,end:start+seconds,control,heated,delta:heated[seconds]-control[seconds],heatJ:2*seconds};
}
