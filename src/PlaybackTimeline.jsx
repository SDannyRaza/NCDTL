import React,{useState} from 'react';
import './simulator.css';
import './shared-orbital-ui.css';

const pad=v=>String(v).padStart(2,'0');
export const elapsedClock=t=>`${pad(Math.floor(t/3600))}:${pad(Math.floor(t/60)%60)}:${pad(t%60)}`;
const fieldValue=(epoch,t)=>new Date(epoch+t*1000).toISOString().slice(0,19);

export default function PlaybackTimeline({epoch,time,duration,playing,speed,onPlay,onSeek,onSpeed,children,disabled=false}) {
  const [jump,setJump]=useState(null);
  const [error,setError]=useState('');
  const commit=()=>{
    const seconds=(Date.parse((jump??fieldValue(epoch,time))+'Z')-epoch)/1000;
    if(!Number.isFinite(seconds)||seconds<0||seconds>duration){setError('Choose a UTC time within this run.');return;}
    setError('');setJump(null);onSeek(Math.round(seconds));
  };
  return <div className="sim shared-orbital-ui">
    <div className="timebox" aria-label="Timeline and playback">
      <div className="sim-playback-heading"><span className="sim-eyebrow">Timeline &amp; playback</span><a href="#week-1/orbital-simulation" className="sim-config-link">Edit orbit ↗</a></div>
      <div className="controls">
        <button type="button" disabled={disabled} aria-pressed={playing} onClick={onPlay}>{playing?'Pause':'▶ Play'}</button>
        <button type="button" disabled={disabled||time===0} onClick={()=>onSeek(time-1)}>−1 sample</button>
        <button type="button" disabled={disabled||time===duration} onClick={()=>onSeek(time+1)}>+1 sample</button>
        <label>Playback<select value={speed} onChange={e=>onSpeed(+e.target.value)}>{[1,20,60,240].map(n=><option key={n} value={n}>{n}×</option>)}</select></label>
      </div>
      <div className="timeread"><time dateTime={fieldValue(epoch,time)+'Z'}>{fieldValue(epoch,time).replace('T',' ')} UTC</time> · T+ {elapsedClock(time)}</div>
      <label>Simulation time (UTC)<input aria-label="Simulation time (UTC)" type="range" min="0" max={duration} value={time}
        step="1" disabled={disabled} onChange={e=>{setJump(null);setError('');onSeek(+e.target.value);}}/></label>
      <div className="epoch-controls"><label>Jump to epoch (UTC)<input type="datetime-local" step="1" value={jump??fieldValue(epoch,time)}
        min={fieldValue(epoch,0)} max={fieldValue(epoch,duration)} onChange={e=>setJump(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')commit();}}/></label>
        <button type="button" disabled={disabled} onClick={commit}>Go to epoch</button></div>
      <div className="sim-ticks">{[0,.25,.5,.75,1].map(f=><span key={f}>{elapsedClock(Math.round(duration*f))}</span>)}</div>
      {error&&<p role="alert">{error}</p>}
      {children}
    </div>
  </div>;
}
