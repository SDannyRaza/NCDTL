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
import './bus-lab.css';
import './mission-pitch.css';
import './guided-tour.css';

const STAGE_MS = 12000;
const labels = ['Orbit & access', '1U spacecraft', 'Coupled bus', 'Capture & RF link', 'Verification'];
const format = (x, d = 1) =>
  Number.isFinite(x) ? Number(x).toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d }) : '—';
const math = (latex) => ({ __html: renderCachedKatex(latex, { displayMode: false, throwOnError: false, output: 'html' }) });
const asset = (p) => `${import.meta.env.BASE_URL}${p}`;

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
      <canvas
        ref={canvas}
        width={dimensions.width}
        height={dimensions.height}
        role="img"
        aria-label="Verified synthetic imaging preview received at IST"
      />
      <figcaption>Reconstructed synthetic grayscale preview received at IST-GS-01 (no live RF).</figcaption>
    </figure>
  );
}

export default function GuidedTour({ configuration, orbit }) {
  const [run, setRun] = useState(null);
  const [error, setError] = useState('');
  const [stage, setStage] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [cycleKey, setCycleKey] = useState(0);

  const parts = useMemo(() => premiumInstances(configuration), [configuration]);
  const mass = useMemo(() => premiumMetrics(parts).totalMass, [parts]);
  const hasCustomOrbit = Boolean(orbit && (Number.isFinite(Number(orbit.alt)) || Number.isFinite(Number(orbit.inc))));
  const tourOrbit = useMemo(() => (
    hasCustomOrbit
      ? { ...pitchOrbit, ...orbit, jumpTo: archiveOffset }
      : { ...pitchOrbit, jumpTo: archiveOffset }
  ), [hasCustomOrbit, orbit]);

  useEffect(() => {
    setRun(null);
    setError('');
    const worker = new Worker(new URL('./bus.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => (data.error ? setError(data.error) : setRun(data.result));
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

  const goStage = (idx, pause = true) => {
    const clamped = Math.max(0, Math.min(4, idx));
    setStage(clamped);
    setCycleKey((k) => k + 1);
    if (pause) setPlaying(false);
  };

  useEffect(() => {
    if (!run || !playing || stage === 4) return;
    const timer = setTimeout(() => {
      setStage((s) => Math.min(4, s + 1));
      setCycleKey((k) => k + 1);
    }, STAGE_MS);
    return () => clearTimeout(timer);
  }, [run, playing, stage, cycleKey]);

  // Presenter keyboard controls: ← / → step, Space play/pause, R replay
  useEffect(() => {
    const onKey = (e) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goStage(stage === 4 ? 0 : stage + 1, true);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goStage(Math.max(0, stage - 1), true);
      } else if (e.key === ' ') {
        e.preventDefault();
        setPlaying((p) => {
          if (!p && stage === 4) {
            setStage(0);
            setCycleKey((k) => k + 1);
          }
          return !p;
        });
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setStage(0);
        setCycleKey((k) => k + 1);
        setPlaying(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stage]);

  const product = run?.mission.products[0];
  const passes = useMemo(() => (run ? stationPasses(run.columns, 10) : []), [run]);

  if (error) {
    return (
      <main className="guided-tour">
        <div className="guided-error" role="alert">
          <strong>Tour simulation could not start</strong>
          <p>{error}</p>
          <a href="#week-4/mission">Open mission workspace →</a>
        </div>
      </main>
    );
  }

  if (!run) {
    return (
      <main className="guided-tour">
        <div className="guided-loading" role="status">
          <div className="guided-orbit-loader" aria-hidden="true">
            <span className="gt-ring r1" />
            <span className="gt-ring r2" />
            <span className="gt-sat-dot" />
          </div>
          <strong>Initializing Digital Twin Walkthrough</strong>
          <span>Propagating orbit, coupling 1U bus physics, and preparing IST ground pass…</span>
        </div>
      </main>
    );
  }

  const c = run.columns;
  const pass = passes[0];
  const altKm = Number.isFinite(run.orbit.alt) ? run.orbit.alt : run.orbit.h;
  const incDeg = Number.isFinite(run.orbit.inc) ? run.orbit.inc : run.orbit.i;
  const capture = Math.max(0, product?.started ?? 299);
  const downlink = run.events.find((e) => e.id === 'IMAGE-DOWNLINK' && e.status === 'STARTED')?.t ?? capture + 4;
  const times = [0, Math.max(0, capture - 60), capture, downlink, product?.completion ?? Math.min(run.duration, downlink + 10)];
  const t = Math.min(run.duration, times[stage]);
  const utc = new Date(run.epoch + t * 1000).toISOString().slice(0, 19).replace('T', ' ') + ' UTC';
  const target = run.mission.plan[0];
  const hashShort = product?.hashes?.received ? `${product.hashes.received.slice(0, 12)}…` : 'Pending';

  const cards = [
    {
      eyebrow: 'STAGE 01 · ORBITAL DESIGN',
      title: 'Propagate the orbit & separate imaging from RF passes',
      spoken:
        'A single Sun-synchronous reference orbit drives the entire mission. Optical imaging over Pakistan and radio contact with IST Islamabad are computed as independent geometric windows.',
      equation: String.raw`\dot\Omega_{J_2}\approx\dot\Omega_{\odot},\qquad\varepsilon_{\mathrm{IST}}\geq10^\circ`,
      source: 'L01 orbital design · L04 access geometry',
      facts: [
        ['Altitude', `${format(altKm, 1)} km`],
        ['Inclination', `${format(incDeg, 2)}°`],
        ['IST passes', String(passes.length)],
      ],
      cta: ['Open orbital simulator', '#week-1/orbital-simulation'],
    },
    {
      eyebrow: 'STAGE 02 · SPACECRAFT DESIGN',
      title: 'One traceable 1U CubeSat configuration',
      spoken:
        'The selected hardware stack supplies mass, inertia, solar normals, optical focal geometry, power loads, and RF parameters directly into the live mission solver.',
      equation: String.raw`m_{\mathrm{allocated}}=\sum_i n_i m_i,\qquad\mathrm{GSD}_{\mathrm{nadir}}\approx\frac{hp}{f}`,
      source: 'L02 spacecraft design · L04 optical payload',
      facts: [
        ['Selected parts', String(parts.length)],
        ['Allocated mass', `${format(mass, 0)} g`],
        ['Nadir GSD', `${format(gsdAt(altKm), 1)} m/px`],
      ],
      cta: ['Open 3D designer', '#week-2/components'],
    },
    {
      eyebrow: 'STAGE 03 · COUPLED BUS PHYSICS',
      title: 'Power, thermal & attitude coupled every second',
      spoken:
        'Solar incidence, eclipse shadows, internal loads, reaction wheels, and thermal radiation evolve together at a 1-second cadence with closed energy accounting.',
      equation: String.raw`E_{k+1}=E_k+P_{\mathrm{battery},k}\frac{\Delta t_{\mathrm{s}}}{3600}`,
      source: 'L03 bus modelling · L04 integrated architecture',
      facts: [
        ['Battery SOC', `${format(c.soc_pct[t], 1)}%`],
        ['Generation', `${format(c.bus_W[t], 2)} W`],
        ['Demand', `${format(c.demand_W[t], 2)} W`],
      ],
      cta: ['Open bus simulator', '#week-3/bus'],
    },
    {
      eyebrow: 'STAGE 04 · PAYLOAD & GROUND LINK',
      title: 'Acquire over Pakistan & downlink to IST-GS-01',
      spoken:
        'Capture requires sunlight, target visibility, ≤1° pointing error, power, and storage guards. The ground mount tracks the pass in 3D and receives unique image bytes.',
      equation: String.raw`\theta_{\mathrm{target}}\leq1^\circ,\qquad M_{\mathrm{RF}}\geq0\ \mathrm{dB}`,
      source: 'L04 payload, communications & OBSW',
      facts: [
        ['Target error', `${format(c.target_error_deg[t], 2)}°`],
        ['Station el.', `${format(c.elevation_deg[t], 1)}°`],
        ['Received', `${format(c.received_B[t], 0)} B`],
      ],
      cta: ['Open mission simulator', '#week-4/mission?demo=delivery'],
    },
    {
      eyebrow: 'STAGE 05 · VERIFICATION & HIL',
      title: 'Verify bytes, run 24 h + 7 faults, close the loop',
      spoken:
        'The ground receiver checks exact size and SHA-256 digest. In the Operational Twin console, execute the 86,401-snapshot 24 h record, all 7 fault campaigns, and stream live FlatSat telemetry.',
      equation: String.raw`B_{\mathrm{rx}}=B_{\mathrm{src}},\qquad H_{\mathrm{rx}}=H_{\mathrm{src}}`,
      source: 'L04 D04-E · T05 integration & operational twin',
      facts: [
        ['SHA-256', product?.hashes?.valid ? 'MATCH' : 'PENDING'],
        ['Image bytes', `${format(c.received_B[t], 0)} B`],
        ['Snapshots', format(run.duration + 1, 0)],
      ],
      cta: ['Open Operational Twin & HIL', '#week-5/operational-twin'],
    },
  ];

  const current = cards[stage];
  const seek = (second) => {
    const nearest = times.reduce((best, value, i) => (Math.abs(value - second) < Math.abs(times[best] - second) ? i : best), 0);
    goStage(nearest, true);
  };
  const pct = (stage / 4) * 100;

  return (
    <main className="guided-tour" aria-labelledby="guided-title">
      <header className="guided-hero">
        <div className="guided-hero-bg" aria-hidden="true">
          <img
            src={asset('images/cards/digital-twin-1280.webp')}
            alt=""
            className="guided-hero-art"
            draggable="false"
          />
          <span className="guided-hero-sweep" />
        </div>
        <div className="guided-hero-top">
          <div className="guided-hero-copy">
            <span className="guided-kicker">
              <i className="gt-live-dot" aria-hidden="true" />
              MISSION-TO-EVIDENCE WALKTHROUGH · {playing && stage < 4 ? 'AUTO-PLAYING' : stage === 4 ? 'COMPLETE' : 'PAUSED'}
            </span>
            <h1 id="guided-title">From orbit selection to verified delivery</h1>
            <p>
              Synchronized 1-second simulation · <strong>{utc}</strong> · {hasCustomOrbit ? 'Custom Section 1 orbit' : 'Reference Pakistan imaging & IST-GS-01 downlink'}
            </p>
          </div>
          <div className="guided-actions">
            <button
              type="button"
              className="gt-btn-primary"
              onClick={() => {
                if (!playing && stage === 4) {
                  setStage(0);
                  setCycleKey((k) => k + 1);
                  setPlaying(true);
                } else {
                  setPlaying((x) => !x);
                }
              }}
            >
              {playing && stage < 4 ? 'Pause' : stage === 4 ? 'Replay tour ↻' : 'Resume ▶'}
            </button>
            <a href="#week-5/operational-twin">Operational Twin &amp; HIL ↗</a>
            <a href="#home">Exit tour</a>
          </div>
        </div>

        <div className="guided-telemetry-ribbon" aria-label="Live telemetry summary at current tour second">
          <div><span>MET</span><strong>T+{t}s</strong></div>
          <div><span>ORBIT</span><strong>{format(altKm, 1)} km · {format(incDeg, 1)}°</strong></div>
          <div><span>BATTERY</span><strong>{format(c.soc_pct[t], 1)}%</strong></div>
          <div><span>ELEVATION</span><strong>{format(c.elevation_deg[t], 1)}°</strong></div>
          <div><span>RECEIVED</span><strong>{format(c.received_B[t], 0)} B</strong></div>
          <div><span>INTEGRITY</span><strong className={product?.hashes?.valid && stage === 4 ? 'gt-accent-ok' : ''}>{stage === 4 && product?.hashes?.valid ? `SHA-256 ${hashShort}` : 'Simulated preview'}</strong></div>
        </div>
      </header>

      <nav className="guided-stage-nav" aria-label="Tour stages">
        <div className="gt-track" aria-hidden="true">
          <div className="gt-track-fill" style={{ width: `${pct}%` }} />
        </div>
        {labels.map((label, i) => {
          const isCurrent = i === stage;
          const isDone = i < stage;
          return (
            <button
              key={label}
              type="button"
              className={isDone ? 'done' : isCurrent ? 'active' : ''}
              aria-current={isCurrent ? 'step' : undefined}
              onClick={() => goStage(i, true)}
            >
              <small>{isDone ? '✓' : `0${i + 1}`}</small>
              <span>{label}</span>
              {isCurrent && playing && stage < 4 && (
                <i key={cycleKey} className="gt-stage-timer" style={{ animationDuration: `${STAGE_MS}ms` }} aria-hidden="true" />
              )}
            </button>
          );
        })}
      </nav>

      <div className="guided-layout">
        <section className="guided-story" key={`story-${stage}`}>
          <span className="guided-eyebrow">{current.eyebrow}</span>
          <h2>{current.title}</h2>
          <p>{current.spoken}</p>
          <div className="guided-equation" dangerouslySetInnerHTML={math(current.equation)} />
          <small className="guided-source">{current.source}</small>
          <dl>
            {current.facts.map(([name, value]) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <div className="guided-controls">
            <button type="button" disabled={stage === 0} onClick={() => goStage(stage - 1, true)}>← Previous</button>
            <button
              type="button"
              className="gt-btn-primary"
              onClick={() => (stage === 4 ? goStage(0, false) : goStage(stage + 1, true))}
            >
              {stage === 4 ? 'Replay tour ↻' : 'Next stage →'}
            </button>
            <a className="gt-stage-deep-link" href={current.cta[1]}>{current.cta[0]} ↗</a>
          </div>
        </section>

        <section className="guided-visual" key={`vis-${stage}`} aria-label={`${labels[stage]} visualization`}>
          {stage === 0 && (
            <>
              <div className="guided-vis-head">
                <h3>Orbit ground track &amp; IST access window</h3>
                <span className="gt-pill">{passes.length} pass{passes.length === 1 ? '' : 'es'} in preview</span>
              </div>
              <GroundStationMap
                columns={c}
                time={t}
                period={run.period}
                epoch={run.epoch}
                station={run.orbit}
                fov={run.orbit.fov}
                tilt={run.orbit.tilt}
                target={target}
              />
              <Trace result={run} definition={trackingGraphs[0]} time={t} start={0} end={Math.min(run.duration, 650)} onSeek={seek} />
            </>
          )}
          {stage === 1 && (
            <>
              <div className="guided-vis-head">
                <h3>Selected 1U spacecraft assembly</h3>
                <span className="gt-pill">{parts.length} parts · {format(mass, 0)} g</span>
              </div>
              <AttitudeView parts={parts} q={[0, 1, 2, 3].map((i) => c['q' + i][t])} />
              <div className="guided-part-list">
                {parts
                  .filter((p) => ['camera', 'avionics', 'battery', 'antenna', 'adcs'].includes(p.kind))
                  .map((p) => (
                    <span key={p.key}>{p.name}</span>
                  ))}
              </div>
              <p className="guided-caption">Every component choice feeds the mass, inertia, power, optical, and RF solvers downstream.</p>
            </>
          )}
          {stage === 2 && (
            <>
              <div className="guided-vis-head">
                <h3>Coupled bus telemetry</h3>
                <span className="gt-pill">1 s step · energy-closed</span>
              </div>
              <div className="guided-chart-grid">
                {plotGroups.Overview.map((definition) => (
                  <Trace
                    key={definition[0]}
                    result={run}
                    definition={definition}
                    time={t}
                    start={Math.max(0, t - 120)}
                    end={Math.min(run.duration, t + 120)}
                    onSeek={seek}
                  />
                ))}
              </div>
            </>
          )}
          {stage === 3 && (
            <>
              <StationMonitors
                result={run}
                orbit={run.orbit}
                time={t}
                target={target}
                parts={parts}
                pass={pass}
                start={0}
                end={Math.min(run.duration, 650)}
              />
              <StationLiveGraphs result={run} time={t} start={0} end={Math.min(run.duration, 650)} onSeek={seek} />
            </>
          )}
          {stage === 4 && (
            <>
              <div className="guided-verdict">
                <div>
                  <strong>{product?.hashes?.valid ? 'Verified simulated delivery' : 'Delivery pending'}</strong>
                  <span>
                    {product?.hashes?.valid
                      ? 'Exact received byte count and SHA-256 digest match the onboard source image.'
                      : 'Inspect the mission event log for the limiting guard.'}
                  </span>
                </div>
                <span className={`gt-pill ${product?.hashes?.valid ? 'ok' : ''}`}>
                  {product?.hashes?.valid ? 'PASS · SHA-256' : 'PENDING'}
                </span>
              </div>
              {product?.hashes?.valid && <VerifiedPreview product={product} dimensions={run.mission.dimensions} />}
              <div className="guided-chart-grid">
                {[deliveryGraphs[0], deliveryGraphs[1], trackingGraphs[2]].map((definition) => (
                  <Trace key={definition[0]} result={run} definition={definition} time={t} start={0} end={Math.min(run.duration, 650)} onSeek={seek} />
                ))}
              </div>
              <div className="guided-open-items">
                <strong>Verification &amp; flight-readiness boundary</strong>
                <p>
                  Software verification (24 h / 86,401 snapshots, SC-F01–SC-F07 fault campaigns, and live HIL telemetry bridges) is available in{' '}
                  <a href="#week-5/operational-twin">Operational Twin &amp; HIL</a>. Physical FlatSat/TVAC/RF chamber correlation, 61-ID traceability, and instructor review remain required for release.
                </p>
              </div>
            </>
          )}
        </section>
      </div>

      <footer className="guided-footer">
        <div className="gt-keys" aria-label="Keyboard shortcuts">
          <span><kbd>←</kbd><kbd>→</kbd> Stage</span>
          <span><kbd>Space</kbd> Play / Pause</span>
          <span><kbd>R</kbd> Replay</span>
        </div>
        <span>Reference orbit &amp; virtual radio fixture · synthetic 4,800 B preview</span>
        <a href="#week-5/integration">Integration console →</a>
      </footer>
    </main>
  );
}
