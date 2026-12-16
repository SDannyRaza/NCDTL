import React,{memo,useMemo,useId} from 'react';
import {assemblyInstances} from './Week2Assembly.jsx';
import {turn} from './bus-physics.js';
import {at,fmt,plotData,FACE_COLOURS,FACE_NAMES} from './section3-view.js';
import {attitudeVectors} from './section3-thermal-attitude.js';

export const faces=FACE_NAMES.map((n,i)=>[`face${i+1}_W`,n,FACE_COLOURS[i]]);
export const charts={
 solar:{title:'Solar generation by face',unit:'W',kind:'stack',series:faces,zero:true,equation:'Pᵢ = Nᵢ Pcell max(0, nᵢ·sᴮ) L kᵢ'},
 power:{title:'Electrical power distribution',unit:'W',zero:true,series:[['array_W','Array','#3b93cf'],['bus_W','EPS output','#59c8b8'],['demand_W','Demand','#e9a65b'],['served_W','Served','#b18be4']],equation:'Pgen = ηEPS Parray'},
 soc:{title:'Battery state of charge',unit:'%',range:[0,100],series:[['soc_pct','SOC','#59c8b8']],limits:[{value:20,label:'SAFE 20%'},{value:30,label:'Recovery 30%'}],equation:'SOC = 100 E / C'},
 thermal:{title:'Node temperatures',unit:'°C',series:[['structure_C','Structure','#e9a65b'],['battery_C','Battery','#59c8b8']],equation:'Cᵢ dTᵢ/dt = Qᵢ,net'},
 pointing:{title:'Nadir pointing error',unit:'°',zero:true,minSpan:1,series:[['pointing_deg','Nadir error','#e6ca76']],equation:'θ = acos(clamp(b̂·d̂, −1, 1))'},
 rate:{title:'Stored energy rate',unit:'W',kind:'bar',zero:true,series:[['battery_rate_W','+ Charge / − Discharge','#59c8b8']],equation:'3600 ΔE / Δt'},
 loss:{title:'Power accounting',unit:'W',zero:true,series:[['loss_W','Conversion losses','#e9a65b'],['curtailed_W','Curtailed','#3b93cf'],['unmet_W','Unserved','#db879f']],equation:'Pcurt and Punserved are non-negative'}
};

// Static SVG paths and eclipse bands do not depend on playback or hover.
const display=(v,def)=>def.scientific&&Number.isFinite(v)?v.toExponential(2):fmt(v,def.decimals??3);
const axisLabel=(v,def)=>Number.isFinite(v)&&(def.scientific||(v!==0&&Math.abs(v)<.01)||Math.abs(v)>=1e5)?v.toExponential(1):fmt(v,3);
const PlotLayer=memo(function PlotLayer({def,plot,clipId}){
 return <>
  <defs><clipPath id={clipId}><rect x="56" y="20" width="484" height="118"/></clipPath></defs>
  <g clipPath={`url(#${clipId})`}>
   {def.limitBand&&<rect x="56" y={plot.y(def.limitBand.hi)} width="484" height={plot.y(def.limitBand.lo)-plot.y(def.limitBand.hi)} fill="#59c8b8" opacity=".09"/>}
   {plot.shadows.map(([a,b])=><rect key={a} x={plot.x(a)} y="20" width={plot.x(b)-plot.x(a)} height="118" fill="#34455e" opacity=".55"/>)}
   {plot.overlays.map(([a,b])=><rect key={a} x={plot.x(a)} y="20" width={plot.x(b)-plot.x(a)} height="118" fill="#e9a65b" opacity=".14"/>)}
   {plot.violations.map(([a,b])=><rect key={a} x={plot.x(a)} y="20" width={plot.x(b)-plot.x(a)} height="5" fill="#db879f" opacity=".95"/>)}
   {[0,.25,.5,.75,1].map(f=><line key={f} x1="56" x2="540" y1={138-118*f} y2={138-118*f} stroke="#345160" strokeDasharray="2 5"/>)}
   {plot.lo<0&&plot.hi>0&&<line x1="56" x2="540" y1={plot.y(0)} y2={plot.y(0)} stroke="#7899ac"/>}
   {plot.paths.map((d,i)=><path key={i} d={d} fill={def.kind?def.series[i][2]:'none'} fillOpacity=".85" stroke={def.kind?'none':def.series[i][2]} strokeWidth="1.8" vectorEffect="non-scaling-stroke"/>)}
   {(def.limits??[]).map(l=><g key={l.value}><line x1="56" x2="540" y1={plot.y(l.value)} y2={plot.y(l.value)} stroke="#e9a65b" strokeDasharray="5 3"/><text x="536" y={plot.y(l.value)<32?plot.y(l.value)+12:Math.max(30,plot.y(l.value)-3)} textAnchor="end">{l.label}</text></g>)}
  </g>
  {def.lanes?def.lanes.map((l,i)=><text key={l} x="49" y={plot.y(2*i+.5)+4} textAnchor="end">{l}</text>):[0,.5,1].map(f=><text key={f} x="49" y={142-118*f} textAnchor="end">{axisLabel(plot.lo+(plot.hi-plot.lo)*f,def)}</text>)}
  {[0,.5,1].map(f=><text key={f} x={56+484*f} y="156" textAnchor={f===0?'start':f===1?'end':'middle'}>{plot.b-plot.a<=120?`${fmt(plot.a+(plot.b-plot.a)*f,0)} s`:`${fmt((plot.a+(plot.b-plot.a)*f)/60,2)} min`}</text>)}
 </>;
});
export function Trace({id,def,result,time,hover,onHover,onSeek,domain,insight}){
 const [a,b]=domain,plot=useMemo(()=>plotData(result,def,a,b),[result,def,a,b]);
 const inspect=hover??time,visible=t=>t>=a&&t<=b;
 function readEvent(e){const m=e.currentTarget.getScreenCTM();if(!m)return time;
  const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(m.inverse());
  return Math.max(a,Math.min(b,Math.round(a+(p.x-56)*(b-a)/484)));}
 return <article className="bus-trace s3-trace" data-trace={id}><header><h4>{def.title}</h4><span>{def.unit}</span></header>
  <svg viewBox="0 0 560 164" role="img" aria-label={def.title+' by elapsed time'} onPointerMove={e=>onHover(readEvent(e))} onPointerLeave={()=>onHover(null)} onClick={e=>onSeek(readEvent(e))}>
   <PlotLayer def={def} plot={plot} clipId={'s3-clip-'+id}/>
   {visible(time)&&<line x1={plot.x(time)} x2={plot.x(time)} y1="20" y2="138" stroke="#e3f5ff" strokeWidth="1.5"/>}
   {hover!==null&&visible(hover)&&<line x1={plot.x(hover)} x2={plot.x(hover)} y1="20" y2="138" stroke="#e9a65b" strokeDasharray="4 3"/>}
  </svg>
  <div className="s3-readout" aria-label="Chart tooltip"><small>{hover!==null?'Inspect':'Cursor'} · {new Date(result.epoch+inspect*1000).toISOString().slice(11,19)} UTC</small>
   <div className="bus-legend">{def.series.map(([k,n,c])=><span key={k}><i style={{background:c}}/>{n} <b>{def.lanes?(def.laneStates?.[def.series.findIndex(s=>s[0]===k)]?.[at(result,k,inspect)%2]??(at(result,k,inspect)%2?'VALID':'INVALID')):display(at(result,k,inspect),def)} {def.lanes?'':def.unit}</b></span>)}</div></div>
  <p className="s3-insight">{insight}</p><p className="s3-equation">{def.equation}</p>
 </article>;
}

// Stage 2 reference geometry only: the Section 2 teaching assembly is +Z camera.
// A proper Rx(pi) maps its geometry to the lecture −Z camera convention.
const adapt=([x,y,z])=>[x,-y,-z];
const edges=[[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
const polygons=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
function panelColour(hex,powerFraction){
 const base=[21,43,62],rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16));
 const f=.12+.88*Math.max(0,Math.min(1,powerFraction));
 return '#'+rgb.map((v,i)=>Math.round(base[i]+f*(v-base[i])).toString(16).padStart(2,'0')).join('');
}
export const Cube=memo(function Cube({result,time,vectors=false}){
 const parts=useMemo(()=>assemblyInstances(result.hardware.quantities).filter(p=>p.placed),[result.hardware]);
 const {q,nadir,sun,boresight}=attitudeVectors(result,time);
 const markerId=useId().replace(/[^a-zA-Z0-9_-]/g,'');
 const inertial=([x,y,z])=>[150+1.15*(.866*x-.5*y),106-1.15*(.25*x+.433*y+.866*z),.433*x+.75*y-.5*z];
 const project=v=>inertial(turn(q,v));
 const points=p=>[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(v=>project(adapt(v.map((s,i)=>p.at[i]+s*p.size[i]/2))));
 const mesh=[],wire=[];
 for(const p of parts){const v=points(p);
  if(p.kind==='frame'){edges.forEach(([a,b])=>wire.push([v[a],v[b]]));continue;}
  const normal=adapt(p.at),face=Math.abs(normal[0])>Math.abs(normal[1])?(normal[0]>0?0:1):(normal[1]>0?2:3);
  const lit=p.id==='C04'?at(result,`face${face+1}_W`,time)/2.46:1;
  polygons.forEach((ids,j)=>{const pts=ids.map(i=>v[i]);mesh.push({key:p.instanceId+j,pts,depth:pts.reduce((s,x)=>s+x[2],0)/4,colour:p.id==='C04'?panelColour(FACE_COLOURS[face],lit):p.color,opacity:p.id==='C04'?1:.88});});
 }
 return <div className="s3-cube"><svg viewBox="0 0 300 220" role="img" aria-label="D05 spacecraft reference geometry oriented by stored quaternion">
  <defs><marker id={markerId} markerWidth="5" markerHeight="5" refX="4" refY="2.5" orient="auto"><path d="M0 0 L5 2.5 L0 5Z" fill="context-stroke"/></marker></defs>
  <circle cx="150" cy="106" r="96" fill="none" stroke="#345160" strokeDasharray="3 7"/>
  {mesh.sort((a,b)=>a.depth-b.depth).map(p=><polygon key={p.key} points={p.pts.map(v=>v.slice(0,2).join(',')).join(' ')} fill={p.colour} fillOpacity={p.opacity} stroke="#172e40" strokeWidth=".8"/>)}
  {wire.map(([a,b],i)=><line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#a6c4d0" strokeWidth="1.2"/>)}
  {(vectors?[[1,0,0],[0,1,0],[0,0,1]]:[[1,0,0],[0,1,0],[0,0,-1]]).map((v,i)=>{const p=project(v.map(x=>x*80));return <g key={i}><line x1="150" y1="106" x2={p[0]} y2={p[1]} stroke={['#e9a65b','#59c8b8','#92baff'][i]} strokeWidth="2"/><text x={p[0]} y={p[1]-5} fill="#edf3f9" fontSize="10">{['+X','+Y',vectors?'+Z':'−Z camera'][i]}</text></g>;})}
  {vectors&&[[boresight,'Camera −Z','#92baff',false,79],[nadir,'Nadir','#f5f2e5',true,94],[sun,'Sun','#f1c866',true,86]].map(([v,label,colour,dashed,length],i)=>{const p=inertial(v.map(x=>x*length));return <g key={label}><line x1="150" y1="106" x2={p[0]} y2={p[1]} stroke={colour} strokeDasharray={dashed?'5 3':undefined} strokeWidth="2" markerEnd={`url(#${markerId})`}/><text x={Math.max(25,Math.min(275,p[0]))} y={Math.max(12,Math.min(210,p[1]+(i===0?-10:12)))} textAnchor="middle" fill={colour}>{label}</text></g>;})}
 </svg><small>Quaternion-driven D05 schematic · geometry/fit unverified</small></div>;
});
