import React,{useRef} from 'react';
import {renderCachedKatex} from './MathFormula.jsx';
import {gsdAt,PAYLOAD} from './payload.js';
import {StationGraphs,StationLiveGraphs,StationMonitors} from './PitchStation.jsx';
import './mission-pitch.css';

const number=(value,places=0)=>Number.isFinite(value)?value.toLocaleString(undefined,{maximumFractionDigits:places,minimumFractionDigits:places}):'—';

function metric(label,value,note) {
  return {label,value,note};
}

const equation=(latex)=>({__html:renderCachedKatex(latex,{displayMode:false,throwOnError:false,output:'html'})});

function EngineeringEvidence({step,result,orbit,time}) {
  const c=result.columns;
  const mask=result.stationMaskDeg??10;
  const rho=c.range_km[time];
  const fspl=c.path_loss_dB?.[time];
  const received=c.received_B[time];
  const frame=result.mission.frameBytes;
  const evidence={
    Plan:{topic:'Two independent opportunities',formula:String.raw`\varepsilon_{\mathrm{IST}}(t)\geq\varepsilon_{\min}=${mask}^{\circ}`,
      reading:`IST elevation ${number(c.elevation_deg[time],1)}° · Pakistan imaging window ${c.pakistan_window[time]?'open':'closed'}`,
      interpretation:'The station mask defines geometric radio access. Imaging requires a separate Pakistan target opportunity.',source:'L04, pp. 27–30'},
    Capture:{topic:'Optical sampling and capture guards',formula:String.raw`\mathrm{GSD}_{\mathrm{nadir}}\approx\frac{h p}{f},\qquad\theta_{\mathrm{target}}\leq1^{\circ}`,
      reading:`XCAM C3D nadir estimate ${number(gsdAt(orbit.alt),1)} m/pixel · target error ${number(c.target_error_deg[time],2)}°`,
      interpretation:`GSD is a flat-ground sampling estimate using ${PAYLOAD.pitchUm} µm pixels and a ${PAYLOAD.focalMm} mm lens. Capture also requires ≥10° target Sun elevation, energy and storage.`,source:'L04, pp. 6–12'},
    Downlink:{topic:'Directional link and useful capacity',formula:String.raw`L_{\mathrm{FS}}=20\log_{10}\!\left(\frac{4\pi\rho f}{c}\right),\qquad M=P_{\mathrm{rx}}-P_{\mathrm{req}}`,
      reading:`Slant range ${number(rho,1)} km · free-space loss ${number(fspl,2)} dB · downlink margin ${number(c.ground_down_margin_dB[time],2)} dB`,
      interpretation:'The receiver also accounts for antenna pointing, polarization and ground-side noise. Image bytes move only during a usable pass after priority traffic.',source:'L04, pp. 33–42'},
    Verify:{topic:'Reconstruction and integrity',formula:String.raw`B_{\mathrm{unique}}=B_{\mathrm{file}},\qquad H_{\mathrm{rx}}=H_{\mathrm{source}}`,
      reading:`${number(received)} unique bytes received · ${number(frame)} B per representative preview · SHA-256 ${step.delivered?.hashes?.valid?'matched':'pending'}`,
      interpretation:'The teaching preview demonstrates ordered byte recovery and exact file integrity. Its size is separate from the 1,310,720 B full-resolution XCAM frame.',source:'L04, pp. 10, 41, 48'},
    Compare:{topic:'Priority-constrained delivery',formula:String.raw`B_{\mathrm{delivered}}\leq\sum_k\frac{\eta_k R_{b,k}\,\Delta t_{\mathrm{usable},k}}{8}`,
      reading:`${number(received)} B delivered · ${number(c.onboard_B[time])} B onboard · ${number(c.reserved_B[time])} B reserved`,
      interpretation:'The inequality is an upper bound. Housekeeping, interruptions and incomplete contacts reduce image delivery; storage may block later captures.',source:'L04, pp. 40–43, 48'}
  }[step.label];
  return <section className="pitch-evidence" aria-label="Engineering evidence for current stage">
    <div className="pitch-evidence-head"><span>Engineering evidence</span><h3>{evidence.topic}</h3><small>{evidence.source}</small></div>
    <div className="pitch-evidence-equation" aria-label="Governing equation" dangerouslySetInnerHTML={equation(evidence.formula)}/>
    <div className="pitch-evidence-reading"><strong>At this UTC</strong><p>{evidence.reading}</p></div>
    <p className="pitch-evidence-interpretation">{evidence.interpretation}</p>
  </section>;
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

function DeliveryEvidence({step,result,time,renderImage}) {
  const {columns:c,mission}=result;
  if(step.label==='Verify')return <figure className="pitch-demo-viewport pitch-demo-receipt">
    {renderImage(step.delivered.receiver)}
    <figcaption><strong>SHA-256 match</strong><span>{mission.plan.find(p=>p.index===step.delivered.index)?.name}</span>
      <code>{step.delivered.hashes.received}</code></figcaption>
  </figure>;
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
  return null;
}

export default function MissionPitch({result,orbit,steps,time,timeline,onSeek,onOpenWorkspace,onUseDelivery,onUsePriority,onBus,onDownload,
  scenario,onRenderImage,parts,pass,start,end}) {
  const index=Math.max(0,steps.findLastIndex(item=>item.time<=time));
  const step=steps[Math.min(index,steps.length-1)];
  const {columns:c,mission}=result;
  const t=time;
  const target=mission.plan.find(p=>p.index===c.capture_target[t])??mission.plan[0];
  const graphAnchor=useRef(null);
  const plotStart=pass?Math.min(t,Math.max(start,Math.floor(pass.start)-60)):start;
  const plotEnd=pass?Math.max(t,Math.min(end,Math.ceil(pass.end)+60)):end;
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
      metrics:[metric('Verified preview',number(step.delivered?.receiver.length)+' B','SHA-256 match'),metric('Preview dimensions',mission.dimensions.width+' × '+mission.dimensions.height+' px'),metric('Station','IST-GS-01','Islamabad')]
    },
    Compare:{
      description:'The highest-ranked image gets the usable downlink first. A lower-ranked image can remain partial, and retained onboard copies can consume the storage needed for another capture.',
      metrics:[metric('Onboard copy limit',number(mission.storage)+' B'),metric('Image bytes received',number(c.received_B[t])+' B'),metric('Gross downlink rate',number(result.link.rateBps)+' bit/s')]
    }
  };
  const {description,metrics}=panels[step.label];
  function select(i) {onSeek(steps[i].time);}
  function showGraphs(){
    graphAnchor.current?.focus({preventScroll:true});
    graphAnchor.current?.scrollIntoView({block:'start'});
  }
  return <section className="mission-pitch" aria-labelledby="mission-pitch-title">
    <header className="pitch-demo-header">
      <div><p className="pitch-demo-kicker">IST-GS-01 · Islamabad</p><h2 id="mission-pitch-title">Ground station mission console</h2>
        <p>Track NCDTL-1 from the station. Play the simulation to update the sky view, antenna, and telemetry together.</p></div>
      <div className="pitch-demo-scenarios" aria-label="Demonstration scenario">
        <button type="button" aria-pressed={scenario==='pitch'} onClick={onUseDelivery}>Capture to delivery</button>
        <button type="button" aria-pressed={scenario==='priority'} onClick={onUsePriority}>Priority queue</button>
        <button type="button" onClick={showGraphs}>View all graphs ↓</button>
      </div>
    </header>
    <div className="pitch-console-clock">{timeline}</div>
    <nav className="pitch-demo-steps" aria-label="Mission walkthrough">
      {steps.map((item,i)=><button type="button" key={item.label} aria-current={i===index?'step':undefined} onClick={()=>select(i)}>
        <b>{String(i+1).padStart(2,'0')}</b><span>{item.label}</span>
      </button>)}
    </nav>
    <div className="pitch-control-room">
      <StationMonitors result={result} orbit={orbit} time={t} target={target} parts={parts} pass={pass} start={plotStart} end={plotEnd}/>
      <StationLiveGraphs result={result} time={t} start={plotStart} end={plotEnd} onSeek={onSeek}/>
    </div>
    <section className="pitch-mission-brief" aria-label="Current walkthrough stage">
      <div><h3>{step.title}</h3><p>{description}</p>
        <div className="pitch-demo-actions">
          <button type="button" disabled={index===0} onClick={()=>select(index-1)}>Previous step</button>
          {index<steps.length-1?<button className="pitch-demo-primary" type="button" onClick={()=>select(index+1)}>Next step →</button>
            :<button className="pitch-demo-primary" type="button" onClick={()=>select(0)}>Replay walkthrough</button>}
        </div>
      </div>
      <div>
        <dl className="pitch-demo-metrics">{metrics.map(({label,value,note})=><div key={label}><dt>{label}</dt><dd>{value}</dd>{note&&<small>{note}</small>}</div>)}</dl>
        <div className="pitch-transfer"><strong>{number(c.received_B[t])} B received</strong>
          <progress aria-label="Image bytes received" value={c.received_B[t]} max={mission.frameBytes*mission.plan.length}/></div>
      </div>
    </section>
    <EngineeringEvidence step={step} result={result} orbit={orbit} time={t}/>
    <DeliveryEvidence step={step} result={result} time={t} renderImage={onRenderImage}/>
    <div ref={graphAnchor} tabIndex={-1} className="pitch-graphs-anchor">
      <StationGraphs result={result} time={t} start={plotStart} end={plotEnd} onSeek={onSeek}/>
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
