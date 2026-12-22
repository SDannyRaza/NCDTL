import React,{useMemo,useState,useRef,useEffect} from 'react';
import {renderCachedKatex} from './MathFormula.jsx';
import {premiumParts,premiumInstances,premiumMetrics} from './premium-data.js';
import {meshFor,worldMesh,exportObj} from './premium-geometry.js';
import {componentCad} from './component-cad.js';
import './premium.css';
import './premium-budgets.css';
import {budgetDefaults,selectedBudgets} from './selected-budgets.js';
import DepthViewport from './DepthViewport.jsx';
import {drawSoftware,pickFace} from './visual-render.js';
import {importCadFile} from './cad-import.js';
import './stk-panels.css';
const money=x=>new Intl.NumberFormat('en-US',{style:'currency',currency:'EUR',maximumFractionDigits:0}).format(x);
const fmt=(v,d=2)=>Number(v).toFixed(d);
const sourceProps={target:'_blank',rel:'noopener noreferrer'};
function ComponentCadEvidence({id}) {
 const cad=componentCad[id];
 return <section className="pd-cad-evidence" aria-label="Mechanical model evidence">
  <span>Geometry displayed · nominal envelope mesh</span>
  <strong>{cad.status}</strong>
  <p>{cad.evidence}</p>
  {cad.links?.map(([label,url])=><a key={label} href={url} {...sourceProps}>{label} ↗</a>)}
 </section>;
}
function BudgetEquation({tex}){
 const markup=useMemo(()=>renderCachedKatex(tex,{displayMode:true,throwOnError:true,output:'htmlAndMathml'}),[tex]);
 return <div className="pd-budget-equation" dangerouslySetInnerHTML={{__html:markup}}/>;
}
function download(name,body,type='application/json'){const u=URL.createObjectURL(new Blob([body],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),3000)}
function shade(hex,k,glint=0){return '#'+hex.slice(1).match(/../g).map(c=>Math.min(255,Math.max(0,Math.round(parseInt(c,16)*k+glint))).toString(16).padStart(2,'0')).join('')}
function materialColor(face,yaw,pitch){
 const [a,b,c]=face.v,u=b.map((x,i)=>x-a[i]),v=c.map((x,i)=>x-a[i]);
 const n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;
 const x=(Math.cos(yaw)*n[0]-Math.sin(yaw)*n[1])/l, y0=(Math.sin(yaw)*n[0]+Math.cos(yaw)*n[1])/l;
 const up=(Math.sin(pitch)*y0+Math.cos(pitch)*n[2]/l),depth=(Math.cos(pitch)*y0-Math.sin(pitch)*n[2]/l);
 const key=Math.max(0,-.42*x+.70*up+.58*depth),fill=Math.max(0,.78*x+.18*up+.60*depth);
 const metal=/^#(?:9|a|b|c|d|8)[0-9a-f]{5}$/i.test(face.color),spec=Math.pow(Math.max(0,-.23*x+.38*up+.89*depth),metal?12:25)*(metal?31:12);
 return shade(face.color,.57+.60*key+.16*fill,spec);
}
function project(v,yaw,pitch,scale,center=[390,280]){const [x,y,z]=v,c=Math.cos(yaw),s=Math.sin(yaw),a=x*c-y*s,b=x*s+y*c,depth=b*Math.cos(pitch)-z*Math.sin(pitch),up=b*Math.sin(pitch)+z*Math.cos(pitch);return [center[0]+a*scale,center[1]-up*scale,depth]}
function PartThumbnail({part}){const ref=useRef(null);const faces=useMemo(()=>{const scale=90/Math.max(...part.dim);return meshFor(part).map(f=>{const pts=f.v.map(v=>project(v,-.62,.35,scale,[90,60]));return {pts,fill:materialColor(f,-.62,.35)}})},[part]);useEffect(()=>{if(ref.current)drawSoftware(ref.current,faces,180,120)},[faces]);return <canvas ref={ref} className="pd-thumb" width="360" height="240" aria-hidden="true"/>}
function Viewer({parts,selected,onSelect,mode,hidden,cg,inertia,overlays,deployed,importedCad,onImportCad,onClearCad,cadError}){
 const [yaw,Y]=useState(-.68),[pitch,P]=useState(.23),[zoom,Z]=useState(1),[gpu,setGPU]=useState(false);const drag=useRef(null),suppressClick=useRef(false);
 const isolate=mode==='component';const shown=(isolate?premiumInstances().filter(p=>p.id===selected).slice(0,1):parts).filter(p=>!hidden.includes(p.id)&&(isolate?p.id===selected:mode==='internal'?!p.external:true));
 const scale=(isolate? 310/Math.max(...(shown[0]?.dim??[113.5])):(mode==='exploded'?1.48:(deployed?2.15:3.15)))*zoom;
 const geometry=useMemo(()=>{
  let meshes=[];
  if(importedCad&&overlays.cad){
   meshes.push(...importedCad.faces.map(f=>({...f,part:'CAD'})));
  }
  if(!(importedCad&&overlays.cadOnly)){
   shown.forEach((p,i)=>{if(isolate&&i>0)return;let off=[0,0,0];if(isolate)off=p.pos.map(x=>-x);else if(mode==='exploded'&&p.kind!=='frame')off=[p.external?Math.sign(p.pos[0]||p.pos[1]||1)*90:Math.sign(p.pos[0]||1)*80,p.external?Math.sign(p.pos[1]||1)*50:0,p.pos[2]*.16];meshes.push(...worldMesh(p,off).map(f=>({...f,part:p.id})));});
  }
  return meshes.map(f=>{const pts=f.v.map(v=>project(v,yaw,pitch,scale));return {...f,pts,depth:pts.reduce((a,b)=>a+b[2],0)/pts.length,fill:materialColor(f,yaw,pitch)}}).sort((a,b)=>a.depth-b.depth);
 },[parts,selected,mode,hidden,yaw,pitch,zoom,isolate,shown,importedCad,overlays.cad,overlays.cadOnly]);
 const reset=()=>{Y(-.68);P(.23);Z(1)};
 const onKey=e=>{
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','+','=','-','0'].includes(e.key))return;
  e.preventDefault();
  if(e.key==='ArrowLeft')Y(v=>v-.12);
  else if(e.key==='ArrowRight')Y(v=>v+.12);
  else if(e.key==='ArrowUp')P(v=>Math.min(1.35,v+.1));
  else if(e.key==='ArrowDown')P(v=>Math.max(-1.35,v-.1));
  else if(['+','='].includes(e.key))Z(v=>Math.min(1.7,+(v+.1).toFixed(2)));
  else if(e.key==='-')Z(v=>Math.max(.55,+(v-.1).toFixed(2)));
  else reset();
 };
 const p3=v=>project(v,yaw,pitch,scale);
 const cdsBoxEdges=[
  [[-50,-50,-56.75],[50,-50,-56.75]],[[50,-50,-56.75],[50,50,-56.75]],[[50,50,-56.75],[-50,50,-56.75]],[[-50,50,-56.75],[-50,-50,-56.75]],
  [[-50,-50,56.75],[50,-50,56.75]],[[50,-50,56.75],[50,50,56.75]],[[50,50,56.75],[-50,50,56.75]],[[-50,50,56.75],[-50,-50,56.75]],
  [[-50,-50,-56.75],[-50,-50,56.75]],[[50,-50,-56.75],[50,-50,56.75]],[[50,50,-56.75],[50,50,56.75]],[[-50,50,-56.75],[-50,50,56.75]]
 ];
 const fovRect=[[-38,-31,-142],[38,-31,-142],[38,31,-142],[-38,31,-142]];
 const comPt=cg?p3(cg):null;
 const dipoles=[[1,0],[0,1],[-1,0],[0,-1]].map(([dx,dy])=>[p3([dx*18,dy*18,56.75]),p3([dx*88,dy*88,62])]);
 return <div className="pd-view"><div className="pd-viewbar"><span><i/> {mode==='component'?'Component inspection':'3D engineering view · '+(gpu==='webgl'?'GPU depth buffer':gpu==='software'?'Software depth buffer':'SVG fallback')}</span><div className="pd-views"><button aria-pressed={Math.abs(yaw)<.005&&Math.abs(pitch)<.005} onClick={()=>{Y(0);P(0)}}>Front</button><button aria-pressed={Math.abs(yaw-Math.PI/2)<.005&&Math.abs(pitch)<.005} onClick={()=>{Y(Math.PI/2);P(0)}}>Side</button><button aria-pressed={Math.abs(yaw)<.005&&Math.abs(pitch-1.35)<.005} onClick={()=>{Y(0);P(1.35)}}>Near top</button><button aria-pressed={Math.abs(yaw+.68)<.005&&Math.abs(pitch-.23)<.005} onClick={reset}>Isometric</button></div></div><div className="pd-scene"><DepthViewport faces={geometry} onReady={setGPU}/><svg className="pd-svg" tabIndex={0} onKeyDown={onKey} viewBox="0 0 780 560" role="img" aria-label="Interactive three-dimensional dimensioned spacecraft concept; drag or use arrow keys to rotate, plus and minus to zoom, 0 to reset" onPointerDown={e=>{suppressClick.current=false;drag.current={x:e.clientX,y:e.clientY,yaw,pitch,moved:false};}} onPointerMove={e=>{if(!drag.current)return;const dx=e.clientX-drag.current.x,dy=e.clientY-drag.current.y;if(Math.abs(dx)+Math.abs(dy)>4){drag.current.moved=true;suppressClick.current=true;Y(drag.current.yaw+dx*.009);P(Math.max(-1.35,Math.min(1.35,drag.current.pitch+dy*.009)))}}} onPointerUp={()=>{drag.current=null}} onPointerLeave={()=>{drag.current=null}} onPointerCancel={()=>{drag.current=null;suppressClick.current=true}} onClick={e=>{if(suppressClick.current)return;const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;const q=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());const id=pickFace(geometry,q.x,q.y);if(id&&id!=='CAD')onSelect(id)}}>
 <defs><pattern id="pd-grid" width="24" height="24" patternUnits="userSpaceOnUse"><path d="M24 0H0V24" fill="none" stroke="#263745" strokeWidth=".55"/></pattern><radialGradient id="pd-glow"><stop stopColor="#172b3c"/><stop offset="1" stopColor="#0a111b"/></radialGradient></defs>{!gpu&&<><rect width="780" height="560" fill="url(#pd-glow)"/><rect width="780" height="560" fill="url(#pd-grid)" opacity=".55"/></>}
 {geometry.map((f,i)=><polygon key={i} points={f.pts.map(p=>p.slice(0,2).join(',')).join(' ')} fill={gpu?"transparent":f.fill} stroke={gpu?"none":selected===f.part?'#a2d6ec':'#17212c'} strokeWidth={selected===f.part ? .8 : .38} />)}
 {!isolate&&deployed&&<g stroke="#f5bf70" strokeWidth="2.2" strokeLinecap="round">{dipoles.map(([a,b],i)=><line key={i} x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]}/>)}</g>}
 {!isolate&&overlays.cds&&<g stroke="#f5bf70b5" strokeWidth="1.15" strokeDasharray="5 3">{cdsBoxEdges.map(([a,b],i)=>{const pa=p3(a),pb=p3(b);return <line key={i} x1={pa[0]} y1={pa[1]} x2={pb[0]} y2={pb[1]}/>})}</g>}
 {!isolate&&overlays.cones&&<g><polygon points={fovRect.map(v=>p3(v).slice(0,2).join(',')).join(' ')} fill="#79ddd71c" stroke="#79ddd7aa" strokeWidth="1.1"/>{fovRect.map((v,i)=>{const o=p3([0,0,-56.75]),q=p3(v);return <line key={i} x1={o[0]} y1={o[1]} x2={q[0]} y2={q[1]} stroke="#79ddd780" strokeDasharray="3 3"/>})}<line x1={p3([0,0,56.75])[0]} y1={p3([0,0,56.75])[1]} x2={p3([0,0,105])[0]} y2={p3([0,0,105])[1]} stroke="#90cce5" strokeWidth="1.8" strokeDasharray="4 3"/><text x={p3([0,0,111])[0]} y={p3([0,0,111])[1]} fill="#90cce5" fontSize="10" textAnchor="middle">RF +Z</text><text x={p3([0,0,-148])[0]} y={p3([0,0,-148])[1]} fill="#79ddd7" fontSize="10" textAnchor="middle">XCAM FOV −Z</text></g>}
 {!isolate&&overlays.com&&comPt&&<g><circle cx={comPt[0]} cy={comPt[1]} r="9" fill="#0d1824cc" stroke="#ff9b9b" strokeWidth="1.8"/><line x1={comPt[0]-13} y1={comPt[1]} x2={comPt[0]+13} y2={comPt[1]} stroke="#ff9b9b" strokeWidth="1.5"/><line x1={comPt[0]} y1={comPt[1]-13} x2={comPt[0]} y2={comPt[1]+13} stroke="#ff9b9b" strokeWidth="1.5"/><text x={comPt[0]+15} y={comPt[1]-10} fill="#ffd0d0" fontSize="11.5" fontWeight="600" style={{paintOrder:'stroke',stroke:'#081420',strokeWidth:3.5}}>CoM ({fmt(cg[0],1)}, {fmt(cg[1],1)}, {fmt(cg[2],1)}) mm</text></g>}
 <g transform="translate(62 488)">{[[1,0,0],[0,1,0],[0,0,1]].map((a,i)=>{const p=project(a.map(x=>x*33),yaw,pitch,1,[0,0]);return <g key={i}><line x2={p[0]} y2={p[1]} stroke={['#f0a779','#83b9ff','#6ce1c5'][i]} strokeWidth="2"/><text x={p[0]*1.22} y={p[1]*1.22} fill={['#f0a779','#83b9ff','#6ce1c5'][i]} fontSize="11">{['+X','+Y','+Z'][i]}</text></g>})}</g>
 {!isolate&&<g fill="#a7c3d4" fontSize="12"><text x="20" y="28">NCDTL-1 / 1U / {deployed?'DEPLOYED':'STOWED'} · mm</text><text x="20" y="46">Camera boresight −Z{overlays.cds?' · CDS 14.1 cage':''}</text><text x="760" y="28" textAnchor="end">100 × 100 × 113.5 mm envelope</text>{inertia&&overlays.com&&<text x="760" y="48" textAnchor="end" fontSize="11.5" fontWeight="600" fill="#ffd0d0" style={{paintOrder:'stroke',stroke:'#081420',strokeWidth:3.5}}>Jxx {inertia[0][0].toFixed(4)} · Jyy {inertia[1][1].toFixed(4)} · Jzz {inertia[2][2].toFixed(4)} kg·m²</text>}<text x="390" y="542" textAnchor="middle">{importedCad?`CAD overlay: ${importedCad.name} (${importedCad.triangles} tris · ${importedCad.fits1U?'Fits 1U':'Exceeds 1U'})`:'Concept geometry · not supplier CAD · nominal poses'}</text></g>}
 {isolate&&<text x="390" y="535" textAnchor="middle" fontSize="13" fill="#b2cfdb">{shown[0]?.dim.join(' × ')} mm · vendor envelope (axis orientation may differ)</text>}
 </svg></div>
 <div className="stk-overlay-bar" role="group" aria-label="STK 3D overlays and CAD import">
  <button type="button" aria-pressed={overlays.cds} onClick={()=>overlays.toggle('cds')}>CDS 14.1 Keep-Out</button>
  <button type="button" aria-pressed={overlays.cones} onClick={()=>overlays.toggle('cones')}>FOV / RF Cones</button>
  <button type="button" aria-pressed={overlays.com} onClick={()=>overlays.toggle('com')}>CoM &amp; Inertia</button>
  <button type="button" aria-pressed={deployed} onClick={()=>overlays.toggleDeployed()}>{deployed?'Stow antenna':'Deploy antenna'}</button>
  <label className="stk-file-label">Import OBJ / STL CAD<input type="file" accept=".obj,.stl" onChange={e=>{const f=e.target.files?.[0];if(f)onImportCad(f);e.target.value='';}}/></label>
  {importedCad&&<><button type="button" aria-pressed={overlays.cadOnly} onClick={()=>overlays.toggle('cadOnly')}>{overlays.cadOnly?'Show assembly':'CAD only'}</button><button type="button" onClick={onClearCad}>Clear CAD</button></>}
  {cadError&&<span style={{color:'#ffa3a3'}}>{cadError}</span>}
 </div>
 <div className="pd-camera-controls"><label>Azimuth <input type="range" aria-label="Azimuth" min="-3.14" max="3.14" step=".01" value={yaw} onChange={e=>Y(+e.target.value)}/></label><label>Elevation <input type="range" aria-label="Elevation" min="-1.35" max="1.35" step=".01" value={pitch} onChange={e=>P(+e.target.value)}/></label><label>Zoom <input type="range" aria-label="Zoom" min=".55" max="1.7" step=".05" value={zoom} onChange={e=>Z(+e.target.value)}/></label></div></div>;
}
export default function PremiumDesigner({configuration,onConfigurationChange,initialMode='assembled'}){
 const [local,setLocal]=useState({}),[selected,S]=useState('P13'),[mode,M]=useState(initialMode),[hidden,H]=useState([]),[filter,F]=useState('All'),[focus,Focus]=useState(false);
 const [ov,setOv]=useState({cds:false,cones:false,com:false,cad:true,cadOnly:false}),[deployed,setDeployed]=useState(false),[importedCad,setImportedCad]=useState(null),[cadError,setCadError]=useState('');
 const onImportCad=async file=>{try{setCadError('');const mesh=await importCadFile(file);setImportedCad(mesh);setOv(s=>({...s,cad:true,cadOnly:false}));}catch(e){setCadError(e.message);}};
 const overlays={...ov,toggle:k=>setOv(s=>({...s,[k]:!s[k]})),toggleDeployed:()=>setDeployed(d=>!d)};
 const q=configuration??local,update=onConfigurationChange??setLocal;const parts=useMemo(()=>premiumInstances(q),[q]),metrics=useMemo(()=>premiumMetrics(parts),[parts]);const p=premiumParts.find(p=>p.id===selected);const scenario=useMemo(()=>({...budgetDefaults,...q.budget}),[q.budget]);
 const budget=useMemo(()=>selectedBudgets(parts,metrics,scenario),[parts,metrics,scenario]),link=budget.link;
 const field=(key,label,min,max,step=1)=><label>{label}<input type="number" min={min} max={max} step={step} value={scenario[key]} onChange={e=>{
   const raw=e.target.valueAsNumber;
   if(!Number.isFinite(raw))return;
   const value=Math.max(min,Math.min(max,step===1?Math.round(raw):raw));
   const next={...scenario,[key]:value};
   if(key==='period')next.sunMin=Math.min(next.sunMin,value);
   update({...q,budget:next});
 }}/></label>;
 const workspaceRef=useRef(null);const inspect=id=>{Focus(false);S(id);M('component');H(h=>h.filter(x=>x!==id));workspaceRef.current?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});};const select=id=>S(id);const list=premiumParts.filter(p=>filter==='All'||p.group===filter);
 return <article className="pd" aria-labelledby="pd-title"><header className="pd-heading"><div><div className="kicker">TASK 02 / 1U COMMERCIAL CANDIDATES</div><h2 id="pd-title">Digital spacecraft designer</h2><p>Inspect the proposed 1U assembly and check its mass, energy, data and radio link budgets using documented component specifications.</p></div><a className="secondary" href="#week-2/reference-budgets">Original D05 reference →</a></header>
 <details className="pd-notice"><summary><strong>Nominal geometry only · 1U constraint</strong><span>100 × 100 × 113.5 mm · Physical fit not verified</span></summary><p>The baseline allocates 86 mm to four internal layers within the published 96.6 × 96.6 × 99.5 mm cavity. A separate 10 mm layer holds the top-face antenna. The clearance check compares nominal component envelopes with proposed rails. Verify mounting, connectors, harness routing and manufacturing tolerances against configuration-specific CAD before fabrication.</p></details>
 <div className="pd-toolbar pd-mode-toolbar"><div className="pd-mode-options" role="group" aria-label="Assembly display mode">{[['assembled','Assembled'],['internal','Cutaway / internal'],['exploded','Exploded'],['component','Selected component']].map(([v,t])=><button key={v} aria-pressed={mode===v} className={mode===v?'active':''} onClick={()=>{M(v);if(v==='component')H(h=>h.filter(id=>id!==selected));}}>{t}</button>)}</div><div className="pd-mode-actions"><button aria-pressed={focus} className={focus?"active":""} onClick={()=>Focus(f=>!f)}>{focus?"Restore panels":"Focus view"}</button><button onClick={()=>H([])}>Show all</button><button onClick={()=>download('NCDTL-premium-concept.obj',exportObj(parts),'text/plain')}>Export OBJ</button></div></div>
 <div className={'pd-workspace pitch-workspace '+(focus?'pitch-focus':'')} ref={workspaceRef}>
 <aside className="pitch-assembly-tree" aria-label="Spacecraft assembly tree"><div className="pitch-tree-heading"><span>ASSEMBLY</span><strong>NCDTL-1</strong><small>1U / {parts.length} instances</small></div><div className="pitch-tree-items">{premiumParts.map(c=><div key={c.id} className={'pitch-tree-row '+(selected===c.id?'selected':'')}><button className="pitch-tree-select" aria-pressed={selected===c.id} onClick={()=>{S(c.id);H(h=>h.filter(x=>x!==c.id))}}><span className="pitch-part-dot" style={{background:c.color}}/><span><b>{{P01:"Structure",P02:"Avionics",P03:"Battery",P04:"Solar array",P06:"ADCS",P12:"Antenna",P13:"Optical payload"}[c.id]||c.group}</b><small>{c.id} · {q[c.id]??c.qty} unit{(q[c.id]??c.qty)===1?'':'s'}</small></span></button><button className="pitch-tree-visibility" aria-label={`${hidden.includes(c.id)?'Show':'Hide'} ${c.name}`} aria-pressed={!hidden.includes(c.id)} onClick={()=>H(h=>h.includes(c.id)?h.filter(x=>x!==c.id):[...h,c.id])}><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.6"/>{hidden.includes(c.id)&&<path d="m3 3 18 18"/>}</svg></button></div>)}</div><div className="pitch-tree-end"><button onClick={()=>{M('component');H(h=>h.filter(x=>x!==selected))}}>Inspect selection ↗</button><small>Select a part to update the inspector.</small></div></aside>
 <Viewer parts={parts} selected={selected} onSelect={select} mode={mode} hidden={hidden} cg={metrics.cg} inertia={metrics.inertia} overlays={overlays} deployed={deployed} importedCad={importedCad} onImportCad={onImportCad} onClearCad={()=>{setImportedCad(null);setCadError('');}} cadError={cadError}/><aside className="pd-inspector" tabIndex={0} aria-label="Component inspector, scroll for complete specifications and sources"><div className="kicker">COMPONENT INSPECTOR / {p.id}</div><h3>{p.name}</h3><div className="pd-inspect-grid"><div><span>Envelope (mm)</span><b>{p.dim.join(' × ')}</b></div><div><span>Mass allocation</span><b>{p.mass} g</b></div><div><span>Quantity</span><b>{q[p.id]??p.qty}</b></div><div><span>Unit price</span><b>{p.price?money(p.price[0])+(p.price[0]!==p.price[1]?'–'+money(p.price[1]):''):'Quotation'}</b></div></div><ComponentCadEvidence id={p.id}/><p className="pd-risk">{p.risk}</p><p className="pd-inspector-hint">Scroll for all technical specifications and source documents.</p><dl>{Object.entries(p.spec).map(([k,v])=><React.Fragment key={k}><dt>{k}</dt><dd>{v}</dd></React.Fragment>)}</dl>{p.massNote&&<p className="pd-small">{p.massNote}</p>}{p.priceNote&&<p className="pd-small">{p.priceNote}</p>}<div className="pd-source-links"><a href={p.source} {...sourceProps}>Manufacturer specifications ↗</a>{p.datasheet&&<a href={p.datasheet} {...sourceProps}>Datasheet / technical PDF ↗</a>}{p.geometrySource&&<a href={p.geometrySource} {...sourceProps}>Geometry source ↗</a>}{p.priceSource&&<a href={p.priceSource} {...sourceProps}>Price evidence ↗</a>}</div></aside></div>
 <div className="pd-stats"><div><span>Allocated mass*</span><strong>{(metrics.totalMass/1000).toFixed(3)} kg</strong><small>Known candidate allocations</small></div><div><span>Documented price subtotal</span><strong>{money(metrics.cost[0])}–{money(metrics.cost[1])}</strong><small>{metrics.priced} priced units · {metrics.unpriced} quotation-only</small></div><div><span>External reference</span><strong>1U / 1.135 L</strong><small>100 × 100 × 113.5 mm</small></div><div><span>Fit check</span><strong>{metrics.overlaps.length} overlaps</strong><small>{metrics.outside.length} outside stowed envelope · {metrics.structure.length} rail/rim intersections</small></div></div>
<nav className="pitch-jump" aria-label="Designer sections"><a href="#pd-axial" onClick={e=>{e.preventDefault();document.getElementById("pd-axial")?.scrollIntoView({block:"start"})}}>Stack allocation ↓</a><a href="#pd-clearance" onClick={e=>{e.preventDefault();document.getElementById("pd-clearance")?.scrollIntoView({block:"start"})}}>Clearance ↓</a><a href="#pd-library" onClick={e=>{e.preventDefault();document.getElementById("pd-library")?.scrollIntoView({block:"start"})}}>Component library ↓</a><a href="#pd-budgets" onClick={e=>{e.preventDefault();document.getElementById("pd-budgets")?.scrollIntoView({block:"start"})}}>Budgets ↓</a><a href="#pd-export" onClick={e=>{e.preventDefault();document.getElementById("pd-export")?.scrollIntoView({block:"start"})}}>Exports ↓</a></nav>
 <section className="pd-section" id="pd-axial"><div className="kicker">MECHANICAL / AXIAL ALLOCATION</div><h3>Proposed axial stack</h3><p>Total selected layer thickness is {parts.filter(x=>["P13","P03","P02","P06","P12"].includes(x.id)).reduce((s,x)=>s+x.size[2],0)} mm. The external rails are 113.5 mm long. The four internal layers use the published cavity as their envelope limit. The antenna is allocated to the top face within the external 1U envelope.</p><div className="pd-budget"><div><svg viewBox="0 0 320 270" style={{width:'100%',maxHeight:280}} role="img" aria-label="Dimensioned five-layer axial layout"><rect x="60" y="12" width="130" height="227" fill="none" stroke="#91a8ba"/>{parts.filter(x=>['P13','P03','P02','P06','P12'].includes(x.id)).map(x=><g key={x.key}><rect x={125-x.size[0]*.6} y={12+(56.75-x.pos[2]-x.size[2]/2)*2} width={x.size[0]*1.2} height={x.size[2]*2} fill={x.color} stroke="#c0d0dc"/><text x="198" y={16+(56.75-x.pos[2])*2} fill="currentColor" fontSize="11">{x.id} · {x.size[2]} mm</text></g>)}<text x="60" y="258" fill="currentColor" fontSize="12">−Z camera side · axial projection</text></svg></div><div><h4>Layer allocations</h4>{parts.filter(x=>['P13','P03','P02','P06','P12'].includes(x.id)).sort((a,b)=>a.pos[2]-b.pos[2]).map(x=><p key={x.key}>{x.name}: <b>{x.size[2]} mm</b></p>)}</div><div><h4>Fit status</h4><p>{metrics.overlaps.length} component and {metrics.structure.length} structure envelope intersections. Minimum nominal separating-axis gap: <b>{metrics.minimumClearance===null?"—":fmt(metrics.minimumClearance,3)+" mm"}</b>. Internal cavity exceedances: {metrics.outsideCavity.length}. Board cutouts, optical head clearance and connector keep-outs require supplier drawings.</p></div></div></section>
 <section className="pd-section" id="pd-clearance"><div className="kicker">MECHANICAL VERIFICATION</div><h3>Clearance and mounting register</h3><p>For each axis, subtract the sum of the two box half-widths from their centre separation. The largest of the three differences is the signed envelope clearance. Positive values indicate separation, zero indicates contact and negative values indicate overlap along all three axes.</p><div className="pd-clearance-table"><table><thead><tr><th>Internal component</th><th>Side margin X (mm)</th><th>Side margin Y (mm)</th><th>Nearest axial cavity boundary (mm)</th></tr></thead><tbody>{metrics.internalMargins.map(p=><tr key={p.id}><td>{p.id}</td>{p.margin.map((v,i)=><td key={i}>{fmt(v,3)}</td>)}</tr>)}</tbody></table></div><details><summary>Tightest nominal pair clearances</summary><div className="pd-clearance-table"><table><thead><tr><th>Component</th><th>Other solid</th><th>Signed gap (mm)</th></tr></thead><tbody>{metrics.gaps.slice(0,16).map((g,i)=><tr key={i}><td>{g.a}</td><td>{g.b}</td><td>{fmt(g.gap,3)}</td></tr>)}</tbody></table></div></details><p className="pd-risk">The 96 mm ICEPS allocation leaves 0.30 mm per side in the nominal cavity. The 100 mm antenna allocation spans the full outer width. The 1.2 mm panel thickness excludes connector clearance. Verify all three against supplier drawings, mounting hardware and the deployer interface.</p></section>
 <section className="pd-section" id="pd-library"><div className="pd-section-title"><div><div className="kicker">BILL OF MATERIALS</div><h3>Component library</h3></div><label>Subsystem <select value={filter} onChange={e=>F(e.target.value)}>{['All',...new Set(premiumParts.map(p=>p.group))].map(g=><option key={g}>{g}</option>)}</select></label></div><div className="pd-catalog">{list.map(c=><div key={c.id} className={'pd-card '+(selected===c.id?'selected':'')}><button className="pd-select" aria-label={`Inspect ${c.name} in 3D`} aria-pressed={selected===c.id&&mode==='component'} onClick={()=>inspect(c.id)}><div className="pd-card-top"><span>{c.id} / {c.group}</span><span className="pd-swatch" style={{background:c.color}}/></div><PartThumbnail part={c}/><strong>{c.name}</strong><span>{c.dim.join(' × ')} mm · {c.mass} g*</span><b>{c.price?money(c.price[0])+(c.price[1]!==c.price[0]?'–'+money(c.price[1]):''):'Supplier quotation'}</b></button><div className="pd-card-bottom"><label>Qty <input type="number" min="0" max={c.qty} value={q[c.id]??c.qty} onChange={e=>update({...q,[c.id]:Math.min(c.qty,Math.max(0,Math.floor(+e.target.value||0)))})}/></label><button onClick={()=>H(h=>h.includes(c.id)?h.filter(x=>x!==c.id):[...h,c.id])}>{hidden.includes(c.id)?'Show':'Hide'}</button><a href={c.source} {...sourceProps}>Source ↗</a></div></div>)}</div><p className="pd-small">* Masses are published values or engineering allocations. Unspecified harness, brackets, converters and baffle mass are excluded. Published prices are historical or family ranges. Select a component to inspect it. Changing quantities updates the budgets, assembly and exports.</p></section>
 <section className="pd-section pd-budget-section" id="pd-budgets">
  <div className="kicker">ENGINEERING BUDGETS / SELECTED ASSEMBLY</div>
  <h3>Engineering budgets for the selected assembly</h3>
  <p>Budgets update when component quantities or study inputs change. Published component values and scenario assumptions are identified in each calculation.</p>
  <div className="pd-budget-grid">
   <article className="pd-budget-card">
    <header><span>MASS BUDGET</span><h4>Installed spacecraft</h4></header>
    <div className="pd-budget-result"><strong aria-live="polite">{fmt(budget.allocatedMassG,1)} <small>g</small></strong><span className={budget.reserveBalanceG<0?'pd-budget-deficit':'pd-budget-positive'}>{fmt(Math.abs(budget.reserveBalanceG),1)} g {budget.reserveBalanceG<0?'over':'under'} reserve-adjusted allocation</span></div>
    <BudgetEquation tex={String.raw`\begin{gathered}m_{\rm installed}=\sum_i q_i m_i\\m_{\rm remaining}=1300-130-m_{\rm installed}\end{gathered}`}/>
    <div className="pd-budget-scale" role="img" aria-label={`Installed mass ${fmt(budget.allocatedMassG,1)} grams against 1170 grams after reserve and 1300 grams total`}><span style={{width:`${Math.min(100,budget.allocatedMassG/1300*100)}%`}}/><i/></div>
    <div className="pd-budget-scale-labels"><span>0 g</span><span>1,170 g after reserve</span><span>1,300 g limit</span></div>
    <div className="pd-budget-contributions" aria-label="Mass by installed component">{budget.massRows?.map(row=><div key={row.id}><span>{row.id} · {premiumParts.find(part=>part.id===row.id)?.group}</span><i><em style={{width:`${100*row.allocatedMassG/Math.max(...budget.massRows.map(item=>item.allocatedMassG),1)}%`}}/></i><b>{fmt(row.allocatedMassG,1)} g</b></div>)}</div>
    <details><summary>Component mass contributions</summary><div className="pd-budget-table-wrap"><table><thead><tr><th>Installed component</th><th>Qty</th><th>Mass</th></tr></thead><tbody>{budget.massRows?.map(row=><tr key={row.id}><th scope="row">{row.id} · {row.name}</th><td>{row.quantity}</td><td>{fmt(row.allocatedMassG,1)} g</td></tr>)}</tbody></table></div></details>
    <p className="pd-budget-note">The course allocates 130 g to reserve. Unspecified harness and bracket mass remain outside the total. Bounding-box volume is {fmt(budget.internalVolumeL,3)} L and requires a separate fit check.</p>
   </article>
   <article className="pd-budget-card">
    <header><span>POWER BUDGET</span><h4>Orbital energy</h4></header>
    <div className="pd-budget-result"><strong aria-live="polite">{budget.epsAvailable?fmt(budget.netEnergyWh??budget.balanceBeforeUnknownWh,3):'—'} <small>{budget.epsAvailable?'Wh/orbit':''}</small></strong><span className="pd-budget-pending">{!budget.epsAvailable?'Install the ICEPS core to close the power path':budget.netEnergyWh===null?'Balance before ICEPS and radio consumption':'Scenario balance using assumed ICEPS and radio load'}</span></div>
    <BudgetEquation tex={String.raw`\Delta E=\eta P_{\rm PV}\frac{t_{\odot}}{60}-\sum_j E_j\quad[\mathrm{Wh}]`}/>
    <div className="pd-budget-energy-bars" aria-label="Solar energy and modelled load energy">
     <div><span>Solar delivered</span><i style={{width:`${Math.min(100,100*budget.busGenerationWh/Math.max(budget.busGenerationWh,budget.knownLoadEnergyWh,.001))}%`}}/></div>
     <div><span>Modelled use</span><i style={{width:`${Math.min(100,100*budget.knownLoadEnergyWh/Math.max(budget.busGenerationWh,budget.knownLoadEnergyWh,.001))}%`}}/></div>
    </div>
    <div className="pd-budget-energy">
     <div><span>Solar energy delivered</span><b>{fmt(budget.busGenerationWh,3)} Wh</b></div>
     <div><span>Known component use</span><b>{fmt(budget.knownLoadEnergyWh,3)} Wh</b></div>
     <div><span>Known eclipse demand</span><b>{fmt(budget.knownEclipseEnergyWh,3)} Wh</b></div>
     <div><span>Nominal battery rating</span><b>{fmt(budget.batteryWh,1)} Wh</b></div>
    </div>
    <details><summary>Loads, panels and operating assumptions</summary>
     <div className="pd-budget-table-wrap"><table><thead><tr><th>Component</th><th>Power</th><th>Energy</th></tr></thead><tbody>{budget.loadRows.map(row=><tr key={row.id}><th scope="row">{row.name}</th><td>{row.watts===null?'pending':fmt(row.watts,3)+' W'}</td><td>{row.energyWh===null?'pending':fmt(row.energyWh,3)+' Wh'}</td></tr>)}</tbody></table></div>
     <p>The {budget.panelRows?.length??0} installed panels generate an estimated {fmt(budget.generationW,3)} W at the selected Sun angle. Camera energy is peak power multiplied by the sunlit duty fraction and sunlight duration in hours.</p>
     <div className="pd-fields">{field('angle','Sun azimuth (°)',0,360)}{field('period','Orbit period (min)',1,1440)}{field('sunMin','Sunlight (min)',0,scenario.period)}{field('eff','Conversion efficiency',0,1,.01)}{field('cameraDutyPct','Camera duty during sunlight (%)',0,100)}<label>Assumed ICEPS + radio load (W)<input type="number" min="0" max="100" step="any" value={scenario.coreLoadW??''} placeholder="Unknown" onChange={e=>{const raw=e.target.value;const value=raw===''?null:Number(raw);if(value!==null&&!Number.isFinite(value))return;update({...q,budget:{...scenario,coreLoadW:value===null?null:Math.max(0,Math.min(100,value))}})}}/></label></div>
    </details>
    <p className="pd-budget-note">The model assumes the camera is off during eclipse and uses 60 minutes of sunlight in a 96-minute orbit by default. Frame count is independent of camera duty. Eclipse demand includes documented loads. The battery rating is nominal. {budget.batteryWh<budget.knownEclipseEnergyWh?'Known eclipse demand exceeds the installed nominal battery rating.':'Usable battery energy remains unverified.'} The ICEPS specification lists 50 W continuous output. Its input consumption depends on the selected configuration and remains unverified.</p>
   </article>
   <article className="pd-budget-card">
    <header><span>RF LINK BUDGET</span><h4>IST ground station</h4></header>
    <div className="pd-budget-result"><strong aria-live="polite">{link.available?fmt(budget.marginDb,2):'—'} <small>{link.available?'dB margin':''}</small></strong><span className={link.operationalAvailable&&budget.marginDb>=0?'pd-budget-positive':'pd-budget-deficit'}>{link.available?(link.batteryAvailable?'At '+scenario.rangeKm.toLocaleString()+' km assumed slant range':'Battery absent; transfer capacity disabled'):'ICEPS core and antenna required'}</span></div>
    <BudgetEquation tex={String.raw`\begin{gathered}M=P_{\rm TX}+G_{\rm sc}+G_{\rm gs}\\-L_{\rm other}-L_{\rm FS}-P_{\rm threshold}\end{gathered}`}/>
    <div className="pd-budget-energy">
     <div><span>Transmitter assumption</span><b>{link.txDbm} dBm</b></div>
     <div><span>Installed antenna gain</span><b>{link.spacecraftGainDbi===null?'—':link.spacecraftGainDbi+' dBi'}</b></div>
     <div><span>Free-space loss</span><b>{fmt(budget.fsplDb,2)} dB</b></div>
     <div><span>Received power</span><b>{budget.receivedDbm===null?'—':fmt(budget.receivedDbm,2)+' dBm'}</b></div>
    </div>
    <details><summary>Link equation and ground assumptions</summary><BudgetEquation tex={String.raw`L_{\rm FS}=32.44+20\log_{10}(f_{\rm MHz})+20\log_{10}(d_{\rm km})`}/><p>Assumed ground antenna gain is {link.groundGainDbi} dBi, combined other losses are {link.otherLossDb} dB, and receiver threshold is {link.receiverThresholdDbm} dBm. The selected ICEPS radio option and IST receiver specification still need confirmation.</p><div className="pd-fields">{field('rangeKm','Reference slant range (km)',1,100000)}</div></details>
    <p className="pd-budget-note">{link.available?'The calculation uses the published KSPA-U boresight gain at the centre frequency.':'The selected assembly has no complete radio and antenna path.'} {link.available&&link.imageBytes>0&&'The +Z antenna and −Z camera use separate pointing attitudes in the model.'} The pass-by-pass capacity estimate is in <a href="#week-2/orbit">IST orbit analysis →</a></p>
   </article>
   <article className="pd-budget-card">
    <header><span>DATA BUDGET</span><h4>Image downlink</h4></header>
    <div className="pd-budget-result"><strong aria-live="polite">{link.imageBytes===0?'—':budget.passes??'—'} <small>{link.imageBytes>0&&budget.passes!==null?'ideal pass equivalents':''}</small></strong><span className="pd-budget-pending">{link.imageBytes===0?'Install a camera to generate image data':budget.passes===null?(link.batteryAvailable?'No image capacity at the assumed range':'Battery absent; transfer capacity disabled'):'For '+scenario.frames+' raw frame'+(scenario.frames===1?'':'s')}</span></div>
    <BudgetEquation tex={String.raw`\begin{gathered}B_{\rm image}=N_xN_yb\\C_{\rm image}=\max(0,C_{\rm pass}-B_{\rm status})\end{gathered}`}/>
    <div className="pd-budget-energy">
     <div><span>Selected camera frame</span><b>{link.imageBytes.toLocaleString()} B</b></div>
     <div><span>Planned image data</span><b>{budget.imageBytes.toLocaleString()} B</b></div>
     <div><span>Pass capacity at assumed range</span><b>{budget.capacityBytes.toLocaleString()} B</b></div>
     <div><span>Image bytes after status</span><b>{budget.imageCapacityBytes.toLocaleString()} B</b></div>
    </div>
    <details><summary>Acquisition and transfer assumptions</summary><div className="pd-fields">{field('frames','Frames planned',1,1000000)}{field('rateBps','Gross bit rate (bit/s)',1,100000000)}{field('efficiencyPct','Net transfer efficiency (%)',0,100)}{field('usableSeconds','Usable seconds per pass',1,3600)}{field('messageBytes','Status message (B)',0,1000000)}</div><p>One status message is reserved per pass. Capacity uses the assumed {scenario.rangeKm.toLocaleString()} km link range and {link.frequencyMHz} MHz frequency.</p></details>
    <p className="pd-budget-note">The pass-equivalent estimate assumes the same usable capacity on each pass. The <a href="#week-2/orbit">IST queue analysis →</a> uses the selected orbit’s individual contact windows.</p>
   </article>
  </div>
 </section>
 <section className="pd-section" id="pd-export"><div className="pd-section-title"><h3>Export engineering evidence</h3><button onClick={()=>{update({});H([]);S('P13');M('internal')}}>Reset candidate</button></div><div className="pd-toolbar"><button onClick={()=>download('NCDTL-premium-BOM.json',JSON.stringify({status:'unverified 1U candidate',parts,metrics,componentCad,assumptions:scenario,budgets:budget},null,2))}>Export configuration &amp; evidence JSON</button><button onClick={()=>download('NCDTL-premium-BOM.csv',['ID,Name,Qty,Mass allocation g,Envelope mm,Price low EUR,Price high EUR,Source,Status',...premiumParts.map(c=>[c.id,c.name,q[c.id]??c.qty,(q[c.id]??c.qty)*c.mass,c.dim.join(' x '),c.price?.[0]??'',c.price?.[1]??'',c.source,c.risk].map(v=>'"'+String(v).replaceAll('"','""')+'"').join(','))].join('\r\n'),'text/csv')}>Export component BOM CSV</button></div><p><a href="#week-2/readiness">Engineering readiness &amp; scientific audit →</a></p><p className="pd-small">The OBJ export contains nominal geometry. Use the component inspector to review supplier geometry and outstanding fit checks.</p></section></article>;
}
