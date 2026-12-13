import React, {useEffect,useRef} from "react";
import {simMarkup,startSim,cleanupSim,simulationSnapshot} from "./simulator.js";
import "./simulator.css";
import "./academic.css";
import {utcFieldValue} from "./model-audit.js";
import {terms} from "./academic-terms.js";
export default function Simulation({initialConfig,onConfigChange}){
  const host=useRef(null);
  useEffect(()=>{
    host.current.innerHTML=simMarkup();
    startSim();
    if(initialConfig){
      for(const [key,value] of Object.entries(initialConfig)){
        const input=host.current.querySelector(`#sim-${key}`);
        if(input){input.value=key==='epoch'?utcFieldValue(value):value;input.dispatchEvent(new Event('input',{bubbles:true}));}
      }
      host.current.querySelector('#sim-form').dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));
      if(Number.isFinite(initialConfig.jumpTo)){const slider=host.current.querySelector('#sim-time');const cadence=Number(host.current.querySelector('#sim-step').value);slider.value=Math.round(initialConfig.jumpTo/cadence);slider.dispatchEvent(new Event('input',{bubbles:true}));}
    }
    const container=host.current;
    const ids={alt:'h',e:'e',inc:'i',raan:'Omega',arg:'omega',ma:'M0',epoch:'epoch',span:'tf',step:'cadence',lat:'lat',lon:'lon',height:'height',mask:'mask',fov:'FOV',tilt:'theta'};
    for(const [id,term] of Object.entries(ids)){const field=container.querySelector(`#sim-${id}`);if(field&&terms[term]){const label=field.closest('label');if(label)label.title=terms[term][1];field.title=terms[term][1];}}

    return ()=>{
      const config={};
      container.querySelectorAll('#sim-form input, #sim-form select').forEach(input=>{config[input.id.replace('sim-','')]=input.value;});
      onConfigChange?.(simulationSnapshot() || config);
      cleanupSim();container.innerHTML="";
    };
  },[]);
  return <><div className="academic-sim-note"><p>Inspect the SGP4 state, coordinate transformations and access geometry at the selected epoch.</p><a href="#week-1/mathematics">Orbital mathematics →</a><a href="#week-1/payload">Payload specifications</a><a href="#week-1/glossary">Glossary</a></div><div className="simulation-host" ref={host}/></>;
}
