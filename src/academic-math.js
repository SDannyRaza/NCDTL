import {ORB} from './orbit.js';
import {regionalAccess} from './regional-access.js';
export const DEG=Math.PI/180;
export const DEFAULT_CONFIG={alt:500,e:0,inc:97.4,raan:0,arg:0,ma:0,epoch:Date.parse('2026-11-23T00:00:00Z'),span:336,step:30,lat:33.51981,lon:73.17582,height:500,mask:10,fov:31.56765819509456,tilt:0};
export function epochTrace(config,t){
 const initialization={},propagation={},o=ORB.init(config,initialization),state=ORB.prop(o,t,propagation),sample=ORB.sample(o,t),ms=sample.ms,jd=ms/86400000+2440587.5,century=(jd-2451545)/36525,gmst=ORB.gmst(ms),station=ORB.station(config.lat,config.lon,config.height/1000),delta=sample.f.map((x,i)=>x-station[i]),p=config.lat*DEG,l=config.lon*DEG;
 const enu=[-Math.sin(l)*delta[0]+Math.cos(l)*delta[1],-Math.sin(p)*Math.cos(l)*delta[0]-Math.sin(p)*Math.sin(l)*delta[1]+Math.cos(p)*delta[2],Math.cos(p)*Math.cos(l)*delta[0]+Math.cos(p)*Math.sin(l)*delta[1]+Math.sin(p)*delta[2]];
 const sunFixed=ORB.rot(sample.s,gmst),dot=state.r.reduce((s,x,i)=>s+x*sample.s[i],0),shadowDistance=Math.sqrt(Math.max(0,ORB.norm(state.r)**2-dot**2)),gamma=(config.fov/2+config.tilt)*DEG,radial=ORB.norm(sample.f),horizon=Math.asin(ORB.A/radial),edge=Math.min(gamma,horizon),beta=Math.asin(Math.min(1,radial/ORB.A*Math.sin(edge)))-edge;
 const f=1/298.257223563,e2=f*(2-f),horizontal=Math.hypot(sample.f[0],sample.f[1]);let phi=Math.atan2(sample.f[2],horizontal*(1-e2));const geodetic=[];for(let j=0;j<6;j++){const N=ORB.A/Math.sqrt(1-e2*Math.sin(phi)**2);phi=Math.atan2(sample.f[2]+e2*N*Math.sin(phi),horizontal);geodetic.push({iteration:j+1,N,phi:phi/DEG});}
 const solarDays=jd-2451545,solarAnomaly=((357.529+.98560028*solarDays)%360+360)%360*DEG,solarLongitude=((280.459+.98564736*solarDays+1.915*Math.sin(solarAnomaly)+.020*Math.sin(2*solarAnomaly))%360+360)%360*DEG,obliquity=(23.439-.00000036*solarDays)*DEG;
 return {initialization,propagation,o,state,sample,jd,century,gmst,station,delta,enu,sunFixed,dot,shadowDistance,gamma:edge,horizon,beta,geodetic,horizontal,solarDays,solarAnomaly,solarLongitude,obliquity,imaging:regionalAccess(sample.f,sunFixed,sample.eclipse,config.fov,config.tilt)};
}
