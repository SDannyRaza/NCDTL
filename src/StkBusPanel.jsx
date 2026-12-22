import React, { useMemo, useState } from 'react';
import { eclipseFactor, orbitalThermalFlux, multiNodeThermalStep, disturbanceTorques } from './stk-physics.js';
import { ORB } from './orbit.js';
import { TermHint } from './TermHint.jsx';
import './stk-panels.css';

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');

function TorqueSpark({ data, labels, colors, unit }) {
  const W = 540, H = 160, L = 52, R = 524, T = 14, B = 132;
  const maxVal = Math.max(1e-6, ...data.flatMap(arr => arr.map(p => p[1])));
  const xMin = data[0]?.[0]?.[0] ?? 0;
  const xMax = Math.max(xMin + 1, data[0]?.at(-1)?.[0] ?? 1);
  const sx = x => L + (R - L) * (x - xMin) / (xMax - xMin);
  const sy = y => B - (B - T) * (y / (maxVal * 1.12));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Chart in ${unit}`}>
      {[0, 0.5, 1].map(f => {
        const yv = maxVal * 1.12 * f;
        return (
          <g key={f}>
            <line x1={L} x2={R} y1={sy(yv)} y2={sy(yv)} stroke="#243a4d" strokeDasharray="3 4" />
            <text x={L - 6} y={sy(yv) + 3} textAnchor="end" fill="#9fb5c8" fontSize="10">{fmt(yv, maxVal < 10 ? 2 : 1)}</text>
          </g>
        );
      })}
      {data.map((arr, idx) => (
        <path
          key={labels[idx]}
          d={arr.map(([x, y], i) => `${i ? 'L' : 'M'}${sx(x).toFixed(1)},${sy(y).toFixed(1)}`).join('')}
          fill="none"
          stroke={colors[idx]}
          strokeWidth="1.7"
        />
      ))}
      <text x={L} y={H - 8} fill="#9fb5c8" fontSize="10">{fmt(xMin / 60, 0)} min</text>
      <text x={R} y={H - 8} textAnchor="end" fill="#9fb5c8" fontSize="10">{fmt(xMax / 60, 0)} min · {unit}</text>
    </svg>
  );
}

export default function StkBusPanel({ result, time, inertia }) {
  const [albedo, setAlbedo] = useState(0.30);
  const [earthIr, setEarthIr] = useState(237);
  const [cpOffsetMm, setCpOffsetMm] = useState(8);
  const [resDipole, setResDipole] = useState(1.0);
  const [open, setOpen] = useState(false);

  const analysis = useMemo(() => {
    if (!open || !result) return null;
    const o = ORB.init(result.orbit);
    const dur = Math.min(result.duration, Math.round(result.period * 1.5));
    const step = Math.max(15, Math.round(dur / 90));
    const c = result.columns;

    let temps = { solar: 293.15, structure: 293.15, battery: 293.15, camera: 293.15, obc: 293.15 };
    const tNodes = { solar: [], structure: [], battery: [], camera: [], obc: [] };
    const trqSeries = { gg: [], aero: [], srp: [], mag: [] };
    let impulseNms = 0;
    let peakTorqueUm = 0;
    let curEnv = null;
    let curTrq = null;
    let curEc = null;
    let curTemps = temps;

    const cpM = [cpOffsetMm * 1e-3, cpOffsetMm * 0.75e-3, cpOffsetMm * 0.6e-3];
    const dip = [resDipole * 1e-3, resDipole * 1e-3, resDipole * 1e-3];

    for (let s = 0; s <= dur; s += step) {
      const idx = Math.min(result.duration, s);
      const state = ORB.prop(o, s);
      const sun = ORB.sun(result.epoch + s * 1000);
      const ec = eclipseFactor(state.r, sun);
      const env = orbitalThermalFlux(state.r, sun, ec.nu, albedo, earthIr);
      const q = [c.q0[idx], c.q1[idx], c.q2[idx], c.q3[idx]];
      const trq = disturbanceTorques(state.r, state.v, q, sun, {
        inertia,
        cpOffsetM: cpM,
        residualDipoleAm2: dip,
      });

      const loads = {
        solarW: (c.bus_W?.[idx] ?? 0.5) * 0.2,
        structureW: 0.45,
        batteryW: 0.12,
        cameraW: c.camera_W?.[idx] ?? 0.1,
        obcW: c.obc_served_W?.[idx] ?? 0.45,
      };
      for (let k = 0; k < step; k++) {
        temps = multiNodeThermalStep(temps, env, loads, 1);
      }

      tNodes.solar.push([s, temps.solar - 273.15]);
      tNodes.structure.push([s, temps.structure - 273.15]);
      tNodes.battery.push([s, temps.battery - 273.15]);
      tNodes.camera.push([s, temps.camera - 273.15]);
      tNodes.obc.push([s, temps.obc - 273.15]);
      trqSeries.gg.push([s, trq.ggUm]);
      trqSeries.aero.push([s, trq.aeroUm]);
      trqSeries.srp.push([s, trq.srpUm]);
      trqSeries.mag.push([s, trq.magUm]);
      impulseNms += Math.hypot(...trq.total) * step;
      if (trq.totalUm > peakTorqueUm) peakTorqueUm = trq.totalUm;

      if (Math.abs(s - Math.min(dur, time)) <= step / 2 || (!curEnv && s === 0)) {
        curEnv = env; curTrq = trq; curEc = ec; curTemps = { ...temps };
      }
    }

    const wheelLimitMnmS = 0.6;
    const impulseMnmS = impulseNms * 1000;
    const satPct = Math.min(999, (impulseMnmS / wheelLimitMnmS) * 100);
    return { tNodes, trqSeries, curEnv, curTrq, curEc, curTemps, peakTorqueUm, impulseMnmS, satPct, dur };
  }, [open, result, time, inertia, albedo, earthIr, cpOffsetMm, resDipole]);

  return (
    <details className="stk-fold" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="stk-fold-title">
          <span className="stk-badge warn">ADVANCED</span>
          <span className="stk-badge"><TermHint id="SEET" /></span>
          <span>5-Node Thermal (<TermHint id="Albedo" /> + Earth IR) &amp; Environmental Disturbance Torques</span>
        </span>
        <span className="stk-badge">Illustrative 5-Node SEET</span>
      </summary>
      <div className="stk-fold-body">
        <div className="stk-controls">
          <label>Earth Albedo
            <input type="number" min="0.1" max="0.6" step="0.02" value={albedo} onChange={e => setAlbedo(Math.max(0.1, Math.min(0.6, Number(e.target.value) || 0.3)))} />
          </label>
          <label>Earth IR (W/m²)
            <input type="number" min="180" max="300" step="5" value={earthIr} onChange={e => setEarthIr(Math.max(180, Math.min(300, Number(e.target.value) || 237)))} />
          </label>
          <label>Cp − Cg offset (mm)
            <input type="number" min="1" max="30" step="1" value={cpOffsetMm} onChange={e => setCpOffsetMm(Math.max(1, Number(e.target.value) || 8))} />
          </label>
          <label>Residual dipole (mA·m²)
            <input type="number" min="0.1" max="20" step="0.2" value={resDipole} onChange={e => setResDipole(Math.max(0.1, Number(e.target.value) || 1))} />
          </label>
        </div>
        <p style={{ margin: '0 0 10px', fontSize: 11.5, color: '#95adc2' }}>
          Model scope: representative 1U areas, conductances, and steady loads loosely coupled to the W03 2-node thermal run (not TVAC-calibrated). Disturbance torque drag uses static exponential density at 1.0× solar flux.
        </p>

        {analysis && (
          <>
            <p className="nc-insight" role="note">
              <strong>In plain English:</strong>{' '}
              {analysis.curEc.state === 'Umbra'
                ? `In Earth’s shadow (Umbra), sunlight and albedo drop to 0 W/m² — only Earth’s steady IR glow (${fmt(analysis.curEnv.earthIrWm2, 0)} W/m²) warms the outside.`
                : `In ${analysis.curEc.state}, direct sunlight (${fmt(analysis.curEnv.solarWm2, 0)} W/m²) dominates heating alongside albedo and Earth IR.`}{' '}
              Over 1.5 orbits, external forces use <b>{fmt(analysis.satPct, 1)}%</b> of the <TermHint id="RW25" /> wheel capacity (higher <TermHint id="Cp–Cg" /> offset fills it faster).
            </p>
            <div className="stk-kpi-strip">
              <div>
                <span>Environment Flux ({analysis.curEc.state})</span>
                <strong>{fmt(analysis.curEnv.totalEnvWm2, 0)} W/m²</strong>
                <small>ν = {(analysis.curEc.nu * 100).toFixed(1)}% · View factor {fmt(analysis.curEnv.viewFactor, 2)}</small>
              </div>
              <div>
                <span>Peak Disturbance Torque</span>
                <strong>{fmt(analysis.peakTorqueUm, 3)} µN·m</strong>
                <small>GG + Aero + SRP + Residual Mag</small>
              </div>
              <div>
                <span>Momentum Impulse (1.5 orb)</span>
                <strong>{fmt(analysis.impulseMnmS, 4)} mN·m·s</strong>
                <small>{fmt(analysis.satPct, 1)}% of 0.6 mN·m·s RW25 cap</small>
              </div>
              <div>
                <span>Geomagnetic |B| (body)</span>
                <strong>{fmt(analysis.curTrq.bFieldUt, 1)} µT</strong>
                <small>Centered dipole approximation</small>
              </div>
            </div>

            <div className="stk-grid-2">
              <div className="stk-card">
                <h4>External Thermal Flux Breakdown at Cursor</h4>
                {[
                  ['Direct Solar', analysis.curEnv.solarWm2, 1361, '#f5bf70'],
                  ['Earth Albedo', analysis.curEnv.albedoWm2, 450, '#79ddd7'],
                  ['Earth IR', analysis.curEnv.earthIrWm2, 300, '#90cce5'],
                ].map(([label, val, max, color]) => (
                  <div className="stk-flux-bar" key={label}>
                    <span>{label}</span>
                    <i><em style={{ width: `${Math.min(100, (val / max) * 100)}%`, background: color }} /></i>
                    <b>{fmt(val, 1)} W/m²</b>
                  </div>
                ))}
                <div className="stk-table-wrap" style={{ marginTop: 12 }}>
                  <table>
                    <thead><tr><th>Node</th><th>Temp (°C)</th><th>Limit (°C)</th><th>Margin</th></tr></thead>
                    <tbody>
                      {[
                        ['Solar panels', analysis.curTemps.solar - 273.15, [-40, 85]],
                        ['Structure', analysis.curTemps.structure - 273.15, [-20, 70]],
                        ['Battery pack', analysis.curTemps.battery - 273.15, [0, 45]],
                        ['XCAM C3D', analysis.curTemps.camera - 273.15, [-25, 65]],
                        ['ICEPS / OBC', analysis.curTemps.obc - 273.15, [-20, 70]],
                      ].map(([name, tempC, [lo, hi]]) => {
                        const ok = tempC >= lo && tempC <= hi;
                        return (
                          <tr key={name}>
                            <td>{name}</td>
                            <td>{fmt(tempC, 1)}</td>
                            <td>{lo} to +{hi}</td>
                            <td><span className={`stk-badge ${ok ? 'ok' : 'bad'}`}>{ok ? 'Nominal' : 'Limit'}</span></td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="stk-card">
                <h4>Environmental Disturbance Torques (µN·m)</h4>
                <TorqueSpark
                  data={[analysis.trqSeries.gg, analysis.trqSeries.mag, analysis.trqSeries.aero, analysis.trqSeries.srp]}
                  labels={['Gravity Gradient', 'Residual Mag', 'Aero Drag', 'SRP']}
                  colors={['#79ddd7', '#f5bf70', '#ff9b9b', '#90cce5']}
                  unit="µN·m"
                />
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginTop: 8, fontSize: 11, color: '#a9bacb' }}>
                  <span><b style={{ color: '#79ddd7' }}>—</b> GG: {fmt(analysis.curTrq.ggUm, 3)} µN·m</span>
                  <span><b style={{ color: '#f5bf70' }}>—</b> Mag: {fmt(analysis.curTrq.magUm, 3)} µN·m</span>
                  <span><b style={{ color: '#ff9b9b' }}>—</b> Aero: {fmt(analysis.curTrq.aeroUm, 3)} µN·m</span>
                  <span><b style={{ color: '#90cce5' }}>—</b> SRP: {fmt(analysis.curTrq.srpUm, 3)} µN·m</span>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </details>
  );
}
