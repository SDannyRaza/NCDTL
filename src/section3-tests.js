import {lectureChecks} from './bus-verification.js';
import {advanceQuaternion,batteryStep,thermalStep} from './bus-physics.js';
import {P,simulateSection3,solar,actuatorStudy,chartIndices,telemetryCSV,
  healthGuard,wheelGuard} from './section3-engine.js';

export function runSection3Tests(input={}) {
  const rows=lectureChecks().map((x,i)=>({
    ...x,id:`VT-${x.id}-${i+1}`,configuration:x.label,
    error:Math.abs(x.actual-x.expected),
    errorPct:x.expected===0?null:100*Math.abs(x.actual-x.expected)/Math.abs(x.expected)
  }));
  function check(id,configuration,actual,expected,tolerance,unit=''){
    const error=Math.abs(actual-expected);
    rows.push({id,label:configuration,configuration,actual,expected,tolerance,unit,error,
      errorPct:expected===0?null:100*error/Math.abs(expected),pass:error<=tolerance});
  }
  const condition=(id,configuration,value)=>check(id,configuration,Number(Boolean(value)),1,0);
  // Fixtures always use the lecture baseline, independent of edited hardware.
  const base={orbit:input.orbit,seed:input.seed??42};
  const s=solar([1,0,0,0],[.6,.8,0],false);
  check('VT-EPS-001-C','Four faces: [0.6,0.8,0]',s.array,3.444,.03444,'W');
  const b=batteryStep(18,22.5,s.array,1.83,.9,.9,.9);
  check('VT-EPS-003-C','Coupled one-second battery',b.next,18.0003174,1e-7,'Wh');
  check('VT-EPS-003-D','SOC decline in eclipse (pp)',
    80-100*batteryStep(18,22.5,0,1.83,.9,.9,.9,35.754*60).next/22.5,5.39,.0539,'pp');
  const full=batteryStep(22.5,22.5,4,1,.9,.9,.9);
  const empty=batteryStep(0,22.5,0,2,.9,.9,.9);
  check('VT-EPS-002-F','Full battery curtailment',full.curtailed,2.6,1e-9,'W');
  check('VT-EPS-002-E','Empty battery unmet load',empty.unmet,2,1e-9,'W');
  let Ts=303.15,Tb=293.15;
  for(let t=0;t<10000;t++){
    const n=thermalStep(Ts,Tb,0,0,0,.1,1);
    Ts=n.structure;Tb=n.battery;
  }
  check('VT-THM-002-T','Isolated conduction equilibrium',Ts,298.706,.001,'K');
  check('VT-THM-002-E','Isolated conduction energy closure',
    100*(Ts-303.15)+80*(Tb-293.15),0,1e-7,'J');
  const th=thermalStep(293.15,293.15,4.8996+.8,.2);
  check('VT-THM-001-C','Coupled structure after 1 s',th.structure,293.1735,.0001,'K');
  check('VT-THM-001-D','Coupled battery after 1 s',th.battery,293.1525,1e-8,'K');
  const q=advanceQuaternion([1,0,0,0],[0,0,0],10);
  condition('VT-ADC-001-Z','Stationary quaternion',q.every((v,i)=>v===[1,0,0,0][i]));
  const act=actuatorStudy();
  check('VT-ADC-003-S','Clipped wheel momentum at 8 s',act.trace[8].h,P.hmax,1e-12,'N m s');
  check('VT-ADC-003-C','Actual opposite bus torque at 7 s',act.trace[7].busTorque,-.00016,1e-12,'N m');
  check('VT-ADC-003-R','Exact rod power',act.rod.power,.4902,.004902,'W');
  const nominal=simulateSection3({...base,scenario:1});
  const c=nominal.columns;
  const max=a=>a.reduce((m,v)=>Math.max(m,Math.abs(v)),0);
  const last=a=>a[a.length-1];
  check('VT-DTL-002-N','Nominal nadir pointing maximum error',max(c.pointing_deg),0,.00001,'deg');
  check('VT-ADC-001-N','Nominal quaternion norm error',max(c.quaternion_norm_error),0,1e-6);
  condition('VT-EPS-003-B','SOC bounded',c.soc_pct.every(v=>v>=0&&v<=100));
  condition('VT-EPS-001-L','All eclipsed panels generate zero',
    c.eclipse.every((v,i)=>!v||c.array_W[i]===0));
  condition('VT-EPS-001-V','Body-frame Sun direction varies',
    max(c.sun_body_X.map(v=>v-c.sun_body_X[0]))>.001);
  const residualPct=100*max(c.residual_Wh)/Math.max(last(c.solar_Wh),last(c.served_Wh),1e-12);
  check('VT-EPS-002-N','Nominal energy residual (%)',residualPct,0,1,'%');
  condition('VT-DTL-002-T','UTC cadence and row count',
    c.utc_ms.length===nominal.duration+1&&c.utc_ms.every((v,i)=>v===nominal.epoch+1000*i));
  const fixed=simulateSection3({...base,scenario:2});
  check('VT-ADC-004-D','Integrated fixed-target error at 60 s',last(fixed.columns.target_error_deg),0,1,'deg');
  const tracked=simulateSection3({...base,scenario:2,tracking:true});
  condition('VT-ADC-004-N','Separate dynamic nadir tracking trace',
    tracked.attitudeMode==='dynamic nadir PD'&&tracked.columns.pointing_deg.every(Number.isFinite));
  const faults=simulateSection3({...base,scenario:3,limitSeconds:60});
  const response=(t,status)=>faults.events.some(e=>e.t===t&&e.reason.includes(status==='ACK'?'authorized':'required')&&e.status===status);
  condition('VT-FSW-006-L','20% enters SAFE and inhibits camera',
    faults.columns.safe[10]===1&&faults.columns.camera_enabled[10]===0);
  condition('VT-FSW-008-A','29% recovery rejected',response(30,'NACK'));
  condition('VT-FSW-008-B','30% with pointing fault rejected',response(40,'NACK'));
  condition('VT-FSW-008-C','30% without explicit command remains SAFE',!healthGuard(30,true,false));
  condition('VT-FSW-008-D','Healthy 30% explicit recovery',response(50,'ACK')&&faults.columns.safe[50]===0);
  condition('VT-EPS-004-G','6.3 V rejects, 6.4 V allows conditionally',
    !wheelGuard(6.3,false,true)&&wheelGuard(6.4,false,true)&&!wheelGuard(6.4,true,true));
  const rail=simulateSection3({...base,scenario:2,limitSeconds:3,commands:[
    {t:0,id:'r',type:'rail',value:6.3},{t:0,id:'w',type:'wheel'},
    {t:1,id:'r2',type:'rail',value:6.4},{t:1,id:'w2',type:'wheel'}]});
  condition('VT-EPS-004-C','Actual wheel command rejection and acceptance',
    rail.events.find(e=>e.id==='w')?.status==='NACK'&&rail.events.find(e=>e.id==='w2')?.status==='ACK'&&
    rail.columns.wheel_enabled[0]===0&&rail.columns.wheel_enabled[1]===1);
  const a=simulateSection3({...base,scenario:4,limitSeconds:721});
  const replay=simulateSection3({...base,scenario:4,limitSeconds:721});
  condition('VT-THM-002-D','600 seconds of +2 W, then off',
    a.columns.disturbance_W.slice(120,720).every(x=>x===2)&&a.columns.disturbance_W[720]===0);
  condition('VT-DTL-004-R','All columns replay identically',
    Object.keys(a.columns).every(k=>a.columns[k].every((x,i)=>Object.is(x,replay.columns[k][i])))&&
    JSON.stringify(a.events)===JSON.stringify(replay.events));
  condition('VT-GUI-008-C','CSV contains every full-resolution snapshot',
    telemetryCSV(a).split('\n').length===a.duration+2);
  const indices=chartIndices(nominal.duration);
  condition('VT-GUI-005-D','Downsample includes endpoints and ≤1000 points',
    indices.length<=1000&&indices[0]===0&&indices.at(-1)===nominal.duration);
  return rows;
}
