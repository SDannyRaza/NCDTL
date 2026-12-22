import React,{useMemo,useState} from 'react';
import {AttitudeView,Trace,plotGroups} from './BusPlots.jsx';
import {GroundStationMap,GroundStationScene} from './GroundStationScene.jsx';
import {deliveryGraphs,payloadGraphs,trackingGraphs} from './mission-graphs.js';

const angle=value=>Number.isFinite(value)?value.toFixed(1)+'°':'—';
const center=[170,134], radius=106;
const toPoint=(az,el)=>{
  const bearing=az*Math.PI/180, r=radius*(90-el)/90;
  return [center[0]+r*Math.sin(bearing),center[1]-r*Math.cos(bearing)];
};

export function StationSky({columns,time,start,end,mask}) {
  const track=useMemo(()=>{
    let visible=false,path='';
    for(let t=start;t<=end;t++){
      const az=columns.azimuth_deg[t],el=columns.elevation_deg[t];
      if(!Number.isFinite(az)||!Number.isFinite(el)||el<0){visible=false;continue;}
      const [x,y]=toPoint(az,el);
      path+=(visible?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);
      visible=true;
    }
    return path;
  },[columns,start,end]);
  const elevation=columns.elevation_deg[time], azimuth=columns.azimuth_deg[time];
  const satellite=elevation>=0?toPoint(azimuth,elevation):null;
  const boresightEl=columns.mount_el_deg[time],boresightAz=columns.mount_az_deg[time];
  const [mx,my]=boresightEl>90?toPoint(boresightAz+180,180-boresightEl):toPoint(boresightAz,boresightEl);
  const status=elevation<0?'Below horizon':elevation<mask?'Below the access mask':'Above the access mask';
  return <>
    <svg className="pitch-sky-plot" viewBox="0 0 340 265" role="img" aria-label={'IST local sky plot. NCDTL-1 '+status.toLowerCase()}>
      <circle cx={center[0]} cy={center[1]} r={radius} fill="#0b1927" stroke="#49697d"/>
      {[30,60].map(el=><circle key={el} cx={center[0]} cy={center[1]} r={radius*(90-el)/90} fill="none" stroke="#254154"/>)}
      <path d="M64 134H276 M170 28V240" stroke="#294656" strokeDasharray="3 5"/>
      <circle cx={center[0]} cy={center[1]} r={radius*(90-mask)/90} fill="none" stroke="#edc17e" strokeWidth="1.5" strokeDasharray="4 4"/>
      <g fill="#aac0d2" textAnchor="middle" fontSize="11"><text x="170" y="18">N</text><text x="288" y="138">E</text><text x="170" y="257">S</text><text x="52" y="138">W</text></g>
      <path d={track} stroke="#70b8c68c" strokeWidth="2" fill="none"/>
      <path d={`M${mx-5} ${my}h10 M${mx} ${my-5}v10`} stroke="#edc17e" strokeWidth="1.7"/>
      {satellite&&<g data-elevation={elevation} transform={`translate(${satellite[0]} ${satellite[1]})`}>
        <circle r="10" fill="#82eddd28"/><rect x="-3.5" y="-3.5" width="7" height="7" rx="1" fill="#a0f6e7" transform="rotate(45)"/>
        <text x={satellite[0]>230?-12:12} y="-10" textAnchor={satellite[0]>230?'end':'start'} fill="#eefaff" fontSize="11">NCDTL-1</text>
      </g>}
    </svg>
    <div className="pitch-monitor-legend"><span className="pitch-key-sat">◆ NCDTL-1</span><span className="pitch-key-mount">＋ Mount</span><span className="pitch-key-mask">┄ {mask}° mask</span></div>
    <p className="pitch-monitor-readout">{status} · azimuth {angle(azimuth)} · elevation {angle(elevation)}</p>
  </>;
}

export function StationMonitors({result,orbit,time,target,parts,pass,start,end}) {
  const c=result.columns;
  const [part,setPart]=useState('uhf');
  const [view,setView]=useState('spacecraft');
  const mask=result.stationMaskDeg??10;
  const skyStart=pass?Math.max(0,Math.floor(pass.start)-60):start;
  const skyEnd=pass?Math.min(result.duration,Math.ceil(pass.end)+60):end;
  return <div className="pitch-monitor-grid">
    <section className="pitch-monitor" aria-labelledby="pitch-local-sky"><header><div><h3 id="pitch-local-sky">Local sky</h3><p>Looking up from Islamabad</p></div></header>
      <StationSky columns={c} time={time} start={skyStart} end={skyEnd} mask={mask}/>
    </section>
    <section className="pitch-monitor" aria-labelledby="pitch-station-tracker"><header><div><h3 id="pitch-station-tracker">Station tracker</h3><p>IST-GS-01 · simulated mount</p></div></header>
      <GroundStationScene az={c.mount_az_deg[time]} el={c.mount_el_deg[time]} selected={part} onSelect={setPart}/>
      <p className="pitch-monitor-readout">{{uhf:'UHF imagery downlink · 437 MHz',vhf:'VHF command uplink · 145.9 MHz',
        mount:'Azimuth and elevation rotator',site:'Tartu reference facility at the Islamabad station'}[part]}
        {' · '}{angle(c.tracking_error_deg[time])} tracking error</p>
      <p className="pitch-monitor-slew">Mount slew {angle(time?Math.abs(c.mount_az_deg[time]-c.mount_az_deg[time-1]):0)}/s az · {angle(time?Math.abs(c.mount_el_deg[time]-c.mount_el_deg[time-1]):0)}/s el
        <span>Limits {angle(result.mission.mount.azRate)}/s · {angle(result.mission.mount.elRate)}/s</span></p>
    </section>
    <section className="pitch-monitor" aria-labelledby="pitch-spacecraft-view"><header><div><h3 id="pitch-spacecraft-view">Spacecraft monitor</h3><p>NCDTL-1 · selected orbit</p></div></header>
      <div className="pitch-monitor-switch"><button type="button" aria-pressed={view==='spacecraft'} onClick={()=>setView('spacecraft')}>3D spacecraft</button>
        <button type="button" aria-pressed={view==='map'} onClick={()=>setView('map')}>Ground track</button></div>
      {view==='spacecraft'?<AttitudeView parts={parts} q={[0,1,2,3].map(i=>c['q'+i][time])}/>
        :<GroundStationMap columns={c} time={time} period={result.period} epoch={result.epoch} station={orbit}
          fov={orbit.fov} tilt={orbit.tilt} hasCamera={parts.some(p=>p.kind==='camera')} target={target}/>}
    </section>
  </div>;
}

const graphGroups=[
  ['Station & RF',trackingGraphs],['Optical payload',payloadGraphs],['Delivery',deliveryGraphs],
  ['Spacecraft health',plotGroups.Overview]
];
const detailedGroups=Object.entries(plotGroups).filter(([name])=>name!=='Overview');
const liveGraphs=[trackingGraphs[0],trackingGraphs[2]];

export function StationLiveGraphs({result,time,start,end,onSeek}) {
  return <section className="pitch-live-traces" aria-label="Live tracking graphs">
    <h3>Live tracking</h3>
    {liveGraphs.map(definition=><Trace key={definition[0]} result={result}
      definition={definition} time={time} start={start} end={end} onSeek={onSeek}/>)}
  </section>;
}

export function StationGraphs({result,time,start,end,onSeek}) {
  const [filter,setFilter]=useState('All graphs');
  const groups=filter==='All graphs'?graphGroups:[...graphGroups,...detailedGroups].filter(([label])=>label===filter);
  return <section className="pitch-graphs" aria-labelledby="pitch-graphs-title">
    <header className="pitch-graphs-header"><div><h3 id="pitch-graphs-title">Mission telemetry</h3>
      <p>The cursor follows playback. Select a point on a graph to inspect that instant.</p></div>
      <label>Graph set<select value={filter} onChange={e=>setFilter(e.target.value)}>
        <option>All graphs</option>{graphGroups.map(([name])=><option key={name}>{name}</option>)}
        <optgroup label="Detailed spacecraft telemetry">{detailedGroups.map(([name])=><option key={name}>{name}</option>)}</optgroup>
      </select></label></header>
    {groups.map(([name,definitions])=><section className="pitch-graph-group" key={name} aria-label={name}>
      <h4>{name}</h4><div className="pitch-graph-grid">{definitions.map(definition=><Trace key={definition[0]} result={result}
        definition={definition} time={time} start={start} end={end} onSeek={onSeek}/>)}</div>
    </section>)}
  </section>;
}
