import {chartIndices} from './section3-engine.js';

export const FACE_NAMES=['+X','−X','+Y','−Y'];
export const FACE_COLOURS=['#3b93cf','#78b9e8','#59c8b8','#a3dfd4'];
export const fmt=(v,d=2)=>Number.isFinite(v)?(Math.abs(v)<.5*10**(-d)?0:v).toLocaleString('en',{maximumFractionDigits:d}):'—';
export const at=(r,key,t)=>r.columns[key]?.[t];
export const bound=(t,r)=>Math.max(0,Math.min(r.duration,Math.round(t)));

// All chart domains and cursor positions use elapsed integer seconds.
export function windowAt(r,t,width){
 const span=Math.max(1,Math.min(r.duration,width));
 const a=Math.max(0,Math.min(r.duration-span,Math.round(t-span/2)));
 return [a,a+span];
}
export function bands(flags,a,b){
 const out=[];
 for(let i=a;i<b;i++)if(flags[i]){
  const first=i;while(i+1<b&&flags[i+1])i++;
  out.push([first,i+1]);
 }
 return out;
}
// Preserve actual extrema and eclipse boundaries alongside a shared uniform grid.
// The extra extrema/boundaries are bounded by bucket count and orbit events.
export function plotData(r,def,a,b){
 const c=r.columns, keys=def.series.map(s=>s[0]), isStack=def.kind==='stack';
 const ids=chartIndices(b-a,550).map(i=>a+i), chosen=new Set(ids);
 const step=Math.max(1,Math.ceil((b-a+1)/55));
 for(let first=a;first<=b;first+=step){
  const end=Math.min(b,first+step-1);
  for(const k of keys){let lo=-1,hi=-1;for(let i=first;i<=end;i++){
   const v=c[k][i];if(!Number.isFinite(v))continue;
   if(lo<0||v<c[k][lo])lo=i;if(hi<0||v>c[k][hi])hi=i;
  }if(lo>=0)chosen.add(lo);if(hi>=0)chosen.add(hi);}
 }
 const shadows=bands(c.eclipse,a,b);
 for(const [x,y] of shadows)for(const z of [x-1,x,y-1,y])if(z>=a&&z<=b)chosen.add(z);
 // Retain both sides of invalid sensor gaps and categorical transitions.
 for(const k of keys)for(let t=a+1;t<=b;t++)if(Number.isFinite(c[k][t])!==Number.isFinite(c[k][t-1])||(def.step&&c[k][t]!==c[k][t-1])){chosen.add(t-1);chosen.add(t);}
 const ix=[...chosen].sort((x,y)=>x-y);
 let lo=Infinity,hi=-Infinity;
 for(let t=a;t<=b;t++){
  if(isStack){lo=Math.min(lo,keys.reduce((n,k)=>n+Math.min(0,c[k][t]),0));hi=Math.max(hi,keys.reduce((n,k)=>n+Math.max(0,c[k][t]),0));}
  else for(const k of keys){const v=c[k][t];if(Number.isFinite(v)){lo=Math.min(lo,v);hi=Math.max(hi,v);}}
 }
 for(const v of def.limits??[]){lo=Math.min(lo,v.value);hi=Math.max(hi,v.value);}
 if(def.limitBand){lo=Math.min(lo,def.limitBand.lo);hi=Math.max(hi,def.limitBand.hi);}
 if(def.range)[lo,hi]=def.range;
 else {if(!Number.isFinite(lo)){lo=0;hi=1;}if(def.zero||isStack){lo=Math.min(0,lo);hi=Math.max(0,hi);}
  if(lo===hi)hi=lo+1;const pad=(hi-lo)*.06;lo-=lo<0?pad:0;hi+=pad;hi=Math.max(hi,lo+(def.minSpan??0));}
 const x=t=>56+484*(t-a)/(b-a||1),y=v=>138-118*(v-lo)/(hi-lo||1);
 const line=(points)=>{let open=false;return points.map(p=>{if(!p){open=false;return '';}const op=open?'L':'M';open=true;return `${op}${p[0].toFixed(2)} ${p[1].toFixed(2)}`;}).join('');};
 const paths=keys.map((key,j)=>{
  if(isStack){
   // Separate positive and negative stacks; do not cancel heating against cooling.
   const area=sign=>{const lower=t=>keys.slice(0,j).reduce((s,k)=>s+(sign>0?Math.max(0,c[k][t]):Math.min(0,c[k][t])),0);
    const val=t=>sign>0?Math.max(0,c[key][t]):Math.min(0,c[key][t]);
    if(!ix.some(t=>val(t)!==0))return '';
    const top=ix.map(t=>[x(t),y(lower(t)+val(t))]);
    const base=ix.slice().reverse().map(t=>[x(t),y(lower(t))]);
    return line(top)+'L'+base.map(p=>p.map(v=>v.toFixed(2)).join(' ')).join('L')+'Z';};
   return area(1)+area(-1)||'M56 138Z';}
  if(def.kind==='bar')return ix.map(t=>{const v=c[key][t];if(!Number.isFinite(v))return '';
   const w=Math.max(.5,484/ix.length*.75),xx=x(t)-w/2,yy=Math.min(y(v),y(0)),h=Math.abs(y(v)-y(0));
   return `M${xx} ${yy}h${w}v${h}h-${w}Z`;}).join('');
  if(def.step){const pts=[];let prev=null;for(const t of ix){const v=c[key][t];if(!Number.isFinite(v)){pts.push(null);prev=null;continue;}if(prev!==null)pts.push([x(t),y(prev)]);pts.push([x(t),y(v)]);prev=v;}return line(pts);}
  return line(ix.map(t=>Number.isFinite(c[key][t])?[x(t),y(c[key][t])]:null));
 });
 return {a,b,lo,hi,ix,paths,shadows,x,y,overlays:def.overlay?bands(c[def.overlay],a,b):[],violations:def.violationFlag?bands(c[def.violationFlag],a,b):[]};
}
export function ledger(r,t){
 const v=k=>at(r,k,t),solar=v('solar_Wh'),served=v('served_Wh'),loss=v('loss_Wh'),curt=v('curtailed_Wh');
 const injected=v('injected_Wh'),delta=v('battery_Wh')-r.capacity*.8-injected;
 const residual=solar-served-delta-loss-curt;
 return {solar,served,loss,curt,delta,injected,residual,unserved:v('unmet_Wh'),
  pct:100*Math.abs(residual)/Math.max(solar,served,Math.abs(delta),1e-12)};
}
export function eclipseInsight(r,t){
 const flags=r.columns.eclipse;let end=t;
 while(end>0&&!flags[end-1])end--;
 if(!end)return null;
 let start=end;while(start>0&&flags[start-1])start--;
 return {start,end,drop:at(r,'soc_pct',start)-at(r,'soc_pct',end),
  injected:at(r,'injected_Wh',end)-at(r,'injected_Wh',start)};
}
export const referenceBalance=()=>3*.9*58.862/60-1.83*94.616/60;
