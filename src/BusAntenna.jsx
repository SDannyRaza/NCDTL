import React,{useMemo} from 'react';
import {antennaPasses,antennaSnapshot} from './bus-studies.js';
import {display,elapsed} from './BusPlots.jsx';

function AntennaAngle({angle,visible}) {
  if(!Number.isFinite(angle))return <p className="bus-rf-angle-empty">Install the UHF patch in Section 2 to inspect antenna pointing.</p>;
  const theta=angle*Math.PI/180;
  const point=(r,a)=>[132+r*Math.cos(a),171-r*Math.sin(a)];
  const [x,y]=point(94,theta),[ax,ay]=point(39,theta);
  return <figure className="bus-rf-angle">
    <svg viewBox="0 0 264 200" role="img" aria-label={'Angle between the Earth-facing minus Z boresight and the station direction: '+display(angle,1)+' degrees'}>
      <path d="M38 171 A94 94 0 0 1 226 171" fill="none" stroke="#405e73"/>
      <path d="M132 171V77" fill="none" stroke="#405e73" strokeDasharray="3 5"/>
      <path d="M132 171H226" stroke="#87e0d4" strokeWidth="2"/>
      <path d={`M171 171 A39 39 0 0 0 ${ax} ${ay}`} fill="none" stroke="#f1bd86" strokeWidth="1.5"/>
      <line x1="132" y1="171" x2={x} y2={y} stroke="#f1bd86" strokeWidth="2" strokeDasharray={visible?undefined:'3 4'}/>
      <circle cx={x} cy={y} r="3.5" fill="#f1bd86"/>
      <rect x="127" y="166" width="10" height="10" rx="2" fill="#b8d2df"/>
      <g fill="#aac3d1" textAnchor="middle"><text x="37" y="188">180°</text><text x="132" y="65">90°</text><text x="227" y="188">0°</text></g>
      <g textAnchor="middle" fontWeight="600"><text x="132" y="22" fill="#f1bd86">{display(angle,1)}° off-axis</text></g>
    </svg>
    <figcaption><span><i/>Earth-facing −Z boresight</span><span><i/>Direction to station</span></figcaption>
  </figure>;
}

export default function BusAntenna({result,time,onSeek,stationName}) {
  const passes=useMemo(()=>antennaPasses(result),[result]);
  const selected=passes.find(p=>time>=p.start&&time<=p.end)??passes.find(p=>p.start>time)??passes.at(-1);
  const snapshot=antennaSnapshot(result,time),read=key=>result.columns[key][time];
  const stamp=t=>new Date(result.epoch+t*1000).toISOString().replace('T',' ').slice(0,19);
  const angle=Number.isFinite(snapshot.offAxis),margin=Number.isFinite(snapshot.margin);
  const link=result.link;
  return <section id="bus-rf-panel" className="bus-rf" aria-labelledby="bus-rf-title" tabIndex={-1}>
    <header className="bus-obc-head"><div><h4 id="bus-rf-title">Antenna &amp; ground-station pass</h4><p>{stationName} · {stamp(time)} UTC</p></div>
      <strong className="bus-rf-contact" data-visible={snapshot.visible}>{snapshot.visible?'Above elevation mask':'Below elevation mask'}</strong></header>
    <dl className="bus-rf-metrics">
      <div><dt>Pass visibility</dt><dd>{selected?elapsed(selected.end-selected.start):'—'}</dd><small>{selected?.partialStart||selected?.partialEnd?'Partial window · ':''}{display(result.stationMaskDeg,1)}° mask{!selected?' · No pass in this run':''}</small></div>
      <div><dt>Peak elevation</dt><dd>{selected?display(selected.elevation,1)+'°':'—'}</dd><small>At cursor {display(snapshot.elevation,1)}°</small></div>
      <div><dt>Patch off-axis</dt><dd>{angle?display(snapshot.offAxis,1)+'°':'—'}</dd><small>At cursor · Earth-facing −Z mount</small></div>
      <div><dt>Boresight RF margin</dt><dd>{margin?(snapshot.margin>=0?'+':'')+display(snapshot.margin,2)+' dB':'—'}</dd><small>At cursor · {link.frequencyMHz} MHz fixture</small></div>
    </dl>
    <div className="bus-rf-detail">
      <AntennaAngle angle={snapshot.offAxis} visible={snapshot.visible}/>
      <div className="bus-rf-reading"><h4>{snapshot.status}</h4>
        <p>The installed antenna gain versus angle is unresolved. The margin uses the patch’s boresight gain and the assumed radio and ground station. Downlink performance remains unverified.</p>
        <dl>
          <div><dt>Station slant range</dt><dd>{display(read('range_km'),0)} km</dd></div>
          <div><dt>Free-space path loss</dt><dd>{Number.isFinite(read('path_loss_dB'))?display(read('path_loss_dB'),2)+' dB':'Unavailable'}</dd></div>
        </dl>
        {selected&&<div className="bus-controls">
          <label>Pass <select aria-label="Station pass" value={selected.start} onChange={e=>onSeek(passes.find(p=>p.start===Number(e.target.value)).peak)}>
            {passes.map(pass=><option key={pass.start} value={pass.start}>T+{elapsed(pass.start)}</option>)}
          </select></label>
          <button onClick={()=>onSeek(selected.start)}>{selected.partialStart?'Window start':'Mask entry'}</button>
          <button onClick={()=>onSeek(selected.peak)}>Peak elevation</button>
          <button onClick={()=>onSeek(selected.end)}>{selected.partialEnd?'Window end':'Mask exit'}</button>
        </div>}
      </div>
    </div>
    <details className="bus-fold bus-rf-assumptions"><summary>Link budget inputs and calculation</summary>
      <p>Margin = transmit power + spacecraft boresight gain + ground gain − free-space loss − other losses − receiver threshold. Power is in dBm, gain in dBi, and loss and margin in dB.</p>
      <dl>{[
        ['Transmit power',link.txDbm,'dBm'],['Spacecraft boresight gain',link.spacecraftGainDbi,'dBi'],
        ['Ground gain',link.groundGainDbi,'dBi'],['Other losses',link.otherLossDb,'dB'],['Receiver threshold',link.receiverThresholdDbm,'dBm'],
      ].map(([label,value,unit])=><div key={label}><dt>{label}</dt><dd>{Number.isFinite(value)?display(value)+' '+unit:'Unavailable'}</dd></div>)}</dl>
    </details>
  </section>;
}
