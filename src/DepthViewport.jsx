import React,{useEffect,useRef,useState} from 'react';
import {drawSoftware} from './visual-render.js';
export default function DepthViewport({faces,onReady}){
 const gpuRef=useRef(null),cpuRef=useRef(null),renderer=useRef(null),latest=useRef(faces);latest.current=faces;const [mode,setMode]=useState('');
 useEffect(()=>{const canvas=gpuRef.current,cpu=cpuRef.current;let gl,program,buf,observer,disposed=false,lost=null;
  const fit=(el)=>{const box=el.parentElement.getBoundingClientRect(),d=Math.min(window.devicePixelRatio||1,1.5),w=Math.max(1,Math.min(1440,Math.round(box.width*d))),h=Math.max(1,Math.min(1040,Math.round(box.height*d)));if(el.width!==w||el.height!==h){el.width=w;el.height=h;}return [w,h]};
  const choose=v=>{if(!disposed){setMode(v);onReady(v)}};
  const software=()=>{renderer.current=()=>{if(disposed)return;fit(cpu);try{if(!drawSoftware(cpu,latest.current))choose('')}catch{choose('')}};choose('software');renderer.current()};
  try{
   gl=canvas.getContext('webgl',{alpha:true,antialias:true,depth:true});if(!gl)throw Error('WebGL unavailable');
   const shader=(type,src)=>{const s=gl.createShader(type);gl.shaderSource(s,src);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s};
   const vert=shader(gl.VERTEX_SHADER,'attribute vec3 p;attribute vec3 c;varying vec3 color;void main(){gl_Position=vec4(p,1.0);color=c;}'),frag=shader(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 color;void main(){gl_FragColor=vec4(color,1.0);}');
   program=gl.createProgram();gl.attachShader(program,vert);gl.attachShader(program,frag);gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));gl.deleteShader(vert);gl.deleteShader(frag);buf=gl.createBuffer();const pos=gl.getAttribLocation(program,'p'),col=gl.getAttribLocation(program,'c');
   renderer.current=()=>{if(disposed||gl.isContextLost())return;const [w,h]=fit(canvas),scale=Math.min(w/780,h/560);gl.viewport(0,0,w,h);gl.clearColor(0,0,0,0);gl.clearDepth(1);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);let max=1;for(const f of latest.current)for(const p of f.pts)max=Math.max(max,Math.abs(p[2]));const vertices=[];for(const f of latest.current){const c=f.fill.slice(1).match(/../g).map(x=>parseInt(x,16)/255);for(let i=1;i+1<f.pts.length;i++)for(const v of [f.pts[0],f.pts[i],f.pts[i+1]])vertices.push((v[0]-390)*scale*2/w,(280-v[1])*scale*2/h,-v[2]/(max*1.01),...c)}gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.DYNAMIC_DRAW);gl.enableVertexAttribArray(pos);gl.enableVertexAttribArray(col);gl.vertexAttribPointer(pos,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(col,3,gl.FLOAT,false,24,12);gl.drawArrays(gl.TRIANGLES,0,vertices.length/6);};
   lost=e=>{e.preventDefault();software()};canvas.addEventListener('webglcontextlost',lost);choose('webgl');renderer.current();
  }catch{software()}
  observer=new ResizeObserver(()=>renderer.current?.());observer.observe(canvas.parentElement);
  return()=>{disposed=true;observer?.disconnect();if(lost)canvas.removeEventListener('webglcontextlost',lost);if(gl&&buf)gl.deleteBuffer(buf);if(gl&&program)gl.deleteProgram(program);renderer.current=null};
 },[onReady]);useEffect(()=>{renderer.current?.()},[faces]);return <><canvas ref={gpuRef} className="pd-depth-canvas" hidden={mode!=='webgl'} aria-hidden="true"/><canvas ref={cpuRef} className="pd-depth-canvas" hidden={mode!=='software'} aria-hidden="true"/></>;
}
