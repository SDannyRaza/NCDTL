import React,{useEffect,useMemo,useState} from 'react';
import {renderCachedKatex} from './MathFormula.jsx';
import {busDefaults,busOrbit} from './bus-model.js';
import {premiumInstances,premiumMetrics} from './premium-data.js';
import {lectureChecks} from './bus-verification.js';
import {AttitudeView,OrbitWindows,Trace,display,elapsed,plotGroups} from './BusPlots.jsx';
import {GuidedStudies,OrbitFigure,PitchStory} from './BusStudies.jsx';
import {pitchOrbit,safeDemoCommands,safeDemoDuration} from './bus-studies.js';
import {ObcDecision,SafeRecoveryDemo} from './BusSafeDecision.jsx';
import BusAntenna from './BusAntenna.jsx';
import PlaybackTimeline from './PlaybackTimeline.jsx';
import {GroundStationMap,GroundStationScene} from './GroundStationScene.jsx';
import {mountDefaults,trackMount} from './ground-station/access.js';
import {gsdAt,halfFovX,halfFovY} from './payload.js';
import {WEEK_FOUR_TITLE} from './week-four-title.js';
import StkBusPanel from './StkBusPanel.jsx';
import './bus-lab.css';

const checks=lectureChecks();
const pitchSettings={...busDefaults,start:'cursor'};
const commandsList=[['low','Inject 20% SOC'],['restore','Set bench SOC to 30%'],['recover','Request recovery'],
  ['point','Disturb pointing'],['heat','Heat structure'],['wheel','Enable wheels'],['rods','Toggle X rod'],
  ['cameraOff','Inhibit camera'],['cameraOn','Arm camera']];
function download(name,data,type){
  const url=URL.createObjectURL(new Blob([data],{type})),a=document.createElement('a');
  a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
const utc=(epoch,t)=>new Date(epoch+t*1000).toISOString().replace('.000Z','Z');
function exportTelemetry(result) {
  const keys=Object.keys(result.columns),lines=[['utc',...keys].join(',')];
  for(let t=0;t<=result.duration;t++)lines.push([utc(result.epoch,t),...keys.map(k=>{
    const v=result.columns[k][t];return Number.isFinite(v)?Number(v.toPrecision(12)):'';
  })].join(','));
  download('NCDTL-T03-telemetry.csv',lines.join('\r\n'),'text/csv');
}
function Method({tex,children}) {
  const html=useMemo(()=>renderCachedKatex(tex,{throwOnError:true,displayMode:true}),[tex]);
  return <div className="bus-method"><div dangerouslySetInnerHTML={{__html:html}}/><p>{children}</p></div>;
}
function Parameters({settings,onApply,coreW,capacity}) {
  const fields=[['soc','Initial SOC (%)',0,100,1],['capacity','Battery capacity (Wh)',.1,100,.1],
    ['charge','Charge efficiency',.1,1,.01],['discharge','Discharge efficiency',.1,1,.01],
    ['coreW','ICEPS load assumption (W)',0,10,.01],['rail','Motor rail (V)',0,16.8,.1],
    ['bias','Gyro bias per axis (rad/s)',-.01,.01,.0001],['noise','Gyro noise σ (rad/s)',0,.01,.0001],
    ['seed','Noise seed',0,999999,1]];
  return <details className="bus-fold"><summary>Run configuration and sensor settings</summary>
    <form onSubmit={e=>{e.preventDefault();const data=new FormData(e.currentTarget);
      const next={...settings};for(const [key] of fields)if(data.has(key))next[key]=Number(data.get(key));
      onApply({...next,orbits:Number(data.get('orbits')),control:data.get('control'),start:data.get('start')});}}>
      <div className="bus-fields">{fields.map(([key,label,min,max,step])=><label key={key}>{label}<input type="number" name={key}
        required min={min} max={max} step={step} disabled={(key==='capacity'&&!capacity)||(key==='coreW'&&coreW!=null)}
        defaultValue={key==='capacity'?settings.capacity??capacity:key==='coreW'?coreW??settings.coreW:settings[key]}/></label>)}
        <label>Control target<select name="control" defaultValue={settings.control}><option value="nadir">Nadir tracking</option><option value="fixed">Fixed inertial target · 10° offset</option></select></label>
        <label>Run length<select name="orbits" defaultValue={settings.orbits}><option value="1">One orbit</option><option value="2">Two orbits</option></select></label>
        <label>Start time<select name="start" defaultValue={settings.start}><option value="epoch">Orbit epoch</option><option value="cursor">Section 1 time cursor</option></select></label>
      </div><button>Apply and restart</button></form>
    <p>Capacity starts at the installed pack rating. An entered capacity is a teaching scenario. A core load entered in Section 2 takes precedence. Applying settings clears the command history.</p></details>;
}
function Evidence({parts,metrics,result,time}) {
  const maxResidual=useMemo(()=>result.columns.residual_Wh.reduce((v,x)=>Math.max(v,Math.abs(x)),0),[result]);
  return <><details className="bus-fold"><summary>Model equations, hardware and assumptions</summary>
    <ol className="bus-sequence"><li>Sample the Section 1 SGP4 orbit, Sun and station geometry.</li><li>Read attitude, angular rate, stored energy and node temperatures.</li><li>Evaluate the OBC health rules and commands.</li><li>Allocate electrical power and actuator torque.</li><li>Advance the battery, thermal and attitude states by one second.</li><li>Publish one UTC record shared by every plot.</li></ol>
    <Method tex={String.raw`P_i=L P_{i,0}\max(0,\hat n_i\cdot R(q)^T\hat s),\quad P_g=\eta_s\sum_i P_i`}>Each installed face has an outward body normal. L equals zero in eclipse. The selected EPS converts array power into bus power.</Method>
    <Method tex={String.raw`\Delta E=\frac{\Delta t}{3600}\begin{cases}\eta_c(P_g-P_d)&P_g\ge P_d\\(P_g-P_d)/\eta_d&P_g&lt;P_d\end{cases}`.replace('&lt;','<')}>Stored energy is measured in Wh. Charging stops at capacity and discharge stops at zero. The log accounts for losses, curtailed generation, unserved demand and explicit bench injections.</Method>
    <Method tex={String.raw`C_s\dot T_s=Q_{\odot}+Q_{\rm int}-G(T_s-T_b)-\epsilon\sigma A(T_s^4-T_{\rm space}^4)`}>The battery receives conduction and battery conversion losses. Lecture assumptions are 100 and 80 J/K, 0.10 W/K, a +X absorbing face, 0.01 m² effective areas, absorptivity 0.6 and emissivity 0.8. Both nodes start at 293.15 K. This case omits albedo and Earth IR.</Method>
    <Method tex={String.raw`J\dot\omega= m\times B-\dot h_w-\omega\times(J\omega+h_w),\qquad \dot q=\tfrac12q\otimes[0,\omega]`}>J is the Section 2 inertia tensor. A proportional–derivative controller drives three aligned wheels. The simulator clips wheel momentum before applying the opposite torque to the bus. The magnetometer samples a centred dipole field and the gyro adds seeded Gaussian noise. Attitude feedback uses the model quaternion.</Method>
    <div className="bus-hardware">{parts.filter(p=>p.index===0).map(p=><a href={p.source} key={p.id} target="_blank" rel="noreferrer"><small>{p.id} · {p.group}</small>{p.name} × {parts.filter(x=>x.id===p.id).length}</a>)}</div>
    <p><b>Derived (D).</b> Installed mass {display(metrics.totalMass/1000,3)} kg. Body-axis diagonal entries of J are {metrics.inertia.map((r,i)=>display(r[i],6)).join(', ')} kg·m². The structure is rigid. Its mass and inertia remain constant throughout an orbit.</p>
    <p><b>Published (V) and assumed (A).</b> VAC02 RW25 limits are 0.6 mN·m·s and 0.2 mN·m per axis. The X rod command uses 0.27 A·m². The nominal 0.960 W package allocation includes its actuators. The integrated scenario assumes an 8 V motor option with a ±5% rail screen. The lecture check uses the separate CW0017 rail and CR0002 coil resistance.</p>
    <p><b>Open inputs (TBD).</b> VAC02 rod current, ICEPS per-rail current, processor utilization, battery temperature limits and the installed antenna pattern need hardware data. The ICEPS reading represents aggregate core power. Thermal protection uses the lecture EPS range of −20 to +70 °C as a structure-temperature proxy.</p>
    <p>Pakistan access uses the Section 1 geometric reach envelope, including its configured tilt. The camera power schedule assumes an opportunity can be commanded when the bus is healthy and the nadir tracking error is below 10°. This estimate does not establish target pointing or image acquisition. Patch angle uses the assumed +Z mounting. The RF estimate uses boresight gain during station visibility. Installed gain versus angle is unresolved. The passive patch draws no modeled DC power.</p>
    <a href="#week-3/lecture">Read Lecture 03 and its worked examples →</a></details>
    <details className="bus-fold"><summary>Verification evidence · {checks.filter(c=>c.pass).length}/{checks.length} lecture checks passed</summary>
      <p>The fixtures use the lecture reference hardware and initial conditions. The integrated run’s maximum absolute energy residual is {maxResidual.toExponential(2)} Wh. The selected snapshot is at {elapsed(time)}.</p>
      <div className="bus-table"><table><thead><tr>{['Requirement','Fixture','Expected','Actual','Tolerance','Result'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{checks.map(c=><tr key={c.label}><td>{c.id}</td><td>{c.label}</td><td>{display(c.expected,6)} {c.unit}</td><td>{display(c.actual,6)}</td><td>±{display(c.tolerance,9)}</td><td>{c.pass?'Pass':'Fail'}</td></tr>)}</tbody></table></div></details></>;
}

export default function BusLab({orbit,configuration,session,missionSession}) {
  const signature=useMemo(()=>JSON.stringify([busOrbit(orbit),configuration]),[orbit,configuration]);
  const saved=session.current?.signature===signature ? session.current : null;
  const [missionReplay,setMissionReplay]=useState(()=>{
    const selected=missionSession?.current;
    return selected?.returnToBus&&selected.signature===signature ? selected : null;
  });
  const [settings,setSettings]=useState(saved?.settings??busDefaults),[commands,setCommands]=useState(saved?.commands??[]);
  const [settled,setSettled]=useState(null),[playing,setPlaying]=useState(false);
  const [pitch,setPitch]=useState(missionReplay?false:saved?.pitch??false);
  const [safeDemo,setSafeDemo]=useState(false),[demoTime,setDemoTime]=useState(19);
  const [labTime,setLabTime]=useState(missionReplay?.time??saved?.time??0),[pitchTime,setPitchTime]=useState(saved?.pitchTime??0);
  const [time,setTime]=safeDemo?[demoTime,setDemoTime]:pitch?[pitchTime,setPitchTime]:[labTime,setLabTime];
  const [speed,setSpeed]=useState(saved?.speed??60),[group,setGroup]=useState(saved?.group??'Overview'),[zoom,setZoom]=useState(false);
  const [study,setStudy]=useState('');
  const [groundView,setGroundView]=useState('both'),[groundPart,setGroundPart]=useState('mount');
  useEffect(()=>{
    session.current={signature,settings,commands,time:labTime,pitchTime,pitch,speed,group};
  },[session,signature,settings,commands,labTime,pitchTime,pitch,speed,group]);
  const parts=useMemo(()=>premiumInstances(configuration),[configuration]),metrics=useMemo(()=>premiumMetrics(parts),[parts]);
  const scenario=safeDemo?'safe-demo':pitch?'pitch':'lab';
  const config=useMemo(()=>scenario==='lab'
    ? {orbit:busOrbit(orbit),configuration,settings,commands,scenario}
    : {orbit:pitchOrbit,configuration,settings:pitchSettings,commands:scenario==='safe-demo'?safeDemoCommands:[],scenario},
  [scenario,orbit,configuration,settings,commands]);
  const replay=missionReplay?.signature===signature&&!pitch&&!safeDemo ? missionReplay : null;
  const current=replay??(settled?.config===config?settled:null);
  const sameMode=settled?.config.scenario===scenario;
  const result=replay?.result??(sameMode?settled.result:null),error=current?.error,busy=!current;
  useEffect(()=>{
    setPlaying(false);
    if(replay) return;
    const worker=new Worker(new URL('./bus.worker.js',import.meta.url),{type:'module'});
    worker.onmessage=({data})=>setSettled({config,...data});
    worker.onerror=e=>setSettled({config,error:e.message||'Telemetry worker failed'});
    worker.postMessage(config);return ()=>worker.terminate();
  },[config,replay]);
  useEffect(()=>{
    if(!playing||!result)return;
    const id=setInterval(()=>setTime(t=>Math.min(result.duration,t+Math.max(1,speed/4))),speed===1?1000:250);
    return ()=>clearInterval(id);
  },[playing,speed,result,setTime]);
  useEffect(()=>{if(result && time>=result.duration)setPlaying(false);},[time,result]);
  const seek=t=>{setPlaying(false);setTime(safeDemo?Math.min(t,safeDemoDuration):t);};
  const inspect=(second,channel)=>{
    seek(second);setGroup(channel);setZoom(true);
    requestAnimationFrame(()=>{
      const section=document.getElementById(channel==='Antenna & RF'?'bus-rf-panel':'bus-history-title');
      section?.focus({preventScroll:true});
      section?.scrollIntoView({block:'start'});
    });
  };
  const reset=()=>{seek(0);if(!pitch)setCommands([]);};
  const togglePitch=()=>{
    setMissionReplay(null);
    setPlaying(false);setPitch(!pitch);setPitchTime(0);setGroup('Overview');setZoom(false);
  };
  const toggleSafeDemo=()=>{
    setMissionReplay(null);
    setPlaying(false);setSafeDemo(!safeDemo);setDemoTime(19);
  };
  const act=type=>{if(replay)return;setPlaying(false);setCommands(prev=>{
    const history=prev.filter(c=>c.t<=time);
    return [...history,{id:'CMD-'+(history.length+1),type,t:time}];
  });};
  const s=result?.columns,t=Math.min(time,result?.duration??0);
  const read=key=>s?.[key]?.[t],q=[0,1,2,3].map(i=>read('q'+i));
  const mount=useMemo(()=>{
    if(!s||groundView==='map')return mountDefaults;
    if(s.mount_az_deg)return {az:s.mount_az_deg[t],el:s.mount_el_deg[t]};
    let tracked;
    for(let k=Math.max(0,t-240);k<=t;k++)tracked=trackMount(tracked,s.azimuth_deg[k],s.elevation_deg[k],!!s.station_visible[k]);
    return tracked??mountDefaults;
  },[s,t,groundView]);
  const displayOrbit=result?.orbit??config.orbit;
  const nextPass=result?.events.find(e=>e.t>t && e.id==='station' && e.reason==='Station acquisition');
  const nextLight=result?.events.find(e=>e.t>t && e.id==='eclipse');
  const isIST=Math.abs(displayOrbit.lat-33.51981)<.001 && Math.abs(displayOrbit.lon-73.17582)<.001;
  const duration=safeDemo?safeDemoDuration:result?.duration;
  const start=zoom&&!safeDemo?Math.max(0,Math.min(t-300,(duration??600)-600)):0;
  const end=zoom&&!safeDemo?Math.min(duration??600,start+600):duration;
  const activeGroup=safeDemo&&group==='Antenna & RF'?'Overview':group;
  function openMission() {
    if (!missionSession || !result) return;
    missionSession.current=replay ? {...replay,time:t,returnToBus:false}
      : {signature,baseConfig:config,time:t,returnToBus:false};
    location.hash='week-4/mission';
  }
  return <article className="bus-lab" data-pitch={pitch}><header className="bus-heading">
    <div className="bus-heading-row"><div><div className="kicker">TASK 03 · NCDTL-1 DIGITAL TWIN</div><h2>Spacecraft bus simulator</h2></div>
    <div className="bus-heading-actions">
      {missionSession&&<button className="bus-week-four-link" type="button" disabled={busy||!result} aria-label={`Open Week 4 · ${WEEK_FOUR_TITLE}`} onClick={openMission}>{WEEK_FOUR_TITLE} ↗</button>}
      {replay&&<button type="button" onClick={()=>{missionSession.current.returnToBus=false;setMissionReplay(null);setLabTime(0);}}>Exit T04 replay</button>}
      {!safeDemo&&<button type="button" className={pitch?'':'primary'} onClick={togglePitch}>{pitch?'Return to lab run':'Load pitch run'}</button>}
      <button type="button" onClick={toggleSafeDemo}>{safeDemo?(pitch?'Return to pitch run':'Return to lab run'):'Run SAFE demonstration'}</button>
    </div></div>
    <p>{safeDemo?'Inspect the commanded recovery sequence during sunlight using your installed Section 2 spacecraft.':pitch?'Two-orbit demonstration using an archived Sun-synchronous candidate and your installed Section 2 spacecraft.':'See how sunlight, eclipse and attitude change the selected 1U spacecraft’s power and temperature. Inspect every subsystem at the same simulated UTC instant.'}</p>
    <div className="bus-inputs"><a href={scenario==='lab'?'#week-1/orbital-simulation':'#week-1/optimization'}>Orbit · {display(displayOrbit.alt,2)} km / {display(displayOrbit.inc,3)}° ↗</a><a href="#week-2/components">Spacecraft · {parts.length} installed instances ↗</a><span>Telemetry every 1 s</span>{replay&&<span>{WEEK_FOUR_TITLE}</span>}</div></header>
    {busy&&<p role="status">Calculating the orbital telemetry…</p>}{error&&<p role="alert">Simulation error · {error}</p>}
    {result&&<>{safeDemo
      ? <SafeRecoveryDemo result={result} time={t} parts={parts} onSeek={seek}/>
      : <><div className="bus-console">
      <div className="shared-vis-pair">
        <section className="shared-vis-card"><h3>Orbit visualization</h3><OrbitFigure result={result} time={t}/></section>
        <section className="shared-vis-card"><h3>Spacecraft visualization</h3><AttitudeView parts={parts} q={q}/></section>
      </div>
      <PlaybackTimeline epoch={result.epoch} duration={result.duration} time={t} playing={playing} speed={speed} disabled={busy}
        onSpeed={setSpeed} onSeek={seek} onPlay={()=>{if(t===result.duration)setTime(0);setPlaying(!playing);}}>
        <OrbitWindows result={result} time={t} onSeek={seek}/>
        <div className="bus-controls"><button disabled={busy} onClick={reset}>Reset run</button><button disabled={!nextLight||busy} onClick={()=>seek(nextLight.t)}>Next light transition</button><button disabled={!nextPass||busy} onClick={()=>seek(nextPass.t)}>Next station acquisition</button><span>{read('eclipse')?'Earth eclipse':'Sunlit orbit'} · {result.mission?.modeLabels[read('mission_mode')]??(read('safe')?'SAFE':'NOMINAL')}</span></div>
      </PlaybackTimeline>
      <div className="bus-kpis">{[['Bus generation',read('bus_W'),'W','Solar & EPS'],['Battery SOC',read('soc_pct'),'%','Solar & EPS'],['Structure',read('structure_C'),'°C','Thermal'],['Nadir error',read('pointing_deg'),'°','ADCS & sensors']].map(([label,value,u,channel])=><button key={label} onClick={()=>inspect(t,channel)}><small>{label}</small><strong>{display(value)} <em>{u}</em></strong></button>)}</div></div>
      <section className="shared-ground-workspace"><header><h3>Ground track and station</h3>
        <div className="shared-ground-switch"><button aria-pressed={groundView==='both'} onClick={()=>setGroundView('both')}>Both views</button><button aria-pressed={groundView==='map'} onClick={()=>setGroundView('map')}>2D ground track</button><button aria-pressed={groundView==='facility'} onClick={()=>setGroundView('facility')}>3D ground facility</button></div></header>
        <div className={groundView==='both'?'shared-vis-pair':undefined}>
          {groundView!=='facility'&&<GroundStationMap columns={s} time={t} period={result.period} epoch={result.epoch} station={displayOrbit}
            fov={displayOrbit.fov} tilt={displayOrbit.tilt} hasCamera={parts.some(p=>p.kind==='camera')} target={result.mission?.target} onFacility={()=>setGroundView('facility')}/>}
          {groundView!=='map'&&<div><GroundStationScene az={mount.az??mount.parkAz} el={mount.el??mount.parkEl} selected={groundPart} onSelect={part=>{if(part==='site')setGroundView('map');else setGroundPart(part);}}/>
            <p className="bus-caption">Achieved mount azimuth {display(mount.az??mount.parkAz,1)}° · elevation {display(mount.el??mount.parkEl,1)}°</p></div>}
        </div>
        <p className="bus-caption">Optical payload · {parts.some(p=>p.kind==='camera')?
          <>{read('camera_W')>0?'Imaging load active':'Standby'} · {read('pakistan_window')?'Pakistan in geometric reach':'Outside Pakistan reach'} · {display(gsdAt(read('altitude_km')),0)} m/px at nadir · {display(2*halfFovX*180/Math.PI,1)}° × {display(2*halfFovY*180/Math.PI,1)}° field of view</>
          :'Camera absent'}.</p>
      </section>
      {pitch
        ? <PitchStory result={result} time={t} onSeek={(second,channel)=>{
            if(channel==='Antenna & RF')inspect(second,channel);
            else {seek(second);setGroup(channel);setZoom(true);}
          }}/>
        : <GuidedStudies result={result} study={study} onStudy={setStudy} onSeek={inspect} isIST={isIST}/>}</>}
      <div className="bus-chart-head"><h3 id="bus-history-title" tabIndex={-1}>Subsystem histories</h3>{!safeDemo&&<label><input type="checkbox" checked={zoom} onChange={e=>setZoom(e.target.checked)}/> 10-minute detail</label>}</div>
      <div className="bus-selector" role="group" aria-label="Subsystem history selection">{Object.keys(plotGroups).filter(name=>!safeDemo||name!=='Antenna & RF').map(name=><button key={name} aria-pressed={activeGroup===name} onClick={()=>setGroup(name)}>{name}</button>)}</div>
      {activeGroup==='Antenna & RF'&&<BusAntenna result={result} time={t} onSeek={seek} stationName={isIST?'NCGSA / IST Islamabad':'Selected ground station'}/>}
      <p className="bus-caption">Shading marks eclipse. Select a point on any trace or use the mission time slider to inspect all readings together.</p>
      <div className="bus-traces">{plotGroups[activeGroup].map(def=><Trace key={def[0]} definition={def} result={result} time={t} start={start} end={end} onSeek={seek}/>)}</div>
      <section className="bus-instruments"><div><div className="kicker">ATTITUDE · BODY TO ECI</div><h3>Body-to-ECI attitude</h3><p>q = [{q.map(x=>display(x,4)).join(', ')}] · scalar first</p>{replay&&<p>Radio draw {display(read('radio_W'),2)} W · verified image bytes received {display(read('received_B'),0)} B</p>}</div>
      <div><div className="kicker">ONBOARD TELEMETRY</div><h3>Health and mission readings</h3><dl>{[
        ['ICEPS core',read('obc_online')?'Online':'Offline'],['OBC uptime',elapsed(read('uptime_s'))],
        ['Motor rail / drive',display(read('motor_V'))+' V · '+(read('wheel_enabled')?'enabled':'inhibited')],
        ['Sun sensor',read('sun_valid')?'Valid':'Unavailable'],['X rod dipole',display(read('dipole_X_Am2'))+' A·m²'],
        ['Camera load',display(read('camera_W'),3)+' W'],['Pakistan imaging geometry',read('pakistan_window')?'In reach':'Outside window'],
        [isIST?'NCGSA / IST Islamabad':'Selected ground station',read('station_visible')?'Above mask':'Below mask'],['Patch off-axis angle',display(read('antenna_angle_deg'))+'°'],
        ['Free-space path loss',Number.isFinite(read('path_loss_dB'))?display(read('path_loss_dB'))+' dB':'Unavailable'],
        ['Boresight RF margin estimate',Number.isFinite(read('margin_dB'))?display(read('margin_dB'))+' dB':'Unavailable'],
      ].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl></div></section>
      {!safeDemo&&<ObcDecision result={result} time={t} parts={parts}/>}
      {scenario==='lab'&&!replay&&<><details className="bus-fold" open><summary>Command and fault console</summary><p>Issue a command at the selected second. A command issued earlier in the timeline replaces subsequent commands. Recovery requires an explicit request after the SOC and health guards pass.</p>
        <div className="bus-selector">{commandsList.map(([type,label])=><button key={type} disabled={busy} onClick={()=>act(type)}>{label}</button>)}</div>
        <div className="bus-events" aria-live="polite">{result.events.filter(e=>e.t<=t).slice(-8).reverse().map((e,i)=><div key={i}><time>{elapsed(e.t)}</time><b>{e.status}</b><span>{e.id} · {e.reason}</span></div>)}</div></details>
      <Parameters key={JSON.stringify([settings,configuration.budget])} settings={settings} capacity={parts.find(p=>p.kind==='battery')?.capacityWh??0} coreW={configuration.budget?.coreLoadW} onApply={next=>{setSettings(next);reset();}}/></>}
      <Evidence parts={parts} metrics={metrics} result={result} time={t}/>
      <StkBusPanel result={result} time={t} inertia={metrics.inertia}/>
      <div className="bus-controls bus-exports"><button disabled={busy} onClick={()=>exportTelemetry(result)}>Export telemetry CSV</button>
      <button disabled={busy} onClick={()=>download(replay?'NCDTL-T04-run.json':'NCDTL-T03-run.json',JSON.stringify({...replay?.config??config,events:result.events,verification:checks},null,2),'application/json')}>Export configuration and events</button></div></>}
    </article>;
}
