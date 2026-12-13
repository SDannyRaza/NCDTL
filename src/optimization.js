// Circular mean-element, first-order J2 design model; distances km, times seconds.
export const RE=6378.137, MU=398600.4418, J2=1.08262668e-3, TAU=2*Math.PI;
export const SUN=TAU/(365.2422*86400), EARTH=TAU/86400+SUN;
const rad=Math.PI/180;
export const gcd=(a,b)=>b?gcd(b,a%b):a;
export function orbitAt(h){
  const a=RE+h,n=Math.sqrt(MU/a**3),c=-SUN/(1.5*J2*n*(RE/a)**2);
  if(Math.abs(c)>1)throw Error('No Sun-synchronous solution at this altitude.');
  const i=Math.acos(c),f=J2*n*(RE/a)**2;
  const node=-1.5*f*c, perigee=.75*f*(5*c*c-1), mean=n+.75*f*(3*c*c-1);
  return {a,h,i:i/rad,node,q:(mean+perigee)/(EARTH-node),period:TAU/(mean+perigee)};
}
import {halfFov,gsdAt} from "./payload.js";
export const HALF_FOV=halfFov;
export function subcycles(R,D,count){
  const K=R%D,days=[];
  for(let d=0;d<D;d++){const k=(d*K)%D;if(Math.min(k,D-k)<=count)days.push(d);}
  const gaps=days.map((d,j)=>(j+1<days.length?days[j+1]:D+days[0])-d);
  return {days,gaps,max:Math.max(...gaps),min:Math.min(...gaps)};
}
export function optimize(p,design=orbitAt){
  for(const k of ['low','high','days','tilt','lap','gsd','ltan','phase'])if(!Number.isFinite(+p[k]))throw Error('All settings must be finite numbers.');
  if(p.low<200||p.high>1500||p.high<=p.low||p.days<1||p.days>60||!Number.isInteger(p.days)||p.tilt<0||p.tilt>45||p.lap<0||p.lap>=100||p.gsd<=0||p.ltan<0||p.ltan>=24||p.phase<0||p.phase>=360||!Number.isFinite(Date.parse(p.epoch+'Z')))throw Error('Check altitude (200–1500 km), days (1–60), tilt (0–45°), overlap (0–99%), epoch, LTAN and phase.');
  const rows=[],qlo=design(p.high).q,qhi=design(p.low).q;
  for(let D=1;D<=p.days;D++)for(let R=Math.ceil(qlo*D);R<=Math.floor(qhi*D);R++){
    if(gcd(R,D)!==1)continue;
    let lo=p.low,hi=p.high;for(let j=0;j<55;j++){const m=(lo+hi)/2;if(design(m).q>R/D)lo=m;else hi=m;}
    const o=design((lo+hi)/2),gsd=gsdAt(o.h),angle=HALF_FOV+p.tilt*rad;
    if(gsd>p.gsd||angle>=Math.asin(RE/o.a))continue;
    const width=2*RE*(Math.asin(o.a/RE*Math.sin(angle))-angle);
    const apparent=Math.atan2(Math.sin(o.i*rad),Math.cos(o.i*rad)-1/o.q);
    const effective=width*(1-p.lap/100)/Math.sin(apparent),spacing=TAU*RE/R;
    const cycle=subcycles(R,D,Math.floor(effective/(2*spacing)));
    if(p.coverage&&effective<spacing)continue;
    // Mean solar longitude defines mean local time, not apparent solar time.
    const jd=Date.parse(p.epoch+'Z')/86400000+2440587.5;
    const raan=((280.460+0.9856474*(jd-2451545)+15*(p.ltan-12))%360+360)%360;
    rows.push({...o,R,D,gsd,width,effective,spacing,...cycle,raan,e:0,arg:0,ma:p.phase});
  }
  for(const r of rows)r.pareto=!rows.some(s=>s.max<=r.max&&s.D<=r.D&&(s.max<r.max||s.D<r.D));
  return rows.sort((a,b)=>a.max-b.max||a.D-b.D||a.gsd-b.gsd);
}

// Regional extension to Luo et al. (2017). Fixed epoch/LTAN/phase, finite horizon.
import {ORB} from './orbit.js';
import {regionalAccess,eventStats,firstAccessibleTilt} from './regional-access.js';
// Match the secular rates of the actual near-Earth SGP4 propagator.
// h and a are nominal Kozai-equivalent input values, not instantaneous height.
export function sgp4DesignAt(h){
 const seed=orbitAt(h); let lo=90,hi=115;
 const rates=inc=>ORB.init({alt:h,e:0,inc});
 if(rates(hi).nodedot/60<SUN)throw Error('No SGP4 sun-synchronous root in the inclination bracket.');
 for(let j=0;j<45;j++){const m=(lo+hi)/2;if(rates(m).nodedot/60<SUN)lo=m;else hi=m;}
 const i=(lo+hi)/2,o=rates(i),node=o.nodedot/60,nd=(o.mdot+o.argpdot)/60;
 return {a:RE+h,h,i,node,q:nd/(EARTH-node),period:TAU/nd,recoveredMeanA:o.ao*ORB.R,keplerianPeriod:TAU*Math.sqrt((RE+h)**3/MU),firstOrderI:seed.i};
}
export function secularResidual(r){
 const o=ORB.init({alt:r.h,e:0,inc:r.i}),nd=(o.mdot+o.argpdot)/60,node=o.nodedot/60,q=nd/(EARTH-node);
 const repeatTime=r.R*TAU/nd;
 return {q,period:TAU/nd,nodeDegPerDay:node*86400/rad,solarDriftDeg:(node-SUN)*repeatTime/rad,closureDeg:(EARTH-node)*repeatTime/rad-360*r.D};
}
export const STATION={lat:33.51981,lon:73.17582,height:500,mask:10};
export const regionalDefaults={low:400,high:800,days:30,tilt:35.48,lap:10,gsd:450,ltan:10.5,phase:0,epoch:'2026-11-23T00:00:00',horizon:30,coverage:false};
export function configFor(r,p,step=30){return {alt:r.h,e:0,inc:r.i,raan:r.raan,arg:0,ma:r.ma,epoch:Date.parse(p.epoch+'Z'),span:p.horizon*24,step,...STATION,fov:2*HALF_FOV/rad,tilt:r.tilt??p.tilt};}
function clockGrid(c,step){const arr=[];for(let t=0;t<=c.span*3600;t+=step){const ms=c.epoch+t*1000,theta=ORB.gmst(ms),s=ORB.sun(ms);arr.push({t,theta,s,sf:ORB.rot(s,theta)});}return arr;}
function imagingSweep(r,p,grid,tilts){
 const c=configFor(r,p),o=ORB.init(c),events=tilts.map(()=>[]),starts=tilts.map(()=>null);
 for(const x of grid){const {r:pos}=ORB.prop(o,x.t),proj=pos[0]*x.s[0]+pos[1]*x.s[1]+pos[2]*x.s[2],eclipse=proj<0&&Math.sqrt(Math.max(0,pos[0]**2+pos[1]**2+pos[2]**2-proj**2))<ORB.A;
 const first=firstAccessibleTilt(ORB.rot(pos,x.theta),x.sf,eclipse,c.fov,tilts);
 for(let i=0;i<tilts.length;i++){const hit=first>=0&&i>=first;if(hit&&starts[i]===null)starts[i]=x.t;if(!hit&&starts[i]!==null){events[i].push({start:starts[i],end:x.t,partialStart:starts[i]===0,partialEnd:false});starts[i]=null;}}
 }
 for(let i=0;i<tilts.length;i++)if(starts[i]!==null)events[i].push({start:starts[i],end:grid.at(-1).t,partialStart:starts[i]===0,partialEnd:true});
 return events.map(e=>eventStats(e,c.span*3600));
}
function paperMetrics(r,p,tilt){const angle=HALF_FOV+tilt*rad,width=2*RE*(Math.asin(r.a/RE*Math.sin(angle))-angle),apparent=Math.atan2(Math.sin(r.i*rad),Math.cos(r.i*rad)-1/r.q),effective=width*(1-p.lap/100)/Math.sin(apparent),spacing=TAU*RE/r.R;return {width,effective,spacing,...subcycles(r.R,r.D,Math.floor(effective/(2*spacing)))};}
export function validateRegional(r,p,step=30){const c=configFor(r,p,step),o=ORB.init(c),samples=[];for(let t=0;t<=c.span*3600;t+=step){const x=ORB.sample(o,t);x.imaging=regionalAccess(x.f,ORB.rot(x.s,ORB.gmst(x.ms)),x.eclipse,c.fov,c.tilt);samples.push(x);}const images=ORB.intervals(samples,'imaging').map(({start,end,partialStart,partialEnd})=>({start,end,partialStart,partialEnd}));const passes=ORB.intervals(samples,'contact');return {images,passes,imaging:eventStats(images,c.span*3600),communication:eventStats(passes,c.span*3600),samples:samples.length};}
export function optimizeRegional(p,onProgress=()=>{}){
 if(![14,30].includes(+p.horizon))throw Error('Choose a 14- or 30-day analysis horizon.');
 onProgress({step:3,stage:'Solving repeat orbits',completed:0,total:0});
 const candidates=optimize({...p,coverage:false},sgp4DesignAt);
 const tilts=[...new Set([0,7.98,15.60,22.60,26,28.81,34.20,35.48,+p.tilt].filter(t=>t<=p.tilt))].sort((a,b)=>a-b);
 if(!candidates.length)return {rows:[],screened:0,refined:0,inputs:{...p},tilts};
 const rank=(a,b)=>a.regional.score-b.regional.score||a.tilt-b.tilt||a.D-b.D||a.gsd-b.gsd;
 // Full 30-second enumeration for the reference search; larger custom searches use a bounded shortlist.
 const full=candidates.length<=400,screenStep=full?30:120,grid=clockGrid(configFor(candidates[0],p),screenStep),coarse=[];
 for(let i=0;i<candidates.length;i++){const r=candidates[i],scores=imagingSweep(r,p,grid,tilts);scores.forEach((regional,j)=>{if(regional.maxGap!==null)coarse.push({...r,tilt:tilts[j],regional});});if(i%5===0||i===candidates.length-1)onProgress({step:4,stage:full?'Evaluating at 30 s':'Screening at 120 s',completed:i+1,total:candidates.length});}
 onProgress({step:5,stage:'Ranking regional revisit',completed:0,total:0});
 coarse.sort(rank);if(!coarse.length)return {rows:[],screened:candidates.length,refined:0,inputs:{...p},tilts,full};
 const shortlist=new Map();for(const r of [...coarse.slice(0,24),...tilts.map(t=>coarse.find(r=>r.tilt===t)).filter(Boolean)])shortlist.set(`${r.R}/${r.D}/${r.tilt}`,r);
 const short=[...shortlist.values()],fineGrid=full?null:clockGrid(configFor(short[0],p),30);
 const rows=short.map((r,i)=>{const regional=full?r.regional:imagingSweep(r,p,fineGrid,[r.tilt])[0];if(!full)onProgress({step:5,stage:'Refining at 30 s',completed:i+1,total:short.length});return {...r,...paperMetrics(r,p,r.tilt),regional,coarseScore:r.regional.score};}).filter(r=>r.regional.maxGap!==null).sort(rank);
 if(!rows.length)return {rows,screened:candidates.length,refined:full?candidates.length*tilts.length:short.length,inputs:{...p},tilts,full};
 onProgress({step:6,stage:'Checking imaging and IST windows',completed:0,total:0});
 const best=rows[0],validation=validateRegional(best,p,30);
 return {rows,screened:candidates.length,combinations:candidates.length*tilts.length,eligible:coarse.length,refined:full?candidates.length*tilts.length:short.length,inputs:{...p},tilts,full,validation,allScores:coarse.map((r,i)=>({rank:i+1,altitudeKm:r.h,inclinationDeg:r.i,R:r.R,D:r.D,tiltDeg:r.tilt,gsdM:r.gsd,scoreS:r.regional.score,maxGapS:r.regional.maxGap,windows:r.regional.count,cadenceS:screenStep}))};
}
// Additional bounded 10-second phase study, separate from the fixed-phase full grid.
export function refinePhaseStudy(reference,onProgress=()=>{}){
 const p=reference.inputs, all=optimize({...p,coverage:false},sgp4DesignAt), map=new Map(all.map(r=>[`${r.R}/${r.D}`,r]));
 const keys=[...new Set(reference.allScores.map(r=>`${r.R}/${r.D}`))].slice(0,12);
 const phases=[0,90,180,270],tilts=reference.tilts,grid=clockGrid(configFor(all[0],p),10),scores=[];
 for(const key of keys) for(const ma of phases){const r={...map.get(key),ma};const sweep=imagingSweep(r,p,grid,tilts);sweep.forEach((regional,i)=>{if(regional.maxGap!==null)scores.push({...r,tilt:tilts[i],regional});});onProgress({completed:scores.length,total:keys.length*phases.length*tilts.length});}
 scores.sort((a,b)=>a.regional.score-b.regional.score||a.tilt-b.tilt||a.D-b.D||a.gsd-b.gsd||a.ma-b.ma);
 const rows=scores.slice(0,24).map(r=>({...r,...paperMetrics(r,p,r.tilt)}));
 return {inputs:p,keys,phases,tilts,screened:keys.length,combinations:keys.length*phases.length*tilts.length,cadenceS:10,rows,allScores:scores.map((r,i)=>({rank:i+1,h:r.h,i:r.i,R:r.R,D:r.D,ma:r.ma,tilt:r.tilt,score:r.regional.score,maxGap:r.regional.maxGap,count:r.regional.count})),validation:validateRegional(rows[0],p,10)};
}
