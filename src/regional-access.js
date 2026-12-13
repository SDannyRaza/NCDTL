import {pakistanPoints} from './pakistan.js';
const RAD=Math.PI/180, RE=6378.137;
const unit=(lon,lat)=>[Math.cos(lat*RAD)*Math.cos(lon*RAD),Math.cos(lat*RAD)*Math.sin(lon*RAD),Math.sin(lat*RAD)];
const points=pakistanPoints.map(([lon,lat])=>unit(lon,lat));
const center=unit(69.5,30.5), dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const radius=Math.max(...points.map(p=>Math.acos(Math.min(1,dot(center,p)))));
export function regionalAccess(f,sunECEF,eclipse,fullFov,tilt){
 if(eclipse)return false;
 const r=Math.hypot(...f),angle=(fullFov/2+tilt)*RAD;
 if(!(r>RE)||angle<0)return false;
 const edge=Math.min(angle,Math.asin(RE/r));
 const reach=Math.asin(Math.min(1,r/RE*Math.sin(edge)))-edge;
 const u=[f[0]/r,f[1]/r,f[2]/r];
 if(dot(u,center)<Math.cos(radius+reach))return false;
 const threshold=Math.cos(reach);
 for(const p of points)if(dot(u,p)>=threshold&&dot(sunECEF,p)>0)return true;
 return false;
}
export function eventStats(events,span){
 const starts=events.filter(e=>!e.partialStart).map(e=>e.start),gaps=starts.slice(1).map((t,i)=>t-starts[i]);
 const edgeStart=starts.length?starts[0]:span,edgeEnd=starts.length?span-starts.at(-1):span;
 return {count:events.length,maxGap:gaps.length?Math.max(...gaps):null,minGap:gaps.length?Math.min(...gaps):null,meanGap:gaps.length?gaps.reduce((a,b)=>a+b,0)/gaps.length:null,score:Math.max(edgeStart,edgeEnd,...gaps),edgeStart,edgeEnd};
}
// Return the first (smallest) accessible tilt index for a sorted sweep, or -1.
export function firstAccessibleTilt(f,sunECEF,eclipse,fullFov,tilts){
 if(eclipse)return -1;
 const r=Math.hypot(...f);if(!(r>RE))return -1;
 const horizon=Math.asin(RE/r),u=[f[0]/r,f[1]/r,f[2]/r];
 const reach=tilt=>{const edge=Math.min((fullFov/2+tilt)*RAD,horizon);return Math.asin(Math.min(1,r/RE*Math.sin(edge)))-edge;};
 const maxReach=reach(tilts.at(-1));if(dot(u,center)<Math.cos(radius+maxReach))return -1;
 const minCos=Math.cos(reach(tilts[0])),maxCos=Math.cos(maxReach);let best=-1;
 for(const p of points){const d=dot(u,p);if(d>=maxCos&&d>best&&dot(sunECEF,p)>0){best=d;if(best>=minCos)return 0;}}
 if(best<maxCos)return -1;
 return tilts.findIndex(t=>best>=Math.cos(reach(t)));
}
