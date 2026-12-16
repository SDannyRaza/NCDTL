import React,{useCallback,useEffect,useMemo,useRef,useState} from 'react';
import {P,SCENARIOS,telemetryCSV} from './section3-engine.js';
import {at,bound,fmt,windowAt,ledger,eclipseInsight,referenceBalance,FACE_NAMES,FACE_COLOURS} from './section3-view.js';
import {Trace,Cube,charts} from './Section3Charts.jsx';
import {ThermalPanel,AttitudePanel} from './Section3ThermalAttitude.jsx';
import {ActuatorPanel,OBSWPanel} from './Section3ActuatorsOBSW.jsx';
import {appendCommand} from './section3-actuators-obsw.js';
import {OBCPanel,AntennaPanel,VerificationPanel,AssumptionsPanel} from './Section3FinalPanels.jsx';
import {STORY_STEPS,storyStop} from './section3-extensions.js';
import './bus-lab.css';
import './section3.css';

const tabs=['Solar/EPS','Battery','Thermal','Attitude','Actuators','OBSW','OBC','Antenna','Verification','Assumptions'];
function saveCSV(result){
 const url=URL.createObjectURL(new Blob([telemetryCSV(result)],{type:'text/csv;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=`NCDTL-T03-S${result.scenario}-seed${result.seed}.csv`;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
function Metric({label,value,unit=''}){return <div><small>{label}</small><strong>{value} <em>{unit}</em></strong></div>}
function Waterfall({result,time}){
 const l=ledger(result,time),items=[['Array energy',l.solar],['Served load',-l.served],['Battery ΔE*',-l.delta],['Losses',-l.loss],['Curtailed',-l.curt]];
 let sum=0;const bars=items.map(([label,v])=>{const before=sum;sum+=v;return {label,v,before,after:sum};});
 const lo=Math.min(0,...bars.flatMap(b=>[b.before,b.after])),hi=Math.max(0,...bars.flatMap(b=>[b.before,b.after]));
 const y=v=>143-119*(v-lo)/(hi-lo||1);
 return <article className="bus-trace s3-waterfall"><header><h4>Array-side energy ledger</h4><span>Wh · cumulative at cursor</span></header>
  <svg viewBox="0 0 560 190" role="img" aria-label="Cumulative energy conservation waterfall">
   <line x1="20" x2="540" y1={y(0)} y2={y(0)} stroke="#7899ac"/>
   {bars.map((b,i)=>{const x=28+i*106,top=Math.min(y(b.before),y(b.after)),h=Math.abs(y(b.before)-y(b.after));return <g key={b.label}>
    <rect x={x} y={top} width="72" height={Math.max(1,h)} fill={b.v>=0?'#59c8b8':'#e9a65b'}/><text x={x+36} y={Math.max(13,top-5)} textAnchor="middle">{fmt(b.v,3)}</text>
    <text x={x+36} y="164" textAnchor="middle">{b.label}</text>
    {i<bars.length-1&&<line x1={x+72} x2={x+106} y1={y(b.after)} y2={y(b.after)} stroke="#7899ac" strokeDasharray="3 2"/>}
   </g>;})}<text x="540" y="184" textAnchor="end">Energy residual: {l.residual.toExponential(2)} Wh</text>
  </svg>
  <div className="bus-kpis s3-ledger"><Metric label="Residual" value={fmt(l.pct,8)} unit="%"/><Metric label="Unserved" value={fmt(l.unserved,4)} unit="Wh"/><Metric label="External injection (A)" value={fmt(l.injected,4)} unit="Wh"/></div>
  <p className="s3-insight">{l.pct<=1?'Energy closure within 1%':'Energy closure exceeds 1%'} at this epoch. Unserved demand is not an energy sink.</p>
  <p className="s3-equation">Esolar = Eserved + ΔEbatt* + Eloss + Ecurt; * excludes externally imposed energy changes.</p>
 </article>;
}
function Incidence({result,time}){const v=k=>at(result,k,time);return <article className="bus-trace"><header><h4>Solar incidence now</h4><span>cos θ · W</span></header>
 {FACE_NAMES.map((n,i)=>{const c=v('cos'+(i+1)),p=v(`face${i+1}_W`);return <div key={n} className="s3-incidence"><b>{n}</b><div className="s3-diverge"><i style={{left:c<0?50+50*c:50,width:50*Math.abs(c)+'%',background:FACE_COLOURS[i]}}/><span/></div><span>{fmt(c,3)}</span><strong>{fmt(p,3)} W</strong></div>;})}
 <p className="s3-insight">{v('eclipse')?'Earth shadow sets every panel output to zero.':'Negative incidence contributes zero generation; positive values use the cosine law.'}</p><p className="s3-equation">cos θᵢ = nᵢ · sᴮ; sᴮ = R(q)ᵀ sᴱᶜᴵ</p></article>}
function BalanceGauge({result,time}){const g=at(result,'bus_W',time),d=at(result,'demand_W',time),ratio=d>0?g/d:NaN;return <article className="bus-trace"><header><h4>Generation versus demand</h4><span>W</span></header>
 <div className="s3-gauge" role="img" aria-label={`Generated ${fmt(g)} watts, demand ${fmt(d)} watts`}><i style={{width:(Number.isFinite(ratio)?Math.min(1,ratio)*100:0)+'%'}}/></div>
 <div className="bus-kpis s3-ledger"><Metric label="EPS output" value={fmt(g,3)} unit="W"/><Metric label="Demand" value={fmt(d,3)} unit="W"/><Metric label="Net bus" value={fmt(g-d,3)} unit="W"/></div>
 <p className="s3-insight">{d===0?'No demand at this epoch.':`${fmt(ratio*100,1)}% of requested power supplied by the array after EPS losses; ${g>=d?'surplus available for charging/curtailment.':'battery or load shedding covers the shortfall.'}`}</p><p className="s3-equation">ΔP = Pgen − Pdemand</p></article>}

export default function Section3Dashboard({orbit,configuration}){
 const [scenario,setScenario]=useState(1),[seed,setSeed]=useState(42),[draft,setDraft]=useState('42');
 const [thermalDisturbance,setThermalDisturbance]=useState(true);
 const [tracking,setTracking]=useState(false),[result,setResult]=useState(null),[error,setError]=useState('');
 const [time,setTime]=useState(0),[speed,setSpeed]=useState(1),[playing,setPlaying]=useState(false);
 const [hover,setHover]=useState(null),[domain,setDomain]=useState([0,1]),[tab,setTab]=useState('Solar/EPS');
 const [checks,setChecks]=useState([]),[verifying,setVerifying]=useState(false);
 const worker=useRef(null),cursor=useRef(0),pendingCursor=useRef(null);
 const [commands,setCommands]=useState([]);
 const [radio,setRadio]=useState({});
 const [story,setStory]=useState(-1),[storyNote,setStoryNote]=useState(null);
 const storyTimer=useRef(null);
 function changeRadio(value){pendingCursor.current=time;setPlaying(false);setRadio(value);}
 function startStory(){setPlaying(false);pendingCursor.current=null;setCommands([]);setTracking(false);setScenario(1);setStoryNote(null);setStory(0);}
 function stopStory(){setStory(-1);setStoryNote(null);clearTimeout(storyTimer.current);}

 function selectScenario(s,t=false){if(s!==scenario||t!==tracking){setCommands([]);pendingCursor.current=null;}setScenario(s);setTracking(t);}
 function command(type,value){if(!result)return;stopStory();setPlaying(false);pendingCursor.current=time;setCommands(old=>appendCommand(old,time,result.duration,type,value));}
 function clearCommands(){pendingCursor.current=time;setPlaying(false);setCommands([]);}
 const seek=useCallback(t=>{if(!result)return;const next=bound(t,result);cursor.current=next;setTime(next);setPlaying(false);},[result]);
 useEffect(()=>{
  setPlaying(false);setResult(null);setError('');setChecks([]);setVerifying(false);setHover(null);cursor.current=0;setTime(0);
  const w=new Worker(new URL('./section3.worker.js',import.meta.url),{type:'module'});worker.current=w;
  w.onmessage=({data})=>{if(data.error){setError(data.error);setVerifying(false);return;}
   if(data.kind==='simulate'){const t=bound(pendingCursor.current??0,data.result);pendingCursor.current=null;cursor.current=t;setTime(t);setResult(data.result);setDomain([0,data.result.duration]);}
   if(data.kind==='verify'){setChecks(data.checks);setVerifying(false);}};
  w.onerror=e=>{setError(e.message||'Worker error');setVerifying(false);};
  w.postMessage({kind:'simulate',input:{orbit,configuration,scenario,seed,tracking,thermalDisturbance,commands,radio}});
  return()=>{w.terminate();if(worker.current===w)worker.current=null;};
 },[orbit,configuration,scenario,seed,tracking,thermalDisturbance,commands,radio]);
 // Story mode seeks stored snapshots, switching scenario only when necessary.
 useEffect(()=>{
  if(story<0||story>=STORY_STEPS.length)return;
  const step=STORY_STEPS[story];setPlaying(false);setTab(step.tab);setHover(null);
  if(scenario!==step.scenario||tracking){setCommands([]);setTracking(false);setScenario(step.scenario);setStoryNote(null);return;}
  if(!result||result.scenario!==step.scenario||result.commands.length){setStoryNote(null);return;}
  const stop=storyStop(result,step.key);const t=bound(stop.time,result);cursor.current=t;setTime(t);setDomain([0,result.duration]);setStoryNote(stop);
  storyTimer.current=setTimeout(()=>{if(story===STORY_STEPS.length-1){setStory(-1);setStoryNote(null);}else setStory(s=>s+1);},8000);
  return()=>clearTimeout(storyTimer.current);
 },[story,result,scenario,tracking]);
 // RAF changes only the shared integer cursor. Physics runs only in the worker.
 useEffect(()=>{if(!playing||!result)return;let frame;const start=performance.now(),initial=cursor.current;
  const tick=now=>{const t=bound(initial+Math.floor((now-start)*speed/1000),result);
   if(t!==cursor.current){cursor.current=t;setTime(t);}if(t>=result.duration){setPlaying(false);return;}frame=requestAnimationFrame(tick);};
  frame=requestAnimationFrame(tick);return()=>cancelAnimationFrame(frame);
 },[playing,speed,result]);
 const energy=useMemo(()=>({...charts.soc,title:'Stored battery energy',unit:'Wh',range:[0,result?.capacity??P.capacity],series:[['battery_Wh','Stored energy','#59c8b8']],limits:[{value:.2*(result?.capacity??P.capacity),label:'SAFE 20%'},{value:.3*(result?.capacity??P.capacity),label:'Recovery 30%'}],equation:'Eₖ₊₁ = clamp(Eₖ + ΔE, 0, C)'}),[result?.capacity]);
 const v=k=>result?at(result,k,time):NaN;
 const validSeed=/^\d+$/.test(draft)&&Number(draft)<=0xffffffff;
 const maxWheel=result?Math.max(...['X','Y','Z'].map(a=>Math.abs(v(`wheel_${a}_mNms`))))/(P.hmax*1000)*100:NaN;
 const lastShadow=useMemo(()=>result?eclipseInsight(result,time):null,[result,time]);
 const insight={solar:v('eclipse')?'Eclipse: all four faces produce 0 W.':`${fmt(v('array_W'),3)} W array power before conversion.`,
  soc:lastShadow?`${lastShadow.end===time&&v('eclipse')?'Current':'Latest'} eclipse: ${fmt(lastShadow.drop,3)} pp SOC drop${Math.abs(lastShadow.injected)>1e-9?' (includes bench injection)':''}.`:`SOC now ${fmt(v('soc_pct'),3)}%; no elapsed eclipse yet.`,
  thermal:`Structure ${fmt(v('structure_C'))} °C · battery ${fmt(v('battery_C'))} °C. A: illustrative thermal coefficients.`,
  pointing:result?.attitudeMode==='prescribed nadir (ideal)'?'Prescribed nadir; near-zero numerical residual, not physical tracking validation.':`Nadir error ${fmt(v('pointing_deg'),4)}°; control-target error ${fmt(v('target_error_deg'),4)}°.`,
  power:`${fmt(v('demand_W')-v('served_W'),3)} W of demand is unserved.`,rate:`Stored energy is ${v('battery_rate_W')<0?'decreasing':v('battery_rate_W')>0?'increasing':'unchanged'} (${fmt(v('battery_rate_W'),3)} W).`,loss:`Curtailed ${fmt(v('curtailed_W'),3)} W; unserved ${fmt(v('unmet_W'),3)} W.`};
 const trace=(key,def=charts[key],prefix='detail')=><Trace key={prefix+key} id={prefix+key} def={def} result={result} time={time} hover={hover} onHover={setHover} onSeek={seek} domain={domain} insight={insight[key]??insight.soc}/>;
 const oneOrbit=result?Math.round(result.period):0;
 return <section className="bus-lab s3-stage2" aria-label="Task 03 spacecraft bus simulator">
  <header className="bus-heading"><div className="kicker">TASK 03 · D05 REFERENCE HARDWARE</div><h2>D05 bus reference lab</h2>
   <p>Reproduce Lecture 03 experiments using the editable D05 component set. Use the guided walkthrough to demonstrate eclipses, attitude tracking, SAFE recovery, thermal disturbance and ground-station visibility.</p>
   <div className="bus-inputs"><a href="#week-2/reference-budgets">Edit the D05 hardware and power budget ↗</a><a href="#week-3/bus">Open the selected 1U simulator ↗</a></div></header>
  <section className="bus-console s3-console" data-story-pass={story>=0&&STORY_STEPS[story].key==='pass'}><div className="bus-clock"><div><small>SHARED UTC CLOCK · D05 TEACHING BASELINE</small><strong>{result?new Date(v('utc_ms')).toISOString().replace('T',' ').replace('.000Z',' UTC'):'Preparing scenario…'}</strong></div><span className="s3-status" data-safe={!!v('safe')}>{result?(v('safe')?'SAFE':'NOMINAL'):'WAITING'} · {result?(v('eclipse')?'ECLIPSE':'SUNLIGHT'):'—'}</span></div>
   <div className="bus-selector s3-scenarios" aria-label="Simulation scenarios">{SCENARIOS.map((s,i)=><button key={s} aria-pressed={scenario===i+1} onClick={()=>{stopStory();selectScenario(i+1,false);if(i===3)setThermalDisturbance(true);}}>0{i+1} {s}</button>)}</div>
   <div className="bus-controls s3-transport"><button className="primary" disabled={!result} onClick={()=>{if(!playing&&cursor.current===result.duration){cursor.current=0;setTime(0);}setPlaying(!playing);}}>{playing?'Pause':'Play'}</button><button disabled={!result} onClick={()=>seek(0)}>Reset cursor</button>
    {[1,10,60].map(x=><button key={x} aria-pressed={speed===x} onClick={()=>setSpeed(x)}>×{x}</button>)}
    <label>Seed <input type="number" min="0" max="4294967295" step="1" value={draft} onChange={e=>setDraft(e.target.value)}/></label><button disabled={!validSeed||Number(draft)===seed} onClick={()=>setSeed(Number(draft))}>Apply</button>
    {scenario===2&&<label><input type="checkbox" checked={tracking} onChange={e=>selectScenario(2,e.target.checked)}/> Dynamic nadir PD</label>}
    <button disabled={!result} onClick={()=>saveCSV(result)}>CSV export</button><button disabled={!result&&story<0} aria-pressed={story>=0} onClick={()=>story>=0?stopStory():startStory()}>{story>=0?'Stop story':'Story mode'}</button></div>
   {error&&<p role="alert">{error}</p>}
   {result&&<><label className="s3-timeline">Elapsed {time.toLocaleString()} / {result.duration.toLocaleString()} s <input className="bus-scrub" aria-label="Shared simulation cursor in seconds" type="range" min="0" max={result.duration} step="1" value={time} onChange={e=>seek(+e.target.value)}/></label>
    <div className="bus-controls s3-zoom"><span>All chart domains</span><button onClick={()=>setDomain([0,result.duration])}>Full run</button><button onClick={()=>setDomain(windowAt(result,time,600))}>±5 min</button><button onClick={()=>setDomain(windowAt(result,time,60))}>±30 s</button><small>Click traces to seek; hover to inspect all charts.</small></div>
    <div className="bus-kpis s3-kpis">{[['SOC',v('soc_pct'),'%'],['Pgen',v('bus_W'),'W'],['Pload demand',v('demand_W'),'W'],['Structure',v('structure_C'),'°C'],['Battery',v('battery_C'),'°C'],['Nadir error',v('pointing_deg'),'°'],['Wheel max',maxWheel,'%'],['OBC rail',v('obc_rail_V'),'V']].map(([l,x,u])=><Metric key={l} label={l} value={fmt(x,2)} unit={u}/>)}<Metric label="Link margin · A" value={fmt(v('link_margin_dB'),2)} unit="dB"/></div></>}
  </section>
  {!result&&!error&&<p role="status">Precomputing full-resolution telemetry in worker…</p>}
  {story>=0&&<section className="bus-console s3-story" role="status"><div><small>GUIDED WALKTHROUGH · {story+1}/{STORY_STEPS.length}</small><h3>{STORY_STEPS[story].title}</h3><p>{storyNote?.caption??'Preparing scenario snapshots…'}</p><p className="s3-equation">Scenario 0{STORY_STEPS[story].scenario} · {storyNote?.available?`t = ${storyNote.time} s`:'Event lookup'} · automatic scenario jumps, not continuous flight; operator commands cleared at start.</p></div><div className="bus-controls"><button disabled={story===0} onClick={()=>{setStoryNote(null);setStory(s=>s-1);}}>Previous</button><button onClick={()=>story===STORY_STEPS.length-1?stopStory():(setStoryNote(null),setStory(s=>s+1))}>{story===STORY_STEPS.length-1?'Finish':'Next stop'}</button></div></section>}
  {result&&<>
   <section className="s3-hero" data-story-chart={story>=0?STORY_STEPS[story].chart??'none':'none'}><article className="bus-trace s3-model"><div className="kicker">LIVE REFERENCE ASSEMBLY</div><h3>1U spacecraft</h3><Cube result={result} time={time}/><dl><div><dt>Attitude</dt><dd>{result.attitudeMode}</dd></div><div><dt>Altitude</dt><dd>{fmt(v('altitude_km'))} km</dd></div><div><dt>Subsatellite point</dt><dd>{fmt(v('latitude_deg'),2)}°, {fmt(v('longitude_deg'),2)}°</dd></div><div><dt>Ground station</dt><dd>{v('station_visible')?'Visible':'Below mask'}</dd></div><div><dt>Sun vector · body</dt><dd>[{['X','Y','Z'].map(a=>fmt(v('sun_body_'+a),3)).join(', ')}]</dd></div></dl></article>
    <div className="s3-hero-charts">{['soc','solar','thermal','pointing'].map(k=>trace(k,charts[k],'hero'))}</div></section>
   <nav className="bus-selector s3-tabs" aria-label="Subsystem detail">{tabs.map(x=><button key={x} aria-pressed={tab===x} onClick={()=>{setTab(x);setHover(null);}}>{x}</button>)}</nav>
   {tab==='Solar/EPS'&&<section className="s3-details"><header><div className="kicker">C04 · C02 / L03</div><h3>Solar generation & electrical distribution</h3><p>Four lateral faces, {P.cells} cells per face × {P.cellW} W/cell; EPS efficiency {fmt(100*result.eps)}%. Unity derating (A). OBC and EPS loads are drawn from D05.</p></header>
    <div className="bus-traces">{trace('solar')}{trace('power')}<Incidence result={result} time={time}/><BalanceGauge result={result} time={time}/>{trace('loss')}<article className="bus-trace"><header><h4>Illuminated faces</h4><span>Stored attitude</span></header><Cube result={result} time={time}/><p className="s3-insight">Panel brightness follows actual generated power, not merely facing the viewer.</p></article></div></section>}
   {tab==='Battery'&&<section className="s3-details"><header><div className="kicker">C03 / L03</div><h3>Battery dynamics & energy accounting</h3><p>Capacity {fmt(result.capacity)} Wh (provisional); initial SOC 80%; charge/discharge efficiency 90%. SAFE {fmt(.2*result.capacity)} Wh, recovery {fmt(.3*result.capacity)} Wh plus health and explicit command.</p><p className="s3-equation">ΔP = Pgen − Pload; ΔE = ηc ΔP Δt/3600 for surplus, ΔE = ΔP Δt/(3600 ηd) for deficit, before capacity clamping.</p></header>
    <div className="bus-traces">{trace('soc')}{trace('energy',energy)}{trace('rate')}{trace('loss')}<Waterfall result={result} time={time}/><article className="bus-trace"><header><h4>Orbital bus energy balance</h4><span>Wh</span></header><div className="bus-kpis s3-ledger"><Metric label="Since start" value={fmt(v('orbit_bus_Wh'),4)} unit="Wh"/><Metric label="First orbit (sampled)" value={oneOrbit<=result.duration?fmt(at(result,'orbit_bus_Wh',oneOrbit)-at(result,'orbit_bus_Wh',0),4):'—'} unit="Wh"/><Metric label="L03 independent fixture" value={fmt(referenceBalance(),3)} unit="Wh"/></div><dl className="s3-fixture"><div><dt>Reference array output</dt><dd>3 W</dd></div><div><dt>Reference sunlight</dt><dd>58.862 min</dd></div><div><dt>Reference EPS efficiency</dt><dd>90%</dd></div><div><dt>Reference demand / period</dt><dd>1.83 W / 94.616 min</dd></div></dl><p className="s3-insight">The independent fixture is not the current nadir run or the change in stored energy.</p><p className="s3-equation">ΔEbus = ∫(Pgen − Pdemand) dt / 3600</p></article></div></section>}
   {tab==='Thermal'&&<ThermalPanel result={result} time={time} hover={hover} onHover={setHover} onSeek={seek} domain={domain} thermalDisturbance={thermalDisturbance} onDisturbance={enabled=>{selectScenario(4,false);setThermalDisturbance(enabled);}}/>}
   {tab==='Attitude'&&<AttitudePanel result={result} time={time} hover={hover} onHover={setHover} onSeek={seek} domain={domain} onAttitudeMode={selectScenario}/>}
   {tab==='Actuators'&&<ActuatorPanel result={result} time={time} hover={hover} onHover={setHover} onSeek={seek} domain={domain} onAttitudeMode={selectScenario} onCommand={command}/>}
   {tab==='OBSW'&&<OBSWPanel result={result} time={time} hover={hover} onHover={setHover} onSeek={seek} domain={domain} onCommand={command} onClear={clearCommands} onScenario={selectScenario}/>}
   {tab==='OBC'&&<OBCPanel result={result} time={time} hover={hover} onHover={setHover} onSeek={seek} domain={domain}/>}
   {tab==='Antenna'&&<AntennaPanel result={result} time={time} hover={hover} onHover={setHover} onSeek={seek} domain={domain} onRadio={changeRadio}/>}
   {tab==='Verification'&&<VerificationPanel result={result} checks={checks} verifying={verifying} onVerify={()=>{setVerifying(true);setError('');worker.current?.postMessage({kind:'verify',input:{orbit,seed}});}}/>}
   {tab==='Assumptions'&&<AssumptionsPanel result={result}/>}
  </>}
  <p className="s3-disclaimer">Educational physics-based simulation; not flight qualified. D05 reference hardware, not the separate premium configuration. Shaded chart intervals indicate eclipse. RF/OBC extensions are assumption-based Week 04 preview.</p>
 </section>;
}
