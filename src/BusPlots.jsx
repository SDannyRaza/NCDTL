import React,{useEffect,useMemo,useRef,useState} from 'react';
import {worldMesh} from './premium-geometry.js';
import {turn} from './bus-physics.js';

const palette=['#8ae2db','#f5be83','#92baff','#cfadf3'];
export const display=(n,d=2)=>Number.isFinite(n)?n.toLocaleString('en',{maximumFractionDigits:d}):'—';
export const elapsed=t=>[Math.floor(t/3600),Math.floor(t/60)%60,t%60].map(x=>String(x).padStart(2,'0')).join(':');
const windowChannels=[['eclipse','Earth shadow'],['pakistan_window','Pakistan imaging'],['station_visible','Station visibility']];
export function OrbitWindows({result,time,onSeek}) {
  const tracks=useMemo(()=>windowChannels.map(([key])=>{
    const intervals=[],samples=result.columns[key];
    for(let t=0;t<result.duration;t++)if(samples[t]){
      const start=t;while(t+1<result.duration && samples[t+1])t++;
      intervals.push([start,t+1]);
    }
    return intervals;
  }),[result]);
  return <div className="bus-windows" aria-label="Orbital environment and access windows">{windowChannels.map(([key,label],i)=><div key={key}>
    <span>{label}</span><div className="bus-window-track">
      {tracks[i].map(([a,b])=><button key={a} style={{left:(100*a/result.duration)+'%',width:(100*(b-a)/result.duration)+'%',background:palette[i]}}
        title={label+' · '+elapsed(a)+' – '+elapsed(b)} aria-label={label+' starting at '+elapsed(a)} onClick={()=>onSeek(a)}/>)}
      {!tracks[i].length&&<small>No window in this run</small>}<i style={{left:100*time/result.duration+'%'}}/>
    </div></div>)}</div>;
}
const channels=(...entries)=>entries;
export const plotGroups={
  'Overview':[
    ['Electrical balance','W',channels(['bus_W','Generation'],['demand_W','Demand'])],
    ['Battery reserve','%',channels(['soc_pct','State of charge'])],
    ['Thermal response','°C',channels(['structure_C','Structure'],['battery_C','Battery'])],
    ['Nadir tracking','°',channels(['pointing_deg','Boresight error'])]],
  'Solar & EPS':[
    ['Body-mounted solar faces','W',channels(['face1_W','−Y'],['face2_W','+Y'],['face3_W','−X'],['face4_W','+X'])],
    ['Power distribution','W',channels(['array_W','Array'],['bus_W','Bus'],['served_W','Served load'])],
    ['Power accounting','W',channels(['loss_W','Losses'],['curtailed_W','Curtailed'],['unmet_W','Unserved'])],
    ['Stored energy','Wh',channels(['battery_Wh','Battery'])],
    ['Battery charge and discharge','W',channels(['battery_rate_W','Stored energy rate'])]],
  'Thermal':[
    ['Node temperatures','°C',channels(['structure_C','Structure'],['battery_C','Battery'])],
    ['Thermal exchange','W',channels(['solar_heat_W','Absorbed Sun'],['radiation_W','Radiated'],['conduction_W','Structure to battery'])],
    ['Internal heating','W',channels(['internal_heat_W','Structure'],['battery_heat_W','Battery loss'])]],
  'ADCS & sensors':[
    ['Attitude tracking','°',channels(['pointing_deg','Nadir'],['target_error_deg','Control target'])],
    ['Virtual gyroscope','rad/s',channels(...['X','Y','Z'].map(k=>['gyro_'+k+'_rad_s',k]))],
    ['Wheel momentum','mN·m·s',channels(...['X','Y','Z'].map(k=>['wheel_'+k+'_mNms',k]))],
    ['Wheel torque on bus','µN·m',channels(...['X','Y','Z'].map(k=>['wheel_bus_'+k+'_uNm',k]))],
    ['Magnetometer','µT',channels(...['X','Y','Z'].map(k=>['field_'+k+'_uT',k]))],
    ['Magnetic torque','µN·m',channels(...['X','Y','Z'].map(k=>['rod_'+k+'_uNm',k]))]],
  'OBC & mission':[
    ['Onboard computer and payload','W',channels(['obc_served_W','ICEPS core'],['camera_W','XCAM'],['adcs_W','VAC02'])],
    ['Ground-station geometry','°',channels(['elevation_deg','Station elevation'],['antenna_angle_deg','Patch off-axis'])],
    ['Acquisition windows','0 / 1',channels(['station_visible','Radio visibility'],['pakistan_window','Pakistan imaging'])],
    ['Onboard computer uptime','s',channels(['uptime_s','Powered time since restart'])],
    ['Station slant range','km',channels(['range_km','Line of sight distance'])]],
  'Antenna & RF':[
    ['Ground-station elevation','°',channels(['elevation_deg','Station elevation'])],
    ['Antenna pointing geometry','°',channels(['antenna_angle_deg','Patch off-axis'])],
    ['Boresight RF margin · estimate','dB',channels(['margin_dB','Boresight margin'])],
    ['Free-space path loss','dB',channels(['path_loss_dB','Free-space loss'])]],
};
function makePlot(columns,series,start,end) {
  const stride=Math.max(1,Math.ceil((end-start)/230));
  let min=Infinity,max=-Infinity;
  const seriesPoints=series.map(([key])=>{
    const values=columns[key],points=[];
    for(let t=start;t<=end;) {
      let lo=-1,hi=-1;
      const stop=Math.min(end,t+stride-1);
      for(let i=t;i<=stop;i++) {
        if(!Number.isFinite(values[i]))continue;
        if(lo<0||values[i]<values[lo])lo=i;
        if(hi<0||values[i]>values[hi])hi=i;
      }
      if(lo<0)points.push(null);
      else {
        min=Math.min(min,values[lo]);max=Math.max(max,values[hi]);
        for(const i of [...new Set([t,Math.min(lo,hi),Math.max(lo,hi),stop])])
          points.push(Number.isFinite(values[i])?[i,values[i]]:null);
      }
      t=stop+1;
    }
    return points;
  });
  const hasData=Number.isFinite(min);
  if(!hasData){min=0;max=1;}
  const pad=max===min ? Math.max(.01,Math.abs(max)*.03) : (max-min)*.08;
  min-=pad;max+=pad;
  const y=v=>110-98*(v-min)/(max-min),x=t=>50+410*(t-start)/(end-start||1);
  const paths=seriesPoints.map(points=>{
    let move=true;
    return points.map(point=>{
      if(!point){move=true;return '';}
      const op=move?'M':'L';move=false;return op+x(point[0]).toFixed(2)+' '+y(point[1]).toFixed(2);
    }).join('');
  });
  const shadow=[];
  for(let t=start;t<=end;t++)if(columns.eclipse[t]){
    const entry=t;while(t<end && columns.eclipse[t+1])t++;
    shadow.push([x(entry),Math.max(1,x(t)-x(entry))]);
  }
  return {min,max,paths,shadow,x,y,hasData};
}
export function Trace({result,definition,time,start,end,onSeek}) {
  const [title,unit,series]=definition;
  const plot=useMemo(()=>makePlot(result.columns,series,start,end),[result,series,start,end]);
  const active=plot.x(time);
  return <article className="bus-trace"><header><h4>{title}</h4><span>{unit}</span></header>
    <svg viewBox="0 0 480 138" role="img" tabIndex={0} aria-label={title+' over elapsed mission time, '+unit+'. Use arrow keys to move the mission cursor.'}
      onKeyDown={event=>{
        const offset={ArrowLeft:-1,ArrowRight:1,PageUp:60,PageDown:-60}[event.key];
        if(offset===undefined&&event.key!=='Home'&&event.key!=='End')return;
        event.preventDefault();
        onSeek(event.key==='Home'?start:event.key==='End'?end:Math.min(end,Math.max(start,time+offset)));
      }}
      onClick={e=>{const matrix=e.currentTarget.getScreenCTM();if(!matrix)return;
        const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
        onSeek(Math.min(end,Math.max(start,Math.round(start+(p.x-50)*(end-start)/410))));}}>
      {plot.shadow.map(([x,w])=><rect key={x} x={x} y="9" width={w} height="104" fill="#34455e" opacity=".5"/>)}
      {[0,.5,1].map(f=>{const y=110-98*f;return <g key={f}><line x1="50" x2="460" y1={y} y2={y} stroke="#345160" strokeDasharray="2 5"/><text x="45" y={y+3} textAnchor="end">{display(plot.min+(plot.max-plot.min)*f,3)}</text></g>;})}
      {plot.paths.map((d,i)=><path key={i} d={d} stroke={palette[i]} strokeWidth="2" fill="none"/>)}
      <line x1={active} x2={active} y1="9" y2="113" stroke="#e3f5ff" strokeDasharray="4 3"/>
      {series.map(([key],i)=>Number.isFinite(result.columns[key][time])&&<circle key={key} cx={active} cy={plot.y(result.columns[key][time])} r="3.5" fill={palette[i]}/>)}
      <text x="50" y="132">{display(start/60,1)} min</text><text x="460" y="132" textAnchor="end">{display(end/60,1)} min</text>
      {!plot.hasData&&<text x="255" y="62" textAnchor="middle">No valid samples in this interval</text>}
    </svg>
    <div className="bus-legend">{series.map(([key,label],i)=><span key={key}><i style={{background:palette[i]}}/>{label} <b>{display(result.columns[key][time],3)}</b></span>)}</div>
  </article>;
}

export function AttitudeView({parts,q}) {
  const ref=useRef(null),[yaw,setYaw]=useState(-35);
  const faces=useMemo(()=>parts.flatMap(p=>worldMesh(p)),[parts]);
  useEffect(()=>{
    const ctx=ref.current.getContext('2d');if(!ctx)return;
    ctx.clearRect(0,0,360,240);
    const a=yaw*Math.PI/180,c=Math.cos(a),s=Math.sin(a);
    const basis=[[1,0,0],[0,1,0],[0,0,1]].map(v=>turn(q,v));
    const project=v=>{
      const [x,y,z]=[0,1,2].map(i=>basis.reduce((sum,b,j)=>sum+b[i]*v[j],0));
      const depth=s*x+c*y;
      return [180+1.34*(c*x-s*y),118-1.34*(.34*depth+.94*z),.94*depth-.34*z];
    };
    const sorted=faces.map(f=>{const pts=f.v.map(project);return {pts,color:f.color,z:pts.reduce((sum,p)=>sum+p[2],0)/pts.length};}).sort((a,b)=>a.z-b.z);
    for(const f of sorted){ctx.fillStyle=f.color;ctx.beginPath();f.pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();}
  },[faces,q,yaw]);
  return <div className="bus-assembly"><canvas width="360" height="240" ref={ref} role="img" aria-label="Selected 1U assembly oriented by the simulated body-to-ECI quaternion"/>
    <label>View azimuth <input type="range" min="-180" max="180" value={yaw} onChange={e=>setYaw(+e.target.value)}/></label></div>;
}
