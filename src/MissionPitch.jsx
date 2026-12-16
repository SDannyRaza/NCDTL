import React,{useState} from 'react';
import {GroundStationMap,GroundStationScene} from './GroundStationScene.jsx';
import './mission-pitch.css';

const number=(value,places=0)=>Number.isFinite(value)?value.toLocaleString(undefined,{maximumFractionDigits:places,minimumFractionDigits:places}):'—';

function metric(label,value,note) {
  return {label,value,note};
}

export function pitchSteps(result,pass) {
  const {events,mission,columns:c,duration}=result;
  const acquired=mission.products.find(item=>item.started!==null);
  const radio=events.find(event=>event.id==='IMAGE-DOWNLINK'&&['STARTED','RESUMED'].includes(event.status));
  const delivered=mission.products.filter(item=>item.hashes?.valid).sort((a,b)=>a.completion-b.completion)[0];
  const firstPass=pass?Math.min(duration,Math.ceil(pass.start)):0;
  const steps=[
    {label:'Plan',title:'Define the imaging opportunity',time:Math.min(firstPass,acquired?.started??duration)},
    {label:'Capture',title:'Acquire a representative image',time:acquired?.started},
    {label:'Downlink',title:'Transfer the queued image',time:radio?.t},
    {label:'Verify',title:'Verify delivery at IST-GS-01',time:delivered?.completion,delivered}
  ];
  if(mission.plan.length>1)steps.push({label:'Compare',title:'Compare the queue at loss of contact',
    time:pass?Math.min(duration,Math.ceil(pass.end)):duration});
  return steps.filter(step=>step.time!=null&&step.time<c.time_s.length).sort((a,b)=>a.time-b.time);
}

function Viewport({step,result,orbit,time,target,renderImage}) {
  const {columns:c,mission}=result;
  const [part,setPart]=useState('uhf');
  if(step.label==='Verify')return <figure className="pitch-demo-viewport pitch-demo-receipt">
    {renderImage(step.delivered.receiver)}
    <figcaption><strong>SHA-256 match</strong><span>{mission.plan.find(p=>p.index===step.delivered.index)?.name}</span>
      <code>{step.delivered.hashes.received}</code></figcaption>
  </figure>;
  if(step.label==='Downlink')return <div className="pitch-demo-viewport">
    <GroundStationScene az={c.mount_az_deg[time]} el={c.mount_el_deg[time]} selected={part} onSelect={setPart}/>
    <p className="pitch-demo-caption">{{uhf:'UHF array · 437 MHz imagery downlink',vhf:'VHF array · 145.9 MHz simulated command uplink',
      mount:`Rotator · ${number(c.mount_az_deg[time],1)}° azimuth · ${number(c.mount_el_deg[time],1)}° elevation`,
      site:'IST-GS-01 · Tartu reference antenna layout at the simulated Islamabad station'}[part]}.</p>
    <div className="pitch-transfer"><strong>{number(c.received_B[time])} B received</strong>
      <progress aria-label="Image bytes received" value={c.received_B[time]} max={mission.frameBytes*mission.plan.length}/></div>
  </div>;
  if(step.label==='Compare')return <div className="pitch-demo-viewport pitch-demo-queue" aria-label="Target queue outcomes">
    {mission.plan.map(target=>{
      const image=mission.products.find(p=>p.index===target.index);
      const bytes=c['target_'+target.index+'_received_B'][time];
      const verified=image?.hashes?.valid&&image.completion<=time;
      const storage=c['target_'+target.index+'_block'].subarray(0,time+1).includes(9);
      return <div key={target.index}><div><strong>{target.name}</strong>
        <span>{verified?'Verified':bytes?'Partial':storage?'Storage-limited':'Awaiting capture'} · {number(bytes)} / {number(mission.frameBytes)} B</span></div>
        <progress aria-label={target.name+' received bytes'} max={mission.frameBytes} value={bytes}/></div>;
    })}
  </div>;
  return <div className="pitch-demo-viewport">
    <GroundStationMap columns={c} time={time} period={result.period} epoch={result.epoch}
      station={orbit} fov={orbit.fov} tilt={orbit.tilt} target={target}/>
  </div>;
}

export default function MissionPitch({result,orbit,steps,time,timeline,onSeek,onOpenWorkspace,onUseDelivery,onUsePriority,onBus,onDownload,
  scenario,onRenderImage}) {
  const index=Math.max(0,steps.findLastIndex(item=>item.time<=time));
  const step=steps[Math.min(index,steps.length-1)];
  const {columns:c,mission}=result;
  const t=time;
  const target=mission.plan.find(p=>p.index===c.capture_target[t])??mission.plan[0];
  const fixtureLabel=mission.options.training?'Virtual D06-B radio settings':'Candidate radio settings · integration unverified';
  const panels={
    Plan:{
      description:'The Section 1 orbit predicts target visibility and Islamabad access. The Section 2 spacecraft design supplies the camera and bus.',
      metrics:[metric('Nominal altitude',number(orbit.alt,1)+' km'),metric('Inclination',number(orbit.inc,2)+'°'),metric('Planned targets',mission.plan.length,'Pakistan area of interest')]
    },
    Capture:{
      description:'The onboard scheduler starts the camera when the target is illuminated and the pointing, power and storage guards pass.',
      metrics:[metric('Pointing error',number(c.target_error_deg[t],2)+'°','Capture limit 1°'),metric('Target solar elevation',number(c.target_sun_deg[t],1)+'°','Minimum 10°'),metric('Storage reserved',number(c.reserved_B[t])+' B')]
    },
    Downlink:{
      description:'The virtual ground mount tracks the spacecraft. The link budget gates image transfer after priority traffic, using the shared bus state for radio power and SAFE mode.',
      metrics:[metric('Station elevation',number(c.elevation_deg[t],1)+'°','Access mask 10°'),metric('Downlink margin',number(c.ground_down_margin_dB[t],1)+' dB'),metric('Gross rate',number(result.link.rateBps)+' bit/s')]
    },
    Verify:{
      description:'The receiver reconstructs the representative image from unique byte ranges and checks its SHA-256 digest against the onboard product.',
      metrics:[metric('Verified product',number(step.delivered?.receiver.length)+' B','SHA-256 match'),metric('Frame dimensions',mission.dimensions.width+' × '+mission.dimensions.height+' px'),metric('Station','IST-GS-01','Islamabad')]
    },
    Compare:{
      description:'The highest-ranked image gets the usable downlink first. A lower-ranked image can remain partial, and retained onboard copies can consume the storage needed for another capture.',
      metrics:[metric('Onboard copy limit',number(mission.storage)+' B'),metric('Image bytes received',number(c.received_B[t])+' B'),metric('Gross downlink rate',number(result.link.rateBps)+' bit/s')]
    }
  };
  const {description,metrics}=panels[step.label];
  function select(i) {onSeek(steps[i].time);}
  return <section className="mission-pitch" aria-labelledby="mission-pitch-title">
    <header className="pitch-demo-header">
      <div><p className="pitch-demo-kicker">NCGSA · NCDTL-1</p><h2 id="mission-pitch-title">From orbit to image receipt</h2>
        <p>Play the simulation or scrub the timeline to follow the spacecraft, ground station, and image delivery together.</p></div>
      <div className="pitch-demo-scenarios" aria-label="Demonstration scenario">
        <button type="button" aria-pressed={scenario==='pitch'} onClick={onUseDelivery}>Capture to delivery</button>
        <button type="button" aria-pressed={scenario==='priority'} onClick={onUsePriority}>Priority queue</button>
      </div>
    </header>
    {timeline}
    <nav className="pitch-demo-steps" aria-label="Mission walkthrough">
      {steps.map((item,i)=><button type="button" key={item.label} aria-current={i===index?'step':undefined} onClick={()=>select(i)}>
        <b>{String(i+1).padStart(2,'0')}</b><span>{item.label}</span>
      </button>)}
    </nav>
    <div className="pitch-demo-grid">
      <div className="pitch-demo-story">
        <h3>{step.title}</h3><p>{description}</p>
        <dl className="pitch-demo-metrics">{metrics.map(({label,value,note})=><div key={label}><dt>{label}</dt><dd>{value}</dd>{note&&<small>{note}</small>}</div>)}</dl>
        <div className="pitch-demo-actions">
          <button type="button" disabled={index===0} onClick={()=>select(index-1)}>Previous step</button>
          {index<steps.length-1?<button className="pitch-demo-primary" type="button" onClick={()=>select(index+1)}>Next step →</button>
            :<button className="pitch-demo-primary" type="button" onClick={()=>select(0)}>Replay walkthrough</button>}
        </div>
      </div>
      <Viewport step={step} result={result} orbit={orbit} time={t} target={target} renderImage={onRenderImage}/>
    </div>
    <footer className="pitch-demo-footer"><p>Academic simulation · {fixtureLabel}</p>
      <div className="pitch-demo-actions">
        {step.delivered&&<button type="button" onClick={()=>onDownload(step.delivered)}>Download verified image</button>}
        <button type="button" onClick={()=>onBus(t)}>View synchronized bus</button>
        <button type="button" onClick={()=>{onSeek(t);onOpenWorkspace();}}>Open full workspace</button>
      </div>
    </footer>
  </section>;
}
