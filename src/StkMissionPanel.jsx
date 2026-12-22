import React, { useMemo, useState } from 'react';
import { rfPassPhysics, opticalChain } from './stk-physics.js';
import { PAYLOAD } from './payload.js';
import { TermHint } from './TermHint.jsx';
import './stk-panels.css';

const fmt = (v, d = 2) => (Number.isFinite(v) ? v.toFixed(d) : '—');

function PolarPatternSvg({ peakGain, halfBeamDeg, currentOffAxis }) {
  const cx = 130, cy = 116, rad = 84;
  const pts = [];
  for (let deg = -180; deg <= 180; deg += 4) {
    const r = rfPassPhysics({ scPeakGainDbi: peakGain, scHalfBeamDeg: halfBeamDeg, offAxisDeg: Math.abs(deg) });
    const norm = Math.max(0.08, (r.scGainDbi - (peakGain - 25)) / 25);
    const a = (deg - 90) * Math.PI / 180;
    pts.push(`${(cx + norm * rad * Math.cos(a)).toFixed(1)},${(cy + norm * rad * Math.sin(a)).toFixed(1)}`);
  }
  const cur = rfPassPhysics({ scPeakGainDbi: peakGain, scHalfBeamDeg: halfBeamDeg, offAxisDeg: currentOffAxis });
  const curNorm = Math.max(0.08, (cur.scGainDbi - (peakGain - 25)) / 25);
  const curAng = (currentOffAxis - 90) * Math.PI / 180;
  return (
    <svg viewBox="0 0 260 220" role="img" aria-label="Spacecraft patch antenna off-axis gain pattern">
      {[0.33, 0.66, 1].map(f => <circle key={f} cx={cx} cy={cy} r={rad * f} fill="none" stroke="#243a4e" strokeDasharray="3 3" />)}
      <line x1={cx - rad} x2={cx + rad} y1={cy} y2={cy} stroke="#243a4e" />
      <line x1={cx} x2={cx} y1={cy - rad} y2={cy + rad} stroke="#243a4e" />
      <polygon points={pts.join(' ')} fill="#79ddd726" stroke="#79ddd7" strokeWidth="1.8" />
      <line x1={cx} y1={cy} x2={cx + curNorm * rad * Math.cos(curAng)} y2={cy + curNorm * rad * Math.sin(curAng)} stroke="#f5bf70" strokeWidth="2" />
      <circle cx={cx + curNorm * rad * Math.cos(curAng)} cy={cy + curNorm * rad * Math.sin(curAng)} r="4" fill="#f5bf70" />
      <text x={cx} y={16} textAnchor="middle" fill="#a9d5eb" fontSize="10">0° Boresight (−Z nadir)</text>
      <text x={cx} y={212} textAnchor="middle" fill="#9fb4c7" fontSize="10">Off-axis {fmt(currentOffAxis, 1)}° → {fmt(cur.scGainDbi, 1)} dBi</text>
    </svg>
  );
}

export default function StkMissionPanel({ result, time, orbit, pass }) {
  const [open, setOpen] = useState(false);
  const [freqMHz, setFreqMHz] = useState(437);
  const [useItu, setUseItu] = useState(true);
  const [rainMmH, setRainMmH] = useState(0);
  const [fecMode, setFecMode] = useState('rs');
  const [halfBeamDeg, setHalfBeamDeg] = useState(65);
  const [exposureMs, setExposureMs] = useState(1.5);

  const c = result?.columns;
  const rangeKm = c?.range_km?.[time] ?? 1000;
  const rangePrev = c?.range_km?.[Math.max(0, time - 1)] ?? rangeKm;
  const rangeRateKmS = time > 0 ? rangeKm - rangePrev : 0;
  const elevDeg = c?.elevation_deg?.[time] ?? 10;
  const offAxisDeg = c?.antenna_angle_deg?.[time] ?? 20;
  const altKm = c?.altitude_km?.[time] ?? orbit?.alt ?? 564;
  const offNadirDeg = c?.pointing_deg?.[time] ?? c?.target_error_deg?.[time] ?? 0;
  const rawSunElev = c?.target_sun_deg?.[time];
  const sunElevDeg = Number.isFinite(rawSunElev) ? Math.max(0, rawSunElev) : 38;

  const rfNow = useMemo(() => rfPassPhysics({
    freqMHz,
    rangeKm,
    rangeRateKmS,
    elevDeg,
    offAxisDeg,
    rainRateMmH: rainMmH,
    fecMode,
    scHalfBeamDeg: halfBeamDeg,
    useItu,
  }), [freqMHz, rangeKm, rangeRateKmS, elevDeg, offAxisDeg, rainMmH, fecMode, halfBeamDeg, useItu]);

  const dopplerCurve = useMemo(() => {
    if (!open || !c || !pass) return [];
    const pts = [];
    const startIdx = Math.max(0, Math.ceil(pass.start));
    const endIdx = Math.min(c.range_km.length - 1, Math.floor(pass.end));
    if (endIdx <= startIdx) return [];
    const step = Math.max(1, Math.round((endIdx - startIdx) / 60));
    for (let s = startIdx; s <= endIdx; s += step) {
      const r0 = c.range_km[s];
      const rPrev = s > 0 ? c.range_km[s - 1] : r0;
      const rr = r0 - rPrev;
      const res = rfPassPhysics({ freqMHz, rangeKm: r0, rangeRateKmS: rr, elevDeg: c.elevation_deg[s], offAxisDeg: c.antenna_angle_deg[s], rainRateMmH: rainMmH, fecMode, scHalfBeamDeg: halfBeamDeg, useItu });
      if (Number.isFinite(res.dopplerKhz) && Number.isFinite(res.marginDb)) {
        pts.push([s - startIdx, res.dopplerKhz, res.marginDb]);
      }
    }
    return pts;
  }, [open, c, pass, freqMHz, rainMmH, fecMode, halfBeamDeg, useItu]);

  const optNow = useMemo(() => opticalChain({
    altKm,
    offNadirDeg: Math.min(45, offNadirDeg),
    sunElevDeg,
    exposureMs,
    focalMm: PAYLOAD.focalMm,
    pixelPitchUm: PAYLOAD.pitchUm,
  }), [altKm, offNadirDeg, sunElevDeg, exposureMs]);

  return (
    <details className="stk-fold" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="stk-fold-title">
          <span className="stk-badge warn">ADVANCED</span>
          <span className="stk-badge"><TermHint id="EOIR" /> + COMM</span>
          <span><TermHint id="Doppler" /> Shift · Off-Axis Pattern · <TermHint id="ITU-R P.618" /> Rain &amp; <TermHint id="SNR" /></span>
        </span>
        <span className={`stk-badge ${rfNow.marginDb >= 0 && optNow.qualityOk ? 'ok' : 'warn'}`}>
          RF {fmt(rfNow.marginDb, 1)} dB · SNR {fmt(optNow.snrDb, 1)} dB
        </span>
      </summary>
      <div className="stk-fold-body">
        <div className="stk-controls">
          <label>RF Band
            <select value={freqMHz} onChange={e => setFreqMHz(Number(e.target.value))}>
              <option value={437}>UHF (437 MHz)</option>
              <option value={2200}>S-Band (2.2 GHz)</option>
              <option value={8200}>X-Band (8.2 GHz)</option>
            </select>
          </label>
          <label>Rain rate (mm/h)
            <input type="number" min="0" max="50" step="2" value={rainMmH} onChange={e => setRainMmH(Math.max(0, Number(e.target.value) || 0))} />
          </label>
          <label>FEC coding
            <select value={fecMode} onChange={e => setFecMode(e.target.value)}>
              <option value="none">Uncoded (0 dB)</option>
              <option value="rs">Reed-Solomon (+2.5 dB)</option>
              <option value="conv-rs">CCSDS Conv 1/2 + RS (+5.5 dB)</option>
            </select>
          </label>
          <label>Patch half-beam (°)
            <input type="number" min="25" max="90" step="5" value={halfBeamDeg} onChange={e => setHalfBeamDeg(Math.max(25, Math.min(90, Number(e.target.value) || 65)))} />
          </label>
          <label>Exposure time (ms)
            <input type="number" min="0.1" max="10" step="0.1" value={exposureMs} onChange={e => setExposureMs(Math.max(0.1, Math.min(10, Number(e.target.value) || 1.5)))} />
          </label>
          <label style={{ display: 'inline-flex', flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14 }}>
            <input type="checkbox" checked={useItu} onChange={e => setUseItu(e.target.checked)} />
            <span>ITU-R P.618 / P.838</span>
          </label>
        </div>

        <p className="nc-insight" role="note">
          <strong>In plain English:</strong>{' '}
          {rfNow.dopplerKhz > 0.05
            ? `Satellite is approaching — radio waves compress (+${fmt(rfNow.dopplerKhz, 2)} kHz).`
            : rfNow.dopplerKhz < -0.05
              ? `Satellite is moving away — radio waves stretch (${fmt(rfNow.dopplerKhz, 2)} kHz).`
              : 'Near peak overhead pass — Doppler crosses zero.'}{' '}
          Camera blur is <b>{fmt(optNow.smearPx, 2)} px</b> ({optNow.smearPx <= 1 ? 'sharp — under 1 px limit' : 'blurry — shorten exposure'}). Adding <TermHint id="FEC" /> coding helps offset <TermHint id="ITU-R P.618" /> rain loss.
          {freqMHz > 437 && ' Note: S/X-Band links here keep the representative UHF baseline hardware (27 dBm TX, 2 dBi SC patch, 12 dBi GS antenna, 9.6 kbps); real S/X-Band missions use directional high-gain dishes.'}
        </p>
        <div className="stk-kpi-strip">
          <div>
            <span>Doppler Shift ({freqMHz >= 1000 ? `${(freqMHz / 1000).toFixed(1)} GHz` : `${freqMHz} MHz`})</span>
            <strong>{rfNow.dopplerKhz >= 0 ? '+' : ''}{fmt(rfNow.dopplerKhz, 2)} kHz</strong>
            <small>Rx {fmt(rfNow.receivedFreqMHz, 5)} MHz</small>
          </div>
          <div>
            <span>Representative RF Margin</span>
            <strong>{fmt(rfNow.marginDb, 2)} dB</strong>
            <small>{useItu ? 'ITU-R' : 'Airmass'} Gas {fmt(rfNow.gasLossDb, 2)} · Rain {fmt(rfNow.rainLossDb, 2)} dB · FEC +{fmt(rfNow.fecGainDb, 1)}</small>
          </div>
          <div>
            <span>Motion Smear ({fmt(exposureMs, 1)} ms)</span>
            <strong>{fmt(optNow.smearPx, 2)} px</strong>
            <small>{fmt(optNow.smearM, 1)} m blur at {fmt(optNow.vGroundMS, 0)} m/s</small>
          </div>
          <div>
            <span>Radiometric SNR · Diffraction</span>
            <strong>{fmt(optNow.snrDb, 1)} dB</strong>
            <small>Airy {fmt(optNow.airyRadiusUm, 2)} µm vs {PAYLOAD.pitchUm} µm px</small>
          </div>
        </div>

        <div className="stk-grid-2">
          <div className="stk-card">
            <h4>Off-Axis Spacecraft Patch Gain Pattern (Cosine-Power)</h4>
            <PolarPatternSvg peakGain={2.0} halfBeamDeg={halfBeamDeg} currentOffAxis={offAxisDeg} />
            <p style={{ margin: '6px 0 0', fontSize: 12, color: '#9fb4c7' }}>
              Slant range {fmt(rangeKm, 1)} km · Elevation {fmt(elevDeg, 1)}° · Range rate {fmt(rangeRateKmS, 2)} km/s
            </p>
          </div>

          <div className="stk-card">
            <h4>Pass Doppler S-Curve &amp; EOIR Metrics</h4>
            {dopplerCurve.length > 1 ? (() => {
              const dopMax = Math.max(12, ...dopplerCurve.map(([, dk]) => Math.abs(dk))) * 1.15;
              return (
              <svg viewBox="0 0 420 135" role="img" aria-label={`${freqMHz} MHz Doppler shift S-curve over pass`}>
                <line x1="48" x2="406" y1="66" y2="66" stroke="#355268" strokeDasharray="3 4" />
                <path
                  d={dopplerCurve.map(([tS, dk], i) => {
                    const x = 48 + 358 * (tS / Math.max(1, dopplerCurve.at(-1)[0]));
                    const y = 66 - (dk / dopMax) * 50;
                    return `${i ? 'L' : 'M'}${x.toFixed(1)},${Math.max(10, Math.min(122, y)).toFixed(1)}`;
                  }).join('')}
                  fill="none"
                  stroke="#90cce5"
                  strokeWidth="2"
                />
                <text x="42" y="18" textAnchor="end" fill="#9fb5c8" fontSize="9">+{fmt(dopMax, 0)} kHz</text>
                <text x="42" y="69" textAnchor="end" fill="#9fb5c8" fontSize="9">0</text>
                <text x="42" y="122" textAnchor="end" fill="#9fb5c8" fontSize="9">−{fmt(dopMax, 0)} kHz</text>
                <text x="48" y="132" fill="#9fb5c8" fontSize="9">AOS</text>
                <text x="406" y="132" textAnchor="end" fill="#9fb5c8" fontSize="9">LOS</text>
              </svg>
              );
            })() : (
              <p style={{ fontSize: 12, color: '#9fb4c7' }}>Select an active pass window to plot the {freqMHz >= 1000 ? `${(freqMHz / 1000).toFixed(1)} GHz` : `${freqMHz} MHz`} Doppler S-curve.</p>
            )}
            <div className="stk-table-wrap" style={{ marginTop: 10 }}>
              <table>
                <thead><tr><th>EOIR Metric</th><th>Value</th><th>Status</th></tr></thead>
                <tbody>
                  <tr><td>Nadir / Cross-track GSD</td><td>{fmt(optNow.nadirGsdM, 1)} / {fmt(optNow.crossTrackGsdM, 1)} m</td><td><span className="stk-badge">{fmt(optNow.offNadirDeg ?? offNadirDeg, 1)}°</span></td></tr>
                  <tr><td>Along-track GSD</td><td>{fmt(optNow.alongTrackGsdM, 1)} m</td><td><span className="stk-badge">inc {fmt(optNow.incidenceDeg, 1)}°</span></td></tr>
                  <tr><td>Motion blur check</td><td>{fmt(optNow.smearPx, 2)} px</td><td><span className={`stk-badge ${optNow.smearPx <= 1 ? 'ok' : 'warn'}`}>{optNow.smearPx <= 1 ? 'Sharp' : 'Smear > 1 px'}</span></td></tr>
                  <tr><td>Diffraction check</td><td>{optNow.diffractionLimited ? 'Optics limited' : 'Detector limited'}</td><td><span className={`stk-badge ${optNow.diffractionLimited ? 'warn' : 'ok'}`}>{fmt(optNow.airyRadiusUm, 2)} µm</span></td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </details>
  );
}
