import {P,simulateSection3,actuatorStudy} from './section3-engine.js';
export const AX=['X','Y','Z'];
// These columns are presentation-only. No dynamics run during cursor movement.
export function controlDetails(result){
 const c=result.columns,n=result.duration+1,columns={...c};
 for(const [i,key] of ['safe','wheel_enabled','rod_enabled','camera_enabled','pointing_fault'].entries())
  columns['mode_'+key]=Float64Array.from({length:n},(_,t)=>2*i+c[key][t]);
 return {...result,columns};
}
// Fixed, independent 12 s bench, not an orbital time series.
export function saturationBench(){
 const f=actuatorStudy(),rows=f.trace,first=rows.findIndex(x=>Math.abs(x.h)>=P.hmax-1e-12);
 return {...f,first,saturationOK:Math.abs(f.saturationSeconds-7.696)<=.07696&&first===8,
  torqueOK:Math.abs(rows[7].busTorque+0.00016)<1e-12&&rows[8].busTorque===0};
}
// Only recognized commands are emitted by the console. Same-epoch order is insertion order.
export function appendCommand(commands,t,duration,type,value){
 if(!Number.isInteger(t)||t<0||t>duration)throw Error('Command epoch outside stored run');
 if(!['wheel','wheelOff','recover','low','rail','point','clearPoint','cameraOn','cameraOff','rods'].includes(type))throw Error('Unsupported command');
 if(type==='low'&&(!Number.isFinite(value)||value<0||value>100))throw Error('SOC must be 0–100%');
 if(type==='rail'&&(!Number.isFinite(value)||value<0))throw Error('Rail must be non-negative');
 if(type==='rods'&&(!Array.isArray(value)||value.length!==3||!value.every(x=>Number.isFinite(x)&&Math.abs(x)<=P.mmax)))throw Error('Each dipole must be within ±0.20 A m²');
 const next={id:`OP-${String(commands.length+1).padStart(3,'0')}`,t,type};
 if(value!==undefined)next.value=Array.isArray(value)?[...value]:value;
 return [...commands,next];
}
// Independent deterministic guard sequence, evaluated by actual simulation in the worker.
export function guardStudy(input={}){
 const commands=[{t:0,type:'cameraOn',id:'arm'}, {t:1,type:'low',value:20,id:'low20'},
  {t:2,type:'low',value:29,id:'low29'},{t:2,type:'recover',id:'recover29'},
  {t:3,type:'low',value:30,id:'low30'},
  {t:4,type:'point',id:'point'},{t:4,type:'low',value:30,id:'low30b'},{t:4,type:'recover',id:'faultRecover'},
  {t:5,type:'clearPoint',id:'clear'},{t:5,type:'low',value:30,id:'low30c'},{t:5,type:'recover',id:'recover30'},
  {t:6,type:'rail',value:6.3,id:'rail63'},{t:6,type:'wheel',id:'wheel63'},
  {t:7,type:'rail',value:6.4,id:'rail64'},{t:7,type:'wheel',id:'wheel64'}];
 const r=simulateSection3({...input,scenario:1,tracking:false,limitSeconds:8,commands}),c=r.columns;
 const response=id=>r.events.find(e=>e.id===id)?.status??'MISSING';
 const rows=[
  ['SOC 20%','SAFE / camera inhibited',c.safe[1]&& !c.camera_enabled[1]?'SAFE / camera inhibited':'Unexpected state'],
  ['SOC 29%; recover','NACK / SAFE',`${response('recover29')} / ${c.safe[2]?'SAFE':'NOMINAL'}`],
  ['SOC 30%; no recovery command','SAFE',c.safe[3]?'SAFE':'NOMINAL'],
  ['SOC 30%; pointing fault; recover','NACK / SAFE',`${response('faultRecover')} / ${c.safe[4]?'SAFE':'NOMINAL'}`],
  ['SOC 30%; healthy; recover','ACK / NOMINAL',`${response('recover30')} / ${c.safe[5]?'SAFE':'NOMINAL'}`],
  ['Rail 6.3 V; enable wheel','NACK / inhibited',`${response('wheel63')} / ${c.wheel_enabled[6]?'enabled':'inhibited'}`],
  ['Rail 6.4 V; enable wheel','ACK / enabled',`${response('wheel64')} / ${c.wheel_enabled[7]?'enabled':'inhibited'}`]
 ].map(([condition,expected,actual],i)=>({id:'G-'+(i+1),condition,expected,actual,pass:expected===actual}));
 return {rows,events:r.events};
}
