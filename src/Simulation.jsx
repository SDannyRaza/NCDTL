import React, {useEffect,useMemo,useRef,useState} from "react";
import {createPortal} from 'react-dom';
import {simMarkup,startSim,cleanupSim,simulationSnapshot} from "./simulator.js";
import {GroundStationScene} from './GroundStationScene.jsx';
import {mountDefaults, trackMount} from './ground-station/access.js';
import {ORB} from './orbit.js';
import StkOrbitLab from './StkOrbitLab.jsx';
import "./simulator.css";
import "./academic.css";
import {utcFieldValue} from "./model-audit.js";
import {terms} from "./academic-terms.js";

function SimulatorFacility({epoch,container}) {
  const [expanded,setExpanded]=useState(false);
  const [part,setPart]=useState('mount');
  const mount=useMemo(()=>{
    if(!expanded||!epoch)return mountDefaults;
    let position;
    for(let t=Math.max(0,epoch.sample.t-240);t<=epoch.sample.t;t++){
      const sample=t===epoch.sample.t?epoch.sample:ORB.sample(epoch.orbit,t);
      position=trackMount(position,sample.az,sample.el,sample.contact);
    }
    return position??mountDefaults;
  },[expanded,epoch]);
  return <details onToggle={e=>setExpanded(e.currentTarget.open)}>
    <summary>3D ground facility</summary>
    {expanded&&<><GroundStationScene az={mount.az??mount.parkAz} el={mount.el??mount.parkEl} selected={part}
      onSelect={id=>{if(id==='site')container.querySelector('#sim-map').scrollIntoView({block:'center'});else setPart(id);}}/>
      <p className="smallnote">The Tartu reference mount tracks the configured station line of sight. Select the facility to return to the ground track.</p></>}
  </details>;
}
export default function Simulation({initialConfig,onConfigChange}){
  const host=useRef(null);
  const [facilityHost,setFacilityHost]=useState(null);
  const [epoch,setEpoch]=useState(null);
  const applyConfig = (cfg) => {
    if(!host.current)return;
    for(const [key,value] of Object.entries(cfg)){
      const input=host.current.querySelector(`#sim-${key}`);
      if(input){input.value=key==='epoch'?utcFieldValue(value):value;input.dispatchEvent(new Event('input',{bubbles:true}));}
    }
    host.current.querySelector('#sim-form')?.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
    if(Number.isFinite(cfg.jumpTo)){const slider=host.current.querySelector('#sim-time');const cadence=Number(host.current.querySelector('#sim-step').value);slider.value=Math.round(cfg.jumpTo/cadence);slider.dispatchEvent(new Event('input',{bubbles:true}));}
  };
  useEffect(()=>{
    host.current.innerHTML=simMarkup();
    const container=host.current;
    const updateEpoch=e=>setEpoch(e.detail);
    container.addEventListener('sim-epoch',updateEpoch);
    setFacilityHost(container.querySelector('#sim-facility'));
    startSim();
    if(initialConfig) applyConfig(initialConfig);
    const ids={alt:'h',e:'e',inc:'i',raan:'Omega',arg:'omega',ma:'M0',epoch:'epoch',span:'tf',step:'cadence',lat:'lat',lon:'lon',height:'height',mask:'mask',fov:'FOV',tilt:'theta'};
    for(const [id,term] of Object.entries(ids)){const field=container.querySelector(`#sim-${id}`);if(field&&terms[term]){const label=field.closest('label');if(label)label.title=terms[term][1];field.title=terms[term][1];}}

    return ()=>{
      const config={};
      container.querySelectorAll('#sim-form input, #sim-form select').forEach(input=>{config[input.id.replace('sim-','')]=input.value;});
      onConfigChange?.(simulationSnapshot() || config);
      container.removeEventListener('sim-epoch',updateEpoch);
      cleanupSim();container.innerHTML="";
    };
  },[]);
  return <>
    <div className="academic-sim-note"><p>Inspect the SGP4 state, coordinate transformations and access geometry at the selected epoch.</p><a href="#week-1/mathematics">Orbital mathematics →</a><a href="#week-1/payload">Payload specifications</a><a href="#week-1/glossary">Glossary</a></div>
    <div className="simulation-host" ref={host}/>
    <StkOrbitLab
      currentEpoch={epoch}
      onLoadTle={tle => applyConfig({
        alt: Math.max(200, Math.min(1500, +tle.altKm.toFixed(3))),
        e: Math.min(0.05, +tle.e.toFixed(6)),
        inc: +tle.inc.toFixed(4),
        raan: +tle.raan.toFixed(4),
        arg: +tle.arg.toFixed(4),
        ma: +tle.ma.toFixed(4),
        epoch: tle.epochIso,
        jumpTo: 0,
      })}
    />
    {facilityHost&&createPortal(<SimulatorFacility epoch={epoch} container={host.current}/>,facilityHost)}
  </>;
}
