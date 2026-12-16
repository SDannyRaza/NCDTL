import React,{useId,useMemo} from 'react';
import {ORB} from './orbit.js';
import {cross,dot,unit} from './bus-physics.js';
import {eclipseStudy,pitchMilestones,stationStudy,thermalExperiment} from './bus-studies.js';
import {Trace,display,elapsed} from './BusPlots.jsx';

export function OrbitFigure({result,time}) {
  const gradient=useId();
  const c=result.columns;
  const {project,paths}=useMemo(()=>{
    const position=i=>[c.r_X_km[i],c.r_Y_km[i],c.r_Z_km[i]];
    const initial=unit(position(0)),normal=unit(cross(initial,position(60))),along=cross(normal,initial);
    const heading=.76;
    const project=i=>{
      const r=position(i),x=dot(r,initial),y=dot(r,along),scale=115/ORB.A;
      return [206+scale*(x*Math.cos(heading)-y*Math.sin(heading)),
        145-scale*(x*Math.sin(heading)+y*Math.cos(heading))];
    };
    const segments=[];
    const last=Math.min(result.duration,Math.round(result.period));
    let start=0;
    for(let i=1;i<=last;i++){
      if(i!==last && c.eclipse[i]===c.eclipse[start])continue;
      const points=[];
      for(let j=start;j<i;j+=20)points.push(project(j).join(','));
      points.push(project(i).join(','));
      segments.push({shadow:Boolean(c.eclipse[start]),points:points.join(' ')});
      start=i;
    }
    return {project,paths:segments};
  },[c,result.duration,result.period]);
  const [x,y]=project(time), color=c.eclipse[time]?'#a4b0e8':'#9cf5e6';
  return <figure className="bus-orbit">
    <svg viewBox="0 0 412 290" role="img" aria-label="Earth and the propagated spacecraft position in the initial orbital plane. Colored arcs mark sunlight and eclipse during the first orbit.">
      <defs><radialGradient id={gradient} cx=".32" cy=".32" r=".73"><stop stopColor="#27556d"/><stop offset=".74" stopColor="#102a42"/><stop offset="1" stopColor="#0b1729"/></radialGradient></defs>
      <circle cx="206" cy="145" r="115" fill={'url(#'+gradient+')'} stroke="#5086a1"/>
      <g fill="none" stroke="#92b4c8" opacity=".26"><ellipse cx="206" cy="145" rx="60" ry="115"/><ellipse cx="206" cy="145" rx="99" ry="115"/><ellipse cx="206" cy="145" rx="115" ry="47"/><ellipse cx="206" cy="145" rx="115" ry="89"/><path d="M91 145h230M206 30v230"/></g>
      {paths.map(({shadow,points},i)=><polyline key={i} points={points} fill="none" stroke={shadow?'#8995ca':'#77d9cd'} strokeWidth="2.5" strokeDasharray={shadow?'4 4':undefined}/>)}
      <line x1="206" y1="145" x2={x} y2={y} stroke={color} opacity=".5" strokeDasharray="3 5"/>
      <text x="206" y="149" textAnchor="middle">EARTH</text>
      <circle cx={x} cy={y} r="10" fill={color} opacity=".25"/><circle cx={x} cy={y} r="4.5" fill={color}/>
    </svg>
    <figcaption><span>First orbit in the initial ECI plane</span><span><b className="bus-light-key"/>Sunlight <b className="bus-shadow-key"/>Eclipse</span></figcaption>
  </figure>;
}

export function GuidedStudies({result,study,onStudy,onSeek,isIST}) {
  const eclipse=useMemo(()=>eclipseStudy(result),[result]);
  const station=useMemo(()=>stationStudy(result),[result]);
  const thermal=useMemo(()=>thermalExperiment(result,eclipse?.start??0),[result,eclipse]);
  const stations=isIST?'IST Islamabad':'Selected station';
  const cards=[
    {id:'eclipse',title:'Battery through eclipse',summary:eclipse?display((eclipse.end-eclipse.start)/60,1)+' min in shadow':'No eclipse in this run',
      metric:eclipse&&result.capacity?display(eclipse.withdrawal,3)+' Wh drawn':eclipse?'Battery absent':'Unavailable',available:Boolean(eclipse)},
    {id:'thermal',title:'Structure heat pulse',summary:'+2 W for 600 s',metric:thermal?'+'+display(thermal.delta,2)+' °C at 600 s':'Unavailable',available:Boolean(thermal)},
    {id:'station',title:stations+' visibility',summary:station?'Peak elevation '+display(station.elevation,1)+'°':'No pass above the mask',
      metric:station?display(station.end-station.start,0)+' s above mask':'Unavailable',available:Boolean(station)},
  ];
  const selected=cards.find(c=>c.id===study);
  const eclipseFit=eclipse&&result.capacity && result.columns.unmet_Wh[eclipse.end]-result.columns.unmet_Wh[eclipse.start]<1e-9;
  return <section className="bus-studies" aria-labelledby="bus-study-title">
    <h3 id="bus-study-title">Guided experiments</h3>
    <div className="bus-study-grid">{cards.map(card=><button key={card.id} type="button" aria-expanded={study===card.id}
      onClick={()=>onStudy(study===card.id?'':card.id)}>
      <span>{card.title}</span><strong>{card.metric}</strong><small>{card.summary}</small>
    </button>)}</div>
    {selected&&<div className="bus-study-detail">
      {study==='eclipse'&&eclipse&&<>
        <h4>Energy balance over the {eclipse.partialStart||eclipse.partialEnd?'observed part of the':'selected'} eclipse</h4>
        <p>From {elapsed(eclipse.start)} to {elapsed(eclipse.end)}, solar generation is zero. The bus serves an average of {display(eclipse.meanLoad,3)} W.
          {result.capacity? ' Summing battery withdrawal across the one-second intervals gives '+display(eclipse.withdrawal,3)+' Wh.':''}
          {eclipseFit?' The discharge efficiency accounts for the difference between battery withdrawal and energy delivered to the bus.':''}</p>
        <button onClick={()=>onSeek(eclipse.start,'Solar & EPS')}>Inspect eclipse entry</button>
        <button onClick={()=>onSeek(eclipse.end,'Solar & EPS')}>Inspect eclipse exit</button>
      </>}
      {study==='thermal'&&thermal&&<ThermalComparison result={result} thermal={thermal} onSeek={onSeek}/>}
      {study==='station'&&station&&<>
        <h4>Pass geometry at peak elevation</h4>
        <p>{stations} reaches {display(station.elevation,1)}° elevation at a slant range of {display(station.range,0)} km.
          {Number.isFinite(station.margin)?' The boresight RF margin estimate is '+display(station.margin,1)+' dB. Installed antenna gain versus angle is unresolved.':' RF margin is unavailable for the selected hardware or bus state.'}
          {(station.partialStart||station.partialEnd)?' The visibility window touches the run boundary.':''}</p>
        <button onClick={()=>onSeek(station.peak,'Antenna & RF')}>Inspect peak elevation</button>
      </>}
      {!selected.available&&<p>{selected.summary}.</p>}
    </div>}
  </section>;
}

export function PitchStory({result,time,onSeek}) {
  const milestones=useMemo(()=>pitchMilestones(result),[result]);
  if(!milestones)return <p role="alert">The pitch sequence is unavailable for this run. Inspect the events on the timeline.</p>;
  const {eclipse,imaging,station}=milestones;
  const middle=window=>Math.floor((window.start+window.end)/2);
  const utc=t=>new Date(result.epoch+t*1000).toISOString().slice(11,19);
  const firstRadioOnly=result.columns.pakistan_window.findIndex((access,t)=>t>=station.peak&&t<station.end&&!access);
  const stops=[
    {label:'Eclipse and battery',window:eclipse,second:middle(eclipse),channel:'Solar & EPS',
      value:display((eclipse.end-eclipse.start)/60,1)+' min in shadow',
      note:result.capacity?display(eclipse.withdrawal,3)+' Wh withdrawn':'Battery absent'},
    {label:'Pakistan imaging opportunity',window:imaging,second:middle(imaging),channel:'OBC & mission',
      value:elapsed(imaging.end-imaging.start)+' in reach',note:'Sunlit target geometry'},
    {label:'IST Islamabad visibility',window:station,second:firstRadioOnly<0?station.peak:firstRadioOnly,channel:'Antenna & RF',
      value:elapsed(station.end-station.start)+' above 10°',note:'Peak elevation '+display(station.elevation,1)+'°'},
  ];
  return <section className="bus-studies" aria-labelledby="bus-study-title">
    <h3 id="bus-study-title">Pitch sequence <small>· Select an event to jump</small></h3>
    <div className="bus-study-grid">{stops.map(({label,window,second,channel,value,note})=><button type="button" key={label}
      aria-current={time>=window.start&&time<window.end?'step':undefined} onClick={()=>onSeek(second,channel)}>
      <span>{label}</span><strong>{value}</strong><small>{utc(window.start)}–{utc(window.end)} UTC · {note}</small>
    </button>)}</div>
  </section>;
}

const comparison=['Structure temperature','°C',[['control','Run baseline'],['heated','With extra heat']]];
function ThermalComparison({result,thermal,onSeek}) {
  const [cursor,setCursor]=React.useState(600);
  const traces=useMemo(()=>({columns:{control:thermal.control,heated:thermal.heated,
    eclipse:result.columns.eclipse.subarray(thermal.start,thermal.end+1)}}),[result,thermal]);
  return <><h4>Paired thermal experiment</h4>
    <p>Both cases use the same initial temperatures and orbital forcing. Adding {display(thermal.heatJ,0)} J of structure heat raises the structure temperature by {display(thermal.delta,2)} °C at 600 s relative to the run baseline. Conduction and radiation respond to each case’s temperatures.</p>
    <Trace result={traces} definition={comparison} time={cursor} start={0} end={600} onSeek={setCursor}/>
    <label className="bus-comparison-time">Experiment elapsed time · {cursor} s<input aria-label="Thermal experiment elapsed seconds" type="range" min="0" max="600" value={cursor} onChange={e=>setCursor(+e.target.value)}/></label>
    <button onClick={()=>onSeek(thermal.start,'Thermal')}>Inspect the baseline at pulse onset</button>
  </>;
}
