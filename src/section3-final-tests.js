import {simulateSection3} from './section3-engine.js';
import {radioConfig,radioSample,storyStop,STORY_STEPS} from './section3-extensions.js';
import {freeSpaceLossDb} from './radio-budget.js';
export function finalChecks(input={}){
 const rows=[];function check(id,configuration,actual,expected,tolerance,unit=''){const error=Math.abs(actual-expected);rows.push({id,configuration,label:configuration,actual,expected,tolerance,unit,error,errorPct:expected?100*error/Math.abs(expected):null,pass:error<=tolerance});}
 const yes=(id,label,value)=>check(id,label,Number(Boolean(value)),1,0);
 const l=radioConfig();const ref=radioSample({range:1000,contact:true},{range:1001},l);
 check('EXT-RF-01','Assumed 437 MHz / 1000 km free-space loss',ref.fspl,32.44+20*Math.log10(437)+60,1e-9,'dB');
 check('EXT-RF-02','Positive range-rate Doppler sign and magnitude',ref.doppler,-437e6/299792.458,1e-9,'Hz');
 check('EXT-RF-03','Reference link margin',ref.margin,27+0+12-3-freeSpaceLossDb(437,1000)+115,1e-9,'dB');
 const nominal=simulateSection3({orbit:input.orbit,seed:input.seed??42,scenario:1});const c=nominal.columns;
 yes('EXT-RF-04','RF on only during visible, NOMINAL, powered samples',c.rf_tx_on.every((x,i)=>!x||c.station_visible[i]&&!c.safe[i]&&c.rf_enabled[i]));
 yes('EXT-RF-05','Capacity requires active allocation and nonnegative margin',c.downlink_Bps.every((x,i)=>x===0||c.rf_tx_on[i]&&c.link_margin_dB[i]>=0));
 check('EXT-RF-06','Pass capacity sum matches total',nominal.passes.reduce((n,p)=>n+p.bytes,0),c.downlink_bytes.at(-1),1e-6,'bytes');
 check('EXT-RF-07','Pass RF-on duration equals interval integral',nominal.passes.reduce((n,p)=>n+p.seconds,0),c.rf_tx_on.slice(0,-1).reduce((a,b)=>a+b,0),0,'s');
 yes('EXT-RF-08','Outside access margin undefined',c.link_margin_dB.every((v,i)=>c.station_visible[i]||Number.isNaN(v)));
 const off=simulateSection3({orbit:input.orbit,seed:input.seed??42,scenario:1,radio:{enabled:false}});
 check('EXT-RF-09','Disabled preview: zero additional RF energy',off.columns.radio_extra_W.reduce((a,b)=>a+b,0),0,0,'W·s');
 check('EXT-RF-10','Disabled preview: zero downlink capacity',off.columns.downlink_bytes.at(-1),0,0,'bytes');
 const maxResidual=c.residual_Wh.reduce((m,x)=>Math.max(m,Math.abs(x)),0);
 check('EXT-EPS-01','RF-inclusive energy ledger residual',maxResidual,0,1e-8,'Wh');
 const f=simulateSection3({orbit:input.orbit,seed:input.seed??42,scenario:3,limitSeconds:60});const fc=f.columns;
 check('EXT-OBC-01','Synthetic command count matches ACK/NACK log',fc.obc_commands.at(-1),f.events.filter(e=>['ACK','NACK'].includes(e.status)).length,0,'commands');
 check('EXT-OBC-02','ACK + NACK = processed commands',fc.obc_acks.at(-1)+fc.obc_nacks.at(-1),fc.obc_commands.at(-1),0,'commands');
 check('EXT-OBC-03','Synthetic packet count equals powered intervals',fc.obc_packets.at(-1),fc.obc_online.slice(0,-1).reduce((a,b)=>a+b,0),0,'packets');
 yes('EXT-OBC-04','OBC rail and electrical draw track availability',fc.obc_online.every((x,i)=>x?fc.obc_rail_V[i]===3.3&&fc.obc_W[i]===.4:fc.obc_rail_V[i]===0&&fc.obc_W[i]===0));
 yes('EXT-STORY-01','Story derives actual SAFE and recovery stops',storyStop(f,'safe').time===10&&storyStop(f,'recovery').time===50);
 yes('EXT-STORY-02','Five walkthrough stages; missing contact is explicit',STORY_STEPS.length===5&&storyStop(nominal,'pass').available===c.station_visible.some(Boolean));
 return rows;
}
