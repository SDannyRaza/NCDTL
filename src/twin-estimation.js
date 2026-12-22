// Closed-loop Digital Twin estimation, anomaly classification, frame validation,
// and bidirectional telecommand packet builders (pure JS, Node-testable).

const finite = Number.isFinite;

// Scalar Recursive Least Squares (RLS) / 1D Kalman bias estimator with forgetting factor.
export function createRlsState(initialBias = 0, initialVariance = 10, qProcess = 0.02, rMeas = 1.0) {
  return {
    bias: initialBias,
    variance: initialVariance,
    qProcess,
    rMeas,
    gain: 0,
    n: 0,
    sseRaw: 0,
    sseCal: 0,
    lastInnovation: 0,
  };
}

export function stepRls(state, rawResidual, forgetting = 0.985) {
  const n = state.n + 1;
  const predVar = state.variance / forgetting + state.qProcess;
  const innovation = rawResidual - state.bias;
  const gain = predVar / (predVar + state.rMeas);
  const bias = state.bias + gain * innovation;
  const variance = (1 - gain) * predVar;
  return {
    bias,
    variance,
    qProcess: state.qProcess,
    rMeas: state.rMeas,
    gain,
    n,
    sseRaw: state.sseRaw + rawResidual * rawResidual,
    sseCal: state.sseCal + innovation * innovation,
    lastInnovation: innovation,
  };
}

export function rlsMetrics(state) {
  if (!state || state.n === 0) {
    return { rmseRaw: 0, rmseCal: 0, reductionPct: 0, std: Math.sqrt(state?.variance ?? 0) };
  }
  const rmseRaw = Math.sqrt(state.sseRaw / state.n);
  const rmseCal = Math.sqrt(state.sseCal / state.n);
  const reductionPct = rmseRaw > 1e-9 ? Math.max(-100, Math.min(100, ((rmseRaw - rmseCal) / rmseRaw) * 100)) : 0;
  return { rmseRaw, rmseCal, reductionPct, std: Math.sqrt(Math.max(0, state.variance)) };
}

// Rule-based spacecraft anomaly root-cause classifier.
export function classifyAnomaly(residuals = {}) {
  const dSoc = Number(residuals.dSoc ?? 0);
  const dTemp = Number(residuals.dTemp ?? 0);
  const dPoint = Number(residuals.dPoint ?? 0);
  const dRssi = Number(residuals.dRssi ?? 0);

  const flags = [];
  if (Math.abs(dSoc) > 4.0) {
    flags.push({
      code: dSoc < 0 ? 'POWER_SAG' : 'SOC_OVERESTIMATE',
      severity: Math.abs(dSoc) > 6.5 ? 'CRITICAL' : 'WARNING',
      label: dSoc < 0 ? 'Battery sag / solar degradation' : 'Unexpected SOC surplus (check albedo/load model)',
      action: dSoc < 0 ? 'Check solar panel I-V curve, eclipse timing & shed non-essential loads.' : 'Re-calibrate battery capacity or core power load.',
      score: Math.min(0.99, 0.55 + Math.abs(dSoc) / 20),
    });
  }
  if (Math.abs(dTemp) > 4.5) {
    flags.push({
      code: dTemp > 0 ? 'THERMAL_HOT' : 'THERMAL_COLD',
      severity: Math.abs(dTemp) > 7.5 ? 'CRITICAL' : 'WARNING',
      label: dTemp > 0 ? 'Thermal overrun / heater stuck ON' : 'Unexpected cold bias / eclipse mismatch',
      action: dTemp > 0 ? 'Inhibit camera/transmitter duty cycle and check heater relay.' : 'Inspect radiator view factor and battery heater setpoint.',
      score: Math.min(0.99, 0.55 + Math.abs(dTemp) / 22),
    });
  }
  if (Math.abs(dPoint) > 1.0) {
    flags.push({
      code: 'ADCS_EXCURSION',
      severity: Math.abs(dPoint) > 1.8 ? 'CRITICAL' : 'WARNING',
      label: 'ADCS pointing excursion / wheel saturation',
      action: 'Check gyro bias, star/sun sensor validity & momentum dump status.',
      score: Math.min(0.99, 0.58 + Math.abs(dPoint) / 8),
    });
  }
  if (Math.abs(dRssi) > 5.0) {
    flags.push({
      code: 'RF_LINK_FADE',
      severity: Math.abs(dRssi) > 8.0 ? 'CRITICAL' : 'WARNING',
      label: dRssi < 0 ? 'RF link fade / rain / antenna misalign' : 'Unexpected RF gain surplus',
      action: dRssi < 0 ? 'Verify patch off-axis angle, Doppler lock & local rain rate.' : 'Re-check receiver LNA calibration & cable loss.',
      score: Math.min(0.99, 0.55 + Math.abs(dRssi) / 24),
    });
  }

  if (flags.length === 0) {
    return {
      code: 'NOMINAL',
      severity: 'OK',
      label: 'Nominal — residuals within ±3σ guard band',
      action: 'Continue live monitoring.',
      confidence: 0.96,
      flags: [],
    };
  }
  if (flags.length >= 2) {
    return {
      code: 'MULTI_SUBSYSTEM',
      severity: flags.some((f) => f.severity === 'CRITICAL') ? 'CRITICAL' : 'WARNING',
      label: `Multi-subsystem anomaly (${flags.map((f) => f.code).join(' + ')})`,
      action: 'Correlate telemetry timestamps, evaluate SAFE transition, and inspect event log.',
      confidence: Math.min(0.99, flags.reduce((s, f) => s + f.score, 0) / flags.length),
      flags,
    };
  }
  const f = flags[0];
  return { code: f.code, severity: f.severity, label: f.label, action: f.action, confidence: f.score, flags };
}

// Validate incoming hardware JSON telemetry frame against physical 1U bounds.
export function validateTelemetryFrame(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Frame must be a JSON object.' };
  }
  const errors = [];
  const check = (key, min, max, fallback) => {
    if (raw[key] === undefined || raw[key] === null) return fallback;
    const v = Number(raw[key]);
    if (!finite(v) || v < min || v > max) {
      errors.push(`${key} out of physical bounds [${min}, ${max}]`);
      return fallback;
    }
    return v;
  };
  const frame = {
    soc_pct: check('soc_pct', 0, 100, undefined),
    structure_C: check('structure_C', -80, 120, undefined),
    pointing_deg: check('pointing_deg', 0, 180, undefined),
    rssi_dBm: check('rssi_dBm', -170, 10, undefined),
  };
  if (errors.length) return { ok: false, error: errors.join('; ') };
  const hasAny = Object.values(frame).some((v) => v !== undefined);
  if (!hasAny) return { ok: false, error: 'Frame contains no recognized telemetry fields.' };
  return { ok: true, frame };
}

// Simple deterministic XOR/add 16-bit frame checksum (educational CCSDS-style integrity field)
export function frameChecksum16(str) {
  let sum = 0xffff;
  for (let i = 0; i < str.length; i++) {
    sum = (sum + str.charCodeAt(i) * (i + 1)) & 0xffff;
  }
  return sum.toString(16).padStart(4, '0').toUpperCase();
}

// Build a sequence-numbered bidirectional telecommand packet.
export function buildTelecommandPacket(cmd, seq = 1, apid = 0x101) {
  const payload = {
    schema: 'NCDTL-TC-v1',
    apid: `0x${apid.toString(16).toUpperCase()}`,
    seq,
    cmd,
    utc: new Date().toISOString(),
  };
  const checksum = frameChecksum16(JSON.stringify(payload));
  return { ...payload, checksum };
}
