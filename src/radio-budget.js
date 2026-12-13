// D05-C is an illustrative link fixture, not a confirmed end-to-end radio design.
export const LINK_FIXTURE=Object.freeze({frequencyMHz:437,txDbm:27,spacecraftGainDbi:0,groundGainDbi:12,otherLossDb:3,receiverThresholdDbm:-115,rateBps:9600,efficiency:0.6,usableSeconds:300,messageBytes:128,imageBytes:1280*1024});
export const freeSpaceLossDb=(frequencyMHz,rangeKm)=>32.44+20*Math.log10(frequencyMHz)+20*Math.log10(rangeKm);
export function linkMarginDb(rangeKm,l=LINK_FIXTURE){if(l.available===false)return null;return l.txDbm+l.spacecraftGainDbi+l.groundGainDbi-l.otherLossDb-freeSpaceLossDb(l.frequencyMHz,rangeKm)-l.receiverThresholdDbm;}
