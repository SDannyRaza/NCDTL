import React, { useEffect, useMemo, useRef, useState } from 'react';
import { busOrbit, busDefaults } from './bus-model.js';
import {
  advanceBody, batteryStep, clamp, conj, cross, dot, facePower,
  inverseInertia, nadirQuaternion, pdTorque, scale, thermalStep, turn, unit, wheelStep,
} from './bus-physics.js';
import { premiumInstances, premiumMetrics, rotate } from './premium-data.js';
import { ORB } from './orbit.js';
import { regionalAccess } from './regional-access.js';
import { eclipseFactor, rfPassPhysics } from './stk-physics.js';
import {
  createRlsState, stepRls, rlsMetrics, classifyAnomaly,
  validateTelemetryFrame, buildTelecommandPacket,
} from './twin-estimation.js';
import { TermHint } from './TermHint.jsx';
import './stk-panels.css';

function McHistogram({ title, unit, s, color, extraNote }) {
  const maxBin = Math.max(1, ...s.bins);
  return (
    <div className="stk-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <h4 style={{ margin: 0 }}>{title}</h4>
        <span className="stk-badge ok">{fmt(s.mean, 2)} ± {fmt(s.std, 2)} {unit}</span>
      </div>
      <svg viewBox="0 0 360 116" role="img" aria-label={`${title} dispersion histogram`}>
        {s.bins.map((cnt, i) => {
          const bw = 312 / s.bins.length - 3;
          const bh = (cnt / maxBin) * 68;
          return (
            <rect
              key={i}
              x={24 + i * (312 / s.bins.length)}
              y={84 - bh}
              width={Math.max(4, bw)}
              height={Math.max(1, bh)}
              rx="2"
              fill={color}
              fillOpacity={0.78}
            />
          );
        })}
        <line x1="24" x2="336" y1="84" y2="84" stroke="#355268" />
        <text x="24" y="99" fill="#9fb5c8" fontSize="9">{fmt(s.p05, 1)} (P05)</text>
        <text x="180" y="99" textAnchor="middle" fill="#eaf5fc" fontSize="9">μ={fmt(s.mean, 1)}</text>
        <text x="336" y="99" textAnchor="end" fill="#9fb5c8" fontSize="9">{fmt(s.p95, 1)} (P95)</text>
        <text x="180" y="112" textAnchor="middle" fill="#89a3b8" fontSize="9">3σ: [{fmt(s.sigma3Lo, 1)}, {fmt(s.sigma3Hi, 1)}] {unit}{extraNote ? ` · ${extraNote}` : ''}</text>
      </svg>
    </div>
  );
}

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');
const MAX_POINTS = 90;

function ResidualChart({ title, unit, samples, keyName, sigmaLimit, color }) {
  const W = 540, H = 148, L = 48, R = 524, T = 16, B = 122;
  const clipId = `rc-${keyName}`;
  const maxAbs = Math.max(sigmaLimit * 1.4, ...samples.map(s => Math.abs(s[keyName] ?? 0)));
  const sy = v => B - (B - T) * ((v + maxAbs) / (2 * maxAbs));
  const sx = i => L + (R - L) * (samples.length > 1 ? i / (samples.length - 1) : 1);
  const path = samples.map((s, i) => `${i ? 'L' : 'M'}${sx(i).toFixed(1)},${sy(s[keyName] ?? 0).toFixed(1)}`).join('');
  const latest = samples.at(-1)?.[keyName] ?? 0;
  const anom = Math.abs(latest) > sigmaLimit;

  return (
    <div className="stk-card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
        <h4 style={{ margin: 0 }}>{title} ({unit})</h4>
        <span className={`stk-badge ${anom ? 'bad' : Math.abs(latest) > sigmaLimit * 0.65 ? 'warn' : 'ok'}`}>
          {latest >= 0 ? '+' : ''}{fmt(latest, 2)} {unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${title} residual chart`}>
        <defs>
          <clipPath id={clipId}>
            <rect x={L} y={T} width={R - L} height={B - T} />
          </clipPath>
        </defs>
        <rect x={L} y={sy(sigmaLimit)} width={R - L} height={Math.max(1, sy(-sigmaLimit) - sy(sigmaLimit))} fill="#79ddd710" />
        <line x1={L} x2={R} y1={sy(sigmaLimit)} y2={sy(sigmaLimit)} stroke="#f5bf7088" strokeDasharray="4 4" />
        <line x1={L} x2={R} y1={sy(-sigmaLimit)} y2={sy(-sigmaLimit)} stroke="#f5bf7088" strokeDasharray="4 4" />
        <line x1={L} x2={R} y1={sy(0)} y2={sy(0)} stroke="#2e4a60" />
        {samples.length > 1 && <path d={path} clipPath={`url(#${clipId})`} fill="none" stroke={anom ? '#ff9b9b' : color} strokeWidth="2" />}
        <text x={L - 6} y={sy(sigmaLimit) + 3} textAnchor="end" fill="#f5bf70" fontSize="9">+{sigmaLimit}</text>
        <text x={L - 6} y={sy(0) + 3} textAnchor="end" fill="#9fb5c8" fontSize="9">0</text>
        <text x={L - 6} y={sy(-sigmaLimit) + 3} textAnchor="end" fill="#f5bf70" fontSize="9">−{sigmaLimit}</text>
        <text x={R} y={H - 5} textAnchor="end" fill="#89a3b8" fontSize="9">±3σ guard band · {samples.length} live frames</text>
      </svg>
    </div>
  );
}

export default function OperationalTwin({ orbit, configuration, onEvidence }) {
  const [subTab, setSubTab] = useState('hil');
  const [sourceMode, setSourceMode] = useState('sim');
  const [wsUrl, setWsUrl] = useState('ws://localhost:8765');
  const [baud, setBaud] = useState(115200);
  const [streaming, setStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState('Idle — connect hardware or start simulated FlatSat stream.');
  const [frames, setFrames] = useState([]);
  const [driftBias, setDriftBias] = useState({ soc: 0, temp: 0, point: 0, rssi: 0 });
  const [rlsCal, setRlsCal] = useState({
    soc: createRlsState(), temp: createRlsState(), point: createRlsState(), rssi: createRlsState(),
  });
  const [applyRls, setApplyRls] = useState(true);
  const [rejectedFrames, setRejectedFrames] = useState(0);
  const [tcSeq, setTcSeq] = useState(1);
  const [tcLog, setTcLog] = useState([]);
  const rlsRef = useRef({
    soc: createRlsState(), temp: createRlsState(), point: createRlsState(), rssi: createRlsState(),
  });
  const anomalyRef = useRef(0);
  const tickRef = useRef(0);
  const twinStateRef = useRef(null);
  const wsRef = useRef(null);
  const serialRef = useRef(null);
  const timerRef = useRef(null);
  const csvQueueRef = useRef([]);

  // Monte Carlo worker state
  const [mcTrials, setMcTrials] = useState(100);
  const [mcSail, setMcSail] = useState(0.5);
  const [mcRunning, setMcRunning] = useState(false);
  const [mcProgress, setMcProgress] = useState(0);
  const [mcResult, setMcResult] = useState(null);
  const [mcError, setMcError] = useState('');
  const mcWorkerRef = useRef(null);

  // Verification worker state
  const [runningVerif, setRunningVerif] = useState(false);
  const [progress, setProgress] = useState(null);
  const [result24h, setResult24h] = useState(null);
  const [faultResults, setFaultResults] = useState(null);
  const [verifError, setVerifError] = useState('');
  const workerRef = useRef(null);

  const activeOrbit = useMemo(() => busOrbit(orbit), [orbit]);
  const sgp = useMemo(() => ORB.init(activeOrbit), [activeOrbit]);
  const busModel = useMemo(() => {
    const parts = premiumInstances(configuration ?? {});
    const metrics = premiumMetrics(parts);
    const budget = configuration?.budget ?? {};
    const part = kind => parts.find(x => x.kind === kind);
    const panels = parts.filter(x => x.kind === 'solar').map(x => ({ ...x, normal: rotate(x.rotation, [0, -1, 0]) }));
    const capacity = part('battery')?.capacityWh ?? 10;
    const coreW = budget.coreLoadW ?? busDefaults.coreW;
    const adcsW = part('adcs')?.nominalLoadW ?? 0;
    const eps = part('avionics') ? (budget.eff ?? 0.9) : 0.9;
    return { panels, capacity, coreW, adcsW, eps, inertia: metrics.inertia, inverse: inverseInertia(metrics.inertia) };
  }, [configuration]);

  const resetTwinState = (t0 = 0) => {
    const init = ORB.prop(sgp, t0);
    twinStateRef.current = {
      t: t0,
      energy: busModel.capacity * (busDefaults.soc / 100),
      ts: 293.15,
      tb: 293.15,
      q: nadirQuaternion(init.r, init.v),
      rate: [0, 0, 0],
      momentum: [0, 0, 0],
    };
  };

  const stopStream = async () => {
    clearInterval(timerRef.current);
    timerRef.current = null;
    if (wsRef.current) {
      try { wsRef.current.close(); } catch {}
      wsRef.current = null;
    }
    if (serialRef.current) {
      try { await serialRef.current.reader?.cancel(); } catch {}
      try { await serialRef.current.port?.close(); } catch {}
      serialRef.current = null;
    }
    setStreaming(false);
    setStreamStatus('Stream stopped.');
  };

  useEffect(() => () => { stopStream(); workerRef.current?.terminate(); mcWorkerRef.current?.terminate(); }, []);

  const resetEstimators = () => {
    const fresh = {
      soc: createRlsState(0, 10, 0.01, 0.8),
      temp: createRlsState(0, 10, 0.01, 0.9),
      point: createRlsState(0, 4, 0.005, 0.25),
      rssi: createRlsState(0, 12, 0.02, 1.5),
    };
    rlsRef.current = fresh;
    setRlsCal(fresh);
    setRejectedFrames(0);
  };

  const pushFrame = (hw, twin) => {
    const rawSoc = hw.soc_pct - twin.soc_pct;
    const rawTemp = hw.structure_C - twin.structure_C;
    const rawPoint = hw.pointing_deg - twin.pointing_deg;
    const rawRssi = hw.rssi_dBm - twin.rssi_dBm;

    const prev = rlsRef.current;
    const nextRls = {
      soc: stepRls(prev.soc, rawSoc),
      temp: stepRls(prev.temp, rawTemp),
      point: stepRls(prev.point, rawPoint),
      rssi: stepRls(prev.rssi, rawRssi),
    };
    rlsRef.current = nextRls;
    setRlsCal(nextRls);

    const dSoc = applyRls ? nextRls.soc.lastInnovation : rawSoc;
    const dTemp = applyRls ? nextRls.temp.lastInnovation : rawTemp;
    const dPoint = applyRls ? nextRls.point.lastInnovation : rawPoint;
    const dRssi = applyRls ? nextRls.rssi.lastInnovation : rawRssi;

    const point = {
      t: twin.t,
      soc_hw: hw.soc_pct, soc_twin: twin.soc_pct, dSoc, rawSoc,
      temp_hw: hw.structure_C, temp_twin: twin.structure_C, dTemp, rawTemp,
      point_hw: hw.pointing_deg, point_twin: twin.pointing_deg, dPoint, rawPoint,
      rssi_hw: hw.rssi_dBm, rssi_twin: twin.rssi_dBm, dRssi, rawRssi,
      eclipse: twin.eclipse,
    };
    setFrames(prev => [...prev.slice(-(MAX_POINTS - 1)), point]);
    setDriftBias({
      soc: nextRls.soc.bias,
      temp: nextRls.temp.bias,
      point: nextRls.point.bias,
      rssi: nextRls.rssi.bias,
    });
  };

  const sendTelecommand = async (cmd) => {
    const pkt = buildTelecommandPacket(cmd, tcSeq);
    setTcSeq(s => s + 1);
    const json = JSON.stringify(pkt);
    let mode = 'SIM';
    let status = 'ACK (loopback)';
    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(json);
        mode = 'WS';
        status = 'TX SENT';
      } else if (serialRef.current?.port?.writable) {
        const writer = serialRef.current.port.writable.getWriter();
        await writer.write(new TextEncoder().encode(json + '\n'));
        writer.releaseLock();
        mode = 'SERIAL';
        status = 'TX SENT';
      } else {
        if (cmd === 'SET_SAFE') anomalyRef.current = 3;
        if (cmd === 'CLEAR_SAFE') anomalyRef.current = 0;
      }
    } catch (e) {
      status = `NACK (${e.message || 'tx error'})`;
    }
    setTcLog(prev => [{ ...pkt, mode, status }, ...prev.slice(0, 7)]);
  };

  const exportSessionCsv = () => {
    if (!frames.length) return;
    const cols = ['t', 'soc_hw', 'soc_twin', 'rawSoc', 'dSoc', 'temp_hw', 'temp_twin', 'rawTemp', 'dTemp', 'point_hw', 'point_twin', 'rawPoint', 'dPoint', 'rssi_hw', 'rssi_twin', 'rawRssi', 'dRssi', 'eclipse'];
    const csv = [cols.join(','), ...frames.map(f => cols.map(k => f[k]).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'NCDTL-HIL-Session.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const runMonteCarlo = () => {
    mcWorkerRef.current?.terminate();
    setMcError('');
    setMcRunning(true);
    setMcProgress(0);
    const w = new Worker(new URL('./montecarlo.worker.js', import.meta.url), { type: 'module' });
    mcWorkerRef.current = w;
    w.onmessage = ({ data }) => {
      if (data.error) { setMcError(data.error); setMcRunning(false); w.terminate(); return; }
      if (data.progress != null) setMcProgress(data.progress);
      if (data.done) { setMcResult(data.result); setMcRunning(false); w.terminate(); }
    };
    w.onerror = (e) => { setMcError(e.message || 'Monte Carlo worker failed.'); setMcRunning(false); w.terminate(); };
    w.postMessage({ trials: mcTrials, seed: 2026, orbit: activeOrbit, sailAreaM2: mcSail });
  };

  const twinAt = (t) => {
    if (!twinStateRef.current) resetTwinState(t);
    const st = twinStateRef.current;
    const stepDt = Math.max(0, Math.min(30, Math.round(t - st.t)));
    let s = ORB.sample(sgp, t);
    let ec = eclipseFactor(s.r, s.s);
    const demand = busModel.coreW + busModel.adcsW;
    const subSteps = stepDt > 0 ? stepDt : 1;
    for (let k = 0; k < subSteps; k++) {
      const tk = stepDt > 0 ? st.t + k + 1 : t;
      s = ORB.sample(sgp, tk);
      ec = eclipseFactor(s.r, s.s);
      if (stepDt === 0) break;
      const bodySun = turn(conj(st.q), s.s);
      let arrayW = 0;
      for (const panel of busModel.panels) {
        arrayW += facePower(panel.peakW, dot(panel.normal, bodySun), ec.nu < 0.05);
      }
      const pwr = batteryStep(st.energy, busModel.capacity, arrayW, demand, busModel.eps, busDefaults.charge, busDefaults.discharge, 1);
      const target = nadirQuaternion(s.r, s.v);
      const refRate = turn(conj(st.q), scale(cross(s.r, s.v), 1 / dot(s.r, s.r)));
      const torque = pdTorque(st.q, target, st.rate, refRate);
      const wheel = st.momentum.map((h, i) => wheelStep(h, -torque[i], 0.0006, 0.0002, 1));
      const busW = busModel.eps * arrayW;
      const heatSun = facePower(0.6 * 0.01 * 1361, bodySun[0], ec.nu < 0.05) * ec.nu;
      const battHeat = Math.max(0, pwr.losses - (arrayW - busW));
      const internalHeat = pwr.served + (arrayW - busW);
      const therm = thermalStep(st.ts, st.tb, heatSun + internalHeat, battHeat, 0.01, 0.1, 1);
      const nextAtt = advanceBody(st.q, st.rate, busModel.inertia, busModel.inverse, st.momentum, wheel.map(w => w.busTorque), [0, 0, 0]);
      st.q = nextAtt.q;
      st.rate = nextAtt.rate;
      st.momentum = wheel.map(w => w.next);
      st.ts = therm.structure;
      st.tb = therm.battery;
      st.energy = pwr.next;
    }
    st.t = t;
    const nadir = scale(unit(s.r), -1);
    const pointingDeg = Math.acos(clamp(dot(unit(turn(st.q, [0, 0, -1])), nadir), -1, 1)) * (180 / Math.PI);
    const rf = rfPassPhysics({ freqMHz: 437, rangeKm: s.range, elevDeg: Math.max(5, s.el), offAxisDeg: 18 });
    return {
      t,
      soc_pct: busModel.capacity ? (100 * st.energy) / busModel.capacity : 0,
      structure_C: st.ts - 273.15,
      pointing_deg: pointingDeg,
      rssi_dBm: -115 + rf.marginDb + 8,
      eclipse: ec.state,
    };
  };

  const startSimulated = () => {
    setFrames([]);
    resetEstimators();
    tickRef.current = 0;
    resetTwinState(0);
    setStreaming(true);
    setStreamStatus('Streaming simulated FlatSat telemetry (1 Hz) vs. coupled bus Digital Twin.');
    timerRef.current = setInterval(() => {
      const t = tickRef.current++ * 5;
      const twin = twinAt(t);
      const spike = anomalyRef.current > 0 ? (anomalyRef.current--, 1) : 0;
      const jitter = () => (Math.random() - 0.5);
      const hw = {
        soc_pct: twin.soc_pct + 0.4 + jitter() * 0.7 - spike * 7.5,
        structure_C: twin.structure_C + 0.6 + jitter() * 0.8 + spike * 8.2,
        pointing_deg: Math.max(0.05, twin.pointing_deg + 0.08 + jitter() * 0.18 + spike * 2.1),
        rssi_dBm: twin.rssi_dBm - 0.5 + jitter() * 1.4 - spike * 9.0,
      };
      pushFrame(hw, twin);
    }, 1000);
  };

  const startSerial = async () => {
    if (!('serial' in navigator)) {
      setStreamStatus('Web Serial API is unavailable in this browser. Use Chrome/Edge or choose Simulated / WebSocket.');
      return;
    }
    try {
      const port = await navigator.serial.requestPort();
      await port.open({ baudRate: baud });
      const decoder = new TextDecoderStream();
      port.readable.pipeTo(decoder.writable).catch(() => {});
      const reader = decoder.readable.getReader();
      serialRef.current = { port, reader };
      setStreaming(true);
      setStreamStatus(`Connected via Web Serial @ ${baud} baud. Expecting newline-delimited JSON frames.`);
      let buffer = '';
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += value;
        const lines = buffer.split(/\r?\n/);
        buffer = lines.pop() || '';
        for (const line of lines) {
          if (!line.trim()) continue;
          try {
            const parsed = JSON.parse(line);
            const v = validateTelemetryFrame(parsed);
            if (!v.ok) { setRejectedFrames(c => c + 1); continue; }
            const twin = twinAt(tickRef.current++);
            pushFrame({
              soc_pct: v.frame.soc_pct ?? twin.soc_pct,
              structure_C: v.frame.structure_C ?? twin.structure_C,
              pointing_deg: v.frame.pointing_deg ?? twin.pointing_deg,
              rssi_dBm: v.frame.rssi_dBm ?? twin.rssi_dBm,
            }, twin);
          } catch { setRejectedFrames(c => c + 1); }
        }
      }
    } catch (e) {
      setStreamStatus(`Serial connection closed: ${e.message || 'cancelled'}`);
      setStreaming(false);
    }
  };

  const startWebSocket = () => {
    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;
      setStreamStatus(`Connecting to WebSocket ${wsUrl}…`);
      ws.onopen = () => {
        setStreaming(true);
        setStreamStatus(`Live WebSocket connected: ${wsUrl}`);
      };
      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data);
          if (parsed?.type === 'TC_ACK') {
            setTcLog(prev => [{ seq: parsed.seq, cmd: parsed.cmd, mode: 'WS', status: `RX ${parsed.status}`, utc: parsed.utc, checksum: 'ACK' }, ...prev.slice(0, 7)]);
            return;
          }
          const v = validateTelemetryFrame(parsed);
          if (!v.ok) { setRejectedFrames(c => c + 1); return; }
          const twin = twinAt(tickRef.current++);
          pushFrame({
            soc_pct: v.frame.soc_pct ?? twin.soc_pct,
            structure_C: v.frame.structure_C ?? twin.structure_C,
            pointing_deg: v.frame.pointing_deg ?? twin.pointing_deg,
            rssi_dBm: v.frame.rssi_dBm ?? twin.rssi_dBm,
          }, twin);
        } catch { setRejectedFrames(c => c + 1); }
      };
      ws.onerror = () => setStreamStatus(`WebSocket error reaching ${wsUrl}. Verify local FlatSat bridge is running.`);
      ws.onclose = () => { setStreaming(false); setStreamStatus('WebSocket disconnected.'); };
    } catch (e) {
      setStreamStatus(`Unable to open WebSocket: ${e.message}`);
    }
  };

  const handleCsvUpload = async (file) => {
    try {
      const text = await file.text();
      const lines = text.split(/\r?\n/).filter(l => l.trim());
      if (lines.length < 2) throw new Error('CSV must include a header row and telemetry rows.');
      const headers = lines[0].split(',').map(h => h.trim().toLowerCase());
      const col = (name) => headers.findIndex(h => h.includes(name));
      const iSoc = col('soc'), iTemp = col('structure'), iPt = col('pointing'), iRssi = col('rssi');
      const rows = lines.slice(1).map(l => l.split(',').map(Number));
      csvQueueRef.current = rows;
      await stopStream();
      setFrames([]);
      resetTwinState(0);
      setStreaming(true);
      setStreamStatus(`Replaying ${rows.length} rows from ${file.name} vs. coupled bus Digital Twin.`);
      let idx = 0;
      timerRef.current = setInterval(() => {
        if (idx >= csvQueueRef.current.length) { stopStream(); return; }
        const row = csvQueueRef.current[idx];
        const twin = twinAt(idx);
        pushFrame({
          soc_pct: iSoc >= 0 && Number.isFinite(row[iSoc]) ? row[iSoc] : twin.soc_pct,
          structure_C: iTemp >= 0 && Number.isFinite(row[iTemp]) ? row[iTemp] : twin.structure_C,
          pointing_deg: iPt >= 0 && Number.isFinite(row[iPt]) ? row[iPt] : twin.pointing_deg,
          rssi_dBm: iRssi >= 0 && Number.isFinite(row[iRssi]) ? row[iRssi] : twin.rssi_dBm,
        }, twin);
        idx++;
      }, 400);
    } catch (e) {
      setStreamStatus(`CSV replay error: ${e.message}`);
    }
  };

  const startStream = async () => {
    await stopStream();
    if (sourceMode === 'sim') startSimulated();
    else if (sourceMode === 'serial') { resetTwinState(0); tickRef.current = 0; await startSerial(); }
    else if (sourceMode === 'ws') { resetTwinState(0); tickRef.current = 0; startWebSocket(); }
  };

  // 24-hour STK Mission Timeline (computed at 120 s step = 721 fast points!)
  const timeline24h = useMemo(() => {
    if (subTab !== 'timeline') return null;
    const step = 120, total = 86400;
    const sunBands = [], pkBands = [], rfBands = [];
    let openPk = null, openRf = null, openEc = null;
    for (let t = 0; t <= total; t += step) {
      const s = ORB.sample(sgp, t);
      const ec = eclipseFactor(s.r, s.s);
      const pk = regionalAccess(s.f, ORB.rot(s.s, ORB.gmst(s.ms)), s.eclipse, activeOrbit.fov, activeOrbit.tilt);
      if (ec.state !== 'Sunlit' && !openEc) openEc = [t, ec.state];
      if ((ec.state === 'Sunlit' || t === total) && openEc) { sunBands.push([openEc[0], t, openEc[1]]); openEc = null; }
      if (pk && !openPk) openPk = t;
      if ((!pk || t === total) && openPk !== null) { pkBands.push([openPk, t]); openPk = null; }
      if (s.contact && !openRf) openRf = t;
      if ((!s.contact || t === total) && openRf !== null) { rfBands.push([openRf, t]); openRf = null; }
    }
    return { sunBands, pkBands, rfBands, total };
  }, [subTab, sgp, activeOrbit]);

  const runVerification = (kind) => {
    workerRef.current?.terminate();
    setVerifError('');
    setRunningVerif(true);
    setProgress({ stage: 'Starting verification worker…', pct: 5 });
    const w = new Worker(new URL('./verification.worker.js', import.meta.url), { type: 'module' });
    workerRef.current = w;
    w.onmessage = ({ data }) => {
      if (data.error) { setVerifError(data.error); setRunningVerif(false); w.terminate(); return; }
      if (data.progress) setProgress(data.progress);
      if (data.result24h) {
        setResult24h(data.result24h);
        onEvidence?.(prev => ({ ...prev, result24h: data.result24h }));
      }
      if (data.faultResults) {
        setFaultResults(data.faultResults);
        onEvidence?.(prev => ({ ...prev, faultResults: data.faultResults }));
      }
      if (data.done) { setRunningVerif(false); setProgress(null); w.terminate(); }
    };
    w.onerror = (e) => { setVerifError(e.message || 'Verification worker failed.'); setRunningVerif(false); w.terminate(); };
    w.postMessage({ kind, orbit: activeOrbit, configuration });
  };

  const exportEvidence = async () => {
    const payload = {
      schema: 'NCDTL-Phase-CE-Evidence-v1',
      generatedUtc: new Date().toISOString(),
      orbit: activeOrbit,
      settings: busDefaults,
      configuration,
      result24h,
      faultResults,
      liveResidualBias: driftBias,
      liveFrameCount: frames.length,
    };
    const digestBuf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(payload)));
    const sha256 = Array.from(new Uint8Array(digestBuf), b => b.toString(16).padStart(2, '0')).join('');
    const url = URL.createObjectURL(new Blob([JSON.stringify({ ...payload, sha256 }, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'NCDTL-Operational-Twin-Evidence.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const latest = frames.at(-1);
  const diagnosis = latest ? classifyAnomaly({ dSoc: latest.rawSoc, dTemp: latest.rawTemp, dPoint: latest.rawPoint, dRssi: latest.rawRssi }) : null;
  const overallDrift = Boolean(diagnosis && diagnosis.severity !== 'OK');
  const healthLabel = !latest ? 'AWAITING STREAM' : overallDrift ? `${diagnosis.severity}: ${diagnosis.code}` : 'CONVERGED';
  const rlsSocM = rlsMetrics(rlsCal.soc);
  const rlsTempM = rlsMetrics(rlsCal.temp);
  const rlsPtM = rlsMetrics(rlsCal.point);
  const rlsRfM = rlsMetrics(rlsCal.rssi);

  return (
    <article className="stk-panel" aria-labelledby="op-twin-title">
      <header className="stk-panel-head">
        <div>
          <div className="kicker">W05 / PHASE C–E · OPERATIONAL DIGITAL TWIN</div>
          <h2 id="op-twin-title" style={{ margin: '4px 0 4px' }}>Live Telemetry, Closed-Loop RLS &amp; Verification Runner</h2>
          <p>Close the Digital Twin loop by streaming live <TermHint id="FlatSat" /> / OBC telemetry via Web Serial or WebSocket with schema validation, <TermHint id="RLS" /> online calibration, root-cause anomaly classification, bidirectional telecommands, 24 h STK access, T05 verification, and Monte Carlo <TermHint id="±3σ" /> dispersion.</p>
        </div>
        <span className={`stk-badge ${!latest ? '' : overallDrift ? 'bad' : 'ok'}`}>{healthLabel}</span>
      </header>

      <div className="stk-controls" role="tablist" aria-label="Operational twin sections" style={{ borderBottom: '1px solid #263b4c', paddingBottom: 10 }}>
        {[
          ['hil', '01 · Live HIL & RLS Calibration'],
          ['timeline', '02 · 24 h STK Access Timeline'],
          ['verify', '03 · T05 Verifier (24 h + 7 Faults)'],
          ['mc', '04 · Monte Carlo 3σ Dispersion'],
        ].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={subTab === id} className={subTab === id ? 'primary' : ''} onClick={() => setSubTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {subTab === 'hil' && (
        <>
          <div className="stk-controls">
            <label>Telemetry source
              <select value={sourceMode} onChange={e => setSourceMode(e.target.value)} disabled={streaming}>
                <option value="sim">Simulated FlatSat Stream (1 Hz · pitch demo)</option>
                <option value="serial">Web Serial API (USB / UART FlatSat OBC)</option>
                <option value="ws">WebSocket Telemetry Bridge (JSON stream)</option>
              </select>
            </label>
            {sourceMode === 'serial' && (
              <label>Baud rate
                <select value={baud} onChange={e => setBaud(Number(e.target.value))} disabled={streaming}>
                  <option value={9600}>9600</option>
                  <option value={57600}>57600</option>
                  <option value={115200}>115200</option>
                </select>
              </label>
            )}
            {sourceMode === 'ws' && (
              <label>WebSocket URL
                <input type="text" value={wsUrl} onChange={e => setWsUrl(e.target.value)} disabled={streaming} style={{ minWidth: 210 }} />
              </label>
            )}
            {streaming ? (
              <button type="button" onClick={stopStream}>Stop stream</button>
            ) : (
              <button type="button" className="primary" onClick={startStream}>Connect &amp; stream →</button>
            )}
            <button type="button" disabled={!streaming || sourceMode !== 'sim'} onClick={() => { anomalyRef.current = 4; }}>
              Inject anomaly burst
            </button>
            <label className="stk-file-label" style={{ minHeight: 36 }}>
              Replay CSV log
              <input type="file" accept=".csv" style={{ display: 'none' }} onChange={e => { const f = e.target.files?.[0]; if (f) handleCsvUpload(f); e.target.value = ''; }} />
            </label>
            <button type="button" disabled={!frames.length} onClick={exportSessionCsv}>Export HIL CSV</button>
            <label style={{ display: 'inline-flex', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 }}>
              <input type="checkbox" checked={applyRls} onChange={e => setApplyRls(e.target.checked)} />
              <span>RLS online calibration</span>
            </label>
          </div>
          <p style={{ fontSize: 12, color: '#9fc4da', margin: '0 0 10px' }} role="status">
            {streamStatus}{rejectedFrames > 0 ? ` · ${rejectedFrames} invalid frame(s) rejected by schema guard` : ''}
          </p>

          {diagnosis && (
            <div className="stk-card" style={{ marginBottom: 12, borderColor: diagnosis.severity === 'CRITICAL' ? '#ff8c8c88' : diagnosis.severity === 'WARNING' ? '#f5bf7088' : '#5ac4b788' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <div>
                  <span className={`stk-badge ${diagnosis.severity === 'OK' ? 'ok' : diagnosis.severity === 'WARNING' ? 'warn' : 'bad'}`}>
                    {diagnosis.code}
                  </span>{' '}
                  <strong style={{ fontSize: 13 }}>{diagnosis.label}</strong>
                </div>
                <span style={{ fontSize: 11, color: '#9fb4c7' }}>Confidence {(diagnosis.confidence * 100).toFixed(0)}%</span>
              </div>
              <p style={{ margin: '6px 0 0', fontSize: 12, color: '#b9cede' }}>Recommended action: {diagnosis.action}</p>
            </div>
          )}

          <p className="nc-insight" role="note">
            <strong>In plain English:</strong>{' '}
            {!latest
              ? 'Click “Connect & stream” to compare live incoming telemetry against the physics model in real time. Stay inside the dashed ±3σ guard band for nominal flight.'
              : overallDrift
                ? `Hardware drifted outside ±3σ (${diagnosis.code}) — read the colored root-cause banner below to see which subsystem diverged and what action to take.`
                : 'Hardware matches the coupled physics twin within ±3σ. Enable RLS online calibration to automatically shrink slow sensor bias over time.'}
          </p>
          <div className="stk-kpi-strip">
            <div>
              <span>RLS ΔSOC Bias (±1σ)</span>
              <strong>{driftBias.soc >= 0 ? '+' : ''}{fmt(driftBias.soc, 2)}%</strong>
              <small>RMSE {fmt(rlsSocM.rmseRaw, 2)} → {fmt(rlsSocM.rmseCal, 2)}% ({fmt(rlsSocM.reductionPct, 0)}% cut)</small>
            </div>
            <div>
              <span>RLS ΔT Structure Bias</span>
              <strong>{driftBias.temp >= 0 ? '+' : ''}{fmt(driftBias.temp, 2)} °C</strong>
              <small>RMSE {fmt(rlsTempM.rmseRaw, 2)} → {fmt(rlsTempM.rmseCal, 2)} °C ({fmt(rlsTempM.reductionPct, 0)}% cut)</small>
            </div>
            <div>
              <span>RLS ΔPointing Bias</span>
              <strong>{driftBias.point >= 0 ? '+' : ''}{fmt(driftBias.point, 2)}°</strong>
              <small>RMSE {fmt(rlsPtM.rmseRaw, 2)} → {fmt(rlsPtM.rmseCal, 2)}° ({fmt(rlsPtM.reductionPct, 0)}% cut)</small>
            </div>
            <div>
              <span>RLS ΔRSSI Bias</span>
              <strong>{driftBias.rssi >= 0 ? '+' : ''}{fmt(driftBias.rssi, 2)} dB</strong>
              <small>RMSE {fmt(rlsRfM.rmseRaw, 2)} → {fmt(rlsRfM.rmseCal, 2)} dB ({fmt(rlsRfM.reductionPct, 0)}% cut)</small>
            </div>
          </div>

          <div className="stk-grid-2">
            <ResidualChart title="Battery ΔSOC Residual" unit="%" samples={frames} keyName="dSoc" sigmaLimit={4} color="#79ddd7" />
            <ResidualChart title="Thermal ΔT Structure Residual" unit="°C" samples={frames} keyName="dTemp" sigmaLimit={4.5} color="#f5bf70" />
            <ResidualChart title="ADCS ΔPointing Residual" unit="°" samples={frames} keyName="dPoint" sigmaLimit={1.0} color="#90cce5" />
            <ResidualChart title="RF ΔRSSI Link Residual" unit="dB" samples={frames} keyName="dRssi" sigmaLimit={5.0} color="#b7a4f7" />
          </div>

          <div className="stk-card" style={{ marginTop: 12 }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 8 }}>
              <h4 style={{ margin: 0 }}>Bidirectional Telecommand (TC) Loopback (CCSDS-style seq + CRC16)</h4>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {['REQ_HK', 'PING', 'SET_SAFE', 'CLEAR_SAFE'].map(cmd => (
                  <button key={cmd} type="button" onClick={() => sendTelecommand(cmd)}>{cmd}</button>
                ))}
              </div>
            </div>
            {tcLog.length > 0 ? (
              <div className="stk-table-wrap">
                <table>
                  <thead><tr><th>Seq</th><th>Command</th><th>Path</th><th>Checksum</th><th>Status</th></tr></thead>
                  <tbody>
                    {tcLog.map((row, idx) => (
                      <tr key={`${row.seq}-${idx}`}>
                        <td>#{row.seq}</td>
                        <td><code>{row.cmd}</code></td>
                        <td>{row.mode}</td>
                        <td><code>{row.checksum}</code></td>
                        <td><span className={`stk-badge ${/NACK/i.test(row.status) ? 'bad' : 'ok'}`}>{row.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: 12, color: '#9fb4c7' }}>Send a command to transmit over WebSocket / Web Serial (or run simulated loopback). Pair with <code>python tools/hil_bridge.py --sim</code> for local FlatSat testing.</p>
            )}
          </div>
          <p style={{ fontSize: 12, color: '#9fb4c7', marginTop: 10 }}>
            Hardware frame contract (JSON per line): <code>{`{"soc_pct":78.2,"structure_C":21.5,"pointing_deg":0.42,"rssi_dBm":-106.4}`}</code>.
            Clearly distinguished: Simulated FlatSat mode validates software loops; the live twin reference couples <code>bus-physics.js</code> (excluding mission payload/radio load spikes). Flight qualification requires real calibrated hardware.
          </p>
        </>
      )}

      {subTab === 'timeline' && timeline24h && (
        <div>
          <p style={{ fontSize: 13, color: '#a9bacb', margin: '0 0 12px' }}>
            24-hour unified STK mission schedule propagated from the active orbit ({fmt(activeOrbit.alt, 1)} km, {fmt(activeOrbit.inc, 2)}°, 120 s step): conical umbra/penumbra shadow, Pakistan optical imaging opportunities, and IST-GS-01 radio visibility.
          </p>
          <div className="stk-card">
            <svg viewBox="0 0 960 190" role="img" aria-label="24-hour STK mission timeline">
              {[0, 6, 12, 18, 24].map(h => {
                const x = 132 + (808 * h) / 24;
                return (
                  <g key={h}>
                    <line x1={x} x2={x} y1="18" y2="150" stroke="#23394b" />
                    <text x={x} y="168" textAnchor="middle" fill="#9fb5c8" fontSize="11">T+{h}h</text>
                  </g>
                );
              })}
              {[
                ['Eclipse (Umbra)', 30, '#30495d', timeline24h.sunBands, '#f5bf70'],
                ['Pakistan Imaging', 78, '#193242', timeline24h.pkBands, '#79ddd7'],
                ['IST RF Contact', 124, '#193242', timeline24h.rfBands, '#90cce5'],
              ].map(([label, y, bg, bands, col]) => (
                <g key={label}>
                  <text x="10" y={y + 13} fill="#d8eaf5" fontSize="12">{label}</text>
                  <rect x="132" y={y} width="808" height="20" rx="4" fill={bg} />
                  {bands.map((b, i) => {
                    const x1 = 132 + 808 * (b[0] / timeline24h.total);
                    const w = Math.max(2, 808 * ((b[1] - b[0]) / timeline24h.total));
                    return <rect key={i} x={x1} y={y} width={w} height="20" rx="2" fill={col} />;
                  })}
                </g>
              ))}
            </svg>
            <div className="stk-kpi-strip" style={{ marginBottom: 0 }}>
              <div><span>Eclipse / Penumbra spans</span><strong>{timeline24h.sunBands.length}</strong><small>In 24 hours</small></div>
              <div><span>Pakistan imaging windows</span><strong>{timeline24h.pkBands.length}</strong><small>Sunlit ROI + FOV reach</small></div>
              <div><span>IST-GS-01 RF passes</span><strong>{timeline24h.rfBands.length}</strong><small>≥ {activeOrbit.mask}° elevation</small></div>
              <div><span>Active epoch (UTC)</span><strong style={{ fontSize: 13 }}>{new Date(activeOrbit.epoch).toISOString().slice(0, 19)}Z</strong><small>Linked to W01–W04</small></div>
            </div>
          </div>
        </div>
      )}

      {subTab === 'verify' && (
        <div>
          <p style={{ fontSize: 13, color: '#a9bacb', margin: '0 0 12px' }}>
            Execute the pending T05 acceptance tests directly inside a non-blocking Web Worker against your active orbit and 1U spacecraft configuration.
          </p>
          <div className="stk-controls">
            <button type="button" className="primary" disabled={runningVerif} onClick={() => runVerification('all')}>
              Run full campaign (24 h + 7 faults) →
            </button>
            <button type="button" disabled={runningVerif} onClick={() => runVerification('24h')}>
              Run 24 h record only (86,401 snapshots)
            </button>
            <button type="button" disabled={runningVerif} onClick={() => runVerification('faults')}>
              Run 7 faults (SC-F01–F07)
            </button>
            {(result24h || faultResults) && (
              <button type="button" onClick={exportEvidence}>Export SHA-256 Evidence JSON</button>
            )}
          </div>
          {progress && (
            <div className="stk-card" role="status" style={{ marginBottom: 14 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 6 }}>
                <span>{progress.stage}</span>
                <b>{progress.pct}%</b>
              </div>
              <progress value={progress.pct} max="100" style={{ width: '100%', height: 6 }} />
            </div>
          )}
          {verifError && <p role="alert" style={{ color: '#ffa3a3', fontSize: 13 }}>{verifError}</p>}

          {result24h && (
            <div className="stk-kpi-strip">
              <div>
                <span>24 h Record Status</span>
                <strong style={{ color: result24h.pass ? '#84e8dd' : '#ffa3a3' }}>{result24h.pass ? 'PASS' : 'REVIEW'}</strong>
                <small>{result24h.samples.toLocaleString()} snapshots in {result24h.elapsedMs} ms</small>
              </div>
              <div>
                <span>Max Energy Residual</span>
                <strong>{result24h.maxResidualWh.toExponential(2)} Wh</strong>
                <small>Closure target &lt; 10⁻⁶ Wh</small>
              </div>
              <div>
                <span>SOC Range</span>
                <strong>{fmt(result24h.minSoc, 1)}–{fmt(result24h.maxSoc, 1)}%</strong>
                <small>Bounded [0, 100]%</small>
              </div>
              <div>
                <span>Max Quaternion Drift</span>
                <strong>{result24h.maxQuatErr.toExponential(2)}</strong>
                <small>|‖q‖ − 1| across 24 h</small>
              </div>
            </div>
          )}

          {faultResults && (
            <div className="stk-table-wrap">
              <table>
                <thead><tr><th>ID</th><th>Fault Scenario</th><th>Measured Evidence</th><th>Result</th></tr></thead>
                <tbody>
                  {faultResults.map(f => (
                    <tr key={f.id}>
                      <td><code>{f.id}</code></td>
                      <td>{f.name}</td>
                      <td>{f.evidence}</td>
                      <td><span className={`stk-badge ${f.pass ? 'ok' : 'bad'}`}>{f.pass ? 'PASS' : 'FAIL'}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
      {subTab === 'mc' && (
        <div>
          <p style={{ fontSize: 13, color: '#a9bacb', margin: '0 0 12px' }}>
            Run a seeded Monte Carlo dispersion campaign inside a Web Worker perturbing <code>C<sub>d</sub></code> (±8%), mass (±3%), drag area (±5%), solar flux (±18%), Earth albedo (±0.05), RF EIRP (±1.2 dB), rain rate, and initial SOC (±2%) to quantify Phase C <code>3σ</code> margins. <em>Model scope:</em> RF margin and deorbit lifetime evaluate <code>rfPassPhysics</code> and <code>estimateDeorbitLifetime</code> directly per trial; minimum SOC and peak structure temperature use fast orbit-averaged analytic dispersion proxies rather than full 24 h <code>simulateBus</code> runs.
          </p>
          <div className="stk-controls">
            <label>Trials (N)
              <select value={mcTrials} onChange={e => setMcTrials(Number(e.target.value))}>
                <option value={50}>50 runs</option>
                <option value={100}>100 runs</option>
                <option value={200}>200 runs</option>
              </select>
            </label>
            <label>Drag sail area (m²)
              <input type="number" min="0" max="2" step="0.05" value={mcSail} onChange={e => setMcSail(Math.max(0, Number(e.target.value) || 0))} />
            </label>
            <button type="button" className="primary" disabled={mcRunning} onClick={runMonteCarlo}>
              {mcRunning ? `Running (${mcProgress}%)…` : 'Run Monte Carlo campaign →'}
            </button>
          </div>
          {mcError && <p role="alert" style={{ color: '#ffa3a3', fontSize: 13 }}>{mcError}</p>}
          {mcResult && (
            <>
              <p className="nc-insight" role="note">
                <strong>In plain English:</strong> Across <b>{mcResult.trials}</b> randomized orbits, <b>{fmt(mcResult.fccPassPct, 1)}%</b> satisfy the <TermHint id="FCC 5-Yr" /> reentry rule. Worst-case <TermHint id="±3σ" /> battery SOC stays at <b>{fmt(mcResult.minSoc.sigma3Lo, 1)}%</b> (SAFE enters at 20%).
              </p>
              <div className="stk-kpi-strip">
                <div><span>Trials / Orbit</span><strong>{mcResult.trials}</strong><small>{fmt(mcResult.altKm, 1)} km · seed {mcResult.seed}</small></div>
                <div><span>FCC 5-Yr Compliance</span><strong style={{ color: mcResult.fccPassPct >= 95 ? '#84e8dd' : '#f5bf70' }}>{fmt(mcResult.fccPassPct, 1)}%</strong><small>With +{fmt(mcResult.sailAreaM2, 2)} m² sail</small></div>
                <div><span>Worst-Case 3σ Min SOC</span><strong>{fmt(mcResult.minSoc.sigma3Lo, 1)}%</strong><small>Mean {fmt(mcResult.minSoc.mean, 1)}% · SAFE at 20%</small></div>
                <div><span>Worst-Case 3σ Peak Temp</span><strong>{fmt(mcResult.peakTemp.sigma3Hi, 1)} °C</strong><small>Limit +70 °C structure</small></div>
              </div>
              <div className="stk-grid-2">
                <McHistogram title="Minimum Battery SOC" unit="%" s={mcResult.minSoc} color="#79ddd7" />
                <McHistogram title="Peak Structure Temperature" unit="°C" s={mcResult.peakTemp} color="#f5bf70" />
                <McHistogram title="ITU-R UHF RF Margin" unit="dB" s={mcResult.rfMargin} color="#90cce5" />
                <McHistogram title="Deorbit Lifetime (120 km)" unit="yr" s={mcResult.lifetime} color="#b7a4f7" extraNote={`FCC 5-yr: ${fmt(mcResult.fccPassPct, 0)}%`} />
              </div>
            </>
          )}
        </div>
      )}
    </article>
  );
}
