import {ORB} from './orbit.js';
import {configFor,RE} from './optimization.js';
import {pakistanPoints} from './pakistan.js';

const RAD=Math.PI/180;
const vector=([lon,lat])=>[Math.cos(lat*RAD)*Math.cos(lon*RAD),Math.cos(lat*RAD)*Math.sin(lon*RAD),Math.sin(lat*RAD)];
const units=pakistanPoints.map(vector),center=vector([69.5,30.5]);
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const regionRadius=Math.max(...units.map(p=>Math.acos(Math.min(1,dot(center,p)))));
const percentile=(sorted,q)=>{const x=(sorted.length-1)*q,j=Math.floor(x);return sorted[j]+(sorted[Math.min(j+1,sorted.length-1)]-sorted[j])*(x-j)};

// This diagnostic evaluates each documented region sample independently. It does
// not alter the Week 1 objective, which asks for access to any part of Pakistan.
export function analyzePakistanTargets(r,inputs,step=30,onProgress=()=>{},fullFovDeg=null){
 const c=configFor(r,inputs,step);if(fullFovDeg!==null)c.fov=fullFovDeg;const o=ORB.init(c),span=c.span*3600,count=units.length;
 const lastHitStep=new Int32Array(count).fill(-2),lastStart=new Float64Array(count).fill(-1),firstStart=new Float64Array(count).fill(-1),maxInternal=new Float64Array(count),windowCount=new Uint16Array(count),uncensoredCount=new Uint16Array(count);
 const gamma=(c.fov/2+c.tilt)*RAD;
 let samples=0,opportunitySamples=0;
 for(let t=0,idx=0;t<=span;t+=step,idx++){
  const ms=c.epoch+t*1000,position=ORB.prop(o,t).r,sun=ORB.sun(ms),projection=dot(position,sun);
  const eclipse=projection<0&&Math.sqrt(Math.max(0,dot(position,position)-projection*projection))<ORB.A;
  samples++;
  if(!eclipse){
   const theta=ORB.gmst(ms),f=ORB.rot(position,theta),sunFixed=ORB.rot(sun,theta),radius=Math.hypot(...f),edge=Math.min(gamma,Math.asin(RE/radius));
   const reach=Math.asin(Math.min(1,radius/RE*Math.sin(edge)))-edge,u=[f[0]/radius,f[1]/radius,f[2]/radius];
   if(dot(u,center)>=Math.cos(regionRadius+reach)){
    const threshold=Math.cos(reach);let any=false;
    for(let j=0;j<count;j++){
     const point=units[j];
     if(dot(u,point)<threshold||dot(sunFixed,point)<=0)continue;
     any=true;
     if(lastHitStep[j]!==idx-1){
      windowCount[j]++;
      if(t>0){if(firstStart[j]<0)firstStart[j]=t;if(lastStart[j]>=0)maxInternal[j]=Math.max(maxInternal[j],t-lastStart[j]);lastStart[j]=t;uncensoredCount[j]++;}
     }
     lastHitStep[j]=idx;
    }
    if(any)opportunitySamples++;
   }
  }
  if(idx%2880===0)onProgress({completed:t,total:span});
 }
 const targets=new Array(count),scores=new Array(count);let observed=0,repeatObserved=0,worst=-1,worstIndex=0;
 for(let j=0;j<count;j++){
  const windows=windowCount[j],starts=uncensoredCount[j],score=starts?Math.max(firstStart[j],maxInternal[j],span-lastStart[j]):span;
  if(windows>0)observed++;if(starts>=2)repeatObserved++;
  targets[j]={lon:pakistanPoints[j][0],lat:pakistanPoints[j][1],windows,uncensoredStarts:starts,scoreS:score,maxInternalS:starts>=2?maxInternal[j]:null};
  scores[j]=score;if(score>worst){worst=score;worstIndex=j;}
 }
 const sorted=[...scores].sort((a,b)=>a-b);
 return {targets,summary:{sampleCount:count,coveragePct:100*observed/count,observed,unobserved:count-observed,repeatObserved,worstScoreS:worst,medianScoreS:percentile(sorted,.5),p95ScoreS:percentile(sorted,.95),worstPoint:targets[worstIndex],horizonS:span,cadenceS:step,propagationSamples:samples,opportunitySamples}};
}
