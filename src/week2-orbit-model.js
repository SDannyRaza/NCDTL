import {ORB} from './orbit.js';
import {configFor,validateRegional} from './optimization.js';

import {LINK_FIXTURE,linkMarginDb} from './radio-budget.js';
export {LINK_FIXTURE,linkMarginDb,freeSpaceLossDb} from './radio-budget.js';
export const referenceOrbit=(candidate)=>({h:500,i:97.4,raan:candidate.raan,ma:candidate.ma??0,tilt:candidate.tilt??35.48});
const median=(values)=>{if(!values.length)return null;const a=[...values].sort((x,y)=>x-y),m=Math.floor(a.length/2);return a.length%2?a[m]:(a[m-1]+a[m])/2};

// One representative frame is generated at the start of each Pakistan opportunity.
// Messages are allocated first; remaining qualified RF capacity serves a FIFO image queue.
export function assessOrbit(r,inputs,link=LINK_FIXTURE,validation=null,step=30){
 const v=validation??validateRegional(r,inputs,step),c=configFor(r,inputs,step),orbit=ORB.init(c);
 const imageOpportunities=link.imageBytes>0?v.images:[];
 const passRows=v.passes.map((pass,index)=>{
  let qualifiedSeconds=0,closestKm=Infinity;
  for(let t=pass.start;t<pass.end;t+=step){
   const sample=ORB.sample(orbit,Math.min(pass.end,t+step/2));
   if(link.available!==false&&link.operationalAvailable!==false&&sample.el>=c.mask&&linkMarginDb(sample.range,link)>=0){qualifiedSeconds+=Math.min(step,pass.end-t);closestKm=Math.min(closestKm,sample.range);}
  }
  const usableSeconds=Math.min(link.usableSeconds,qualifiedSeconds);
  const capacityBytes=Math.floor(link.rateBps*link.efficiency*usableSeconds/8);
  return {index:index+1,start:pass.start,end:pass.end,durationSeconds:pass.end-pass.start,closestKm:Number.isFinite(closestKm)?closestKm:pass.minRange,qualifiedSeconds,usableSeconds,capacityBytes,closestMarginDb:linkMarginDb(pass.minRange,link)};
 });
 const timeline=[...imageOpportunities.map(e=>({time:e.start,kind:'image'})),...passRows.map(e=>({time:e.start,kind:'pass',pass:e}))].sort((a,b)=>a.time-b.time||((a.kind==='image')? -1:1));
 let imageQueueBytes=0,imageBytesSent=0,messageCount=0,messageFailures=0;
 for(const event of timeline){
  if(event.kind==='image'){imageQueueBytes+=link.imageBytes;continue;}
  let available=event.pass.capacityBytes;
  if(available>=link.messageBytes){available-=link.messageBytes;messageCount++;}else{messageFailures++;available=0;}
  const sent=Math.min(available,imageQueueBytes);imageQueueBytes-=sent;imageBytesSent+=sent;
 }
 const durations=passRows.map(x=>x.durationSeconds);
 return {validation:v,passes:passRows,imageOpportunities:imageOpportunities.length,medianPassSeconds:median(durations),totalContactSeconds:durations.reduce((a,b)=>a+b,0),qualifiedContactSeconds:passRows.reduce((a,b)=>a+b.usableSeconds,0),totalCapacityBytes:passRows.reduce((a,b)=>a+b.capacityBytes,0),imageBytesGenerated:imageOpportunities.length*link.imageBytes,imageBytesSent,completeImagesDelivered:link.imageBytes>0?Math.floor(imageBytesSent/link.imageBytes):0,imageBacklogBytes:imageQueueBytes,messagesDelivered:messageCount,messagesFailed:messageFailures};
}

export function compareOrbits(candidate,inputs,link=LINK_FIXTURE,candidateValidation=null,step=30){
 const baseline=referenceOrbit(candidate);
 const reference=assessOrbit(baseline,inputs,link,null,step);
 const optimized=assessOrbit(candidate,inputs,link,candidateValidation,step);
 const a=reference.validation.imaging.score,b=optimized.validation.imaging.score;
 return {baseline,candidate,reference,optimized,gapImprovementPct:a>0?100*(a-b)/a:null};
}
