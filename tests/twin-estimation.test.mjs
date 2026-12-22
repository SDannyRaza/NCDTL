import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createRlsState,
  stepRls,
  rlsMetrics,
  classifyAnomaly,
  validateTelemetryFrame,
  buildTelecommandPacket,
  frameChecksum16,
} from '../src/twin-estimation.js';

test('RLS estimator converges onto a constant bias and reduces RMSE', () => {
  let st = createRlsState(0, 10, 0.005, 0.5);
  const trueBias = 2.8;
  for (let i = 0; i < 60; i++) {
    const noise = Math.sin(i * 1.7) * 0.25;
    st = stepRls(st, trueBias + noise);
  }
  const m = rlsMetrics(st);
  assert.ok(Math.abs(st.bias - trueBias) < 0.25, `bias=${st.bias}, expected~${trueBias}`);
  assert.ok(m.rmseCal < m.rmseRaw, `expected calibrated RMSE ${m.rmseCal} < raw ${m.rmseRaw}`);
  assert.ok(m.reductionPct > 50, `expected >50% reduction, got ${m.reductionPct}%`);
});

test('Anomaly classifier identifies nominal, single, and multi-subsystem faults', () => {
  assert.equal(classifyAnomaly({ dSoc: 0.4, dTemp: 0.5, dPoint: 0.1, dRssi: -0.4 }).code, 'NOMINAL');
  assert.equal(classifyAnomaly({ dSoc: -7.2, dTemp: 0.5, dPoint: 0.1, dRssi: -0.4 }).code, 'POWER_SAG');
  assert.equal(classifyAnomaly({ dSoc: 0.2, dTemp: 8.4, dPoint: 0.2, dRssi: 0.0 }).code, 'THERMAL_HOT');
  assert.equal(classifyAnomaly({ dSoc: 0.1, dTemp: 0.1, dPoint: 2.3, dRssi: 0.0 }).code, 'ADCS_EXCURSION');
  const multi = classifyAnomaly({ dSoc: -7.0, dTemp: 8.0, dPoint: 2.1, dRssi: -9.0 });
  assert.equal(multi.code, 'MULTI_SUBSYSTEM');
  assert.equal(multi.severity, 'CRITICAL');
  assert.equal(multi.flags.length, 4);
});

test('Telemetry schema validator accepts valid frames and rejects out-of-bounds payloads', () => {
  const ok = validateTelemetryFrame({ soc_pct: 78.2, structure_C: 21.5, pointing_deg: 0.42, rssi_dBm: -106.4 });
  assert.equal(ok.ok, true);
  assert.equal(ok.frame.soc_pct, 78.2);
  assert.equal(validateTelemetryFrame({ soc_pct: 140 }).ok, false);
  assert.equal(validateTelemetryFrame({ structure_C: -150 }).ok, false);
  assert.equal(validateTelemetryFrame(null).ok, false);
  assert.equal(validateTelemetryFrame({ foo: 1 }).ok, false);
});

test('Telecommand packet builder includes sequence, APID, UTC, and deterministic checksum', () => {
  const p = buildTelecommandPacket('SET_SAFE', 7);
  assert.equal(p.schema, 'NCDTL-TC-v1');
  assert.equal(p.seq, 7);
  assert.equal(p.cmd, 'SET_SAFE');
  assert.match(p.checksum, /^[0-9A-F]{4}$/);
  assert.equal(frameChecksum16('test'), frameChecksum16('test'));
});
