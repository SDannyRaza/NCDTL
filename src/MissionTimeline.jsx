import React,{useState} from 'react';
import {elapsedClock} from './PlaybackTimeline.jsx';
import './mission-timeline.css';

const iso=(epoch,time)=>new Date(epoch+time*1000).toISOString().slice(0,19);

export default function MissionTimeline({epoch,time,start=0,end,playing,speed,onPlay,onSeek,onSpeed,guided=false}) {
  const [jump,setJump]=useState(null);
  const [error,setError]=useState('');
  const change=value=>{setJump(null);setError('');onSeek(value);};
  function commit(event){
    event.preventDefault();
    const value=Math.round((Date.parse((jump??iso(epoch,time))+'Z')-epoch)/1000);
    if(!Number.isFinite(value)||value<start||value>end){setError('Choose a UTC time inside this timeline.');return;}
    change(value);
  }
  return <section className="mission-transport" aria-label="Mission timeline">
    <header><div><h3>Mission timeline</h3><time dateTime={iso(epoch,time)+'Z'}>{iso(epoch,time).replace('T',' ')} UTC</time></div>
      <div className="mission-transport-actions">
        <button className="mission-play-button" type="button" aria-pressed={playing} onClick={onPlay}>{playing?'Pause':'Play simulation'}</button>
        <button type="button" aria-label="Previous second" disabled={time<=start} onClick={()=>change(time-1)}>−1 s</button>
        <button type="button" aria-label="Next second" disabled={time>=end} onClick={()=>change(time+1)}>+1 s</button>
        <label>Speed<select aria-label="Playback speed" value={speed} onChange={e=>onSpeed(+e.target.value)}>
          {guided&&<option value={0}>Guided · 2×</option>}{[1,4,20,60,240].map(rate=><option key={rate} value={rate}>{rate}×</option>)}
        </select></label>
      </div>
    </header>
    <input aria-label="Simulation time (UTC)" type="range" min={start} max={end} step="1" value={time} onChange={e=>change(+e.target.value)}
      aria-valuetext={iso(epoch,time).replace('T',' ')+' UTC'} />
    <div className="mission-transport-ticks"><span>T+ {elapsedClock(start)}</span><span>T+ {elapsedClock(time)}</span><span>T+ {elapsedClock(end)}</span></div>
    {!guided&&<details className="mission-time-jump"><summary>Jump to UTC</summary>
      <form onSubmit={commit}><label>UTC epoch <input type="datetime-local" step="1" min={iso(epoch,start)} max={iso(epoch,end)}
        value={jump??iso(epoch,time)} onChange={e=>setJump(e.target.value)}/></label><button type="submit">Go to epoch</button></form>
      {error&&<p role="alert">{error}</p>}
    </details>}
  </section>;
}
