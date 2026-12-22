import React, { useEffect, useMemo, useRef, useState } from 'react';
import { renderCachedKatex } from './MathFormula.jsx';
import { busDefaults } from './bus-model.js';
import { pitchOrbit } from './bus-studies.js';
import { archiveOffset, archiveTarget, missionDefaults } from './ground-station/mission.js';
import { stationPasses } from './ground-station/access.js';
import { premiumInstances, premiumMetrics } from './premium-data.js';
import { gsdAt } from './payload.js';
import { AttitudeView, Trace, plotGroups } from './BusPlots.jsx';
import { GroundStationMap } from './GroundStationScene.jsx';
import { StationMonitors, StationLiveGraphs } from './PitchStation.jsx';
import { trackingGraphs, deliveryGraphs } from './mission-graphs.js';
import MissionGlobe3D from './MissionGlobe3D.jsx';
import { renderEoSpotCanvas } from './eo-scene.js';
import './bus-lab.css';
import './mission-pitch.css';
import './guided-tour.css';

const STAGE_MS = 12000;
const C_KM_S = 299792.458;
const labels = ['Orbit & access', '1U spacecraft', 'Coupled bus', 'Capture & RF link', 'Verification'];
const SPEEDS = ['auto', 1, 5, 10, 20];

const format = (x, d = 1) =>
  Number.isFinite(x) ? Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const math = (latex) => ({ __html: renderCachedKatex(latex, { displayMode: false, throwOnError: false, output: 'html' }) });

/* Ultra-lightweight canvas sparkline for Battery SOC + IST Elevation (<0.2ms draw) */
function BusSparkline({ columns, windowEnd, time, onSeek }) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !columns) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(160, Math.round(el.clientWidth));
    const h = Math.max(54, Math.round(el.clientHeight));
    if (el.width !== Math.round(w * dpr) || el.height !== Math.round(h * dpr)) {
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
    }
    const ctx = el.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#071320';
    ctx.fillRect(0, 0, w, h);

    const padX = 6, padY = 8;
    const pw = w - padX * 2, ph = h - padY * 2;
    const step = Math.max(1, Math.floor(windowEnd / 120));

    // Mid gridline
    ctx.strokeStyle = '#1b3143';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(padX, padY + ph * 0.5); ctx.lineTo(w - padX, padY + ph * 0.5); ctx.stroke();

    // Elevation curve (scaled 0..90 deg, soft cyan)
    ctx.strokeStyle = '#70b8e088';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    let started = false;
    for (let s = 0; s <= windowEnd; s += step) {
      const elv = Math.max(0, Math.min(90, columns.elevation_deg[s] ?? 0));
      const x = padX + (s / Math.max(1, windowEnd)) * pw;
      const y = padY + ph * (1 - elv / 90);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Battery SOC curve (auto-scaled tight around range, bright teal)
    let minS = 100, maxS = 0;
    for (let s = 0; s <= windowEnd; s += step) {
      const v = columns.soc_pct[s];
      if (v < minS) minS = v;
      if (v > maxS) maxS = v;
    }
    const span = Math.max(1, maxS - minS);
    ctx.strokeStyle = '#79ddd7';
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    started = false;
    for (let s = 0; s <= windowEnd; s += step) {
      const v = columns.soc_pct[s];
      const x = padX + (s / Math.max(1, windowEnd)) * pw;
      const y = padY + ph * (1 - ((v - minS) / span) * 0.72 - 0.14);
      if (!started) { ctx.moveTo(x, y); started = true; } else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Moving playhead cursor
    const cx = padX + (Math.min(windowEnd, Math.max(0, time)) / Math.max(1, windowEnd)) * pw;
    ctx.strokeStyle = '#f5bf70';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(cx, 2); ctx.lineTo(cx, h - 2); ctx.stroke();
  }, [columns, windowEnd, time]);

  const handleClick = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
    onSeek?.(Math.round(frac * windowEnd));
  };

  return (
    <canvas
      ref={canvasRef}
      className="mc-spark-canvas"
      onClick={handleClick}
      title="Click to jump playback"
      aria-label="Live battery SOC and IST elevation sparkline"
    />
  );
}

/* Compact local sky polar radar (<0.1ms SVG) */
function CompactSkyRadar({ columns, time, windowEnd, mask }) {
  const cx = 64, cy = 64, r = 50;
  const toPt = (az, el) => {
    const b = (az * Math.PI) / 180;
    const rad = r * ((90 - el) / 90);
    return [cx + rad * Math.sin(b), cy - rad * Math.cos(b)];
  };
  const track = useMemo(() => {
    let d = '', vis = false;
    for (let s = 0; s <= windowEnd; s += 4) {
      const az = columns.azimuth_deg[s], el = columns.elevation_deg[s];
      if (!Number.isFinite(az) || !Number.isFinite(el) || el < 0) { vis = false; continue; }
      const [x, y] = toPt(az, el);
      d += `${vis ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
      vis = true;
    }
    return d;
  }, [columns, windowEnd]);

  const el = columns.elevation_deg[time] ?? -10;
  const az = columns.azimuth_deg[time] ?? 0;
  const sat = el >= 0 ? toPt(az, el) : null;
  const mEl = columns.mount_el_deg[time] ?? 0;
  const mAz = columns.mount_az_deg[time] ?? 0;
  const [mx, my] = mEl > 90 ? toPt(mAz + 180, 180 - mEl) : toPt(mAz, mEl);

  return (
    <svg className="mc-sky-svg" viewBox="0 0 128 128" role="img" aria-label={`IST sky radar, elevation ${format(el, 1)} degrees`}>
      <circle cx={cx} cy={cy} r={r} fill="#071320" stroke="#36566b" />
      <circle cx={cx} cy={cy} r={r * 0.5} fill="none" stroke="#1e384b" />
      <circle cx={cx} cy={cy} r={r * ((90 - mask) / 90)} fill="none" stroke="#f5bf70aa" strokeDasharray="3 3" />
      <path d={`M${cx - r} ${cy}H${cx + r} M${cx} ${cy - r}V${cy + r}`} stroke="#1c3547" />
      <text x={cx} y="10" textAnchor="middle" fill="#8fb2c9" fontSize="8">N</text>
      <text x={cx + r + 8} y={cy + 3} textAnchor="middle" fill="#8fb2c9" fontSize="8">E</text>
      <text x={cx} y="124" textAnchor="middle" fill="#8fb2c9" fontSize="8">S</text>
      <text x={cx - r - 8} y={cy + 3} textAnchor="middle" fill="#8fb2c9" fontSize="8">W</text>
      {track && <path d={track} fill="none" stroke="#6cc2d488" strokeWidth="1.6" />}
      <path d={`M${mx - 4} ${my}h8 M${mx} ${my - 4}v8`} stroke="#f5bf70" strokeWidth="1.4" />
      {sat && (
        <g transform={`translate(${sat[0].toFixed(1)} ${sat[1].toFixed(1)})`}>
          <circle r="7" fill="#79ddd730" />
          <circle r="3" fill="#9ff9ef" />
        </g>
      )}
    </svg>
  );
}

function OnboardCameraView({ product, time, captureStart, imageTime, target, groundLat, groundLon, swathKm, targetErrorDeg }) {
  const canvas = useRef(null);
  const capturing = Boolean(product && time >= captureStart && time < imageTime);
  const captured = Boolean(product && time >= imageTime);
  const expPct = capturing ? Math.min(100, Math.round(((time - captureStart + 1) / Math.max(1, imageTime - captureStart)) * 100)) : captured ? 100 : 0;

  // Before capture: show live nadir view passing underneath the satellite!
  // During/after capture: freeze on the exact captured Punjab target spot!
  const viewLat = (captured || capturing) && target ? target.lat : (Number.isFinite(groundLat) ? groundLat : target?.lat ?? 31.64);
  const viewLon = (captured || capturing) && target ? target.lon : (Number.isFinite(groundLon) ? groundLon : target?.lon ?? 73.90);

  useEffect(() => {
    renderEoSpotCanvas(canvas.current, {
      centerLat: viewLat,
      centerLon: viewLon,
      swathKm,
      target,
      captureMode: capturing ? 'capturing' : captured ? 'captured' : 'live',
      revealFrac: 1,
      label: capturing ? 'SHUTTER' : captured ? 'ONBOARD' : 'NADIR LIVE',
    });
  }, [viewLat, viewLon, swathKm, target, capturing, captured]);

  return (
    <div className={`mc-img-box ${capturing ? 'capturing' : captured ? 'ready' : ''}`}>
      <div className="mc-img-head">
        <span className={`gt-pill ${capturing ? 'warn' : captured ? 'ok' : ''}`}>
          {capturing ? `CAPTURING ${expPct}%` : captured ? 'SAT CAPTURED' : 'LIVE NADIR'}
        </span>
        <span>{captured ? 'Saved onboard' : `Err ${format(targetErrorDeg, 1)}°`}</span>
      </div>
      <canvas ref={canvas} width={280} height={190} role="img" aria-label="Satellite optical camera view of exact ground spot in Pakistan" />
    </div>
  );
}

function GroundReceiverView({ target, swathKm, receivedBytes, totalBytes, complete, verified, hashShort }) {
  const canvas = useRef(null);
  const clampedRx = Math.max(0, Math.min(totalBytes, Math.round(receivedBytes || 0)));
  const frac = totalBytes > 0 ? Math.min(1, clampedRx / totalBytes) : 0;
  const pct = frac * 100;
  const receiving = clampedRx > 0 && !complete;

  useEffect(() => {
    renderEoSpotCanvas(canvas.current, {
      centerLat: target?.lat ?? 31.64,
      centerLon: target?.lon ?? 73.90,
      swathKm,
      target,
      captureMode: 'reconstruct',
      revealFrac: frac,
      label: complete && verified ? 'VERIFIED' : receiving ? `${Math.round(pct)}% RX` : '',
    });
  }, [target, swathKm, frac, complete, verified, receiving, pct]);

  return (
    <div className={`mc-img-box ${receiving ? 'receiving' : complete && verified ? 'verified' : ''}`}>
      <div className="mc-img-head">
        <span className={`gt-pill ${complete && verified ? 'ok' : receiving ? 'live' : ''}`}>
          {complete && verified ? 'SHA-256 MATCH' : receiving ? `REBUILDING ${format(pct, 0)}%` : 'GROUND RX'}
        </span>
        <span>{complete && verified ? hashShort.slice(0, 8) : `${clampedRx} / ${totalBytes} B`}</span>
      </div>
      <canvas ref={canvas} width={280} height={190} role="img" aria-label={`Ground station reconstructing captured Pakistan satellite image (${Math.round(pct)}% received)`} />
    </div>
  );
}

function VerifiedPreview({ product, dimensions }) {
  const canvas = useRef(null);
  useEffect(() => {
    if (!canvas.current || !product?.receiver) return;
    const { width, height } = dimensions;
    const ctx = canvas.current.getContext('2d');
    const image = ctx.createImageData(width, height);
    for (let i = 0; i < width * height; i++) {
      const shade = product.receiver[i];
      image.data.set([shade, shade, shade, 255], i * 4);
    }
    ctx.putImageData(image, 0, 0);
  }, [product, dimensions]);
  return (
    <figure className="guided-image">
      <div className="guided-image-head">
        <span className="gt-pill ok">SHA-256 MATCH</span>
        <span>{dimensions.width} × {dimensions.height} px · {product?.receiver?.length?.toLocaleString('en-US') ?? 0} B</span>
      </div>
      <canvas ref={canvas} width={dimensions.width} height={dimensions.height} role="img" aria-label="Verified synthetic imaging preview received at IST" />
      <figcaption>Reconstructed synthetic grayscale preview received at IST-GS-01 (no live RF).</figcaption>
    </figure>
  );
}

export default function GuidedTour({ configuration, orbit }) {
  const containerRef = useRef(null);
  const [run, setRun] = useState(null);
  const [error, setError] = useState('');
  const [mode, setMode] = useState('cinema'); // 'cinema' (zero-scroll 60 FPS) | 'slides'
  const [useCustomOrbit, setUseCustomOrbit] = useState(false);

  // Cinema playback refs & throttled UI state (~5 Hz React updates, 60 FPS 3D globe!)
  const playTimeRef = useRef(0);
  const [uiTime, setUiTime] = useState(0);
  const [cinemaPlaying, setCinemaPlaying] = useState(true);
  const [speedMode, setSpeedMode] = useState('auto');
  const [loop, setLoop] = useState(true);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [globeResetKey, setGlobeResetKey] = useState(0);

  // Slide presenter state
  const [stage, setStage] = useState(0);
  const [slidePlaying, setSlidePlaying] = useState(true);
  const [cycleKey, setCycleKey] = useState(0);

  const parts = useMemo(() => premiumInstances(configuration), [configuration]);
  const mass = useMemo(() => premiumMetrics(parts).totalMass, [parts]);
  const hasCustomOrbit = Boolean(orbit && (Number.isFinite(Number(orbit.alt)) || Number.isFinite(Number(orbit.inc))));

  const tourOrbit = useMemo(() => (
    useCustomOrbit && hasCustomOrbit
      ? { ...pitchOrbit, ...orbit, jumpTo: archiveOffset }
      : { ...pitchOrbit, jumpTo: archiveOffset }
  ), [useCustomOrbit, hasCustomOrbit, orbit]);

  useEffect(() => {
    setRun(null);
    setError('');
    const worker = new Worker(new URL('./bus.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      if (data.error) { setError(data.error); return; }
      setRun(data.result);
      playTimeRef.current = 0;
      setUiTime(0);
      setCinemaPlaying(true);
    };
    worker.onerror = (e) => setError(e.message || 'Simulation worker failed.');
    worker.postMessage({
      orbit: tourOrbit,
      configuration,
      commands: [],
      settings: { ...busDefaults, start: 'cursor' },
      mission: { ...missionDefaults, training: true, target: archiveTarget },
    });
    return () => worker.terminate();
  }, [configuration, tourOrbit]);

  const product = run?.mission.products[0];
  const passes = useMemo(() => (run ? stationPasses(run.columns, 10) : []), [run]);
  const pass = passes[0];

  const milestones = useMemo(() => {
    if (!run) return null;
    const aos = pass ? Math.max(0, Math.round(pass.start)) : 55;
    const peak = pass ? Math.round(pass.peak) : 332;
    const los = pass ? Math.min(run.duration, Math.round(pass.end)) : 612;
    const captureStart = product?.started ?? 299;
    const imageTime = product?.imageTime ?? captureStart + 3;
    const downlinkStart = run.events.find((e) => e.id === 'IMAGE-DOWNLINK' && e.status === 'STARTED')?.t ?? imageTime;
    const deliveryComplete = product?.completion ?? Math.min(run.duration, downlinkStart + 7);
    const windowStart = 0;
    const windowEnd = Math.min(run.duration, Math.max(los + 20, deliveryComplete + 45, 640));
    return { aos, peak, los, captureStart, imageTime, downlinkStart, deliveryComplete, windowStart, windowEnd };
  }, [run, pass, product]);

  const effectiveSpeed = useMemo(() => {
    if (speedMode !== 'auto') return Number(speedMode);
    if (!milestones) return 10;
    const { aos, captureStart, deliveryComplete } = milestones;
    if (uiTime >= captureStart - 8 && uiTime <= deliveryComplete + 8) return 1.5;
    if (uiTime >= aos - 6 && uiTime <= aos + 14) return 5;
    if (uiTime < aos - 6) return 14;
    return 20;
  }, [speedMode, milestones, uiTime]);

  // 60 FPS master clock: updates playTimeRef smoothly for the 3D globe,
  // and throttles React UI state updates to ~5 Hz (or every integer second during slow-mo capture/downlink)
  useEffect(() => {
    if (mode !== 'cinema' || !run || !milestones || !cinemaPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let lastUiSync = lastTs;
    const { aos, captureStart, deliveryComplete, windowStart, windowEnd } = milestones;

    const getRate = (tNow) => {
      if (speedMode !== 'auto') return Number(speedMode);
      if (tNow >= captureStart - 8 && tNow <= deliveryComplete + 8) return 1.5;
      if (tNow >= aos - 6 && tNow <= aos + 14) return 5;
      if (tNow < aos - 6) return 14;
      return 20;
    };

    const tick = (now) => {
      const dtReal = Math.min(0.08, (now - lastTs) / 1000);
      lastTs = now;
      const rate = getRate(playTimeRef.current);
      let next = playTimeRef.current + dtReal * rate;
      if (next >= windowEnd) {
        if (loop) {
          next = windowStart;
        } else {
          next = windowEnd;
          playTimeRef.current = next;
          setUiTime(Math.round(next));
          setCinemaPlaying(false);
          return;
        }
      }
      playTimeRef.current = next;

      // Update React UI at calm ~5 Hz (200 ms) so DOM stays silky with zero jitter
      if (now - lastUiSync >= 180) {
        lastUiSync = now;
        const sec = Math.floor(next);
        setUiTime((prev) => (prev === sec ? prev : sec));
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [mode, run, milestones, cinemaPlaying, speedMode, loop]);

  const goStage = (idx, pause = true) => {
    const clamped = Math.max(0, Math.min(4, idx));
    setStage(clamped);
    setCycleKey((k) => k + 1);
    if (pause) setSlidePlaying(false);
  };

  useEffect(() => {
    if (mode !== 'slides' || !run || !slidePlaying || stage === 4) return;
    const timer = setTimeout(() => {
      setStage((s) => Math.min(4, s + 1));
      setCycleKey((k) => k + 1);
    }, STAGE_MS);
    return () => clearTimeout(timer);
  }, [mode, run, slidePlaying, stage, cycleKey]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) await (containerRef.current || document.documentElement).requestFullscreen();
      else await document.exitFullscreen();
    } catch {}
  };

  const seekCinema = (sec) => {
    if (!milestones) return;
    const clamped = Math.max(milestones.windowStart, Math.min(milestones.windowEnd, Math.round(sec)));
    playTimeRef.current = clamped;
    setUiTime(clamped);
  };

  const replayCinema = () => {
    playTimeRef.current = 0;
    setUiTime(0);
    setCinemaPlaying(true);
  };

  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (mode === 'cinema') {
        if (e.key === ' ') {
          e.preventDefault();
          if (!cinemaPlaying && milestones && uiTime >= milestones.windowEnd) replayCinema();
          else setCinemaPlaying((p) => !p);
        } else if (e.key.toLowerCase() === 'r') { e.preventDefault(); replayCinema(); }
        else if (e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFullscreen(); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); seekCinema(uiTime + 10); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); seekCinema(uiTime - 10); }
      } else {
        if (e.key === 'ArrowRight') { e.preventDefault(); goStage(stage === 4 ? 0 : stage + 1, true); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); goStage(Math.max(0, stage - 1), true); }
        else if (e.key === ' ') {
          e.preventDefault();
          setSlidePlaying((p) => { if (!p && stage === 4) { setStage(0); setCycleKey((k) => k + 1); } return !p; });
        } else if (e.key.toLowerCase() === 'r') {
          e.preventDefault(); setStage(0); setCycleKey((k) => k + 1); setSlidePlaying(true);
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, cinemaPlaying, uiTime, milestones, stage]);

  if (error) {
    return (
      <main className="guided-tour">
        <div className="guided-error" role="alert">
          <strong>Live mission simulation could not start</strong>
          <p>{error}</p>
          <a href="#week-4/mission">Open mission workspace →</a>
        </div>
      </main>
    );
  }

  if (!run || !milestones) {
    return (
      <main className="guided-tour is-cinema">
        <div className="guided-loading" role="status">
          <div className="guided-orbit-loader" aria-hidden="true">
            <span className="gt-ring r1" />
            <span className="gt-ring r2" />
            <span className="gt-sat-dot" />
          </div>
          <strong>Initializing 3D Live Mission Display</strong>
          <span>Propagating orbit, 1U bus physics, Pakistan capture, and IST-GS-01 downlink…</span>
        </div>
      </main>
    );
  }

  const c = run.columns;
  const altKm = Number.isFinite(run.orbit.alt) ? run.orbit.alt : run.orbit.h;
  const incDeg = Number.isFinite(run.orbit.inc) ? run.orbit.inc : run.orbit.i;
  const target = run.mission.plan[0];
  const totalBytes = run.mission.frameBytes || 4800;
  const hashShort = product?.hashes?.received ? `${product.hashes.received.slice(0, 12)}…` : 'Pending';
  const mask = run.stationMaskDeg ?? 10;

  const slideTimes = [0, Math.max(0, milestones.captureStart - 60), milestones.captureStart, milestones.downlinkStart, milestones.deliveryComplete];
  const t = Math.min(run.duration, mode === 'cinema' ? uiTime : slideTimes[stage]);
  const utc = new Date(run.epoch + t * 1000).toISOString().slice(11, 19) + ' UTC';
  const receivedNow = c.received_B[t] ?? 0;
  const completeNow = Boolean(product && t >= milestones.deliveryComplete && receivedNow >= totalBytes);
  const verifiedNow = Boolean(completeNow && product?.hashes?.valid);
  const rangeKm = c.range_km[t] ?? 0;
  const rangeRateKmS = t > 0 ? (c.range_km[t] - c.range_km[t - 1]) : 0;
  const dopplerRaw = -(437e3) * (rangeRateKmS / C_KM_S);
  const dopplerKhz = Math.abs(dopplerRaw) < 0.005 ? 0 : dopplerRaw;
  const elevDeg = c.elevation_deg[t] ?? 0;
  const rfMarginDb = c.ground_down_margin_dB?.[t];

  const cinemaPhase = (() => {
    if (t >= milestones.los) return { idx: 5, code: 'LOS', label: 'Pass Complete', tone: 'ok', desc: 'Dropped below 10° IST mask · verified image archived.' };
    if (verifiedNow) return { idx: 4, code: 'VERIFIED', label: 'SHA-256 Verified', tone: 'ok', desc: `${totalBytes.toLocaleString('en-US')} B received & matched on IST-GS-01.` };
    if (t >= milestones.downlinkStart && receivedNow > 0) return { idx: 3, code: 'DOWNLINK', label: 'Downlinking Image', tone: 'live', desc: '437 MHz UHF beam streaming pixels to IST-GS-01.' };
    if (t >= milestones.captureStart && t < milestones.imageTime) return { idx: 2, code: 'CAPTURE', label: 'Capturing Pakistan', tone: 'warn', desc: 'XCAM C3D locked on Punjab (≤ 1° error) · shutter active.' };
    if (t >= milestones.aos) return { idx: 1, code: 'AOS', label: 'IST Pass Active', tone: 'live', desc: 'Cleared 10° mask · IST antenna tracking satellite.' };
    return { idx: 0, code: 'ORBIT', label: 'Orbital Approach', tone: '', desc: `NCDTL-1 approaching Pakistan in ${format(altKm, 1)} km Sun-synchronous LEO.` };
  })();

  const cinemaSteps = [
    { key: 'orbit', label: 'Orbit', t: 0 },
    { key: 'aos', label: 'IST Pass (AOS)', t: milestones.aos },
    { key: 'capture', label: 'Capture', t: milestones.captureStart },
    { key: 'downlink', label: 'Downlink', t: milestones.downlinkStart },
    { key: 'verified', label: 'SHA-256', t: milestones.deliveryComplete },
    { key: 'los', label: 'Pass End (LOS)', t: milestones.los },
  ];
  const cinemaPct = milestones.windowEnd > 0 ? (t / milestones.windowEnd) * 100 : 0;
  const rxPct = totalBytes > 0 ? Math.min(100, (receivedNow / totalBytes) * 100) : 0;

  if (mode === 'cinema') {
    return (
      <main ref={containerRef} className={`guided-tour is-cinema ${isFullscreen ? 'is-fullscreen' : ''}`} aria-labelledby="guided-title">
        {/* Row 1: Ultra-slim Mission Control Top Bar */}
        <header className="mc-topbar">
          <div className="mc-topbar-left">
            <span className={`gt-pill ${cinemaPhase.tone}`}>
              <i className={`gt-live-dot ${cinemaPlaying ? 'active' : ''}`} aria-hidden="true" />
              {cinemaPhase.label}
            </span>
            <h1 id="guided-title">NCDTL-1 Live Mission</h1>
            <span className="mc-clock"><b>T+{t}s</b> · {utc} · {format(altKm, 1)} km / {format(incDeg, 1)}°</span>
          </div>
          <div className="mc-topbar-right">
            <button
              type="button"
              className="gt-btn-primary"
              onClick={() => {
                if (!cinemaPlaying && uiTime >= milestones.windowEnd) replayCinema();
                else setCinemaPlaying((p) => !p);
              }}
            >
              {cinemaPlaying ? '❚❚ Pause' : uiTime >= milestones.windowEnd ? '↻ Replay' : '▶ Play'}
            </button>
            <div className="mc-speed-group" role="group" aria-label="Playback speed">
              {SPEEDS.map((sp) => (
                <button
                  key={String(sp)}
                  type="button"
                  className={speedMode === sp ? 'active' : ''}
                  aria-pressed={speedMode === sp}
                  onClick={() => setSpeedMode(sp)}
                  title={sp === 'auto' ? 'Auto-paces fast on approach and slows to 1.5× for capture & downlink' : `${sp}× speed`}
                >
                  {sp === 'auto' ? `Auto ${effectiveSpeed}×` : `${sp}×`}
                </button>
              ))}
            </div>
            <label className="mc-loop-toggle" htmlFor="mc-loop-toggle">
              <input id="mc-loop-toggle" name="mc-loop" type="checkbox" checked={loop} onChange={(e) => setLoop(e.target.checked)} />
              <span>Loop</span>
            </label>
            <button type="button" onClick={() => setMode('slides')}>5-stage slides</button>
            <button type="button" onClick={toggleFullscreen} title="Fullscreen (F)">{isFullscreen ? 'Exit FS' : '⛶'}</button>
            <a className="mc-exit-btn" href="#home">Exit</a>
          </div>
        </header>

        {/* Row 2: Zero-Scroll Main Split — 3D Globe Left + 3 Live Subsystem Cards Right */}
        <section className="mc-viewport-stage" aria-label="Live mission viewport">
          <div className="mc-globe-stage">
            <MissionGlobe3D
              run={run}
              milestones={milestones}
              playTimeRef={playTimeRef}
              target={target}
              resetSignal={globeResetKey}
            />
            <div className="mc-globe-hud-tr" role="status">
              <strong>{cinemaPhase.code}</strong>
              <span>{cinemaPhase.desc}</span>
            </div>
            <div className="mc-globe-hud-bl">
              <span>Drag to rotate · Scroll to zoom</span>
              <button type="button" onClick={() => setGlobeResetKey((k) => k + 1)}>Center Pakistan</button>
              {hasCustomOrbit && (
                <button type="button" onClick={() => setUseCustomOrbit((v) => !v)}>
                  {useCustomOrbit ? 'Ref orbit' : 'My S1 orbit'}
                </button>
              )}
            </div>
            <div className="mc-globe-hud-br">
              <span><b>━</b> Orbit</span>
              <span><em>┄</em> 10° IST Mask</span>
              <span><b>◆</b> FOV Cone &amp; RF Beam</span>
            </div>
          </div>

          <aside className="mc-side-stack" aria-label="Live subsystem monitors">
            {/* Card 1: 1U Spacecraft & Coupled Bus */}
            <article className="mc-card">
              <header className="mc-card-head">
                <h2>01 · 1U Bus &amp; Power</h2>
                <span className="gt-pill">{format(mass, 0)} g · {c.eclipse?.[t] ? 'ECLIPSE' : 'SUNLIT'}</span>
              </header>
              <div className="mc-kv-4">
                <div><span>SOC</span><strong>{format(c.soc_pct[t], 1)}%</strong></div>
                <div><span>Solar</span><strong>{format(c.bus_W[t], 1)} W</strong></div>
                <div><span>Load</span><strong>{format(c.demand_W[t], 1)} W</strong></div>
                <div><span>Temp</span><strong>{format(c.structure_C?.[t], 1)} °C</strong></div>
              </div>
              <BusSparkline columns={c} windowEnd={milestones.windowEnd} time={t} onSeek={seekCinema} />
              <div className="mc-spark-legend">
                <span><i style={{ background: '#79ddd7' }} />Battery SOC</span>
                <span><i style={{ background: '#70b8e0' }} />IST Elevation</span>
                <span><i style={{ background: '#f5bf70' }} />Cursor</span>
              </div>
            </article>

            {/* Card 2: Optical Capture -> Progressive Ground Downlink */}
            <article className="mc-card mc-card-imaging">
              <header className="mc-card-head">
                <h2>02 · Capture → IST Downlink</h2>
                <span className={`gt-pill ${verifiedNow ? 'ok' : receivedNow > 0 ? 'live' : t >= milestones.captureStart ? 'warn' : ''}`}>
                  {verifiedNow ? 'SHA-256 VERIFIED' : receivedNow > 0 ? `${format(rxPct, 0)}% STREAMING` : t >= milestones.imageTime ? 'QUEUED' : 'ARMED'}
                </span>
              </header>
              <div className="mc-img-row">
                <OnboardCameraView
                  product={product}
                  time={t}
                  captureStart={milestones.captureStart}
                  imageTime={milestones.imageTime}
                  target={target}
                  groundLat={c.ground_lat_deg?.[t]}
                  groundLon={c.ground_lon_deg?.[t]}
                  swathKm={(gsdAt(altKm) * 1280) / 1000}
                  targetErrorDeg={c.target_error_deg[t]}
                />
                <div className={`mc-beam-arrow ${receivedNow > 0 && !completeNow ? 'streaming' : verifiedNow ? 'done' : ''}`} aria-hidden="true">
                  <span>437</span>
                  <i>→</i>
                </div>
                <GroundReceiverView
                  target={target}
                  swathKm={(gsdAt(altKm) * 1280) / 1000}
                  receivedBytes={receivedNow}
                  totalBytes={totalBytes}
                  complete={completeNow}
                  verified={verifiedNow}
                  hashShort={hashShort}
                />
              </div>
              <div className="mc-progress-bar" aria-hidden="true"><i style={{ width: `${rxPct}%` }} /></div>
              <div className="mc-img-meta">
                <span>Simulated EO scene at captured spot · GSD {format(gsdAt(altKm), 0)} m/px</span>
                <span>{format(receivedNow, 0)} / {totalBytes.toLocaleString('en-US')} B</span>
              </div>
            </article>

            {/* Card 3: IST-GS-01 Sky Radar & RF Link */}
            <article className="mc-card mc-card-rf">
              <header className="mc-card-head">
                <h2>03 · IST-GS-01 Sky &amp; RF Link</h2>
                <span className={`gt-pill ${elevDeg >= mask ? 'ok' : ''}`}>
                  {elevDeg >= mask ? 'IN VIEW' : 'BELOW MASK'}
                </span>
              </header>
              <div className="mc-rf-body">
                <CompactSkyRadar columns={c} time={t} windowEnd={milestones.windowEnd} mask={mask} />
                <div className="mc-rf-stats">
                  <div><span>Elevation</span><strong>{format(elevDeg, 1)}°</strong></div>
                  <div><span>RF Margin</span><strong>{Number.isFinite(rfMarginDb) ? `${format(rfMarginDb, 1)} dB` : '—'}</strong></div>
                  <div><span>Doppler</span><strong>{dopplerKhz > 0 ? '+' : ''}{format(dopplerKhz, 2)} kHz</strong></div>
                  <div><span>Slant Range</span><strong>{format(rangeKm, 0)} km</strong></div>
                </div>
              </div>
            </article>
          </aside>
        </section>

        {/* Row 3: Compact Timeline Scrubber & 6 Clickable Milestone Pins */}
        <footer className="mc-bottom-bar" aria-label="Mission timeline scrubber">
          <div className="mc-scrubber-track">
            <div className="mc-scrubber-fill" style={{ width: `${cinemaPct}%` }} />
            {cinemaSteps.map((st) => (
              <button
                key={st.key}
                type="button"
                className={`mc-pin ${t >= st.t ? 'reached' : ''}`}
                style={{ left: `${(st.t / Math.max(1, milestones.windowEnd)) * 100}%` }}
                onClick={() => seekCinema(st.t)}
                title={`Jump to ${st.label} (T+${st.t}s)`}
              >
                <i />
              </button>
            ))}
            <input
              id="mc-timeline-range"
              name="mc-timeline"
              type="range"
              aria-label="Mission playback timeline"
              min={milestones.windowStart}
              max={milestones.windowEnd}
              step={1}
              value={t}
              onChange={(e) => seekCinema(Number(e.target.value))}
            />
          </div>
          <div className="mc-step-pills">
            {cinemaSteps.map((st, idx) => (
              <button
                key={st.key}
                type="button"
                className={cinemaPhase.idx === idx ? 'active' : t >= st.t ? 'done' : ''}
                onClick={() => seekCinema(st.t)}
              >
                <small>{t >= st.t && cinemaPhase.idx > idx ? '✓' : `0${idx + 1}`}</small>
                <span>{st.label}</span>
                <em>T+{st.t}s</em>
              </button>
            ))}
          </div>
        </footer>
      </main>
    );
  }

  /* Optional 5-Stage Slide Presenter Mode */
  const cards = [
    {
      eyebrow: 'STAGE 01 · ORBITAL DESIGN',
      title: 'Propagate the orbit & separate imaging from RF passes',
      spoken: 'A single Sun-synchronous reference orbit drives the entire mission. Optical imaging over Pakistan and radio contact with IST Islamabad are computed as independent geometric windows.',
      equation: String.raw`\dot\Omega_{J_2}\approx\dot\Omega_{\odot},\qquad\varepsilon_{\mathrm{IST}}\geq10^\circ`,
      source: 'L01 orbital design · L04 access geometry',
      facts: [['Altitude', `${format(altKm, 1)} km`], ['Inclination', `${format(incDeg, 2)}°`], ['IST passes', String(passes.length)]],
      cta: ['Open orbital simulator', '#week-1/orbital-simulation'],
    },
    {
      eyebrow: 'STAGE 02 · SPACECRAFT DESIGN',
      title: 'One traceable 1U CubeSat configuration',
      spoken: 'The selected hardware stack supplies mass, inertia, solar normals, optical focal geometry, power loads, and RF parameters directly into the live mission solver.',
      equation: String.raw`m_{\mathrm{allocated}}=\sum_i n_i m_i,\qquad\mathrm{GSD}_{\mathrm{nadir}}\approx\frac{hp}{f}`,
      source: 'L02 spacecraft design · L04 optical payload',
      facts: [['Selected parts', String(parts.length)], ['Allocated mass', `${format(mass, 0)} g`], ['Nadir GSD', `${format(gsdAt(altKm), 1)} m/px`]],
      cta: ['Open 3D designer', '#week-2/components'],
    },
    {
      eyebrow: 'STAGE 03 · COUPLED BUS PHYSICS',
      title: 'Power, thermal & attitude coupled every second',
      spoken: 'Solar incidence, eclipse shadows, internal loads, reaction wheels, and thermal radiation evolve together at a 1-second cadence with closed energy accounting.',
      equation: String.raw`E_{k+1}=E_k+P_{\mathrm{battery},k}\frac{\Delta t_{\mathrm{s}}}{3600}`,
      source: 'L03 bus modelling · L04 integrated architecture',
      facts: [['Battery SOC', `${format(c.soc_pct[t], 1)}%`], ['Generation', `${format(c.bus_W[t], 2)} W`], ['Demand', `${format(c.demand_W[t], 2)} W`]],
      cta: ['Open bus simulator', '#week-3/bus'],
    },
    {
      eyebrow: 'STAGE 04 · PAYLOAD & GROUND LINK',
      title: 'Acquire over Pakistan & downlink to IST-GS-01',
      spoken: 'Capture requires sunlight, target visibility, ≤1° pointing error, power, and storage guards. The ground mount tracks the pass in 3D and receives unique image bytes.',
      equation: String.raw`\theta_{\mathrm{target}}\leq1^\circ,\qquad M_{\mathrm{RF}}\geq0\ \mathrm{dB}`,
      source: 'L04 payload, communications & OBSW',
      facts: [['Target error', `${format(c.target_error_deg[t], 2)}°`], ['Station el.', `${format(c.elevation_deg[t], 1)}°`], ['Received', `${format(c.received_B[t], 0)} B`]],
      cta: ['Open mission simulator', '#week-4/mission?demo=delivery'],
    },
    {
      eyebrow: 'STAGE 05 · VERIFICATION & HIL',
      title: 'Verify bytes, run 24 h + 7 faults, close the loop',
      spoken: 'The ground receiver checks exact size and SHA-256 digest. In the Operational Twin console, execute the 86,401-snapshot 24 h record, all 7 fault campaigns, and stream live FlatSat telemetry.',
      equation: String.raw`B_{\mathrm{rx}}=B_{\mathrm{src}},\qquad H_{\mathrm{rx}}=H_{\mathrm{src}}`,
      source: 'L04 D04-E · T05 integration & operational twin',
      facts: [['SHA-256', product?.hashes?.valid ? 'MATCH' : 'PENDING'], ['Image bytes', `${format(c.received_B[t], 0)} B`], ['Snapshots', format(run.duration + 1, 0)]],
      cta: ['Open Operational Twin & HIL', '#week-5/operational-twin'],
    },
  ];
  const currentCard = cards[stage];
  const slideSeek = (sec) => {
    const nearest = slideTimes.reduce((best, val, i) => (Math.abs(val - sec) < Math.abs(slideTimes[best] - sec) ? i : best), 0);
    goStage(nearest, true);
  };
  const slidePct = (stage / 4) * 100;

  return (
    <main ref={containerRef} className="guided-tour is-slides" aria-labelledby="guided-title">
      <header className="mc-topbar">
        <div className="mc-topbar-left">
          <span className="gt-pill ok">5-STAGE PRESENTER</span>
          <h1 id="guided-title">From orbit selection to verified delivery</h1>
        </div>
        <div className="mc-topbar-right">
          <button type="button" className="gt-btn-primary" onClick={() => setMode('cinema')}>← Live 3D Cinema</button>
          <a className="mc-exit-btn" href="#home">Exit</a>
        </div>
      </header>

      <nav className="guided-stage-nav" aria-label="Tour stages">
        <div className="gt-track" aria-hidden="true"><div className="gt-track-fill" style={{ width: `${slidePct}%` }} /></div>
        {labels.map((label, i) => {
          const isCurrent = i === stage;
          const isDone = i < stage;
          return (
            <button key={label} type="button" className={isDone ? 'done' : isCurrent ? 'active' : ''} aria-current={isCurrent ? 'step' : undefined} onClick={() => goStage(i, true)}>
              <small>{isDone ? '✓' : `0${i + 1}`}</small>
              <span>{label}</span>
              {isCurrent && slidePlaying && stage < 4 && (
                <i key={cycleKey} className="gt-stage-timer" style={{ animationDuration: `${STAGE_MS}ms` }} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="guided-layout">
        <section className="guided-story" key={`story-${stage}`}>
          <span className="guided-eyebrow">{currentCard.eyebrow}</span>
          <h2>{currentCard.title}</h2>
          <p>{currentCard.spoken}</p>
          <div className="guided-equation" dangerouslySetInnerHTML={math(currentCard.equation)} />
          <small className="guided-source">{currentCard.source}</small>
          <dl>
            {currentCard.facts.map(([name, value]) => (
              <div key={name}><dt>{name}</dt><dd>{value}</dd></div>
            ))}
          </dl>
          <div className="guided-controls">
            <button type="button" disabled={stage === 0} onClick={() => goStage(stage - 1, true)}>← Previous</button>
            <button type="button" className="gt-btn-primary" onClick={() => (stage === 4 ? goStage(0, false) : goStage(stage + 1, true))}>
              {stage === 4 ? 'Replay slides ↻' : 'Next stage →'}
            </button>
            <a className="gt-stage-deep-link" href={currentCard.cta[1]}>{currentCard.cta[0]} ↗</a>
          </div>
        </section>

        <section className="guided-visual" key={`vis-${stage}`} aria-label={`${labels[stage]} visualization`}>
          {stage === 0 && (
            <>
              <div className="guided-vis-head"><h3>Orbit ground track &amp; IST access window</h3><span className="gt-pill">{passes.length} pass</span></div>
              <GroundStationMap columns={c} time={t} period={run.period} epoch={run.epoch} station={run.orbit} fov={run.orbit.fov} tilt={run.orbit.tilt} target={target} />
              <Trace result={run} definition={trackingGraphs[0]} time={t} start={0} end={milestones.windowEnd} onSeek={slideSeek} />
            </>
          )}
          {stage === 1 && (
            <>
              <div className="guided-vis-head"><h3>Selected 1U spacecraft assembly</h3><span className="gt-pill">{parts.length} parts · {format(mass, 0)} g</span></div>
              <AttitudeView parts={parts} q={[0, 1, 2, 3].map((i) => c['q' + i][t])} />
              <div className="guided-part-list">
                {parts.filter((p) => ['camera', 'avionics', 'battery', 'antenna', 'adcs'].includes(p.kind)).map((p) => <span key={p.key}>{p.name}</span>)}
              </div>
            </>
          )}
          {stage === 2 && (
            <>
              <div className="guided-vis-head"><h3>Coupled bus telemetry</h3><span className="gt-pill">1 s step</span></div>
              <div className="guided-chart-grid">
                {plotGroups.Overview.map((definition) => (
                  <Trace key={definition[0]} result={run} definition={definition} time={t} start={Math.max(0, t - 120)} end={Math.min(run.duration, t + 120)} onSeek={slideSeek} />
                ))}
              </div>
            </>
          )}
          {stage === 3 && (
            <>
              <StationMonitors result={run} orbit={run.orbit} time={t} target={target} parts={parts} pass={pass} start={0} end={milestones.windowEnd} />
              <StationLiveGraphs result={run} time={t} start={0} end={milestones.windowEnd} onSeek={slideSeek} />
            </>
          )}
          {stage === 4 && (
            <>
              <div className="guided-verdict">
                <div>
                  <strong>{product?.hashes?.valid ? 'Verified simulated delivery' : 'Delivery pending'}</strong>
                  <span>Exact received byte count and SHA-256 digest match the onboard source image.</span>
                </div>
                <span className={`gt-pill ${product?.hashes?.valid ? 'ok' : ''}`}>{product?.hashes?.valid ? 'PASS · SHA-256' : 'PENDING'}</span>
              </div>
              {product?.hashes?.valid && <VerifiedPreview product={product} dimensions={run.mission.dimensions} />}
              <div className="guided-chart-grid">
                {[deliveryGraphs[0], deliveryGraphs[1], trackingGraphs[2]].map((definition) => (
                  <Trace key={definition[0]} result={run} definition={definition} time={t} start={0} end={milestones.windowEnd} onSeek={slideSeek} />
                ))}
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
