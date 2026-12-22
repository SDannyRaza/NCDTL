import {pakistanPoints} from './pakistan.js';
const RAD=Math.PI/180, RE=6378.137;
const N=pakistanPoints.length;
const px=new Float64Array(N),py=new Float64Array(N),pz=new Float64Array(N);
for(let i=0;i<N;i++){
 const lon=pakistanPoints[i][0]*RAD,lat=pakistanPoints[i][1]*RAD,cl=Math.cos(lat);
 px[i]=cl*Math.cos(lon);py[i]=cl*Math.sin(lon);pz[i]=Math.sin(lat);
}
const cLon=69.5*RAD,cLat=30.5*RAD,cx=Math.cos(cLat)*Math.cos(cLon),cy=Math.cos(cLat)*Math.sin(cLon),cz=Math.sin(cLat);
let radius=0;
for(let i=0;i<N;i++){
 const d=cx*px[i]+cy*py[i]+cz*pz[i];
 radius=Math.max(radius,Math.acos(d>1?1:d));
}
export function regionalAccess(f,sunECEF,eclipse,fullFov,tilt){
 if(eclipse)return false;
 const fx=f[0],fy=f[1],fz=f[2],r=Math.hypot(fx,fy,fz),angle=(fullFov/2+tilt)*RAD;
 if(!(r>RE)||angle<0)return false;
 const edge=Math.min(angle,Math.asin(RE/r));
 const reach=Math.asin(Math.min(1,r/RE*Math.sin(edge)))-edge;
 const invR=1/r,ux=fx*invR,uy=fy*invR,uz=fz*invR;
 if(ux*cx+uy*cy+uz*cz<Math.cos(radius+reach))return false;
 const threshold=Math.cos(reach),sx=sunECEF[0],sy=sunECEF[1],sz=sunECEF[2];
 for(let i=0;i<N;i++){
  const x=px[i],y=py[i],z=pz[i];
  if(ux*x+uy*y+uz*z>=threshold&&sx*x+sy*y+sz*z>0)return true;
 }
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
 const fx=f[0],fy=f[1],fz=f[2],r=Math.hypot(fx,fy,fz);if(!(r>RE))return -1;
 const horizon=Math.asin(RE/r),invR=1/r,ux=fx*invR,uy=fy*invR,uz=fz*invR;
 const reach=tilt=>{const edge=Math.min((fullFov/2+tilt)*RAD,horizon);return Math.asin(Math.min(1,r/RE*Math.sin(edge)))-edge;};
 const maxReach=reach(tilts.at(-1));if(ux*cx+uy*cy+uz*cz<Math.cos(radius+maxReach))return -1;
 const minCos=Math.cos(reach(tilts[0])),maxCos=Math.cos(maxReach),sx=sunECEF[0],sy=sunECEF[1],sz=sunECEF[2];
 let best=-1;
 for(let i=0;i<N;i++){
  const x=px[i],y=py[i],z=pz[i],d=ux*x+uy*y+uz*z;
  if(d>=maxCos&&d>best&&sx*x+sy*y+sz*z>0){best=d;if(best>=minCos)return 0;}
 }
 if(best<maxCos)return -1;
 return tilts.findIndex(t=>best>=Math.cos(reach(t)));
}
