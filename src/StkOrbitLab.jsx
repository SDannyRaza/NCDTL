import React, { useMemo, useState } from 'react';
import { ORB } from './orbit.js';
import { STK_CONST, SAMPLE_TLES, parseTLE, propagateHPOP, eclipseFactor, estimateDeorbitLifetime } from './stk-physics.js';
import { exportCCSDS_OEM, exportKML, exportCZML } from './stk-export.js';
import { TermHint } from './TermHint.jsx';
import './stk-panels.css';

const downloadText = (filename, text, mime = 'text/plain') => {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');

function MiniLineChart({ title, series, yLabel, xLabel = 'Elapsed time (hours)', height = 175, clampMin = -Infinity, clampMax = Infinity }) {
  const W = 560, L = 58, R = 538, T = 18, B = height - 34;
  const allPts = series.flatMap(s => s.pts);
  if (!allPts.length) return null;
  let xMin = Infinity, xMax = -Infinity, yMin = Infinity, yMax = -Infinity;
  for (const [x, y] of allPts) {
    if (x < xMin) xMin = x; if (x > xMax) xMax = x;
    if (y < yMin) yMin = y; if (y > yMax) yMax = y;
  }
  const pad = Math.max((yMax - yMin) * 0.12, 1e-4);
  yMin = Math.max(clampMin, yMin - pad);
  yMax = Math.min(clampMax, yMax + pad);
  const sx = x => L + (R - L) * (x - xMin) / Math.max(1e-9, xMax - xMin);
  const sy = y => B - (B - T) * (y - yMin) / Math.max(1e-9, yMax - yMin);

  return (
    <div className="stk-card">
      <h4>{title}</h4>
      <svg viewBox={`0 0 ${W} ${height}`} role="img" aria-label={title}>
        {[0, 0.5, 1].map(f => {
          const yVal = yMin + (yMax - yMin) * f;
          const yPos = sy(yVal);
          return (
            <g key={f}>
              <line x1={L} x2={R} y1={yPos} y2={yPos} stroke="#243a4d" strokeDasharray="3 4" />
              <text x={L - 6} y={yPos + 3} textAnchor="end" fill="#9fb5c8" fontSize="10">{fmt(yVal, Math.abs(yMax - yMin) < 2 ? 3 : 1)}</text>
            </g>
          );
        })}
        {series.map(s => (
          <path
            key={s.label}
            d={s.pts.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join('')}
            fill="none"
            stroke={s.color}
            strokeWidth="1.9"
            strokeDasharray={s.dash}
          />
        ))}
        <text x={L} y={height - 14} fill="#9fb5c8" fontSize="10">{fmt(xMin, 0)} h</text>
        <text x={R} y={height - 14} textAnchor="end" fill="#9fb5c8" fontSize="10">{fmt(xMax, 0)} h</text>
        <text x={(L + R) / 2} y={height - 3} textAnchor="middle" fill="#89a3b8" fontSize="10">{xLabel} · {yLabel}</text>
      </svg>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6, fontSize: 11, color: '#a8bacd' }}>
        {series.map(s => (
          <span key={s.label} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
            <i style={{ display: 'inline-block', width: 12, height: 2, background: s.color }} />
            {s.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export default function StkOrbitLab({ currentEpoch, onLoadTle }) {
  const [tleText, setTleText] = useState(`${SAMPLE_TLES[0].line1}\n${SAMPLE_TLES[0].line2}`);
  const [days, setDays] = useState(3);
  const [cd, setCd] = useState(2.2);
  const [areaM2, setAreaM2] = useState(0.01135);
  const [massKg, setMassKg] = useState(1.171);
  const [solarFlux, setSolarFlux] = useState(1.0);
  const [atmoModel, setAtmoModel] = useState('harris-priester');
  const [integrator, setIntegrator] = useState('rk45');
  const [includeTesseral, setIncludeTesseral] = useState(true);
  const [includeThirdBody, setIncludeThirdBody] = useState(true);
  const [sailAreaM2, setSailAreaM2] = useState(0.5);
  const [enabled, setEnabled] = useState(false);

  const parsed = useMemo(() => {
    const lines = tleText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const l1 = lines.find(l => l.startsWith('1 '));
    const l2 = lines.find(l => l.startsWith('2 '));
    if (!l1 || !l2) return { error: 'Enter both Line 1 ("1 ...") and Line 2 ("2 ...") of a standard TLE.' };
    try {
      return { data: parseTLE(l1, l2) };
    } catch (e) {
      return { error: e.message };
    }
  }, [tleText]);

  const comparison = useMemo(() => {
    if (!enabled || !currentEpoch?.orbit) return null;
    const o = currentEpoch.orbit;
    const initState = ORB.prop(o, 0);
    const durationS = days * 86400;
    const sampleEveryS = Math.max(300, Math.round(durationS / 120));
    const hpop = propagateHPOP(initState.r, initState.v, {
      epochMs: o.c.epoch,
      durationS,
      dt: days <= 3 ? 20 : 30,
      sampleEveryS,
      massKg,
      dragAreaM2: areaM2,
      cd,
      srpAreaM2: areaM2,
      solarFluxFactor: solarFlux,
      atmoModel,
      integrator,
      includeTesseral,
      includeThirdBody,
    });
    const altSgp4 = [];
    const altHpop = [];
    const divergence = [];
    const penumbra = [];
    let penumbraCount = 0;
    let maxDiv = 0;
    for (const pt of hpop) {
      const s = ORB.prop(o, pt.t);
      const rMagS = Math.hypot(s.r[0], s.r[1], s.r[2]);
      const hHrs = pt.t / 3600;
      altSgp4.push([hHrs, rMagS - 6378.137]);
      altHpop.push([hHrs, pt.altKm]);
      const dKm = Math.hypot(pt.r[0] - s.r[0], pt.r[1] - s.r[1], pt.r[2] - s.r[2]);
      if (dKm > maxDiv) maxDiv = dKm;
      divergence.push([hHrs, dKm]);
      const ec = eclipseFactor(pt.r, ORB.sun(o.c.epoch + pt.t * 1000));
      if (ec.state === 'Penumbra') penumbraCount++;
      penumbra.push([hHrs, ec.nu * 100]);
    }
    const mu = STK_CONST.MU_KM3_S2;
    const ballistic = (cd * areaM2) / Math.max(0.05, massKg); // m^2/kg
    // Integrate secular drag decay da/dt = -rho * (Cd*A/m) * sqrt(mu * a) without J2 osculating aliasing
    let decayM = 0;
    for (let i = 1; i < hpop.length; i++) {
      const p0 = hpop[i - 1], p1 = hpop[i];
      const dtS = p1.t - p0.t;
      const aM = Math.hypot(p1.r[0], p1.r[1], p1.r[2]) * 1000;
      decayM -= p1.rhoKgM3 * ballistic * Math.sqrt(mu * 1e9 * aM) * dtS;
    }
    const decayPerDayM = decayM / Math.max(1, days);
    const lifetimeNominal = estimateDeorbitLifetime({ altKm: o.c.alt, massKg, dragAreaM2: areaM2, extraSailAreaM2: 0, cd, solarFluxFactor: solarFlux });
    const lifetimeSail = estimateDeorbitLifetime({ altKm: o.c.alt, massKg, dragAreaM2: areaM2, extraSailAreaM2: sailAreaM2, cd, solarFluxFactor: solarFlux });
    return {
      hpop,
      epochMs: o.c.epoch,
      meta: hpop.meta,
      altSgp4, altHpop, divergence, penumbra,
      maxDivKm: maxDiv,
      decayM,
      decayPerDayM,
      penumbraCount,
      endRho: hpop.at(-1)?.rhoKgM3 ?? 0,
      samples: hpop.length,
      lifetimeNominal,
      lifetimeSail,
    };
  }, [enabled, currentEpoch?.orbit, days, cd, areaM2, massKg, solarFlux, atmoModel, integrator, includeTesseral, includeThirdBody, sailAreaM2]);

  return (
    <details className="stk-fold" open={enabled} onToggle={e => setEnabled(e.currentTarget.open)}>
      <summary>
        <span className="stk-fold-title">
          <span className="stk-badge warn">ADVANCED</span>
          <span className="stk-badge">STK ASTROGATOR</span>
          <span><TermHint id="HPOP" /> Drag &amp; <TermHint id="SRP" /> Propagator · Real <TermHint id="TLE" /> Parser · Umbra / Penumbra</span>
        </span>
        <span className="stk-badge ok"><TermHint id="J2–J4" /> + <TermHint id="C22/S22" /> + Sun/Moon + <TermHint id="Harris–Priester" /> + <TermHint id="RK45" /></span>
      </summary>
      <div className="stk-fold-body">
        <p style={{ margin: '0 0 12px', fontSize: 13, color: '#a9bacb', lineHeight: 1.6 }}>
          Import any standard NORAD 2-Line Element set and compare the dashboard&apos;s zero-drag <TermHint id="SGP4" /> baseline against a <TermHint id="RK45" /> / <TermHint id="RK4" /> Cowell propagator with <TermHint id="J2–J4" /> + <TermHint id="C22/S22" /> gravity, Sun/Moon 3rd-body tides, <TermHint id="Harris–Priester" /> diurnal drag, conical <TermHint id="SRP" />, <TermHint id="FCC 5-Yr" /> deorbit lifetime, and <TermHint id="CCSDS OEM" /> / <TermHint id="CZML" /> / <TermHint id="KML" /> export.
        </p>

        <div className="stk-card" style={{ marginBottom: 14 }}>
          <h4>Real TLE Import &amp; Presets</h4>
          <div className="stk-controls" style={{ marginTop: 4, marginBottom: 8 }}>
            {SAMPLE_TLES.map(t => (
              <button key={t.id} type="button" onClick={() => setTleText(`${t.line1}\n${t.line2}`)}>
                {t.label}
              </button>
            ))}
          </div>
          <div className="stk-tle-box">
            <label htmlFor="stk-tle-input" style={{ fontSize: 11, color: '#9fb4c7' }}>Paste 2-line element set (69 chars per line)</label>
            <textarea
              id="stk-tle-input"
              value={tleText}
              onChange={e => setTleText(e.target.value)}
              spellCheck={false}
            />
          </div>
          {parsed.error ? (
            <p role="alert" style={{ color: '#ffa3a3', fontSize: 12, margin: '6px 0 0' }}>{parsed.error}</p>
          ) : (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 10, marginTop: 8 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12, color: '#c7dced', fontVariantNumeric: 'tabular-nums' }}>
                <span>NORAD <b>{parsed.data.noradId}</b></span>
                <span>Epoch <b>{parsed.data.epochIso}Z</b></span>
                <span>Alt <b>{fmt(parsed.data.altKm, 2)} km</b></span>
                <span>i <b>{fmt(parsed.data.inc, 4)}°</b></span>
                <span>e <b>{parsed.data.e.toFixed(6)}</b></span>
                <span>B* <b>{parsed.data.bstar.toExponential(2)}</b></span>
                <span className={`stk-badge ${parsed.data.checksum1Valid && parsed.data.checksum2Valid ? 'ok' : 'warn'}`}>
                  {parsed.data.checksum1Valid && parsed.data.checksum2Valid ? 'Checksum OK' : 'Checksum mismatch'}
                </span>
              </div>
              <button
                type="button"
                className="primary"
                onClick={() => onLoadTle?.(parsed.data)}
              >
                Load TLE into simulator →
              </button>
            </div>
          )}
        </div>

        <div className="stk-controls">
          <label>Horizon
            <select value={days} onChange={e => setDays(Number(e.target.value))}>
              <option value={1}>24 hours</option>
              <option value={3}>3 days</option>
              <option value={7}>7 days</option>
              <option value={14}>14 days</option>
            </select>
          </label>
          <label>Mass (kg)
            <input type="number" min="0.1" max="50" step="0.001" value={massKg} onChange={e => setMassKg(Math.max(0.1, Number(e.target.value) || 1.171))} />
          </label>
          <label>Drag area (m²)
            <input type="number" min="0.001" max="2" step="0.00001" value={areaM2} onChange={e => setAreaM2(Math.max(0.001, Number(e.target.value) || 0.01135))} />
          </label>
          <label>Drag coeff. C<sub>d</sub>
            <input type="number" min="0.5" max="4" step="0.1" value={cd} onChange={e => setCd(Math.max(0.5, Number(e.target.value) || 2.2))} />
          </label>
          <label>Solar flux scale (F10.7 proxy)
            <select value={solarFlux} onChange={e => setSolarFlux(Number(e.target.value))}>
              <option value={0.5}>Solar min (0.5×)</option>
              <option value={1.0}>Nominal mean (1.0× · F10.7≈150)</option>
              <option value={2.2}>Solar active (2.2×)</option>
              <option value={4.0}>Geomagnetic storm (4.0×)</option>
            </select>
          </label>
          <label>Atmosphere
            <select value={atmoModel} onChange={e => setAtmoModel(e.target.value)}>
              <option value="harris-priester">Harris–Priester (diurnal bulge)</option>
              <option value="exponential">Vallado Exponential (static)</option>
            </select>
          </label>
          <label>Integrator
            <select value={integrator} onChange={e => setIntegrator(e.target.value)}>
              <option value="rk45">RK45 Dormand–Prince (adaptive)</option>
              <option value="rk4">RK4 Classical (fixed step)</option>
            </select>
          </label>
          <label style={{ display: 'inline-flex', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 }}>
            <input type="checkbox" checked={includeTesseral} onChange={e => setIncludeTesseral(e.target.checked)} />
            <span>C22/S22 tesseral</span>
          </label>
          <label style={{ display: 'inline-flex', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 }}>
            <input type="checkbox" checked={includeThirdBody} onChange={e => setIncludeThirdBody(e.target.checked)} />
            <span>Sun/Moon 3rd-body</span>
          </label>
        </div>

        {comparison && (
          <>
            <p className="nc-insight" role="note">
              <strong>In plain English:</strong> Thin upper-atmosphere air slows the satellite by <b>{fmt(Math.abs(comparison.decayPerDayM), 1)} m/day</b>, shifting it <b>{fmt(comparison.maxDivKm, 2)} km</b> away from the zero-drag baseline over {days} day{days === 1 ? '' : 's'}. Raising solar flux swells the atmosphere and speeds up reentry.
            </p>
            <div className="stk-kpi-strip">
              <div>
                <span>Drag-induced Δh ({days} d)</span>
                <strong>{fmt(comparison.decayM, 1)} m</strong>
                <small>{fmt(comparison.decayPerDayM, 1)} m/day ({atmoModel === 'harris-priester' ? 'HP diurnal' : 'exponential'})</small>
              </div>
              <div>
                <span>Max SGP4 vs HPOP divergence</span>
                <strong>{fmt(comparison.maxDivKm, 2)} km</strong>
                <small>{comparison.meta?.integrator?.toUpperCase() ?? 'RK4'} · {comparison.meta?.stepsAccepted ?? 0} acc / {comparison.meta?.stepsRejected ?? 0} rej</small>
              </div>
              <div>
                <span>Atmospheric density ρ</span>
                <strong>{comparison.endRho.toExponential(2)}</strong>
                <small>kg/m³ at final epoch</small>
              </div>
              <div>
                <span>Penumbra transitions</span>
                <strong>{comparison.penumbraCount}</strong>
                <small>Partial solar-disc samples (0 &lt; ν &lt; 1)</small>
              </div>
            </div>
            <div className="stk-card" style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                <h4 style={{ margin: 0 }}>Deorbit Lifetime (FCC 5-Yr / IADC 25-Yr Compliance) &amp; Interop Export</h4>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  <button type="button" onClick={() => downloadText('NCDTL-1-HPOP.oem', exportCCSDS_OEM(comparison.hpop, { epochMs: comparison.epochMs }))}>
                    Export CCSDS .oem
                  </button>
                  <button type="button" onClick={() => downloadText('NCDTL-1-Orbit.czml', exportCZML(comparison.hpop, { epochMs: comparison.epochMs }), 'application/json')}>
                    Export Cesium .czml
                  </button>
                  <button type="button" onClick={() => downloadText('NCDTL-1-Track.kml', exportKML(comparison.hpop, { epochMs: comparison.epochMs }), 'application/vnd.google-earth.kml+xml')}>
                    Export Google/STK .kml
                  </button>
                </div>
              </div>
              <div className="stk-controls" style={{ marginTop: 4, marginBottom: 10 }}>
                <label>Optional drag sail area (m²)
                  <input type="number" min="0" max="2" step="0.05" value={sailAreaM2} onChange={e => setSailAreaM2(Math.max(0, Number(e.target.value) || 0))} />
                </label>
              </div>
              <div className="stk-kpi-strip" style={{ marginBottom: 0 }}>
                <div>
                  <span>Nominal Body ({fmt(comparison.lifetimeNominal.totalAreaM2, 4)} m²)</span>
                  <strong>{comparison.lifetimeNominal.reentered ? `${fmt(comparison.lifetimeNominal.years, 1)} yr` : `> 100 yr`}</strong>
                  <small>
                    <span className={`stk-badge ${comparison.lifetimeNominal.fcc5YrCompliant ? 'ok' : comparison.lifetimeNominal.iadc25YrCompliant ? 'warn' : 'bad'}`}>
                      {comparison.lifetimeNominal.fcc5YrCompliant ? 'FCC 5-Yr OK' : comparison.lifetimeNominal.iadc25YrCompliant ? 'IADC 25-Yr OK' : 'Exceeds 25-Yr'}
                    </span>
                  </small>
                </div>
                <div>
                  <span>With Drag Sail (+{fmt(sailAreaM2, 2)} m²)</span>
                  <strong>{comparison.lifetimeSail.reentered ? `${fmt(comparison.lifetimeSail.years, 2)} yr` : `> 100 yr`}</strong>
                  <small>
                    <span className={`stk-badge ${comparison.lifetimeSail.fcc5YrCompliant ? 'ok' : comparison.lifetimeSail.iadc25YrCompliant ? 'warn' : 'bad'}`}>
                      {comparison.lifetimeSail.fcc5YrCompliant ? 'FCC 5-Yr OK' : comparison.lifetimeSail.iadc25YrCompliant ? 'IADC 25-Yr OK' : 'Exceeds 25-Yr'}
                    </span>
                  </small>
                </div>
                <div>
                  <span>Secular Decay Profile</span>
                  <MiniLineChart
                    title="Altitude vs Years (120 km Reentry)"
                    yLabel="km"
                    xLabel="Years"
                    height={118}
                    clampMin={100}
                    series={[
                      { label: 'Nominal', color: '#f5bf70', pts: comparison.lifetimeNominal.profile, dash: '4 3' },
                      { label: `+${fmt(sailAreaM2, 2)} m² sail`, color: '#79ddd7', pts: comparison.lifetimeSail.profile },
                    ]}
                  />
                </div>
              </div>
            </div>
            <div className="stk-grid-2">
              <MiniLineChart
                title={`Altitude Evolution — SGP4 (B*=0) vs ${integrator.toUpperCase()} HPOP (Drag + SRP)`}
                yLabel="km"
                series={[
                  { label: 'HPOP (J2–J4 + Drag + SRP)', color: '#79ddd7', pts: comparison.altHpop },
                  { label: 'SGP4 (zero B*)', color: '#f5bf70', pts: comparison.altSgp4, dash: '5 4' },
                ]}
              />
              <MiniLineChart
                title="Total Position Divergence (HPOP − SGP4)"
                yLabel="km"
                clampMin={0}
                series={[
                  { label: '3D RSS difference', color: '#90cce5', pts: comparison.divergence },
                ]}
              />
            </div>
            <div style={{ marginTop: 12 }}>
              <MiniLineChart
                title="Conical Eclipse Illumination Factor ν (Sunlit 100% · Penumbra · Umbra 0%)"
                yLabel="%"
                height={150}
                clampMin={0}
                clampMax={100}
                series={[
                  { label: 'Illumination fraction ν (%)', color: '#f5bf70', pts: comparison.penumbra },
                ]}
              />
            </div>
          </>
        )}
      </div>
    </details>
  );
}
