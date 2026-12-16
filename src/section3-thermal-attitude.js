import {P} from './section3-engine.js';
import {thermalStep,turn,unit,scale,dot,clamp} from './bus-physics.js';

export const TEMP_LIMITS=[
 {id:'C02',name:'EPS',lo:-20,hi:70,flag:'eps_limit_proxy'},
 {id:'C04',name:'Solar panels',lo:-40,hi:80,flag:'panel_limit_proxy'},
 {id:'C05',name:'OBC',lo:-25,hi:65,flag:'obc_limit_proxy'}
];
export const AXES=['X','Y','Z'];
export const AXIS_COLOURS=['#e9a65b','#59c8b8','#92baff'];
// Additional display-only columns, computed once per snapshot store, not per frame.
// Heat signs are relative to each node; conduction_W is positive structure -> battery.
export function detailResult(result){
 const c=result.columns,n=result.duration+1;
 const derived={};
 const make=(name,fn)=>{derived[name]=Float64Array.from({length:n},(_,t)=>fn(t));};
 make('heat_base_W',t=>c.internal_heat_W[t]-c.disturbance_W[t]);
 make('heat_out_rad_W',t=>-c.radiation_W[t]);
 make('heat_out_cond_W',t=>-c.conduction_W[t]);
 make('heat_net_s_W',t=>c.solar_heat_W[t]+c.internal_heat_W[t]-c.conduction_W[t]-c.radiation_W[t]);
 make('heat_net_b_W',t=>c.battery_heat_W[t]+c.conduction_W[t]);
 for(const a of AXES)make(`gyro_error_${a}`,t=>c[`gyro_${a}_rad_s`][t]-c[`rate_${a}_rad_s`][t]);
 // The three lanes are categorical (invalid/valid), not physical measurements.
 for(const [i,key] of ['gyro_valid','mag_valid','sun_valid'].entries())make(`lane_${key}`,t=>i*2+c[key][t]);
 return {...result,columns:{...c,...derived}};
}
export function attitudeVectors(result,t){
 const c=result.columns,q=[0,1,2,3].map(i=>c['q'+i][t]);
 const r=AXES.map(a=>c[`r_${a}_km`][t]);
 const sun=unit(AXES.map(a=>c[`sun_eci_${a}`][t]));
 const nadir=scale(unit(r),-1),boresight=turn(q,[0,0,-1]);
 return {q,nadir,sun,boresight,angle:Math.acos(clamp(dot(unit(boresight),nadir),-1,1))*180/Math.PI};
}
// Independent L03 slide 20 fixtures; no expected values used in integration.
export function thermalFixtures(){
 let Ts=P.Ts0,Tb=P.Ts0;
 for(let i=0;i<600;i++)({structure:Ts,battery:Tb}=thermalStep(Ts,Tb,2,0,0,0,1));
 const rise=Ts-P.Ts0,final=Ts;
 Ts=303.15;Tb=293.15;
 const s0=Ts,b0=Tb;
 const first=thermalStep(Ts,Tb,0,0,0,P.G,1);
 for(let i=0;i<10000;i++)({structure:Ts,battery:Tb}=thermalStep(Ts,Tb,0,0,0,P.G,1));
 const equilibrium=(P.Cs*s0+P.Cb*b0)/(P.Cs+P.Cb);
 return {rise,final,structure:Ts,battery:Tb,equilibrium,first,
   residual:P.Cs*(Ts-s0)+P.Cb*(Tb-b0)};
}
