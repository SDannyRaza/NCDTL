import React,{useEffect,useRef,useState} from 'react';
import {SCENARIOS} from './section3-engine.js';
import './bus-lab.css';

export default function Section3Stage1({orbit,configuration}){
  const [scenario,setScenario]=useState(1),[seed,setSeed]=useState(42);
  const [tracking,setTracking]=useState(false),[result,setResult]=useState(null);
  const [checks,setChecks]=useState([]),[error,setError]=useState('');
  const [verifying,setVerifying]=useState(false);
  const worker=useRef(null);
  useEffect(()=>{
    setResult(null);setChecks([]);setError('');setVerifying(false);
    const w=new Worker(new URL('./section3.worker.js',import.meta.url),{type:'module'});
    worker.current=w;
    w.onmessage=({data})=>{
      if(data.error){setError(data.error);setVerifying(false);return;}
      if(data.kind==='simulate')setResult(data.result);
      if(data.kind==='verify'){setChecks(data.checks);setVerifying(false);}
    };
    w.onerror=e=>{setError(e.message||'Worker failed');setVerifying(false);};
    w.postMessage({kind:'simulate',input:{orbit,configuration,scenario,seed,tracking}});
    return ()=>{w.terminate();worker.current=null;};
  },[orbit,configuration,scenario,seed,tracking]);

  const fmt=v=>v==null?'—':Number.isFinite(v)?Number(v.toPrecision(7)).toString():'—';
  return <section className="bus-lab">
    <div className="bus-console">
      <h2>Task 03 — Stage 1 verification bench</h2>
      <p>D05 C-series reference hardware, L03 physics. The P-series premium designer
        is a different configuration and is not used for these actuator values.</p>
      <p>{orbit?'Section 1 orbit configuration received.':
        'No orbit selected in Section 1 yet; using its existing academic default.'}</p>
      <div className="bus-controls">
        <label>Scenario <select value={scenario} onChange={e=>setScenario(+e.target.value)}>
          {SCENARIOS.map((s,i)=><option key={s} value={i+1}>{i+1} — {s}</option>)}
        </select></label>
        <label>Seed <input type="number" min="0" max="4294967295" step="1"
          value={seed} onChange={e=>setSeed(Number(e.target.value))}/></label>
        {scenario===2&&<label><input type="checkbox" checked={tracking}
          onChange={e=>setTracking(e.target.checked)}/> Dynamic nadir PD instead of fixed target</label>}
        <button disabled={!result||verifying} onClick={()=>{
          setVerifying(true);setError('');
          worker.current?.postMessage({kind:'verify',input:{orbit,seed}});
        }}>{verifying?'Verifying…':'Run all tests'}</button>
      </div>
      {error?<p role="alert">{error}</p>:!result?<p role="status">Precomputing snapshots…</p>:
        <p>{result.duration+1} snapshots · {result.attitudeMode} · UTC start:
          {' '+new Date(result.epoch).toISOString()} · {result.capacity} Wh · EPS η={result.eps}</p>}
      {result&&<p>Final SOC: {fmt(result.columns.soc_pct.at(-1))}% ·
        Energy residual: {fmt(result.columns.residual_Wh.at(-1))} Wh</p>}
    </div>
    {checks.length>0&&<div className="bus-console" style={{overflowX:'auto'}}>
      <h3>{checks.filter(c=>c.pass).length}/{checks.length} tests passed</h3>
      <table style={{width:'100%',borderCollapse:'collapse',fontVariantNumeric:'tabular-nums'}}>
        <thead><tr>{['VT-ID','Configuration','Expected','Actual','Error %','Tolerance','Result']
          .map(x=><th key={x} scope="col" style={{textAlign:'left',padding:8}}>{x}</th>)}</tr></thead>
        <tbody>{checks.map(c=><tr key={c.id}>
          {[c.id,c.configuration,`${fmt(c.expected)} ${c.unit}`,`${fmt(c.actual)} ${c.unit}`,
            fmt(c.errorPct),`${fmt(c.tolerance)} ${c.unit}`].map((v,i)=>
              <td key={i} style={{padding:8,borderTop:'1px solid var(--line)'}}>{v}</td>)}
          <td style={{padding:8,color:c.pass?'var(--cyan)':'var(--danger)'}}>{c.pass?'PASS':'FAIL'}</td>
        </tr>)}</tbody>
      </table>
      <p>Zero expected value: percentage error is undefined; absolute tolerance is used.
        Fixtures use the D05 lecture baseline rather than edited hardware.</p>
    </div>}
    <p>Educational physics-based simulation; not flight qualified.</p>
  </section>;
}
