import React, {useEffect, useMemo, useRef, useState} from 'react';
import {renderCachedKatex} from './MathFormula.jsx';
import {busDefaults, busOrbit} from './bus-model.js';
import {pitchOrbit} from './bus-studies.js';
import {IST, intervals, stationPasses, stationSource} from './ground-station/access.js';
import {bands, referenceMargin} from './ground-station/link.js';
import {archiveOffset, archiveQueue, archiveTarget, missionDefaults, targets} from './ground-station/mission.js';
import {forecastMission} from './ground-station/forecast.js';
import {STORAGE_BYTES} from './ground-station/receiver.js';
import {GroundStationMap, GroundStationScene} from './GroundStationScene.jsx';
import MissionTimeline from './MissionTimeline.jsx';
import {OrbitFigure} from './BusStudies.jsx';
import {AttitudeView,OrbitWindows,Trace} from './BusPlots.jsx';
import {premiumInstances} from './premium-data.js';
import {PAYLOAD,gsdAt,halfFovX,halfFovY} from './payload.js';
import {payloadGraphs,trackingGraphs} from './mission-graphs.js';
import MissionPitch,{pitchSteps} from './MissionPitch.jsx';
import StkMissionPanel from './StkMissionPanel.jsx';
import {renderEoSpotCanvas} from './eo-scene.js';
import './bus-lab.css';
import './mission-lab.css';

const fmt=(v,n=1)=>Number.isFinite(v)?v.toLocaleString(undefined,{maximumFractionDigits:n,minimumFractionDigits:n}):'—';
const utc=(epoch,t)=>new Date(epoch+t*1000).toISOString().replace('T',' ').slice(0,19)+' UTC';
const clock=t=>new Date(t*1000).toISOString().slice(11,19);
const commandLabels={capture:'CAPTURE_IMAGE',start:'START_DOWNLINK',stop:'STOP_DOWNLINK',auto:'RESUME_SCENARIO',health:'GET_HK',delete:'DELETE_IMAGE'};
const imageBlock=['Image link eligible','Below the 10° visibility mask','Spacecraft communication path missing',
  'Receiver or onboard power unavailable','Downlink margin below requirement','Transmit power unavailable',
  'Image transfer inhibited in SAFE','Imaging has priority','Image downlink is held or disarmed','Contact crosses the end of this step'];
const captureBlocks=['Capture conditions met','Camera unavailable or inhibited','Imaging inhibited in SAFE',
  'Onboard computer unpowered','Target below the spacecraft horizon','Illumination below the capture requirement',
  'Target outside the camera field of view','Pointing error exceeds 1°','Camera power unavailable','Image exceeds storage quota'];
const downlinkPolicies=['Scenario armed','Manually armed','Operator hold','Awaiting manual command'];
const settingLabels={azRate:['Azimuth slew','°/s',.1,20],elRate:['Elevation slew','°/s',.1,20],
  parkAz:['Park azimuth','°',0,400],parkEl:['Park elevation','°',0,180],
  feedLoss:['Feed loss','dB',0,15],antennaTemp:['Antenna temperature','K',20,1000],
  rxTemp:['Receiver noise temperature','K',10,1500],polLoss:['Polarization loss','dB',0,40],ebNo:['Required Eᵦ/N₀','dB',0,30]};
let nextRun=0;

function demoRun(configuration,scenario) {
  const priority=scenario==='priority';
  return {
    baseConfig:{orbit:{...pitchOrbit,jumpTo:archiveOffset},
      configuration:priority?{...configuration,budget:{...configuration.budget,rateBps:400}}:configuration,
      commands:[],settings:{...busDefaults,start:'cursor'},scenario},
    options:{...missionDefaults,training:true,...(priority?{targetOrder:archiveQueue,storageBytes:9600}:{target:archiveTarget})}
  };
}

function download(name,body,type){
  const url=URL.createObjectURL(new Blob([body],{type}));
  const a=document.createElement('a');
  a.href=url;a.download=name;a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function csv(result){
  const names=Object.keys(result.columns);
  return ['utc,'+names.join(','),...Array.from({length:result.duration+1},(_,t)=>
    new Date(result.epoch+t*1000).toISOString()+','+names.map(name=>{
      const v=result.columns[name][t];return Number.isFinite(v)?v:'';
    }).join(','))].join('\n');
}

function Metric({name,value,unit,sub}) {
  return <div className="mission-metric"><span>{name}</span><strong>{value} <small>{unit}</small></strong>{sub&&<span>{sub}</span>}</div>;
}

function Equation({tex}) {
  const html=useMemo(()=>renderCachedKatex(tex,{displayMode:true}),[tex]);
  return <div className="mission-equation" dangerouslySetInnerHTML={{__html:html}}/>;
}

function ImagePreview({image,dimensions,target,swathKm=353,receivedBytes,totalBytes,verified=true}) {
  const [viewMode,setViewMode]=useState(target?'geo':'raw');
  const canvas=useRef(null);
  const geoCanvas=useRef(null);
  const revealFrac=Number.isFinite(totalBytes)&&totalBytes>0?Math.min(1,Math.max(0,(receivedBytes??totalBytes)/totalBytes)):1;
  useEffect(()=>{
    if(viewMode!=='raw'||!image||!canvas.current)return;
    const {width,height}=dimensions;
    const ctx=canvas.current.getContext('2d'),frame=ctx.createImageData(width,height);
    for(let i=0;i<image.length;i++){
      const lum=image[i];
      frame.data.set([lum*.76,lum*.94,lum,255],i*4);
    }
    ctx.putImageData(frame,0,0);
  },[viewMode,image,dimensions]);
  useEffect(()=>{
    if(viewMode!=='geo'||!target||!geoCanvas.current)return;
    renderEoSpotCanvas(geoCanvas.current,{
      centerLat:target.lat,
      centerLon:target.lon,
      swathKm,
      target,
      captureMode:'reconstruct',
      revealFrac,
      label:verified&&revealFrac>=1?'VERIFIED':`${Math.round(revealFrac*100)}% RX`
    });
  },[viewMode,target,swathKm,revealFrac,verified]);
  return <div style={{display:'grid',gap:6}}>
    {target&&<div style={{display:'flex',gap:6,flexWrap:'wrap',fontSize:11}} role="group" aria-label="Image preview mode">
      <button type="button" aria-pressed={viewMode==='geo'} style={{padding:'3px 8px',minHeight:26,fontSize:11}} onClick={()=>setViewMode('geo')}>Geographic swath (simulated EO)</button>
      <button type="button" aria-pressed={viewMode==='raw'} style={{padding:'3px 8px',minHeight:26,fontSize:11}} onClick={()=>setViewMode('raw')}>Raw {dimensions.width}×{dimensions.height} payload bytes</button>
    </div>}
    {viewMode==='geo'&&target
      ?<canvas className="mission-preview-image" ref={geoCanvas} width={320} height={216}
        aria-label={`Simulated geographic Earth observation view reconstructed at ${target.name}`}/>
      :<canvas className="mission-preview-image" ref={canvas} width={dimensions.width} height={dimensions.height}
        aria-label="Synthetic grayscale image reconstructed by the virtual ground receiver"/>}
  </div>;
}

function PriorityQueue({mission,columns,time,onApply,onInspect}) {
  const [order,setOrder]=useState(()=>mission.plan.map(target=>target.index));
  const [storage,setStorage]=useState(String(mission.storage));
  const [add,setAdd]=useState('');
  const available=targets.map((target,index)=>({...target,index})).filter(target=>!order.includes(target.index));
  const changed=order.join(',')!==mission.plan.map(p=>p.index).join(',')||Number(storage)!==mission.storage;
  const valid=storage!==''&&Number.isInteger(Number(storage))&&Number(storage)>=0&&Number(storage)<=STORAGE_BYTES;
  function move(index,step) {
    setOrder(current=>{
      const next=[...current];
      [next[index],next[index+step]]=[next[index+step],next[index]];
      return next;
    });
  }
  return <div className="mission-queue">
    <div className="mission-field-grid">
      <label>Add target<select value={add} onChange={event=>setAdd(event.target.value)}><option value="">Choose a target</option>
        {available.map(target=><option key={target.index} value={target.index}>{target.name}</option>)}</select></label>
      <label>Onboard storage limit (B)<input type="number" min="0" max={STORAGE_BYTES} step="1" value={storage} onChange={e=>setStorage(e.target.value)}/></label>
    </div>
    <button type="button" disabled={!available.some(target=>String(target.index)===add)} onClick={()=>{setOrder([...order,+add]);setAdd('');}}>Add to queue</button>
    <ol aria-label="Target priority">
      {order.map((index,i)=>{
        const target=targets[index], product=mission.products.find(item=>item.index===index);
        const received=columns['target_'+index+'_received_B']?.[time]??0;
        const blockHistory=columns['target_'+index+'_block'];
        const storageBlocked=blockHistory?.subarray(0,time+1).includes(9);
        const forecastStorage=blockHistory?.subarray(time+1).includes(9);
        const status=!mission.plan.some(p=>p.index===index)?'Pending plan update'
          :product?.completion!=null&&product.completion<=time?(product.hashes?.valid?'Verified on ground':'Received · integrity check failed')
          :product?.deletedAt!=null&&product.deletedAt<=time?'Deleted onboard'
          :product&&product.imageTime<=time?(received?'Partially received':'Queued onboard')
          :columns.exposure_target[time]===index?'Capturing':product?'Capture predicted':storageBlocked?'Blocked by storage'
          :forecastStorage?'Forecast · storage limit':'Awaiting capture opportunity';
        return <li key={index}><div><strong>{target.name}</strong><span>{status} · {fmt(received,0)} / {fmt(mission.frameBytes,0)} B received</span></div>
          <div className="mission-priority-buttons">
            <button type="button" aria-label={'Raise priority for '+target.name} disabled={i===0} onClick={()=>move(i,-1)}>↑</button>
            <button type="button" aria-label={'Lower priority for '+target.name} disabled={i===order.length-1} onClick={()=>move(i,1)}>↓</button>
            <button type="button" aria-label={'Remove '+target.name} disabled={order.length===1} onClick={()=>setOrder(order.filter(id=>id!==index))}>Remove</button>
            {product?.hashes?.valid&&<button type="button" onClick={()=>onInspect(product)}>Inspect receipt</button>}
          </div>
        </li>;
      })}
    </ol>
    <button className="mission-primary" type="button" disabled={!changed||!valid} onClick={()=>onApply(order,Number(storage))}>Apply target plan</button>
    {!valid&&<p role="alert">Enter a whole-byte limit between 0 and {STORAGE_BYTES.toLocaleString()} B.</p>}
    <p className="mission-footnote">Rank 1 wins when more than one target can be captured at the same time. Downlink serves the highest-ranked queued image first. Delivered copies occupy onboard storage until deleted.</p>
  </div>;
}

function NextActions({forecast,epoch,onSeek}) {
  const {capture,downlink}=forecast;
  return <section id="mission-forecast" tabIndex={-1} className="mission-panel mission-anchor" aria-labelledby="next-actions-title">
    <header className="mission-section-head"><div><h3 id="next-actions-title">Next action forecast</h3>
      <p>Predicted from the selected UTC cursor and the current simulated run.</p></div></header>
    <div className="mission-forecast-grid">
      <div className="mission-forecast-card"><h4>Optical capture</h4>
        {capture?<><strong>{capture.target.name}</strong><time>{utc(epoch,capture.start)}</time>
          <p>{fmt(capture.bytes,0)} B generated · {fmt(capture.available,0)} B free at exposure start</p>
          <p>{capture.limit?'Limiting guard · '+captureBlocks[capture.limit]:'All capture guards satisfied across the exposure'}</p>
          <button type="button" onClick={()=>onSeek(capture.start)}>Inspect capture</button></>
          :<><strong>No capture predicted ahead</strong><p>{forecast.target?.name??'All planned targets have generated a frame.'}</p>
            {forecast.captureLimit>0&&<p>Modeled constraint · {captureBlocks[forecast.captureLimit]}</p>}</>}
      </div>
      <div className="mission-forecast-card"><h4>Usable image downlink</h4>
        {downlink?<><strong>{utc(epoch,downlink.start)}</strong>
          <p>{fmt(downlink.capacity,0)} B estimated link capacity · {fmt(downlink.scheduledBytes,0)} B scheduled from the queue</p>
          <p>{fmt(downlink.end-downlink.start,0)} s usable · minimum margin {fmt(downlink.lowestMargin,1)} dB</p>
          <p>{downlink.clipped?'Window reaches the end of the run':downlink.endLimit?'Window ends · '+imageBlock[downlink.endLimit]:'Window ends at '+utc(epoch,downlink.end)}</p>
          <button type="button" onClick={()=>onSeek(downlink.start)}>Inspect downlink</button></>
          :<><strong>No usable downlink predicted ahead</strong>
            {forecast.downlinkLimit>0&&<p>Modeled constraint · {imageBlock[forecast.downlinkLimit]}</p>}</>}
      </div>
    </div>
  </section>;
}

export default function MissionLab({orbit,configuration,session,busSession,launchDemo,presenting,onOpenWorkspace}) {
  const signature=useMemo(()=>JSON.stringify([busOrbit(orbit),configuration]),[orbit,configuration]);
  const preset=launchDemo?demoRun(configuration,launchDemo==='priority'?'priority':'pitch'):null;
  const saved=!launchDemo&&session.current?.signature===signature?session.current:null;
  const busSaved=busSession.current?.signature===signature?busSession.current:null;
  const [baseConfig,setBaseConfig]=useState(()=>preset?.baseConfig??saved?.baseConfig??{
    orbit:busSaved?.pitch?pitchOrbit:busOrbit(orbit),configuration,commands:busSaved?.pitch?[]:busSaved?.commands??[],
    settings:busSaved?.pitch?{...busDefaults,start:'cursor'}:busSaved?.settings??busDefaults,
    scenario:busSaved?.pitch?'pitch':'lab'
  });
  const [options,setOptions]=useState(()=>preset?.options??saved?.config?.mission??missionDefaults);
  const [settled,setSettled]=useState(()=>saved?.result?{result:saved.result,key:JSON.stringify(saved.config),runId:saved.runId}:null);
  const [time,setTime]=useState(preset?55:saved?.time??(busSaved?.pitch?busSaved.pitchTime:busSaved?.time)??0);
  const [speed,setSpeed]=useState(1),[playing,setPlaying]=useState(false);
  const [tourSpeed,setTourSpeed]=useState(0);
  const [panel,setPanel]=useState('overview');
  const [selectedPass,setSelectedPass]=useState(preset?1:saved?.selectedPass??null);
  const [commandTarget,setCommandTarget]=useState(null);
  const [galleryIndex,setGalleryIndex]=useState(null);
  const [visual,setVisual]=useState('both'),[equipment,setEquipment]=useState('mount');
  const mapButton=useRef(null), sceneButton=useRef(null);
  const config=useMemo(()=>({...baseConfig,orbit:{...baseConfig.orbit,...IST},mission:options}),[baseConfig,options]);
  const key=useMemo(()=>JSON.stringify(config),[config]);
  const active=settled?.key===key?settled:null;
  const result=active?.result;
  const columns=result?.columns, mission=result?.mission;
  const t=Math.max(0,Math.min(time,result?.duration??0));
  const passes=useMemo(()=>columns?stationPasses(columns,IST.mask):[],[columns]);
  const pass=passes.find(p=>p.id===selectedPass)??passes.find(p=>p.start<=t&&t<=p.end)??passes[0];
  const tourPass=passes.find(p=>p.id===selectedPass)??passes[0];
  const tour=useMemo(()=>presenting&&result?pitchSteps(result,tourPass):[],[presenting,result,tourPass]);
  const timelineStart=0;
  const lastStep=tour.at(-1);
  const timelineEnd=presenting&&tourPass?Math.max(lastStep?.time??0,Math.ceil(tourPass.end)):result?.duration??0;
  const cursor=Math.max(timelineStart,Math.min(t,timelineEnd));
  const rate=presenting?tourSpeed:speed;
  const counts=useMemo(()=>passes.map(p=>{
    const begin=Math.ceil(p.start),end=Math.min(result.duration,Math.floor(p.end));
    const windows=intervals(result.columns.image_eligible,begin,end);
    const upWindows=intervals(result.columns.uplink_eligible,begin,end);
    const healthWindows=intervals(result.columns.health_eligible,begin,end);
    return {pass:p,windows,upWindows,healthWindows,usable:windows.reduce((sum,x)=>sum+x.end-x.start,0),
      bytes:Math.max(0,result.columns.sent_B[end]-result.columns.sent_B[begin])};
  }),[passes,result]);
  const stats=counts.find(entry=>entry.pass===pass);
  const seek=second=>{setPlaying(false);setTime(second);};
  const choosePass=p=>{setSelectedPass(p.id);seek(Math.ceil(p.start));};
  const read=name=>columns?.[name]?.[t];
  const parts=useMemo(()=>premiumInstances(configuration),[configuration]);
  const camera=parts.find(part=>part.kind==='camera');
  const altitude=read('altitude_km');
  const fov=[halfFovX,halfFovY].map(angle=>2*angle*180/Math.PI);
  const peakBytes=result?.link.rateBps*result?.link.efficiency/8;
  const frameSize=mission?mission.dimensions.width*mission.dimensions.height:0;
  const delivered=mission?.products.filter(p=>p.hashes?.valid&&p.completion<=t)??[];
  const viewed=delivered.find(p=>p.index===galleryIndex)??delivered.at(-1);
  const transferComplete=Boolean(viewed);
  const forecast=useMemo(()=>result?forecastMission(result,t):null,[result,t]);
  const inFocus=targets[read('capture_target')]??mission?.target;
  const manualTarget=mission?.plan.some(p=>p.index===commandTarget)?commandTarget:mission?.plan[0].index;
  const lastCommand=result?.events.findLast(e=>e.t<=t&&e.id.startsWith('TC-'));
  const captureStatus=read('reserved_B')?'Exposing frame':mission?.imageTime!=null&&mission.imageTime<=t?'Frame generated'
    :options.auto?'Waiting for capture opportunity':'Awaiting manual command';
  const caption=options.training?'D06-B virtual radios · educational scenario':'Section 2 spacecraft · unverified radio integration';

  useEffect(()=>{
    if(active)return;
    setPlaying(false);
    let cancelled=false;
    const worker=new Worker(new URL('./bus.worker.js',import.meta.url),{type:'module'});
    const runId='T04-'+String(++nextRun).padStart(3,'0');
    worker.onmessage=({data})=>{if(!cancelled)setSettled({key,runId,...data});};
    worker.onerror=event=>{if(!cancelled)setSettled({key,error:event.message||'Mission worker failed'});};
    worker.postMessage(config);
    return ()=>{cancelled=true;worker.terminate();};
  },[active,key,config]);

  useEffect(()=>{
    if(!result||!playing)return;
    if(cursor>=timelineEnd){setPlaying(false);return;}
    const delay=rate===0?500:rate===1?1000:250;
    const timer=setInterval(()=>setTime(previous=>{
      const second=Math.max(timelineStart,previous);
      // Guided playback advances one committed second per frame so the ground mount
      // never appears to jump over intermediate pointing states.
      const increment=rate===0?1:Math.max(1,Math.round(rate*delay/1000));
      const next=tour.find(step=>step.time>second)?.time??timelineEnd;
      return Math.min(timelineEnd,next,second+increment);
    }),delay);
    return ()=>clearInterval(timer);
  },[result,playing,rate,timelineStart,timelineEnd,tour,cursor>=timelineEnd]);

  useEffect(()=>{
    if(!result)return;
    session.current={signature,baseConfig,config,result,time:t,selectedPass,runId:active.runId,returnToBus:false};
  },[session,signature,baseConfig,config,result,t,selectedPass,active]);

  function openBus(second=t){
    session.current={...session.current,time:second,returnToBus:true};
    location.hash='week-3/bus';
  }
  function loadDemo(scenario){
    const demo=demoRun(configuration,scenario);
    setBaseConfig(demo.baseConfig);
    setOptions(demo.options);
    setTime(55);setSelectedPass(1);setGalleryIndex(null);setPlaying(false);setPanel('overview');
  }
  function useActive(){
    setBaseConfig({orbit:busOrbit(orbit),configuration,commands:busSaved?.pitch?[]:busSaved?.commands??[],settings:busSaved?.pitch?busDefaults:busSaved?.settings??busDefaults,scenario:'lab'});
    setOptions(missionDefaults);setTime(0);setSelectedPass(null);setPlaying(false);
  }
  function queue(type){
    setPlaying(false);
    setOptions(prev=>({...prev,requests:[...prev.requests,{t,id:'TC-'+(prev.requests.length+1),type,label:commandLabels[type],target:manualTarget}]}));
  }
  function equipmentClick(part){
    if(part==='site'){setVisual('map');requestAnimationFrame(()=>mapButton.current?.focus());}
    else setEquipment(part);
  }
  const updateNumber=(group,name,value)=>{
    const [, ,lo,hi]=settingLabels[name];
    if(value==='')return;
    setOptions(prev=>({...prev,[group]:{...prev[group],[name]:Math.min(hi,Math.max(lo,Number(value)))}}));
  };
  const cols={az:'azimuth_deg',el:'elevation_deg',margin:'ground_down_margin_dB',uplink:'ground_up_margin_dB'};
  const start=Math.max(0,pass?Math.floor(pass.start)-40:t-300),end=Math.min(result?.duration??0,pass?Math.ceil(pass.end)+40:t+300);
  function jumpToPanel(id,scroll=false) {
    setPanel(id);
    requestAnimationFrame(()=>{
      const destination=document.getElementById('mission-panel-'+id);
      destination?.focus({preventScroll:true});
      if(scroll)document.getElementById('mission-controller')?.scrollIntoView({block:'start'});
    });
  }
  function togglePlayback() {
    if(!playing&&(t<timelineStart||t>=timelineEnd))setTime(timelineStart);
    setPlaying(value=>!value);
  }

  if(presenting){
    if(!result)return <p className="mission-status" role={active?.error?'alert':'status'}>{active?.error??'Preparing mission walkthrough…'}</p>;
    return <MissionPitch key={active.runId} result={result} orbit={config.orbit} steps={tour} time={cursor}
      pass={tourPass} start={timelineStart} end={timelineEnd} parts={parts}
      timeline={<MissionTimeline guided epoch={result.epoch} time={cursor} start={timelineStart} end={timelineEnd}
        playing={playing} speed={tourSpeed} onPlay={togglePlayback} onSpeed={setTourSpeed} onSeek={seek}/>}
      scenario={baseConfig.scenario} onUseDelivery={()=>loadDemo('pitch')} onUsePriority={()=>loadDemo('priority')}
      onSeek={seek} onBus={openBus} onOpenWorkspace={onOpenWorkspace}
      onDownload={product=>download(active.runId+'-'+product.id+'-received.raw',product.receiver,'application/octet-stream')}
      onRenderImage={image=><ImagePreview image={image} dimensions={mission.dimensions} target={inFocus} swathKm={2*altitude*Math.tan(halfFovX)} receivedBytes={read('received_B')} totalBytes={frameSize} verified={true}/>}/>;
  }

  const workspaceHeader=<header className="mission-workspace-head"><div><h2>Mission simulator</h2><p>IST-GS-01 · {active?.runId??'Preparing run'} · {caption}</p></div>
      <div className="mission-actions"><button onClick={useActive}>Use Section 1 orbit</button><button onClick={()=>loadDemo('priority')}>Load priority queue demo</button><button className="mission-primary" onClick={()=>loadDemo('pitch')}>Load capture-to-delivery demo</button></div>
    </header>;
  return <article className="mission-lab">
    {!result&&workspaceHeader}
    {active?.error?<p className="mission-status" role="alert">{active.error}</p>:!result?<p className="mission-status" role="status">Computing the shared orbit and mission timeline…</p>:<>
    <div id="mission-controller" className="mission-control-deck">
      <MissionTimeline epoch={result.epoch} time={t} end={result.duration} playing={playing} speed={speed}
        onSpeed={setSpeed} onSeek={seek} onPlay={togglePlayback}/>
      <nav className="mission-workspace-tabs" aria-label="Mission workspace panels">
        {[['overview','Overview'],['payload','Optical payload'],['ground','Ground link'],['delivery','Operations & delivery']].map(([id,label])=>
          <button key={id} type="button" aria-controls={'mission-panel-'+id} aria-pressed={panel===id} onClick={()=>jumpToPanel(id)}>{label}</button>)}
      </nav>
    </div>
    {workspaceHeader}
    <div className="mission-live-strip">
      <Metric name="Spacecraft mode" value={mission.modeLabels[read('mission_mode')]}/>
      <Metric name="Station elevation" value={fmt(read(cols.el))} unit="°"/>
      <Metric name="Downlink margin" value={fmt(read(cols.margin))} unit="dB"/>
      <Metric name="Unique image bytes" value={fmt(read('received_B'),0)} unit="B"/>
    </div>
    <div id="mission-panel-overview" className="mission-workspace-panel" tabIndex={-1} hidden={panel!=='overview'}>
    {panel==='overview'&&<><div className="shared-vis-pair">
      <section className="shared-vis-card"><h3>Orbit visualization</h3><OrbitFigure result={result} time={t}/></section>
      <section className="shared-vis-card"><h3>Spacecraft visualization</h3><AttitudeView parts={parts} q={[0,1,2,3].map(i=>read('q'+i))}/></section>
    </div>
    <div className="shared-vis-pair" style={{marginTop:14}}>
      <section className="shared-vis-card">
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginBottom:8}}>
          <h3 style={{margin:0}}>Optical payload</h3>
          <button type="button" style={{fontSize:11,padding:'4px 8px',minHeight:28}} onClick={()=>jumpToPanel('payload',true)}>Full view →</button>
        </div>
        <GroundStationMap columns={columns} time={t} period={result.period} epoch={result.epoch} station={config.orbit}
          fov={config.orbit.fov} tilt={config.orbit.tilt} hasCamera={Boolean(camera)} target={inFocus} onFacility={()=>jumpToPanel('ground',true)}/>
      </section>
      <section className="shared-vis-card">
        <div style={{display:'flex',justifyContent:'space-between',alignItems:'center',gap:8,marginBottom:8}}>
          <h3 style={{margin:0}}>Ground link</h3>
          <button type="button" style={{fontSize:11,padding:'4px 8px',minHeight:28}} onClick={()=>jumpToPanel('ground',true)}>Full view →</button>
        </div>
        <GroundStationScene az={read('mount_az_deg')} el={read('mount_el_deg')} selected={equipment} onSelect={equipmentClick}/>
      </section>
    </div>
    <OrbitWindows result={result} time={t} onSeek={seek}/>
    <NextActions forecast={forecast} epoch={result.epoch} onSeek={seek}/>
    {baseConfig.scenario==='priority'&&<p className="mission-footnote">Priority demo · 400 bit/s gross downlink and 9,600 B of onboard storage. Inspect LOS to compare delivered, partial, and storage-limited targets.</p>}
    <nav className="mission-workspace-links" aria-label="Shared mission inputs">
      <a href="#week-1/orbital-simulation">Section 1 orbit ↗</a><a href="#week-2/components">Section 2 spacecraft ↗</a>
      <button type="button" onClick={()=>openBus()}>Section 3 bus replay ↗</button>
    </nav></>}
    </div>
    <div id="mission-panel-payload" className="mission-workspace-panel" tabIndex={-1} hidden={panel!=='payload'}>
    <section className="mission-panel" aria-labelledby="optical-payload-title">
      <header className="mission-section-head"><div><h3 id="optical-payload-title">Optical payload</h3>
        <p>{camera?.name??'Camera absent'} · {inFocus.name} · {captureBlocks[read('capture_block')]}</p></div>
        <a href="#week-1/payload">Camera specifications ↗</a></header>
      {camera&&<div className="mission-metrics">
        <Metric name="Detector field of view" value={fov.map(x=>fmt(x)).join(' × ')} unit="°" sub={`${PAYLOAD.width} × ${PAYLOAD.height} pixels`}/>
        <Metric name="Nadir ground sampling" value={fmt(gsdAt(altitude),0)} unit="m/px" sub="Pixel pitch × altitude ÷ focal length"/>
        <Metric name="Nadir swath estimate" value={fmt(2*altitude*Math.tan(halfFovX))} unit="km" sub="Cross-track flat-ground approximation"/>
        <Metric name="Target line-of-sight error" value={fmt(read('target_error_deg'),2)} unit="°" sub={read('target_in_fov')?'Target in field of view · ≤1° capture guard':'Target outside the capture field of view'}/>
      </div>}
      <p className="mission-footnote">The footprint follows spacecraft attitude. A target must stay inside the capture guard throughout the simulated exposure. Spacecraft pointing comes from Section 3 ADCS. The ground rotator uses its own slew limits.</p>
      <p className="mission-footnote">The selected frame generates <strong>{fmt(frameSize,0)} B</strong>. At {fmt(peakBytes,0)} B/s it needs at least {fmt(frameSize/peakBytes)} s of usable downlink before packet, priority-traffic and outage effects.</p>
      {panel==='payload'&&<div className="mission-chart-grid">
        {payloadGraphs.map(definition=><Trace key={definition[0]} result={result} definition={definition}
          start={Math.max(0,t-120)} end={Math.min(result.duration,t+120)} time={t} onSeek={seek}/>)}
      </div>}
    </section>
    </div>
    <div id="mission-panel-ground" className="mission-workspace-panel" tabIndex={-1} hidden={panel!=='ground'}>
    {panel==='ground'&&<><section id="mission-station" tabIndex={-1} className="mission-panel mission-anchor" aria-labelledby="station-title">
      <header className="mission-section-head"><div><span className="mission-kicker">Islamabad · 33.51981° N / 73.17582° E</span><h3 id="station-title">IST-GS-01 ground station</h3></div>
        <div className="shared-ground-switch" aria-label="Station view"><button aria-pressed={visual==='both'} onClick={()=>setVisual('both')}>Both views</button><button ref={sceneButton} aria-pressed={visual==='facility'} onClick={()=>setVisual('facility')}>3D ground facility</button><button ref={mapButton} aria-pressed={visual==='map'} onClick={()=>setVisual('map')}>2D ground track</button></div>
      </header>
      <div className={visual==='both'?'shared-vis-pair':undefined}>
        {visual!=='facility'&&<GroundStationMap columns={columns} time={t} period={result.period} epoch={result.epoch} station={config.orbit}
          fov={config.orbit.fov} tilt={config.orbit.tilt} hasCamera={Boolean(camera)} target={inFocus} onFacility={()=>{setVisual('facility');requestAnimationFrame(()=>sceneButton.current?.focus());}}/>}
        {visual!=='map'&&<GroundStationScene az={read('mount_az_deg')} el={read('mount_el_deg')} selected={equipment} onSelect={equipmentClick}/>}
      </div>
      <div className="mission-station-inspection">
        <aside className="mission-inspector"><div className="mission-kicker">Equipment inspector</div>
          <div className="mission-equipment">{[['mount','Rotator'],['vhf','VHF array'],['uhf','UHF array'],['site','Campus map']].map(([id,label])=><button key={id} aria-pressed={id===equipment&&visual!=='map'||id==='site'&&visual==='map'} onClick={()=>equipmentClick(id)}>{label}</button>)}</div>
          {equipment==='mount'?<>
            <h4>Azimuth / elevation mount</h4><p>0–400° mechanical azimuth · 0–180° mechanical elevation. The geometric access mask is 10°.</p>
            <dl><dt>Sky direction</dt><dd>{fmt(read(cols.az))}° / {fmt(read(cols.el))}°</dd><dt>Commanded position</dt><dd>{fmt(read('command_az_deg'))}° / {fmt(read('command_el_deg'))}°</dd><dt>Achieved position</dt><dd>{fmt(read('mount_az_deg'))}° / {fmt(read('mount_el_deg'))}°</dd><dt>Pointing error</dt><dd>{fmt(read('tracking_error_deg'),2)}°</dd></dl>
            <span className="mission-chip">{read('zenith_flag')?'Zenith · azimuth undefined':read('slew_limited')?'Slewing':read('station_visible')?'Tracking':'Parked'}</span>
          </>:<>
            <h4>{bands[equipment].name}</h4><p>{bands[equipment].count} crossed Yagis · {equipment==='vhf'?'Command uplink':'Telemetry and imagery downlink'}</p>
            <dl><dt>Frequency</dt><dd>{bands[equipment].mhz} MHz</dd><dt>Array peak gain</dt><dd>{bands[equipment].peak} {equipment==='uhf'?'dBi ref.':'dBic assumed'}</dd><dt>Gaussian beamwidth</dt><dd>{bands[equipment].beam}° assumed</dd><dt>Gain toward spacecraft</dt><dd>{fmt(read(equipment==='uhf'?'ground_gain_dBic':'ground_vhf_gain_dBic'))} dB</dd><dt>Polarization</dt><dd>{bands[equipment].polarization}</dd></dl>
          </>}
          <a href={stationSource} target="_blank" rel="noreferrer">Tartu Observatory equipment reference ↗</a>
        </aside>
      </div>
      <p className="mission-footnote">Tartu Observatory antenna layout on an illustrative facility. The map uses the D04 Islamabad location and a 500 m assumed ellipsoid height.</p>
    </section>
    <section className="mission-panel" aria-labelledby="pass-title"><header className="mission-section-head"><div><h3 id="pass-title">Access and RF performance</h3><p>{caption}</p></div>{pass&&<label>Station pass<select value={pass.id} onChange={e=>choosePass(passes.find(p=>p.id===+e.target.value))}>{passes.map(p=><option key={p.id} value={p.id}>Pass {p.id} · {utc(result.epoch,p.start).slice(11,19)}</option>)}</select></label>}</header>
      <div className="mission-metrics">
        <Metric name="Geometric duration" value={pass?fmt(pass.end-pass.start):'—'} unit="s" sub={pass?'AOS to LOS at the 10° mask':'No pass in this run'}/>
        <Metric name="Usable image link" value={stats?fmt(stats.usable,0):'—'} unit="s" sub="Whole eligible simulation steps"/>
        <Metric name="Downlink margin" value={fmt(read(cols.margin),2)} unit="dB" sub={imageBlock[read('image_block')]}/>
        <Metric name="Unique image received" value={fmt(read('received_B'),0)} unit="B" sub={transferComplete?'SHA-256 verified':`Pass transferred ${stats?fmt(stats.bytes,0):'0'} B`}/>
      </div>
      {pass&&<div className="mission-events">
        <button onClick={()=>seek(Math.ceil(pass.start))}>{pass.partialStart?'Run starts in contact':'AOS'} <b>{utc(result.epoch,pass.start).slice(11,19)}</b></button>
        <button onClick={()=>seek(pass.peak)}>Peak elevation <b>{fmt(columns.elevation_deg[pass.peak])}°</b></button>
        <button onClick={()=>seek(Math.ceil(pass.end))}>{pass.partialEnd?'Run ends in contact':'LOS'} <b>{utc(result.epoch,pass.end).slice(11,19)}</b></button>
        {mission.imageTime!=null&&<button onClick={()=>seek(mission.imageTime)}>Image queued <b>{clock(mission.imageTime)}</b></button>}
        {mission.products.filter(p=>p.hashes?.valid).map(p=><button key={p.id} onClick={()=>{setGalleryIndex(p.index);seek(p.completion);jumpToPanel('delivery',true);}}>Verified delivery <b>{clock(p.completion)}</b></button>)}
        <button onClick={()=>jumpToPanel('delivery',true)}>Inspect delivery →</button>
      </div>}
      <div className="mission-chart-grid">
        {trackingGraphs.map(definition=><Trace key={definition[0]} result={result} definition={definition}
          {...{start,end,time:t,onSeek:seek}}/>)}
      </div>
      <details className="mission-facts"><summary>RF terms, assumptions, and scheduled windows</summary>
        <div className="mission-metrics">
          <Metric name="Slant range" value={fmt(read('range_km'))} unit="km"/>
          <Metric name="Antenna-port noise" value={fmt(read('ground_noise_K'))} unit="K"/>
          <Metric name="Receive G/T" value={fmt(read('ground_GT_dB_K'))} unit="dB/K"/>
          <Metric name="Downlink C/N₀" value={fmt(read('ground_CN0_dBHz'))} unit="dB-Hz"/>
        </div>
        <p>Uplink and downlink are evaluated independently. The ground receiver includes its feed loss in the effective antenna-port noise temperature. Pointing reduces directional gain, while polarization and other path losses enter the budget separately. Reference sensitivity fixture at 1,000 km: {fmt(referenceMargin(),2)} dB (D05-C).</p>
        <Equation tex={String.raw`T_{\mathrm{sys}}=T_{\mathrm{ant}}+(L_f-1)T_{\mathrm{feed}}+L_f T_{\mathrm{rx}},\qquad G/T = G_{\mathrm{rx}}-10\log_{10}(T_{\mathrm{sys}})`}/>
        <Equation tex={String.raw`C/N_0=\mathrm{EIRP}-L_{\mathrm{FS}}-L_{\mathrm{pol}}-L_{\mathrm{other}}+G/T+228.6`}/>
        <p>Feed loss <var>L</var><sub>f</sub> is a linear ratio. Temperatures are in kelvin, EIRP in dBW, and ground receiver gain and propagation losses use decibels. Downlink margin equals the available energy per bit to noise density ratio minus its required value.</p>
        {stats&&[['Commands',stats.upWindows],['Housekeeping',stats.healthWindows],['Imagery',stats.windows]].map(([label,windows])=><p key={label}><strong>{label}</strong> · {windows.map(w=>clock(w.start)+'–'+clock(w.end)).join(', ')||'No eligible interval'}</p>)}
      </details>
    </section>
    <StkMissionPanel result={result} time={t} orbit={result.orbit} pass={pass}/>
    <section className="mission-panel" aria-label="Ground station configuration">
      <details className="mission-facts"><summary>Ground station model settings</summary>
        <p>Nominal slew rates, gain patterns and RF losses are teaching assumptions. This workspace uses simulated RF and software commands.</p>
        <div className="mission-settings">{[['mount',['azRate','elRate','parkAz','parkEl']],['rf',['feedLoss','antennaTemp','rxTemp','polLoss','ebNo']]].flatMap(([group,fields])=>fields.map(name=>{
          const [label,unit,min,max]=settingLabels[name];
          return <label key={name}>{label} · {unit}<input type="number" min={min} max={max} step="any" defaultValue={options[group][name]} key={label+options[group][name]}
            onBlur={e=>updateNumber(group,name,e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.currentTarget.blur();}}/></label>;
        }))}</div>
      </details>
    </section></>}
    </div>
    <div id="mission-panel-delivery" className="mission-workspace-panel" tabIndex={-1} hidden={panel!=='delivery'}>
    <section id="mission-delivery" className="mission-panel mission-ledger mission-anchor" aria-labelledby="delivery-title"><header className="mission-section-head"><div><h3 id="delivery-title">Scenario operations and delivery</h3><p>{mission.plan.length} planned {mission.plan.length===1?'target':'targets'} · {mission.modeLabels[read('mission_mode')]} · SOC {fmt(read('soc_pct'))}%</p></div>
      <label>Operations mode<select value={options.auto?'automatic':'manual'} onChange={e=>setOptions(p=>({...p,auto:e.target.value==='automatic'}))}><option value="automatic">Automatic</option><option value="manual">Manual commands</option></select></label>
    </header>
      <div className="mission-operation-status" aria-label="Scenario status">
        <div><span>Optical capture</span><strong>{captureStatus}</strong></div>
        <div><span>Image downlink</span><strong>{read('mission_mode')===2?`Sending ${targets[read('transfer_target')]?.name??'image'}`:transferComplete?`${delivered.length} verified ${delivered.length===1?'image':'images'}`:downlinkPolicies[read('downlink_policy')]}</strong></div>
        <div><span>Automatic housekeeping received</span><strong>{fmt(read('automatic_housekeeping_B'),0)} B</strong></div>
      </div>
      <p className="mission-footnote">Automatic mode acquires the target when capture conditions hold, sends an initial housekeeping report in each usable pass, and transfers queued image bytes as the link allows.</p>
      <h4>Multi-target priority queue</h4>
      <PriorityQueue mission={mission} columns={columns} time={t}
        onApply={(targetOrder,storageBytes)=>setOptions(p=>({...p,targetOrder,storageBytes}))}
        onInspect={product=>{setGalleryIndex(product.index);seek(product.completion);}}/>
      <div className="mission-station-grid">
        <div><div className="mission-field-grid">
          <label>Manual command target<select value={manualTarget} onChange={e=>setCommandTarget(+e.target.value)}>{mission.plan.map(p=><option key={p.index} value={p.index}>{p.name}</option>)}</select></label>
          <label>Frame format<select value={options.fullFrame?'full':'preview'} onChange={e=>setOptions(p=>({...p,fullFrame:e.target.value==='full'}))}><option value="preview">Preview · 4,800 B</option><option value="full">XCAM C3D raw · 1,310,720 B</option></select></label>
        </div>
        <div className="mission-checks"><label><input type="checkbox" checked={options.training} onChange={e=>setOptions(p=>({...p,training:e.target.checked}))}/> Use D06-B virtual radio fixture</label>
          <label><input type="checkbox" checked={options.preload} onChange={e=>setOptions(p=>({...p,preload:e.target.checked}))}/> Preload a synthetic image for transfer practice</label>
        </div>
        <p className="mission-footnote">Capture requires a visible target, sunlight, target solar elevation ≥10°, pointing error ≤1°, available power, and storage. A representative frame is generated after three seconds of continuously valid conditions.</p>
        <div className="mission-metrics mission-capture">
          <Metric name="Target solar elevation" value={fmt(read('target_sun_deg'))} unit="°"/>
          <Metric name="Target pointing error" value={fmt(read('target_error_deg'))} unit="°"/>
          <Metric name="Radio load" value={fmt(read('radio_W'),2)} unit="W"/>
        </div>
        <h4>Manual ground commands</h4>
        <p className="mission-footnote">{read('uplink_eligible')?'Simulated uplink available at this second.':'Commands sent at this second will be rejected by the uplink guard.'} STOP_DOWNLINK holds imagery across passes. RESUME_SCENARIO returns downlink control to the selected operations mode.</p>
        <div className="mission-actions" aria-label="Ground-originated commands">{Object.entries(commandLabels).map(([id,label])=><button type="button" key={id} onClick={()=>queue(id)}>{label}</button>)}</div>
        {lastCommand&&<p className="mission-footnote"><strong>{lastCommand.id} · {lastCommand.status}</strong> · {lastCommand.reason}</p>}
        </div>
        <div className="mission-product">
          <h4>Ground receiver</h4>
          {transferComplete?<ImagePreview image={viewed.receiver} dimensions={mission.dimensions} target={targets[viewed.index]} swathKm={2*altitude*Math.tan(halfFovX)} receivedBytes={frameSize} totalBytes={frameSize} verified={Boolean(viewed?.hashes?.valid)}/>:<div className="mission-image-placeholder"><span>◇</span>Awaiting a verified image</div>}
          <p>{read('received_B').toLocaleString()} unique bytes · first missing offset {read('next_offset_B').toLocaleString()} B</p>
          <p>{fmt(read('onboard_B'),0)} / {fmt(mission.storage,0)} B onboard · {fmt(read('reserved_B'),0)} B reserved · {fmt(read('deleted_B'),0)} B deleted</p>
          {transferComplete&&<><label>Verified product<select value={viewed.index} onChange={e=>setGalleryIndex(+e.target.value)}>{delivered.map(p=><option key={p.id} value={p.index}>{targets[p.index].name}</option>)}</select></label>
            <div className="mission-chip">SHA-256 match · {viewed.origin}</div><code title={viewed.hashes.received}>{viewed.hashes.received}</code>
            <button onClick={()=>download(active.runId+'-'+viewed.id+'-received.raw',viewed.receiver,'application/octet-stream')}>Download verified raw image</button></>}
        </div>
      </div>
      <details className="mission-facts"><summary>Command and delivery event log</summary>
        <div className="mission-log">{result.events.filter(e=>e.t<=t && (/^(TC-|AUTO-|IMAGE-)/.test(e.id))).map((e,i)=><button key={i} onClick={()=>seek(e.t)}><span>{clock(e.t)}</span><strong>{e.id} · {e.status}</strong><span>{e.reason}</span></button>)}</div>
      </details>
    </section>
    <section className="mission-panel">
      <div className="mission-actions">
        <button onClick={()=>download(active.runId+'-telemetry.csv',csv(result),'text/csv')}>Export telemetry CSV</button>
        <button onClick={()=>download(active.runId+'-events.json',JSON.stringify({schemaVersion:1,runId:active.runId,epochUtc:utc(result.epoch,0),
          config,events:result.events,passes:counts,products:mission.products.map(({source,receiver,...product})=>product)},null,2),'application/json')}>Export configuration and events</button>
        <a href="#week-4/task">Read T04 assignment</a>
        <a href={import.meta.env.BASE_URL+'t04-ground-station-addendum.md'} download>Download T04 addendum and verification plan</a>
      </div>
    </section>
    </div>
    </>}
  </article>;
}
