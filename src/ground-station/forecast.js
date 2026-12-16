const exposures = 3;

function commonBlock(samples,start,end,enabled){
  const counts=new Map();
  for(let i=start;i<end;i++){
    const value=samples[i];
    if(value&&(!enabled||enabled(i)))counts.set(value,(counts.get(value)??0)+1);
  }
  let reason=0,count=0;
  for(const [value,frequency] of counts)if(frequency>count){reason=value;count=frequency;}
  return reason;
}

export function forecastMission(result,time) {
  const {columns:c,mission,duration}=result;
  const products=mission.products;
  const plan=mission.plan.filter(p=>!products.some(image=>image.index===p.index&&image.imageTime<=time));
  const scheduled=products.filter(p=>p.started!==null&&p.imageTime>=time).sort((a,b)=>a.started-b.started);
  const upcoming=scheduled[0];
  const captureStart=upcoming?.started;
  const target=upcoming?mission.plan.find(p=>p.index===upcoming.index):plan[0];
  const blocks=target?c['target_'+target.index+'_block']:null;
  // Ignore the far-side horizon when comparing the constraints around a local opportunity.
  const captureLimit=target&&mission.storage-c.onboard_B[time]<mission.frameBytes&&!upcoming?9:blocks?commonBlock(blocks,time,upcoming?upcoming.imageTime:duration+1,i=>blocks[i]!==4)
    ||commonBlock(blocks,time,upcoming?upcoming.imageTime:duration+1):0;
  const tightPointing=Boolean(upcoming&&Array.from({length:exposures+1},(_,i)=>c.target_error_deg[captureStart+i]).some(angle=>angle>.7));
  let first=time;
  while(first<duration&&!c.image_eligible[first])first++;
  let end=first, bytes=0;
  const rate=result.link.rateBps*result.link.efficiency/8;
  while(end<duration&&c.image_eligible[end]){
    bytes+=Math.max(0,rate-c.priority_B[end]);
    end++;
  }
  const downlinkLimit=commonBlock(c.image_block,time,end>first?first:duration+1,i=>c.station_visible[i]>0)
    ||commonBlock(c.image_block,time,end>first?first:duration+1);
  return {
    capture:upcoming?{start:captureStart,end:upcoming.imageTime,target,bytes:mission.frameBytes,
      available:Math.max(0,mission.storage-c.onboard_B[captureStart]),limit:tightPointing?7:captureLimit}:null,
    captureLimit,target,
    downlink:end>first?{start:first,end,capacity:Math.floor(bytes),limit:downlinkLimit,
      scheduledBytes:c.sent_B[end]-c.sent_B[first],endLimit:end<duration?c.image_block[end]:0,
      lowestMargin:c.ground_down_margin_dB.subarray(first,end).reduce((min,x)=>Math.min(min,x),Infinity),
      clipped:end===duration&&c.station_visible[end]>0}:null,
    downlinkLimit
  };
}
