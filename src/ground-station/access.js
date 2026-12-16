export const IST = Object.freeze({id: 'IST-GS-01', lat: 33.51981, lon: 73.17582, height: 500, mask: 10});
export const mountDefaults = Object.freeze({maxAz: 400, maxEl: 180, azRate: 6, elRate: 2.77, parkAz: 180, parkEl: 10});
export const stationSource = 'https://dspace.ut.ee/server/api/core/bitstreams/f1d7c1ef-acaa-4b62-94a6-58c758fed73b/content#page=7';

export function stationPasses(columns, mask) {
  const el = columns.elevation_deg;
  const passes = [];
  let open = null;
  for (let t = 0; t < el.length; t++) {
    if (el[t] >= mask && !open) {
      const start = t ? t - 1 + (mask - el[t - 1]) / (el[t] - el[t - 1]) : 0;
      open = {id: passes.length + 1, start, peak: t, partialStart: t === 0};
    }
    if (open && el[t] > el[open.peak]) open.peak = t;
    const last = t === el.length - 1;
    if (open && (el[t] < mask || last)) {
      const end = el[t] < mask ? t - 1 + (mask - el[t - 1]) / (el[t] - el[t - 1]) : t;
      passes.push({...open, end, partialEnd: last && el[t] >= mask});
      open = null;
    }
  }
  return passes;
}

const rad = Math.PI / 180;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
export const lookVector = (az, el) => [
  Math.sin(az * rad) * Math.cos(el * rad),
  Math.cos(az * rad) * Math.cos(el * rad),
  Math.sin(el * rad)
];
const skyError = (a, e, b, f) => {
  const u = lookVector(a, e), v = lookVector(b, f);
  return Math.acos(clamp(u.reduce((sum, x, k) => sum + x * v[k], 0), -1, 1)) / rad;
};
export function trackMount(previous, az, el, pointing, settings = mountDefaults, dt = 1) {
  const {maxAz, maxEl, azRate, elRate, parkAz, parkEl} = settings;
  const prior = previous ?? {az: parkAz, el: parkEl, flipped: false};
  const zenith = Math.abs(90 - el) < 1e-6;
  const options = [];
  const targetAz = zenith ? prior.az : az;
  for (const flipped of (zenith ? [prior.flipped] : [false, true])) {
    const targetEl = flipped && !zenith ? 180 - el : el;
    if (targetEl > maxEl || targetEl < 0) continue;
    const wrapped = (targetAz + (flipped && !zenith ? 180 : 0)) % 360;
    for (const a of [wrapped, wrapped + 360]) {
      if (a > maxAz) continue;
      const slew = Math.max(Math.abs(a - prior.az) / azRate, Math.abs(targetEl - prior.el) / elRate);
      options.push({a, e: targetEl, flipped, cost: slew + (flipped !== prior.flipped ? 4 : 0)});
    }
  }
  const target = pointing ? options.sort((a, b) => a.cost - b.cost)[0] : {a: parkAz, e: parkEl, flipped: false};
  const azCommand = target?.a ?? prior.az, elCommand = target?.e ?? prior.el;
  const azActual = prior.az + clamp(azCommand - prior.az, -azRate * dt, azRate * dt);
  const elActual = prior.el + clamp(elCommand - prior.el, -elRate * dt, elRate * dt);
  return {az: azActual, el: elActual, azCommand, elCommand, flipped: target?.flipped ?? prior.flipped,
    error: skyError(azActual, elActual, zenith ? prior.az : az, el),
    limited: !target || azActual !== azCommand || elActual !== elCommand, zenith};
}

export function intervals(flags, start = 0, end = flags.length - 1) {
  const found = [];
  for (let t = start; t < end; t++) {
    if (!flags[t]) continue;
    const from = t;
    while (t + 1 < end && flags[t + 1]) t++;
    found.push({start: from, end: t + 1});
  }
  return found;
}
