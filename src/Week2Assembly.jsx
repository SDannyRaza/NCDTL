import React,{useMemo,useState} from 'react';
import {componentRecords} from './week2-data.js';
import './week2-assembly.css';

// Body axes: +Z through the camera face, +X and +Y across the 100 mm cross-section.
// These are teaching-level bounding volumes and proposed mounting poses, not supplier CAD.
export const assemblyParts=[
 {id:'C01',name:'1U structure',size:[100,100,113.5],at:[0,0,0],kind:'frame',color:'#7bb9c5',status:'External reference envelope; internal rails unknown'},
 {id:'C02',name:'ICEPS2 Type A',size:[96,92,26.45],at:[0,0,-35],color:'#59c8b8',status:'D05-A envelope'},
 {id:'C03',name:'Integrated battery',kind:'child',parent:'C02',color:'#59c8b8',status:'Contained in C02; separate envelope and mass not counted'},
 {id:'C04',name:'Body panels',size:[100,2,100],at:[0,-51,0],kind:'external',color:'#3b93cf',status:'Panel thickness and mounts are schematic'},
 {id:'C05',name:'iOBC',size:[96,90,12.4],at:[0,0,-14],color:'#b18be4',status:'D05-A envelope'},
 {id:'C06',name:'CW0017 wheels',size:[28,28,26],at:[28,28,26],color:'#e9a65b',status:'Three proposed orthogonal mounting positions'},
 {id:'C07',name:'CR0002 rods',size:[10.5,47,10.5],at:[43,0,45],color:'#e6ca76',status:'Three proposed magnetic actuator positions'},
 {id:'C08',name:'CubeADCS Core',kind:'unknown',color:'#e6ca76',status:'Mass and exact envelope unavailable; cannot certify fit'},
 {id:'C09',name:'TRXVU radio',size:[90,95,15],at:[0,0,2],color:'#db879f',status:'D05-A envelope'},
 {id:'C10',name:'VHF/UHF antenna',size:[98,98,7],at:[0,0,-60],kind:'external',color:'#edba67',status:'External stowed plate; deployment clearance unverified'},
 {id:'C11',name:'KissCAM V2.0',size:[38,20,17],at:[0,0,44],color:'#79e2d5',status:'D05-A camera body; lens clearance unverified'},
 {id:'AUX',name:'Harness and brackets',kind:'unknown',color:'#a9b9c8',status:'100 g allocation; geometry is not yet defined'}
];
const wheelPositions=[[28,28,26],[-28,28,26],[28,-28,26]];
const rodPositions=[{at:[43,0,45],size:[10.5,47,10.5]},{at:[-43,0,45],size:[10.5,47,10.5]},{at:[0,-43,45],size:[47,10.5,10.5]}];
const panelPositions=[{at:[0,-51,0],size:[100,2,100]},{at:[51,0,0],size:[2,100,100]},{at:[0,51,0],size:[100,2,100]},{at:[-51,0,0],size:[2,100,100]}];
const defaultQty={C01:1,C02:1,C03:1,C04:4,C05:1,C06:3,C07:3,C08:1,C09:1,C10:1,C11:1,AUX:1};
export function assemblyInstances(quantities=defaultQty){
 const instances=[];
 for(const part of assemblyParts){
  const count=Math.max(0,Math.floor(Number(quantities[part.id]??defaultQty[part.id])||0));
  for(let i=0;i<count;i++){
   const placement=part.id==='C04'?panelPositions[i]:part.id==='C06'?{at:wheelPositions[i],size:part.size}:part.id==='C07'?rodPositions[i]:{at:part.at,size:part.size};
   instances.push({...part,instanceId:`${part.id}-${String(i+1).padStart(2,'0')}`,at:placement?.at,size:placement?.size,placed:Boolean(placement?.at&&placement?.size)});
  }
 }
 return instances;
}
const intersects=(a,b)=>[0,1,2].every(k=>Math.abs(a.at[k]-b.at[k])<(a.size[k]+b.size[k])/2-.01);
export function assessAssembly(instances){
 const structural=instances.filter(p=>p.placed&&p.kind!=='frame'&&p.kind!=='external');
 const outside=structural.filter(p=>[0,1,2].some(k=>Math.abs(p.at[k])+p.size[k]/2>[50,50,56.75][k]+.01));
 const overlaps=[];for(let i=0;i<structural.length;i++)for(let j=i+1;j<structural.length;j++)if(intersects(structural[i],structural[j]))overlaps.push(`${structural[i].instanceId} / ${structural[j].instanceId}`);
 const unplaced=instances.filter(p=>!p.placed&&p.kind!=='child');
 return {outside:outside.map(p=>p.instanceId),overlaps,unplaced:unplaced.map(p=>p.instanceId),unknown:instances.filter(p=>p.kind==='unknown'||p.kind==='child').map(p=>p.instanceId)};
}
const corners=(p,offset)=>{
 const [x,y,z]=p.at,[w,d,h]=p.size,ex=offset[0],ey=offset[1],ez=offset[2];
 return [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(([sx,sy,sz])=>[x+sx*w/2+ex,y+sy*d/2+ey,z+sz*h/2+ez]);
};
const faceIndices=[[0,1,2,3],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
export function assemblyObj(instances){
 let n=0;const lines=['# NCDTL Task 02 schematic bounding volumes','# Body frame +Z camera face; units millimetres; proposed poses, not supplier CAD'];
 for(const part of instances.filter(p=>p.placed)){
  lines.push(`o ${part.instanceId}`);
  for(const vertex of corners(part,[0,0,0]))lines.push(`v ${vertex.join(' ')}`);
  if(part.kind==='frame')for(const [a,b] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]])lines.push(`l ${n+a+1} ${n+b+1}`);
  else for(const face of faceIndices)lines.push(`f ${face.map(k=>n+k+1).join(' ')}`);
  n+=8;
 }
 return lines.join('\n')+'\n';
}
function download(name,content,mime){const url=URL.createObjectURL(new Blob([content],{type:mime})),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
function transform(point,yaw,pitch,zoom){
 const [x,y,z]=point,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const xx=x*cy-y*sy,yy=x*sy+y*cy,depth=yy*cp-z*sp,zz=yy*sp+z*cp;
 const factor=2.3*zoom*(1-depth/1000);
 return {x:370+xx*factor,y:260-zz*factor,depth};
}
function explodedOffset(p,mode){if(mode!=='exploded')return [0,0,0];if(p.id==='C04')return p.at.map((n,i)=>i<2?Math.sign(n)*24:0);if(p.id==='C10')return [0,0,-45];if(p.id==='C11')return [0,0,48];if(p.id==='C06'||p.id==='C07')return [Math.sign(p.at[0])*18,Math.sign(p.at[1])*18,15];if(p.id==='C02')return [0,0,-35];if(p.id==='C05')return [0,0,-12];if(p.id==='C09')return [0,0,20];return [0,0,0]}
function modelFaces(instances,mode,hidden,yaw,pitch,zoom){const faces=[],edges=[];
 for(const p of instances){if(hidden.includes(p.id)||!p.placed)continue;
  if(mode==='internal'&&(p.id==='C04'||p.id==='C10'))continue;
  const world=corners(p,explodedOffset(p,mode)),pts=world.map(v=>transform(v,yaw,pitch,zoom));
  if(p.kind==='frame'){for(const [a,b] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]])edges.push({id:p.instanceId,a:pts[a],b:pts[b]});continue;}
  for(let i=0;i<6;i++){const v=faceIndices[i],depth=v.reduce((s,k)=>s+pts[k].depth,0)/4;faces.push({id:p.id,instanceId:p.instanceId,points:v.map(k=>`${pts[k].x.toFixed(1)},${pts[k].y.toFixed(1)}`).join(' '),depth,color:p.color,opacity:mode==='internal'?.62:p.kind==='external'?.62:.79,face:i});}
 }
 return {faces:faces.sort((a,b)=>b.depth-a.depth),edges};
}
export default function Week2Assembly({configuration}){
 const [mode,setMode]=useState('assembled'),[yaw,setYaw]=useState(-.55),[pitch,setPitch]=useState(.47),[zoom,setZoom]=useState(1),[selected,setSelected]=useState('C11'),[hidden,setHidden]=useState([]);
 const [drag,setDrag]=useState(null),instances=useMemo(()=>assemblyInstances(configuration?.quantities),[configuration?.quantities]);
 const assessment=useMemo(()=>assessAssembly(instances),[instances]);
 const {faces,edges}=useMemo(()=>modelFaces(instances,mode,hidden,yaw,pitch,zoom),[instances,mode,hidden,yaw,pitch,zoom]);
 const selectedPart=assemblyParts.find(p=>p.id===selected),selectedRecord=componentRecords.find(p=>p.id===selected),quantity=instances.filter(p=>p.id===selected).length;
 const origin=transform([0,0,0],yaw,pitch,zoom),axes=[['+X',[70,0,0],'#f8b577'],['+Y',[0,70,0],'#9cafff'],['+Z',[0,0,75],'#82e6d7']].map(([label,v,color])=>({label,...transform(v,yaw,pitch,zoom),color}));
 const toggleHidden=id=>setHidden(h=>h.includes(id)?h.filter(x=>x!==id):[...h,id]);
 return <article className="week2-assembly" aria-labelledby="assembly-title">
  <header className="w2-section-head"><div className="kicker">TASK 02 / ENGINEERING GEOMETRY</div><h2 id="assembly-title">Interactive 1U spacecraft assembly</h2><p>Rotate the bounding-volume model, inspect a component and switch between assembled, internal and exploded views. Body axes use millimetres. Proposed poses are learning assumptions pending supplier CAD and a verified mounting layout.</p></header>
  <div className="w2-assembly-layout"><div className="w2-viewer"><div className="w2-viewer-toolbar" role="group" aria-label="Assembly view">{['assembled','internal','exploded'].map(v=><button key={v} className={mode===v?'active':''} aria-pressed={mode===v} onClick={()=>setMode(v)}>{v[0].toUpperCase()+v.slice(1)}</button>)}<button onClick={()=>{setYaw(-.55);setPitch(.47);setZoom(1)}}>Reset view</button></div>
    <svg viewBox="0 0 740 520" role="img" aria-label="Rotatable three-dimensional spacecraft component envelope model" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);setDrag([e.clientX,e.clientY,yaw,pitch])}} onPointerMove={e=>{if(!drag)return;setYaw(drag[2]+(e.clientX-drag[0])*.008);setPitch(Math.max(-1.25,Math.min(1.25,drag[3]+(e.clientY-drag[1])*.008)))}} onPointerUp={()=>setDrag(null)} onPointerCancel={()=>setDrag(null)} onWheel={e=>{e.preventDefault();setZoom(z=>Math.max(.55,Math.min(1.7,z-e.deltaY*.001)))}}>
      <defs><radialGradient id="w2-space"><stop stopColor="#17445a"/><stop offset="1" stopColor="#091725"/></radialGradient></defs><rect width="740" height="520" fill="url(#w2-space)" rx="18"/><circle cx="370" cy="260" r="175" fill="none" stroke="#33576c" strokeDasharray="3 8"/>
      {axes.map(a=><g key={a.label}><line x1={origin.x} y1={origin.y} x2={a.x} y2={a.y} stroke={a.color} strokeWidth="2"/><text x={a.x+6} y={a.y-5} fill={a.color} fontSize="13" fontWeight="700">{a.label}</text></g>)}
      {faces.map((f,j)=><polygon key={`${f.instanceId}-${f.face}-${j}`} points={f.points} fill={f.color} fillOpacity={selected===f.id?Math.min(1,f.opacity+.15):f.opacity} stroke={selected===f.id?'#ffffff':'#142635'} strokeWidth={selected===f.id?2:1} tabIndex={0} role="button" aria-label={`Select ${f.instanceId}`} onClick={()=>setSelected(f.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();setSelected(f.id)}}}><title>{f.instanceId} · {assemblyParts.find(p=>p.id===f.id)?.name}</title></polygon>)}
      {edges.map((e,j)=><line key={j} x1={e.a.x} y1={e.a.y} x2={e.b.x} y2={e.b.y} stroke="#93c7d2" strokeOpacity={mode==='internal'?.35:.78} strokeWidth="1.6"/>)}
      <text x="22" y="36" fill="#b8d9e4" fontSize="13">Drag to rotate · scroll or use zoom control</text><text x="22" y="495" fill="#a9c4d2" fontSize="12">Bounding volumes · proposed poses · not flight CAD</text>
    </svg><label className="w2-zoom">Zoom <input type="range" min="0.55" max="1.7" step="0.01" value={zoom} onChange={e=>setZoom(+e.target.value)}/><span>{Math.round(zoom*100)}%</span></label><div className="w2-model-export"><button onClick={()=>download('NCDTL-W02-envelope-model.obj',assemblyObj(instances),'text/plain')}>Export envelope OBJ</button><button onClick={()=>download('NCDTL-W02-mount-poses.json',JSON.stringify({schema:'NCDTL-W02-envelope-v1',bodyFrame:'+Z camera face',units:'mm',geometryLevel:'schematic bounding volumes',instances:instances.map(({id,instanceId,at,size,placed,status})=>({id,instanceId,centerMm:at??null,sizeMm:size??null,placed,status}))},null,2),'application/json')}>Export poses JSON</button></div></div>
    <aside className="w2-inspector"><div className="kicker">SELECTED COMPONENT</div><h3>{selected} · {selectedPart.name}</h3><p>{selectedPart.status}</p><dl><div><dt>Instances</dt><dd>{quantity}</dd></div><div><dt>Envelope</dt><dd>{selectedPart.size?selectedPart.size.join(' × ')+' mm':'Unknown / included in parent'}</dd></div><div><dt>Geometry evidence</dt><dd>{selectedPart.kind==='unknown'?'Unresolved':selectedPart.kind==='child'?'Child of C02':selectedPart.kind==='external'?'Schematic external mount':'D05-A size; pose proposed'}</dd></div><div><dt>Power ports</dt><dd>{selectedRecord?.powerPorts.join('; ')||'none recorded'}</dd></div><div><dt>Data / RF</dt><dd>{selectedRecord?.dataPorts.join('; ')||'none recorded'}</dd></div><div><dt>Mounting</dt><dd>{selected==='C11'?'Four M2 holes per V2 datasheet; pose and lens clearance proposed':'Exact hole pattern or rail interface needs supplier drawing'}</dd></div></dl><p className="w2-inspector-note">Select a shape or component row to inspect it. Hide parts to inspect internal placement.</p><div className="w2-part-list" aria-label="Assembly components">{assemblyParts.map(p=><div className="w2-part-row" key={p.id}><button className={selected===p.id?'active':''} onClick={()=>setSelected(p.id)}><span className="w2-part-dot" style={{background:p.color}}/>{p.id} <span>{p.name}</span></button><label><input aria-label={`Show ${p.id}`} type="checkbox" checked={!hidden.includes(p.id)} onChange={()=>toggleHidden(p.id)}/></label></div>)}</div></aside></div>
  <section className="w2-fit" aria-label="Fit and clearance checks"><h3>Fit and clearance checks</h3><p>Reference external structure: 100 × 100 × 113.5 mm. The test checks simple axis-aligned envelopes at proposed assembled poses. Rails, PCB connectors, lens focus, harness bend radii and deployment volumes need supplier drawings.</p><div className="w2-fit-grid"><div><strong>{assessment.outside.length?'FAIL':'PASS'}</strong><span>Internal parts outside external envelope</span><small>{assessment.outside.join(', ')||'None in proposed pose'}</small></div><div><strong>{assessment.overlaps.length?'REVIEW':'PASS'}</strong><span>Bounding-volume overlaps</span><small>{assessment.overlaps.join(', ')||'None among placed internal envelopes'}</small></div><div><strong>OPEN</strong><span>Unverified geometry</span><small>{[...assessment.unknown,...assessment.unplaced].join(', ')||'None'}</small></div></div><p className="w2-caution">A bounding-envelope pass does not establish mechanical accommodation. C08 controller dimensions, battery integration, camera lens clearance, panel/antenna deployment and connector space remain open.</p></section>
 </article>;
}
