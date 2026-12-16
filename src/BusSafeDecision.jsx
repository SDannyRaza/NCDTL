import React from 'react';
import {Trace,display,elapsed} from './BusPlots.jsx';
import {safeDemoCommands,safeDemoDuration} from './bus-studies.js';

const demandPlot=['Bus power demand','W',[
  ['demand_W','Total demand'],['adcs_W','VAC02 ADCS'],['obc_served_W','ICEPS core']
]];

function GuardResults({event}) {
  return <ul className="bus-guards" aria-label="Recovery guard results">
    {event.guards.map(guard=><li key={guard.name} data-pass={guard.pass}>
      <span>{guard.name}{Number.isFinite(guard.value)&&<> · {display(guard.value,3)} {guard.unit}</>}</span>
      <b>{guard.pass?'Pass':'Blocked'}</b>
    </li>)}
  </ul>;
}

export function ObcDecision({result,time,parts,baseline}) {
  const {columns:c,events}=result,read=key=>c[key][time];
  const safe=Boolean(read('safe')), recovery=events.findLast(e=>e.t<=time&&e.command==='recover');
  const entry=events.findLast(e=>e.t<=time&&e.status==='SAFE');
  const activeEntry=safe?entry:null;
  const previousDemand=baseline==null
    ? (activeEntry?.t>0 ? c.demand_W[activeEntry.t-1] : null)
    : c.demand_W[baseline];
  const demand=read('demand_W');
  const before=Number.isFinite(previousDemand)?previousDemand:null;
  const scale=Math.max(before??0,demand,1);
  const load=(kind,flag,key,idle)=>{
    if(!parts.some(p=>p.kind===kind))return 'Absent';
    if(flag&&read(flag))return 'Inhibited by SAFE';
    const watts=read(key);
    return watts>0?display(watts,3)+' W':idle;
  };
  return <section className="bus-obc-decision" aria-label="Onboard computer decision">
    <div className="bus-obc-head"><h3>Onboard computer decision</h3><div className="bus-obc-state">
      <span>Battery SOC {Number.isFinite(read('soc_pct'))?display(read('soc_pct'),2)+'%':'unavailable'}</span>
      <strong data-safe={safe}>{safe?'SAFE':'NOMINAL'}</strong></div></div>
    <div className="bus-obc-grid">
      <div className="bus-obc-loads">
        <h4>Bus demand</h4>
        {before!=null&&<div className="bus-demand-row"><span>{baseline==null?'Before SAFE':'Before SOC injection'}</span><strong>{display(before,3)} W</strong><i><b style={{width:100*before/scale+'%'}}/></i></div>}
        <div className="bus-demand-row"><span>At cursor</span><strong>{display(demand,3)} W</strong><i><b style={{width:100*demand/scale+'%'}}/></i></div>
        <dl>{[
          ['ICEPS core',load('avionics',null,'obc_served_W',read('obc_online')?'Online':'Offline')],
          ['VAC02 attitude control',load('adcs','adcs_inhibited_by_safe','adcs_W','Standby')],
          ['XCAM camera',load('camera','camera_inhibited_by_safe','camera_W','Idle')],
        ].map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>
        {baseline!=null&&read('camera_inhibited_by_safe')&&c.camera_W[baseline]===0&&<p>The camera was idle before SAFE entry.</p>}
      </div>
      <div className="bus-obc-response">
        <h4>{recovery?'Latest recovery request':'Recovery rule'}</h4>
        {recovery&&<p className="bus-command-response"><strong data-nack={recovery.status==='NACK'}>{recovery.status}</strong> T+{elapsed(recovery.t)} · {recovery.status==='ACK'?recovery.reason:'Rejected by the checks below'}</p>}
        {recovery?<GuardResults event={recovery}/>:<p>{activeEntry?activeEntry.reason+'. ':''}Recovery requires SOC ≥30%, healthy conditions, and an explicit command.</p>}
        {safe&&read('soc_pct')>=30-1e-9&&<p className="bus-safe-latch">SOC is at or above 30%. SAFE remains active until the computer accepts a recovery command.</p>}
      </div>
    </div>
  </section>;
}

const stepDescriptions=[
  ['Trigger SAFE','Set the bench battery to 20% SOC.'],
  ['Request early recovery','Check why the request is rejected.'],
  ['Restore SOC to 30%','SAFE stays latched without a command.'],
  ['Request recovery','Inspect the recovery checks and response.'],
];
export function SafeRecoveryDemo({result,time,parts,onSeek}) {
  return <section className="bus-safe-demo" aria-labelledby="bus-safe-title">
    <header className="bus-obc-head"><div><h3 id="bus-safe-title">SAFE recovery demonstration</h3>
      <p>Bench SOC setpoints let you inspect each virtual flight software decision.</p></div>
      <span className="bus-demo-clock">T+{elapsed(time)}</span></header>
    <div className="bus-safe-steps">{safeDemoCommands.map(({t,id},i)=>{
      const [title,text]=stepDescriptions[i];
      const command=result.events.find(e=>e.id===id);
      return <button type="button" key={t} aria-current={time>=t&&time<(safeDemoCommands[i+1]?.t??Infinity)?'step':undefined}
        onClick={()=>onSeek(t)}><span>T+{t} s{command&&<> · {command.status}</>}</span><strong>{title}</strong><small>{text}</small></button>;
    })}</div>
    <label className="bus-demo-scrub">Demonstration elapsed time <input type="range" aria-label="SAFE demonstration elapsed seconds" min="0" max={safeDemoDuration} value={time} onChange={e=>onSeek(+e.target.value)}/></label>
    <ObcDecision result={result} time={time} parts={parts} baseline={safeDemoCommands[0].t-1}/>
    <Trace result={result} definition={demandPlot} time={time} start={0} end={safeDemoDuration} onSeek={onSeek}/>
  </section>;
}
