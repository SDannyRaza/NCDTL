import React, {useEffect, useRef, useState} from 'react';
import {pickFace} from './visual-render.js';
import {drawOrbitalGroundMap} from './orbital-ground-map.js';
import {opticalFootprint} from './optical-footprint.js';
import {IST, lookVector} from './ground-station/access.js';
import './shared-orbital-ui.css';

const verts = [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
const faceIndices = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
const colors = {site: '#426575', roof: '#7095a4', base: '#294352', mount: '#7f9ca4', vhf: '#a2e8e1', uhf: '#f1c483'};

function makeScene(az, el) {
  const objects = [];
  function box(part, color, center, size, transform = x => x) {
    const points = verts.map(v => transform(v.map((n, j) => center[j] + n * size[j] / 2)));
    faceIndices.forEach((face,i)=>objects.push({part,color,light:[.45,1,.72,.87,.55,.66][i],points:face.map(j=>points[j])}));
  }
  box('site',colors.base,[0,0,-.33],[15,13,.5]);
  box('site',colors.site,[0,0,1],[9.8,6.8,2.1]);
  box('site',colors.roof,[0,0,2.12],[10,7,.2]);
  box('site','#233c51',[0,-3.44,.86],[2.1,.12,1.7]);
  for(const x of [-3,3]) box('site','#1b384c',[x,-3.44,1.04],[1.9,.12,.8]);
  box('mount',colors.mount,[0,0,3.05],[.25,.25,1.8]);
  box('mount','#354d5a',[0,0,3.96],[.64,.64,.52]);
  const a=az*Math.PI/180, e=el*Math.PI/180;
  const forward=lookVector(az,el), lateral=[Math.cos(a),-Math.sin(a),0];
  const up=[-Math.sin(a)*Math.sin(e),-Math.cos(a)*Math.sin(e),Math.cos(e)];
  const mountSpace=([x,y,z])=>forward.map((f,i)=>x*lateral[i]+y*f+z*up[i]+(i===2?4.05:0));
  box('mount',colors.mount,[0,0,0],[8,.14,.14],mountSpace);
  for (const x of [-1.05,1.05]) box('mount',colors.mount,[x,0,0],[.14,.14,3.5],mountSpace);
  function yagi(part, x, z, boom, spread, pairs) {
    box(part,colors[part],[x,0,z],[.075,boom,.075],mountSpace);
    for(let i=0;i<pairs;i++){
      const y=boom*((i+.1)/(pairs-1)-.48), width=spread*(1-.31*i/(pairs-1));
      const d=part==='uhf'?.062:.073;
      box(part,colors[part],[x,y,z],[width,d,d],mountSpace);
      box(part,colors[part],[x,y+.025,z],[d,d,width],mountSpace);
    }
  }
  for(const x of [-3.65,3.65]) yagi('vhf',x,0,5.65,1.02,11);
  for(const x of [-1.05,1.05]) for(const z of [-.9,.9]) yagi('uhf',x,z,5.8,.34,21);
  return objects;
}

export function GroundStationScene({az,el,selected,onSelect}) {
  const canvas=useRef(null), faces=useRef([]), drag=useRef(null);
  const [camera,setCamera]=useState({yaw:34,elevation:25,zoom:1});
  useEffect(()=>{
    const ctx=canvas.current.getContext('2d');
    const {yaw,elevation,zoom}=camera;
    const a=yaw*Math.PI/180,b=elevation*Math.PI/180;
    const project=([x,y,z])=>{
      const u=x*Math.cos(a)-y*Math.sin(a), v=x*Math.sin(a)+y*Math.cos(a), h=z-2.2;
      return [450+u*44*zoom,238-(v*Math.sin(b)+h*Math.cos(b))*44*zoom,
        h*Math.sin(b)-v*Math.cos(b)];
    };
    ctx.clearRect(0,0,900,490);
    ctx.strokeStyle='#274455';
    ctx.lineWidth=1;
    for(let i=-12;i<=12;i++){
      for (const [p,q] of [[[i,-12,-.62],[i,12,-.62]],[[-12,i,-.62],[12,i,-.62]]]) {
        const x=project(p),y=project(q);
        ctx.beginPath();ctx.moveTo(x[0],x[1]);ctx.lineTo(y[0],y[1]);ctx.stroke();
      }
    }
    faces.current=makeScene(az,el).map(face=>({...face,pts:face.points.map(project)}));
    const depth=face=>face.pts.reduce((s,p)=>s+p[2],0)/face.pts.length;
    [...faces.current].sort((x,y)=>depth(x)-depth(y)).forEach(face=>{
      ctx.beginPath();face.pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
      ctx.fillStyle=face.color;ctx.globalAlpha=1;ctx.fill();
      ctx.fillStyle=`rgba(3,17,27,${1-face.light})`;ctx.fill();
      if(face.part===selected){ctx.strokeStyle='#a9f0e6';ctx.lineWidth=.75;ctx.stroke();}
    });
  },[az,el,camera,selected]);
  return <div className="shared-facility">
    <canvas width="900" height="490" ref={canvas} aria-label="Interactive rooftop antenna model. Use the component buttons to inspect equipment."
      onPointerDown={event=>{
        if(event.pointerType==='touch')return;
        drag.current={x:event.clientX,y:event.clientY,...camera};event.currentTarget.setPointerCapture(event.pointerId);
      }}
      onPointerMove={event=>{
        if(!drag.current)return;
        const {x,y,yaw,elevation}=drag.current;
        setCamera(c=>({...c,yaw:yaw+(event.clientX-x)*.55,elevation:Math.max(8,Math.min(83,elevation+(event.clientY-y)*.38))}));
      }}
      onPointerCancel={()=>{drag.current=null;}}
      onPointerUp={event=>{
        const initial=drag.current;drag.current=null;
        if(initial&&Math.hypot(event.clientX-initial.x,event.clientY-initial.y)>5)return;
        const bounds=event.currentTarget.getBoundingClientRect();
        const part=pickFace(faces.current,(event.clientX-bounds.left)*900/bounds.width,(event.clientY-bounds.top)*490/bounds.height);
        if(part)onSelect(part);
      }}/>
    <div className="mission-view-tools">
      <button type="button" onClick={()=>setCamera(c=>({...c,yaw:c.yaw+30}))}>Rotate</button>
      <button type="button" onClick={()=>setCamera(c=>({...c,zoom:Math.min(1.65,c.zoom+.15)}))}>Zoom in</button>
      <button type="button" onClick={()=>setCamera({yaw:34,elevation:25,zoom:1})}>Reset view</button>
    </div>
  </div>;
}

export function GroundStationMap({columns,time,period,epoch,target,onFacility,station=IST,fov,tilt,hasCamera=true}) {
  const canvas=useRef(null);
  const [range,setRange]=useState('orbit');
  useEffect(()=>{
    const el=canvas.current;
    const at=t=>({g:[columns.ground_lat_deg[t],columns.ground_lon_deg[t],columns.altitude_km[t]],eclipse:columns.eclipse[t]});
    const periodHalf=range==='orbit'?Math.ceil(period/2):43200;
    const start=range==='all'?0:Math.max(0,time-periodHalf),end=range==='all'?columns.time_s.length-1:Math.min(columns.time_s.length-1,time+periodHalf);
    const position=['X','Y','Z'].map(axis=>columns['r_'+axis+'_km'][time]);
    const q=[0,1,2,3].map(i=>columns['q'+i][time]);
    const footprint=hasCamera?opticalFootprint(position,q,epoch+time*1000):null;
    function draw(){
      const {clientWidth:w,clientHeight:h}=el;if(!w||!h)return;
      const d=Math.min(window.devicePixelRatio||1,2);
      if(el.width!==Math.round(w*d)||el.height!==Math.round(h*d)){el.width=Math.round(w*d);el.height=Math.round(h*d);}
      const ctx=el.getContext('2d');ctx.setTransform(d,0,0,d,0,0);
      drawOrbitalGroundMap({ctx,w,h,at,index:time,start,end,station,target,fov:hasCamera?fov:undefined,tilt,footprint});
    }
    draw();const observer=new ResizeObserver(draw);observer.observe(el);
    return ()=>observer.disconnect();
  },[columns,time,period,epoch,target,range,station,fov,tilt,hasCamera]);
  return <div className="shared-ground-map">
    <div className="shared-ground-toolbar"><label>Ground-track range<select value={range} onChange={e=>setRange(e.target.value)}><option value="orbit">Current orbit</option><option value="24">24 hours</option><option value="all">Full simulation</option></select></label>{onFacility&&<button type="button" onClick={onFacility}>Inspect IST-GS-01 3D facility</button>}</div>
    <div className="shared-ground-canvas"><canvas ref={canvas} aria-label="World map, orbit ground track, optical footprint and communication station"
      onClick={onFacility?e=>{
        const rect=e.currentTarget.getBoundingClientRect();
        const x=(station.lon+180)/360*rect.width,y=(90-station.lat)/180*rect.height;
        if(Math.hypot(e.clientX-rect.left-x,e.clientY-rect.top-y)<20)onFacility();
      }:undefined}/>
      <div className="shared-ground-caption">WGS84 geodetic coordinates · Optical footprint follows simulated spacecraft attitude</div>
    </div>
    <div className="shared-ground-legend"><span>Sunlight</span><span>Eclipse</span><span>Optical footprint</span><span>Communication station</span></div>
  </div>;
}
