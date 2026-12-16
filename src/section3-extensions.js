// Week 04 preview only. No claim of actual link closure or OBC flight firmware.
import {freeSpaceLossDb,linkMarginDb,LINK_FIXTURE} from './radio-budget.js';
export const RF_FIELDS=[
 ['frequencyMHz','Frequency','MHz',1,100000,1],['txDbm','RF output','dBm',-30,60,1],
 ['spacecraftGainDbi','Spacecraft gain','dBi',-50,50,.5],['groundGainDbi','Ground gain','dBi',-50,70,.5],
 ['otherLossDb','Other loss','dB',0,100,.5],['receiverThresholdDbm','Receiver threshold','dBm',-200,-20,1],
 ['rateBps','Gross bitrate','bit/s',1,100000000,1],['efficiency','Net efficiency','fraction',0,1,.01]
];
export function radioConfig(h={},input={}){
 const l={...LINK_FIXTURE,frequencyMHz:h.frequencyMHz??LINK_FIXTURE.frequencyMHz,txDbm:h.txPowerDbm??LINK_FIXTURE.txDbm,
 spacecraftGainDbi:h.spacecraftGainDbi??LINK_FIXTURE.spacecraftGainDbi,groundGainDbi:h.groundGainDbi??LINK_FIXTURE.groundGainDbi,
 otherLossDb:h.otherLossDb??LINK_FIXTURE.otherLossDb,receiverThresholdDbm:h.receiverThresholdDbm??LINK_FIXTURE.receiverThresholdDbm,
 rateBps:h.bitrateBps??LINK_FIXTURE.rateBps,efficiency:h.netEfficiency??LINK_FIXTURE.efficiency,enabled:true,...input};
 for(const [k,name,,lo,hi] of RF_FIELDS){if(!Number.isFinite(l[k])||l[k]<lo||l[k]>hi)throw Error(`RF assumption ${name} must be ${lo}–${hi}.`);}
 l.enabled=Boolean(l.enabled);return l;
}
export function radioSample(env,next,l){
 const rate=(next.range-env.range); // km/s; forward difference, same Section 1 samples
 const doppler=-l.frequencyMHz*1e6*rate/299792.458;
 const fspl=freeSpaceLossDb(l.frequencyMHz,env.range);
 const margin=env.contact?linkMarginDb(env.range,l):NaN;
 return {rate,doppler,fspl,margin};
}
export function passSummaries(result){
 const c=result.columns,n=result.duration,out=[];
 // Interval convention: sample i drives [i,i+1); final sample has no duration.
 for(let i=0;i<n;){if(!c.station_visible[i]){i++;continue;}
  const a=i;let seconds=0,bytes=0,rfWh=0,extraWh=0,peak=-90,minRange=Infinity,peakMargin=-Infinity;
  while(i<n&&c.station_visible[i]){seconds+=c.rf_tx_on[i];bytes+=c.downlink_Bps[i];rfWh+=c.radio_W[i]/3600;extraWh+=c.radio_extra_W[i]/3600;
   peak=Math.max(peak,c.elevation_deg[i]);minRange=Math.min(minRange,c.range_km[i]);if(Number.isFinite(c.link_margin_dB[i]))peakMargin=Math.max(peakMargin,c.link_margin_dB[i]);i++;}
  out.push({start:a,end:i,partialStart:a===0,partialEnd:i===n&&!!c.station_visible[n],seconds,bytes,rfWh,extraWh,peak,minRange,peakMargin,
   socStart:c.soc_pct[a],socEnd:c.soc_pct[i],socChange:c.soc_pct[i]-c.soc_pct[a],injected:c.injected_Wh[i]-c.injected_Wh[a]});
 }return out;
}
// Story stops are located from actual telemetry/events, never assumed times.
export const STORY_STEPS=[{scenario:1,key:'sun',title:'Sunlight',tab:'Solar/EPS',chart:'solar'},
 {scenario:1,key:'eclipse',title:'Earth shadow',tab:'Battery',chart:'soc'},
 {scenario:3,key:'safe',title:'SAFE mode',tab:'OBSW',chart:'soc'},
 {scenario:3,key:'recovery',title:'Recovery',tab:'OBSW',chart:'soc'},
 {scenario:1,key:'pass',title:'IST ground-station pass',tab:'Antenna',chart:'pass'}];
export function storyStop(result,key){
 const c=result.columns;let t=-1;let caption='';
 if(key==='sun'){t=c.eclipse.findIndex((x,i)=>!x&&c.array_W[i]>0);caption='Sun-facing panels generate electricity; the EPS converts it to bus power.';}
 if(key==='eclipse'){t=c.eclipse.findIndex(Boolean);if(t>=0){let end=t;while(end<result.duration&&c.eclipse[end+1])end++;t=Math.floor((t+end)/2);}caption='In Earth shadow all four panels generate zero; stored battery energy supplies the loads.';}
 if(key==='safe'){t=c.safe.findIndex(Boolean);caption='An externally injected low SOC triggers SAFE mode and inhibits nonessential loads.';}
 if(key==='recovery'){t=result.events.find(e=>e.status==='ACK'&&e.reason==='Recovery authorized')?.t??-1;caption='The bench recovery is authorized only after SOC ≥30%, healthy conditions and an explicit command.';}
 if(key==='pass'){t=c.station_visible.findIndex(Boolean);if(t>=0){let peak=t;for(let i=t;i<=result.duration&&c.station_visible[i];i++)if(c.elevation_deg[i]>c.elevation_deg[peak])peak=i;t=peak;}caption='The Section 1 access window enables the assumption-based radio preview, subject to electrical allocation and link margin.';}
 return {time:t<0?0:t,available:t>=0,caption:t<0?'This event is not present in the selected orbit/scenario. No event is fabricated.':caption};
}
