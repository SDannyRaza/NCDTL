// High-fidelity orbital, environmental, thermal, RF, and optical physics kernel
// for Phase C-E Digital Twin analysis (pure JS, Node-testable, zero DOM dependencies).

export const STK_CONST = Object.freeze({
  MU_KM3_S2: 398600.5,        // WGS-72 gravitational parameter (km^3/s^2)
  R_E_KM: 6378.137,           // WGS-84 equatorial radius (km)
  R_EQ_W72_KM: 6378.135,      // WGS-72 equatorial radius (km)
  R_SUN_KM: 695700,           // Solar photosphere radius (km)
  AU_KM: 149597870.7,         // Astronomical unit (km)
  J2: 1.082616e-3,
  J3: -2.53881e-6,
  J4: -1.65597e-6,
  OMEGA_EARTH_RAD_S: 7.2921150e-5,
  SOLAR_FLUX_WM2: 1361,
  EARTH_IR_WM2: 237,
  ALBEDO_COEFF: 0.30,
  P_SRP_NM2: 4.56e-6,
  C_KM_S: 299792.458,
  SIGMA_SB: 5.670374419e-8,
  EARTH_MAG_MOMENT_TM3: 7.94e15, // mu0/(4*pi) * M_E in T*m^3 (~7.94e22 A*m^2 * 1e-7)
  MU_SUN_KM3_S2: 1.3271244e11,
  MU_MOON_KM3_S2: 4902.800066,
  C22_UNNORM: 1.574460374e-6,    // EGM96 unnormalized C2,2
  S22_UNNORM: -0.903803807e-6,   // EGM96 unnormalized S2,2
});

const DEG = Math.PI / 180;
const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

// Built-in reference TLEs (standard 2-line format, valid modulo-10 checksums computed dynamically)
function withTleChecksum(line) {
  const body = line.slice(0, 68).padEnd(68, ' ');
  let sum = 0;
  for (let i = 0; i < 68; i++) {
    const ch = body[i];
    if (ch >= '0' && ch <= '9') sum += ch.charCodeAt(0) - 48;
    else if (ch === '-') sum += 1;
  }
  return body + (sum % 10);
}

export const SAMPLE_TLES = Object.freeze([
  {
    id: 'ncdtl-sso',
    label: 'NCDTL-1 SSO-564 (Synthetic Reference)',
    line1: withTleChecksum('1 99001U 26001A   26327.00000000  .00004500  00000-0  25000-3 0  9990'),
    line2: withTleChecksum('2 99001  97.6599 219.4816 0001000   0.0000   0.0000 14.99999999    10'),
    note: 'Matches the 564.008 km Sun-synchronous 15 rev/day candidate with illustrative B* = 2.5e-4.',
  },
  {
    id: 'iss-ref',
    label: 'ISS (ZARYA) LEO Reference (~418 km)',
    line1: withTleChecksum('1 25544U 98067A   26327.50000000  .00016717  00000-0  29980-3 0  9990'),
    line2: withTleChecksum('2 25544  51.6400 247.4627 0006703 130.5360 325.0288 15.49815350  9990'),
    note: 'Representative 51.6° low-altitude drag regime (synthetic epoch for classroom comparison).',
  },
  {
    id: 'leo-500',
    label: 'Baseline 500 km / 97.4° (Higher Drag)',
    line1: withTleChecksum('1 99002U 26002A   26327.00000000  .00008000  00000-0  42000-3 0  9990'),
    line2: withTleChecksum('2 99002  97.4000 219.4816 0000500   0.0000   0.0000 15.22000000    10'),
    note: 'Higher-drag 500 km CubeSat reference matching Task 02 baseline altitude.',
  },
]);

function parseFortranExp(field) {
  const s = field.trim();
  if (!s || s === '00000-0' || s === '00000+0') return 0;
  const m = s.match(/^([+-]?)(\d+)([+-]\d)$/);
  if (!m) return 0;
  const sign = m[1] === '-' ? -1 : 1;
  const mant = Number(`0.${m[2]}`);
  const exp = Number(m[3]);
  return sign * mant * Math.pow(10, exp);
}

function tleChecksumValid(line) {
  if (typeof line !== 'string' || line.length < 69) return false;
  let sum = 0;
  for (let i = 0; i < 68; i++) {
    const ch = line[i];
    if (ch >= '0' && ch <= '9') sum += ch.charCodeAt(0) - 48;
    else if (ch === '-') sum += 1;
  }
  return (sum % 10) === Number(line[68]);
}

export function parseTLE(line1Raw, line2Raw) {
  const l1 = String(line1Raw || '').trim();
  const l2 = String(line2Raw || '').trim();
  if (!l1.startsWith('1 ') || !l2.startsWith('2 ')) {
    throw new Error('TLE lines must begin with "1 " and "2 ".');
  }
  if (l1.length < 68 || l2.length < 68) {
    throw new Error('TLE lines must be at least 68 characters long.');
  }
  const noradId = l1.slice(2, 7).trim();
  const intlDesig = l1.slice(9, 17).trim();
  const epochYr2 = Number(l1.slice(18, 20));
  const epochDay = Number(l1.slice(20, 32));
  const bstar = parseFortranExp(l1.slice(53, 61));

  const inc = Number(l2.slice(8, 16));
  const raan = Number(l2.slice(17, 25));
  const e = Number(`0.${l2.slice(26, 33).trim()}`);
  const arg = Number(l2.slice(34, 42));
  const ma = Number(l2.slice(43, 51));
  const meanMotionRevDay = Number(l2.slice(52, 63));

  if (![epochYr2, epochDay, inc, raan, e, arg, ma, meanMotionRevDay].every(Number.isFinite)) {
    throw new Error('TLE contains non-numeric orbital fields.');
  }
  if (meanMotionRevDay <= 0 || e < 0 || e >= 1 || inc < 0 || inc > 180) {
    throw new Error('TLE orbital elements are out of valid near-Earth bounds.');
  }
  const year = epochYr2 < 57 ? 2000 + epochYr2 : 1900 + epochYr2;
  const epochMs = Date.UTC(year, 0, 1) + (epochDay - 1) * 86400000;
  const nRadS = meanMotionRevDay * 2 * Math.PI / 86400;
  const smaKm = Math.cbrt(STK_CONST.MU_KM3_S2 / (nRadS * nRadS));
  const altKm = smaKm - STK_CONST.R_E_KM;

  return {
    noradId,
    intlDesig,
    epochMs,
    epochIso: new Date(epochMs).toISOString().slice(0, 19),
    bstar,
    inc,
    raan,
    e,
    arg,
    ma,
    meanMotionRevDay,
    smaKm,
    altKm,
    periodMin: 1440 / meanMotionRevDay,
    checksum1Valid: tleChecksumValid(l1),
    checksum2Valid: tleChecksumValid(l2),
  };
}

// Piecewise exponential atmospheric density (Vallado Table 8-4 nominal bands, kg/m^3).
const ATMO_BANDS = [
  [0, 1.225, 8.5],
  [100, 5.297e-7, 5.8],
  [150, 2.070e-9, 22.8],
  [200, 2.789e-10, 37.1],
  [250, 7.248e-11, 45.5],
  [300, 2.418e-11, 53.6],
  [350, 9.518e-12, 58.2],
  [400, 3.725e-12, 58.2],
  [450, 1.585e-12, 60.8],
  [500, 6.967e-13, 63.8],
  [600, 1.454e-13, 71.8],
  [700, 3.614e-14, 88.7],
  [800, 1.170e-14, 124.6],
  [900, 5.245e-15, 181.1],
  [1000, 3.019e-15, 268.0],
];

export function atmosphereDensityKgM3(altKm, solarFluxFactor = 1.0) {
  if (altKm > 1600) return 0;
  const h = Math.max(0, altKm);
  let band = ATMO_BANDS[0];
  for (let i = ATMO_BANDS.length - 1; i >= 0; i--) {
    if (h >= ATMO_BANDS[i][0]) {
      band = ATMO_BANDS[i];
      break;
    }
  }
  const [h0, rho0, H] = band;
  return rho0 * Math.exp(-(h - h0) / H) * solarFluxFactor;
}

// Harris-Priester diurnal atmosphere table (Montenbruck & Gill Table 3.4, mean F10.7 ~ 150)
// [altitude km, rho_min (g/km^3 -> *1e-12 kg/m^3), rho_max (g/km^3 -> *1e-12 kg/m^3)]
const HP_TABLE = [
  [100, 497400, 497400],
  [120, 24900, 24900],
  [150, 1836, 2130],
  [180, 456.7, 636.9],
  [200, 178.9, 290.1],
  [250, 47.46, 98.48],
  [300, 16.02, 41.32],
  [350, 6.224, 19.62],
  [400, 2.570, 9.956],
  [450, 1.132, 5.291],
  [500, 0.528, 2.912],
  [550, 0.260, 1.653],
  [600, 0.134, 0.964],
  [650, 0.0725, 0.576],
  [700, 0.0414, 0.351],
  [750, 0.0250, 0.219],
  [800, 0.0160, 0.139],
  [900, 0.00795, 0.0609],
  [1000, 0.00462, 0.0303],
];

// Harris-Priester diurnal density (kg/m^3): lags solar apex by ~30 deg (~14:00 LST).
export function atmosphereDensityHarrisPriester(rKm, sunUnit, { solarFluxFactor = 1.0, bulgeExp = 4 } = {}) {
  const rMag = Math.hypot(rKm[0], rKm[1], rKm[2]);
  const altKm = rMag - STK_CONST.R_E_KM;
  if (altKm > 1100) return 0;
  const h = Math.max(100, Math.min(1000, altKm));

  let idx = 0;
  for (let i = 0; i < HP_TABLE.length - 1; i++) {
    if (h >= HP_TABLE[i][0]) idx = i;
  }
  const [h0, min0, max0] = HP_TABLE[idx];
  const [h1, min1, max1] = HP_TABLE[Math.min(HP_TABLE.length - 1, idx + 1)];
  const frac = h1 > h0 ? (h - h0) / (h1 - h0) : 0;

  // Exponential interpolation in density (kg/m^3; 1 g/km^3 = 1e-12 kg/m^3)
  const rhoMin = Math.exp(Math.log(min0) * (1 - frac) + Math.log(min1) * frac) * 1e-12;
  const rhoMax = Math.exp(Math.log(max0) * (1 - frac) + Math.log(max1) * frac) * 1e-12;
  if (altKm > 1000) {
    const tail = Math.exp(-(altKm - 1000) / 140);
    return 0.5 * (rhoMin + rhoMax) * tail * solarFluxFactor;
  }

  // Rotate sun equatorial projection east by 30 deg lag
  const lag = 30 * DEG;
  const cl = Math.cos(lag), sl = Math.sin(lag);
  const bx = sunUnit[0] * cl - sunUnit[1] * sl;
  const by = sunUnit[0] * sl + sunUnit[1] * cl;
  const bz = sunUnit[2];
  const bNorm = Math.hypot(bx, by, bz) || 1;
  const cosPsi = clamp((rKm[0] * bx + rKm[1] * by + rKm[2] * bz) / (rMag * bNorm), -1, 1);
  const cosHalf = Math.sqrt(Math.max(0, 0.5 * (1 + cosPsi)));
  const rho = rhoMin + (rhoMax - rhoMin) * Math.pow(cosHalf, bulgeExp);
  return rho * solarFluxFactor;
}

function gmstRad(ms) {
  const jd = ms / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const deg = (280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T - (T * T * T) / 38710000) % 360;
  return ((deg + 360) % 360) * DEG;
}

// Low-precision solar position in ECI (km), ~0.01 deg accuracy
export function sunPositionKm(ms) {
  const d = ms / 86400000 + 2440587.5 - 2451545;
  const g = ((357.529 + 0.98560028 * d) % 360) * DEG;
  const L = ((280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) % 360) * DEG;
  const ep = (23.439 - 0.00000036 * d) * DEG;
  const rAu = 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g);
  const rKm = rAu * STK_CONST.AU_KM;
  return [rKm * Math.cos(L), rKm * Math.cos(ep) * Math.sin(L), rKm * Math.sin(ep) * Math.sin(L)];
}

// Low-precision lunar position in ECI (km), ~0.3 deg accuracy (Montenbruck & Gill Sec 3.3.2)
export function moonPositionKm(ms) {
  const T = (ms / 86400000 + 2440587.5 - 2451545) / 36525;
  const L0 = (218.31617 + 481267.88088 * T) * DEG;
  const M = (134.96292 + 477198.86753 * T) * DEG;
  const Mp = (357.52543 + 35999.04944 * T) * DEG;
  const F = (93.27283 + 483202.01873 * T) * DEG;
  const D = (297.85027 + 445267.11135 * T) * DEG;
  const lon = L0 + (6.289 * Math.sin(M) - 1.274 * Math.sin(M - 2 * D) + 0.658 * Math.sin(2 * D) + 0.214 * Math.sin(2 * M) - 0.186 * Math.sin(Mp)) * DEG;
  const lat = (5.128 * Math.sin(F) + 0.281 * Math.sin(M + F) + 0.278 * Math.sin(M - F) + 0.173 * Math.sin(2 * D - F)) * DEG;
  const rKm = 385000.56 - 20905.35 * Math.cos(M) - 3699.11 * Math.cos(2 * D - M) - 2955.97 * Math.cos(2 * D) - 569.92 * Math.cos(2 * M);
  const ep = (23.439291 - 0.0130042 * T) * DEG;
  const cl = Math.cos(lat), sl = Math.sin(lat);
  const xEcl = rKm * cl * Math.cos(lon);
  const yEcl = rKm * cl * Math.sin(lon);
  const zEcl = rKm * sl;
  return [xEcl, yEcl * Math.cos(ep) - zEcl * Math.sin(ep), yEcl * Math.sin(ep) + zEcl * Math.cos(ep)];
}

// Point-mass 3rd-body tidal acceleration (km/s^2)
export function thirdBodyAccelKmS2(rKm, bodyKm, muBody) {
  const dx = bodyKm[0] - rKm[0];
  const dy = bodyKm[1] - rKm[1];
  const dz = bodyKm[2] - rKm[2];
  const d2 = dx * dx + dy * dy + dz * dz;
  const d3 = d2 * Math.sqrt(d2);
  const b2 = bodyKm[0] * bodyKm[0] + bodyKm[1] * bodyKm[1] + bodyKm[2] * bodyKm[2];
  const b3 = b2 * Math.sqrt(b2);
  return [
    muBody * (dx / d3 - bodyKm[0] / b3),
    muBody * (dy / d3 - bodyKm[1] / b3),
    muBody * (dz / d3 - bodyKm[2] / b3),
  ];
}

// Triaxial Earth equatorial ellipticity C22/S22 perturbation in ECI (km/s^2)
export function tesseralC22S22AccelKmS2(rEci, ms) {
  const theta = gmstRad(ms);
  const ct = Math.cos(theta), st = Math.sin(theta);
  // Rotate ECI -> ECEF
  const x = ct * rEci[0] + st * rEci[1];
  const y = -st * rEci[0] + ct * rEci[1];
  const z = rEci[2];
  const r2 = x * x + y * y + z * z;
  const r = Math.sqrt(r2);
  const r7 = r2 * r2 * r2 * r;
  const Re2 = STK_CONST.R_EQ_W72_KM * STK_CONST.R_EQ_W72_KM;
  const mu = STK_CONST.MU_KM3_S2;
  const c22 = STK_CONST.C22_UNNORM, s22 = STK_CONST.S22_UNNORM;

  const xyTerm = c22 * (x * x - y * y) + 2 * s22 * x * y;
  const pref = 3 * mu * Re2 / r7;
  const axF = pref * (2 * (c22 * x + s22 * y) * r2 - 5 * x * xyTerm);
  const ayF = pref * (2 * (s22 * x - c22 * y) * r2 - 5 * y * xyTerm);
  const azF = pref * (-5 * z * xyTerm);

  // Rotate ECEF -> ECI
  return [ct * axF - st * ayF, st * axF + ct * ayF, azF];
}

// Conical Umbra / Penumbra eclipse fraction (nu = 1 sunlit, 0 < nu < 1 penumbra, 0 umbra).
export function eclipseFactor(rKm, sunUnit) {
  const sVec = [
    sunUnit[0] * STK_CONST.AU_KM,
    sunUnit[1] * STK_CONST.AU_KM,
    sunUnit[2] * STK_CONST.AU_KM,
  ];
  const sr = [sVec[0] - rKm[0], sVec[1] - rKm[1], sVec[2] - rKm[2]];
  const rMag = Math.hypot(rKm[0], rKm[1], rKm[2]);
  const srMag = Math.hypot(sr[0], sr[1], sr[2]);
  if (!(rMag > STK_CONST.R_E_KM) || !(srMag > 0)) return { nu: 0, state: 'Umbra' };

  const a = Math.asin(clamp(STK_CONST.R_SUN_KM / srMag, 0, 1));
  const b = Math.asin(clamp(STK_CONST.R_E_KM / rMag, 0, 1));
  const cosC = clamp(-dot(rKm, sr) / (rMag * srMag), -1, 1);
  const c = Math.acos(cosC);

  if (a + b <= c) return { nu: 1, state: 'Sunlit' };
  if (c <= Math.abs(b - a)) {
    if (b >= a) return { nu: 0, state: 'Umbra' };
    const areaFrac = 1 - (b * b) / (a * a);
    return { nu: clamp(areaFrac, 0, 1), state: 'Penumbra' };
  }
  const x = (c * c + a * a - b * b) / (2 * c);
  const y = Math.sqrt(Math.max(0, a * a - x * x));
  const area =
    a * a * Math.acos(clamp(x / a, -1, 1)) +
    b * b * Math.acos(clamp((c - x) / b, -1, 1)) -
    c * y;
  const nu = clamp(1 - area / (Math.PI * a * a), 0, 1);
  return { nu, state: nu >= 0.9999 ? 'Sunlit' : nu <= 0.0001 ? 'Umbra' : 'Penumbra' };
}

// Gravitational acceleration in km/s^2: 2-body + J2 + J3 + J4 zonal harmonics.
export function gravityAccelKmS2(r) {
  const { MU_KM3_S2: mu, R_EQ_W72_KM: Re, J2, J3, J4 } = STK_CONST;
  const x = r[0], y = r[1], z = r[2];
  const r2 = x * x + y * y + z * z;
  const rMag = Math.sqrt(r2);
  const invR = 1 / rMag;
  const invR3 = invR / r2;
  const zr = z * invR;
  const zr2 = zr * zr;
  const reR2 = (Re * Re) / r2;

  const base = -mu * invR3;
  // Exact Cartesian J2, J3, J4 accelerations (Vallado Eq. 8-22..8-24 / Montenbruck & Gill Eq. 3.30-3.32)
  const p2 = -1.5 * J2 * mu * (Re * Re) / (r2 * r2 * rMag);
  const axJ2 = p2 * x * (1 - 5 * zr2);
  const ayJ2 = p2 * y * (1 - 5 * zr2);
  const azJ2 = p2 * z * (3 - 5 * zr2);

  const j3FactorXY = -2.5 * J3 * mu * (Re * Re * Re) / (r2 * r2 * rMag * rMag) * (3 - 7 * zr2) * zr;
  const j3FactorZ = -0.5 * J3 * mu * (Re * Re * Re) / (r2 * r2 * rMag) * (30 * zr2 - 35 * zr2 * zr2 - 3);

  const p4 = 0.625 * J4 * mu * Math.pow(Re, 4) / (r2 * r2 * r2 * rMag);
  const axJ4 = p4 * x * (3 - 42 * zr2 + 63 * zr2 * zr2);
  const ayJ4 = p4 * y * (3 - 42 * zr2 + 63 * zr2 * zr2);
  const azJ4 = p4 * z * (15 - 70 * zr2 + 63 * zr2 * zr2);

  return [
    base * x + axJ2 + j3FactorXY * x + axJ4,
    base * y + ayJ2 + j3FactorXY * y + ayJ4,
    base * z + azJ2 + j3FactorZ + azJ4,
  ];
}

function approxSunUnit(ms) {
  const d = ms / 86400000 + 2440587.5 - 2451545;
  const g = ((357.529 + 0.98560028 * d) % 360) * DEG;
  const L = ((280.459 + 0.98564736 * d + 1.915 * Math.sin(g) + 0.020 * Math.sin(2 * g)) % 360) * DEG;
  const ep = (23.439 - 0.00000036 * d) * DEG;
  return [Math.cos(L), Math.cos(ep) * Math.sin(L), Math.sin(ep) * Math.sin(L)];
}

// High-precision Cowell propagator supporting:
// - Gravity: 2-body + J2-J4 + optional C22/S22 tesseral + optional Sun/Moon 3rd-body
// - Atmosphere: Vallado exponential or Harris-Priester diurnal bulge
// - Integrator: fixed-step RK4 or adaptive RK45 (Dormand-Prince 5(4))
export function propagateHPOP(r0, v0, {
  epochMs = Date.UTC(2026, 10, 23),
  durationS = 86400,
  dt = 20,
  sampleEveryS = 300,
  massKg = 1.171,
  dragAreaM2 = 0.01135,
  cd = 2.2,
  srpAreaM2 = 0.01135,
  cr = 1.3,
  solarFluxFactor = 1.0,
  atmoModel = 'exponential',
  integrator = 'rk4',
  includeTesseral = false,
  includeThirdBody = false,
  relTol = 1e-7,
  absTol = 1e-9,
} = {}) {
  const ballistic = cd * dragAreaM2 / Math.max(0.05, massKg); // m^2/kg
  const srpFactor = cr * srpAreaM2 / Math.max(0.05, massKg);  // m^2/kg
  const wE = STK_CONST.OMEGA_EARTH_RAD_S;

  const densityAt = (r, sunUnit) => (
    atmoModel === 'harris-priester'
      ? atmosphereDensityHarrisPriester(r, sunUnit, { solarFluxFactor })
      : atmosphereDensityKgM3(Math.hypot(r[0], r[1], r[2]) - STK_CONST.R_E_KM, solarFluxFactor)
  );

  const accel = (r, v, tS) => {
    const ms = epochMs + tS * 1000;
    const g = gravityAccelKmS2(r);
    let ax = g[0], ay = g[1], az = g[2];

    if (includeTesseral) {
      const t22 = tesseralC22S22AccelKmS2(r, ms);
      ax += t22[0]; ay += t22[1]; az += t22[2];
    }

    const sunVec = includeThirdBody ? sunPositionKm(ms) : null;
    const sun = sunVec
      ? (() => { const m = Math.hypot(sunVec[0], sunVec[1], sunVec[2]); return [sunVec[0] / m, sunVec[1] / m, sunVec[2] / m]; })()
      : approxSunUnit(ms);

    if (includeThirdBody) {
      const as = thirdBodyAccelKmS2(r, sunVec, STK_CONST.MU_SUN_KM3_S2);
      const am = thirdBodyAccelKmS2(r, moonPositionKm(ms), STK_CONST.MU_MOON_KM3_S2);
      ax += as[0] + am[0]; ay += as[1] + am[1]; az += as[2] + am[2];
    }

    // Atmospheric drag in co-rotating atmosphere
    const rho = densityAt(r, sun);
    if (rho > 0) {
      const vrelX = v[0] + wE * r[1];
      const vrelY = v[1] - wE * r[0];
      const vrelZ = v[2];
      const vrelKmS = Math.hypot(vrelX, vrelY, vrelZ);
      const dragScale = -0.5 * rho * ballistic * vrelKmS * 1e3;
      ax += dragScale * vrelX;
      ay += dragScale * vrelY;
      az += dragScale * vrelZ;
    }

    // Conical SRP (direction opposite Sun)
    const { nu } = eclipseFactor(r, sun);
    if (nu > 0) {
      const srpKmS2 = -nu * STK_CONST.P_SRP_NM2 * srpFactor * 1e-3;
      ax += srpKmS2 * sun[0];
      ay += srpKmS2 * sun[1];
      az += srpKmS2 * sun[2];
    }
    return [ax, ay, az];
  };

  let r = [r0[0], r0[1], r0[2]];
  let v = [v0[0], v0[1], v0[2]];
  const out = [];
  const stepRecord = (t) => {
    const rMag = Math.hypot(r[0], r[1], r[2]);
    const altKm = rMag - STK_CONST.R_E_KM;
    const sun = approxSunUnit(epochMs + t * 1000);
    const ec = eclipseFactor(r, sun);
    out.push({
      t,
      r: [r[0], r[1], r[2]],
      v: [v[0], v[1], v[2]],
      altKm,
      speedKmS: Math.hypot(v[0], v[1], v[2]),
      nu: ec.nu,
      eclipseState: ec.state,
      rhoKgM3: densityAt(r, sun),
    });
  };

  let stepsAccepted = 0;
  let stepsRejected = 0;
  stepRecord(0);
  let nextSample = sampleEveryS;

  if (integrator === 'rk45') {
    // Dormand-Prince 5(4) adaptive step controller
    let t = 0;
    let h = Math.max(5, Math.min(dt, 60));
    const maxStep = 120, minStep = 1;
    const add = (a, b, s) => [a[0] + s * b[0], a[1] + s * b[1], a[2] + s * b[2]];
    const comb = (base, terms) => {
      const res = [base[0], base[1], base[2]];
      for (const [c, k] of terms) { res[0] += c * k[0]; res[1] += c * k[1]; res[2] += c * k[2]; }
      return res;
    };
    while (t < durationS - 1e-6) {
      if (t + h > durationS) h = durationS - t;
      const k1r = v, k1v = accel(r, v, t);
      const r2 = add(r, k1r, h * 0.2), v2 = add(v, k1v, h * 0.2);
      const k2r = v2, k2v = accel(r2, v2, t + h * 0.2);
      const r3 = comb(r, [[h * 3 / 40, k1r], [h * 9 / 40, k2r]]), v3 = comb(v, [[h * 3 / 40, k1v], [h * 9 / 40, k2v]]);
      const k3r = v3, k3v = accel(r3, v3, t + h * 0.3);
      const r4 = comb(r, [[h * 44 / 45, k1r], [-h * 56 / 15, k2r], [h * 32 / 9, k3r]]), v4 = comb(v, [[h * 44 / 45, k1v], [-h * 56 / 15, k2v], [h * 32 / 9, k3v]]);
      const k4r = v4, k4v = accel(r4, v4, t + h * 0.8);
      const r5 = comb(r, [[h * 19372 / 6561, k1r], [-h * 25360 / 2187, k2r], [h * 64448 / 6561, k3r], [-h * 212 / 729, k4r]]);
      const v5 = comb(v, [[h * 19372 / 6561, k1v], [-h * 25360 / 2187, k2v], [h * 64448 / 6561, k3v], [-h * 212 / 729, k4v]]);
      const k5r = v5, k5v = accel(r5, v5, t + h * (8 / 9));
      const r6 = comb(r, [[h * 9017 / 3168, k1r], [-h * 355 / 33, k2r], [h * 46732 / 5247, k3r], [h * 49 / 176, k4r], [-h * 5103 / 18656, k5r]]);
      const v6 = comb(v, [[h * 9017 / 3168, k1v], [-h * 355 / 33, k2v], [h * 46732 / 5247, k3v], [h * 49 / 176, k4v], [-h * 5103 / 18656, k5v]]);
      const k6r = v6, k6v = accel(r6, v6, t + h);

      const rNext = comb(r, [[h * 35 / 384, k1r], [h * 500 / 1113, k3r], [h * 125 / 192, k4r], [-h * 2187 / 6784, k5r], [h * 11 / 84, k6r]]);
      const vNext = comb(v, [[h * 35 / 384, k1v], [h * 500 / 1113, k3v], [h * 125 / 192, k4v], [-h * 2187 / 6784, k5v], [h * 11 / 84, k6v]]);
      const k7r = vNext, k7v = accel(rNext, vNext, t + h);

      const rErr = [0, 1, 2].map(i => h * (71 / 57600 * k1r[i] - 71 / 16695 * k3r[i] + 71 / 1920 * k4r[i] - 17253 / 339200 * k5r[i] + 22 / 525 * k6r[i] - 1 / 40 * k7r[i]));
      const vErr = [0, 1, 2].map(i => h * (71 / 57600 * k1v[i] - 71 / 16695 * k3v[i] + 71 / 1920 * k4v[i] - 17253 / 339200 * k5v[i] + 22 / 525 * k6v[i] - 1 / 40 * k7v[i]));
      let errRatio = 0;
      for (let i = 0; i < 3; i++) {
        errRatio = Math.max(errRatio, Math.abs(rErr[i]) / (absTol + relTol * Math.abs(rNext[i])));
        errRatio = Math.max(errRatio, Math.abs(vErr[i]) / (absTol + relTol * Math.abs(vNext[i])));
      }

      if (errRatio <= 1 || h <= minStep + 1e-6) {
        t += h;
        r = rNext;
        v = vNext;
        stepsAccepted++;
        while (nextSample <= t + 1e-6 && nextSample <= durationS) {
          stepRecord(t);
          nextSample += sampleEveryS;
        }
        if (Math.hypot(r[0], r[1], r[2]) <= STK_CONST.R_E_KM + 120) break;
      } else {
        stepsRejected++;
      }
      const scale = errRatio === 0 ? 2.0 : clamp(0.9 * Math.pow(errRatio, -0.2), 0.25, 2.0);
      h = clamp(h * scale, minStep, maxStep);
    }
    if (out.at(-1).t < durationS - 1e-3) stepRecord(t);
    out.meta = { integrator, atmoModel, includeTesseral, includeThirdBody, stepsAccepted, stepsRejected };
    return out;
  }

  const nSteps = Math.max(1, Math.ceil(durationS / dt));
  for (let s = 1; s <= nSteps; s++) {
    const tPrev = (s - 1) * dt;
    const h = Math.min(dt, durationS - tPrev);
    if (h <= 0) break;

    const k1r = v, k1v = accel(r, v, tPrev);
    const r2 = [r[0] + 0.5 * h * k1r[0], r[1] + 0.5 * h * k1r[1], r[2] + 0.5 * h * k1r[2]];
    const v2 = [v[0] + 0.5 * h * k1v[0], v[1] + 0.5 * h * k1v[1], v[2] + 0.5 * h * k1v[2]];
    const k2r = v2, k2v = accel(r2, v2, tPrev + 0.5 * h);

    const r3 = [r[0] + 0.5 * h * k2r[0], r[1] + 0.5 * h * k2r[1], r[2] + 0.5 * h * k2r[2]];
    const v3 = [v[0] + 0.5 * h * k2v[0], v[1] + 0.5 * h * k2v[1], v[2] + 0.5 * h * k2v[2]];
    const k3r = v3, k3v = accel(r3, v3, tPrev + 0.5 * h);

    const r4 = [r[0] + h * k3r[0], r[1] + h * k3r[1], r[2] + h * k3r[2]];
    const v4 = [v[0] + h * k3v[0], v[1] + h * k3v[1], v[2] + h * k3v[2]];
    const k4r = v4, k4v = accel(r4, v4, tPrev + h);

    r = [
      r[0] + (h / 6) * (k1r[0] + 2 * k2r[0] + 2 * k3r[0] + k4r[0]),
      r[1] + (h / 6) * (k1r[1] + 2 * k2r[1] + 2 * k3r[1] + k4r[1]),
      r[2] + (h / 6) * (k1r[2] + 2 * k2r[2] + 2 * k3r[2] + k4r[2]),
    ];
    v = [
      v[0] + (h / 6) * (k1v[0] + 2 * k2v[0] + 2 * k3v[0] + k4v[0]),
      v[1] + (h / 6) * (k1v[1] + 2 * k2v[1] + 2 * k3v[1] + k4v[1]),
      v[2] + (h / 6) * (k1v[2] + 2 * k2v[2] + 2 * k3v[2] + k4v[2]),
    ];
    stepsAccepted++;
    const tNow = tPrev + h;
    if (tNow + 1e-6 >= nextSample || s === nSteps) {
      stepRecord(tNow);
      nextSample += sampleEveryS;
    }
    if (Math.hypot(r[0], r[1], r[2]) <= STK_CONST.R_E_KM + 120) break;
  }
  out.meta = { integrator, atmoModel, includeTesseral, includeThirdBody, stepsAccepted, stepsRejected };
  return out;
}

// FCC 5-year / IADC 25-year orbital deorbit lifetime estimator using Harris-Priester mean density.
export function estimateDeorbitLifetime({
  altKm = 500,
  massKg = 1.171,
  dragAreaM2 = 0.01135,
  extraSailAreaM2 = 0,
  cd = 2.2,
  solarFluxFactor = 1.0,
  maxYears = 100,
} = {}) {
  const totalAreaM2 = dragAreaM2 + Math.max(0, extraSailAreaM2);
  const ballistic = (cd * totalAreaM2) / Math.max(0.05, massKg);
  const muM3S2 = STK_CONST.MU_KM3_S2 * 1e9;
  const dtDays = 10;
  const dtS = dtDays * 86400;
  const maxSteps = Math.ceil((maxYears * 365.25) / dtDays);

  let hKm = Math.max(125, altKm);
  let days = 0;
  let reentered = false;
  const profile = [[0, hKm]];
  for (let s = 1; s <= maxSteps; s++) {
    // Mean diurnal Harris-Priester density sampled between min and max
    const hClamped = Math.max(100, Math.min(1000, hKm));
    let idx = 0;
    for (let i = 0; i < HP_TABLE.length - 1; i++) {
      if (hClamped >= HP_TABLE[i][0]) idx = i;
    }
    const [h0, min0, max0] = HP_TABLE[idx];
    const [h1, min1, max1] = HP_TABLE[Math.min(HP_TABLE.length - 1, idx + 1)];
    const frac = h1 > h0 ? (hClamped - h0) / (h1 - h0) : 0;
    const rhoMin = Math.exp(Math.log(min0) * (1 - frac) + Math.log(min1) * frac) * 1e-12;
    const rhoMax = Math.exp(Math.log(max0) * (1 - frac) + Math.log(max1) * frac) * 1e-12;
    const rhoMean = (0.55 * rhoMin + 0.45 * rhoMax) * solarFluxFactor;

    const aM = (STK_CONST.R_E_KM + hKm) * 1000;
    const daM = -rhoMean * ballistic * Math.sqrt(muM3S2 * aM) * dtS;
    hKm += daM / 1000;
    days += dtDays;
    if (hKm <= 120) {
      hKm = 120;
      reentered = true;
      profile.push([days / 365.25, hKm]);
      break;
    }
    if (s % 18 === 0 || s === maxSteps) profile.push([days / 365.25, hKm]);
  }
  const years = days / 365.25;
  return {
    days,
    years,
    reentered,
    fcc5YrCompliant: reentered && years <= 5,
    iadc25YrCompliant: reentered && years <= 25,
    ballistic,
    totalAreaM2,
    profile,
  };
}

// Orbital thermal environment: Direct solar + Earth Albedo + Earth IR (W/m^2).
export function orbitalThermalFlux(rKm, sunUnit, nu, albedoCoeff = STK_CONST.ALBEDO_COEFF, earthIrWm2 = STK_CONST.EARTH_IR_WM2) {
  const rMag = Math.hypot(rKm[0], rKm[1], rKm[2]);
  const ratio = clamp(STK_CONST.R_E_KM / Math.max(STK_CONST.R_E_KM, rMag), 0, 1);
  const viewFactor = ratio * ratio;
  const rHat = [rKm[0] / rMag, rKm[1] / rMag, rKm[2] / rMag];
  const sunCos = Math.max(0, dot(rHat, sunUnit));
  const solarWm2 = STK_CONST.SOLAR_FLUX_WM2 * nu;
  const albedoWm2 = albedoCoeff * STK_CONST.SOLAR_FLUX_WM2 * viewFactor * sunCos;
  const earthIrEffWm2 = earthIrWm2 * viewFactor;
  return {
    solarWm2,
    albedoWm2,
    earthIrWm2: earthIrEffWm2,
    totalEnvWm2: solarWm2 + albedoWm2 + earthIrEffWm2,
    viewFactor,
    sunCos,
  };
}

// 5-node coupled thermal balance step (temperatures in K, returns next K).
export function multiNodeThermalStep(
  tempsK,
  env,
  { solarW = 0.6, structureW = 0.5, batteryW = 0.15, cameraW = 0.3, obcW = 0.45 } = {},
  dt = 1,
) {
  const { solar, structure, battery, camera, obc } = tempsK;
  const sigma = STK_CONST.SIGMA_SB;
  const spaceK4 = 3 ** 4;

  // Absorbed environmental heat (W) on representative 1U areas (alpha=0.65 solar/albedo, eps=0.82 IR)
  // Projected sunlit face ~0.010 m^2; Earth-facing effective albedo/IR area ~0.020 m^2.
  const qPanelEnv = 0.65 * env.solarWm2 * 0.010 + (0.65 * env.albedoWm2 + 0.82 * env.earthIrWm2) * 0.016;
  const qStructEnv = 0.55 * env.solarWm2 * 0.004 + (0.55 * env.albedoWm2 + 0.80 * env.earthIrWm2) * 0.010;

  // Radiation to deep space (W) using matched 1U effective radiating areas
  const radPanel = 0.82 * sigma * 0.022 * (solar ** 4 - spaceK4);
  const radStruct = 0.80 * sigma * 0.012 * (structure ** 4 - spaceK4);

  // Inter-node conductances (W/K)
  const cPanelStruct = 0.25 * (solar - structure);
  const cStructBatt = 0.14 * (structure - battery);
  const cStructCam = 0.18 * (structure - camera);
  const cStructObc = 0.22 * (structure - obc);

  // Thermal capacitances (J/K)
  const next = {
    solar: solar + (qPanelEnv + solarW - radPanel - cPanelStruct) * dt / 60,
    structure: structure + (qStructEnv + structureW + cPanelStruct - cStructBatt - cStructCam - cStructObc - radStruct) * dt / 120,
    battery: battery + (batteryW + cStructBatt) * dt / 80,
    camera: camera + (cameraW + cStructCam) * dt / 70,
    obc: obc + (obcW + cStructObc) * dt / 55,
  };
  return {
    ...next,
    radTotalW: radPanel + radStruct,
    qEnvW: qPanelEnv + qStructEnv,
  };
}

function rotateEciToBody(q, vEci) {
  // q is body-to-ECI scalar-first [w, x, y, z]; conjugate rotates ECI -> body
  const [w, x, y, z] = q;
  const ux = -x, uy = -y, uz = -z;
  const tx = 2 * (uy * vEci[2] - uz * vEci[1]);
  const ty = 2 * (uz * vEci[0] - ux * vEci[2]);
  const tz = 2 * (ux * vEci[1] - uy * vEci[0]);
  return [
    vEci[0] + w * tx + (uy * tz - uz * ty),
    vEci[1] + w * ty + (uz * tx - ux * tz),
    vEci[2] + w * tz + (ux * ty - uy * tx),
  ];
}

// Environmental disturbance torques in body frame (N*m) for a 1U spacecraft.
export function disturbanceTorques(rKm, vKmS, qBodyToEci, sunUnit, {
  inertia = [[0.0022, 0, 0], [0, 0.0022, 0], [0, 0, 0.0019]],
  cd = 2.2,
  areaM2 = 0.01135,
  cpOffsetM = [0.008, 0.006, 0.005],
  cr = 1.3,
  residualDipoleAm2 = [0.001, 0.001, 0.001],
  solarFluxFactor = 1.0,
} = {}) {
  const rMag = Math.hypot(rKm[0], rKm[1], rKm[2]);
  const altKm = rMag - STK_CONST.R_E_KM;
  const rb = rotateEciToBody(qBodyToEci, rKm);
  const vb = rotateEciToBody(qBodyToEci, vKmS);
  const sb = rotateEciToBody(qBodyToEci, sunUnit);

  // 1) Gravity-gradient torque: 3*mu / r^5 * (r_b x J*r_b)
  const Jr = [
    inertia[0][0] * rb[0] + inertia[0][1] * rb[1] + inertia[0][2] * rb[2],
    inertia[1][0] * rb[0] + inertia[1][1] * rb[1] + inertia[1][2] * rb[2],
    inertia[2][0] * rb[0] + inertia[2][1] * rb[1] + inertia[2][2] * rb[2],
  ];
  const ggScale = 3 * STK_CONST.MU_KM3_S2 / Math.pow(rMag, 5);
  const gg = cross(rb, Jr).map(x => x * ggScale);

  // 2) Aerodynamic drag torque
  const rho = atmosphereDensityKgM3(altKm, solarFluxFactor);
  const vMagMS = Math.hypot(vb[0], vb[1], vb[2]) * 1000;
  const fAeroMag = 0.5 * rho * vMagMS * vMagMS * cd * areaM2;
  const vHat = vMagMS > 0 ? vb.map(x => -x * 1000 / vMagMS) : [0, 0, 0];
  const aero = cross(cpOffsetM, vHat.map(x => x * fAeroMag));

  // 3) SRP torque
  const { nu } = eclipseFactor(rKm, sunUnit);
  const fSrpMag = nu * STK_CONST.P_SRP_NM2 * cr * areaM2;
  const srp = cross(cpOffsetM, sb.map(x => -x * fSrpMag));

  // 4) Residual magnetic dipole torque (tilted/centered Earth dipole approximation in ECI)
  const rHat = [rKm[0] / rMag, rKm[1] / rMag, rKm[2] / rMag];
  const mE = [0, 0, -STK_CONST.EARTH_MAG_MOMENT_TM3]; // approx along -Z
  const mDotR = dot(mE, rHat);
  const rM3 = Math.pow(rMag * 1000, 3);
  const bEci = [
    (3 * mDotR * rHat[0] - mE[0]) / rM3,
    (3 * mDotR * rHat[1] - mE[1]) / rM3,
    (3 * mDotR * rHat[2] - mE[2]) / rM3,
  ];
  const bBody = rotateEciToBody(qBodyToEci, bEci);
  const mag = cross(residualDipoleAm2, bBody);

  const total = [0, 1, 2].map(i => gg[i] + aero[i] + srp[i] + mag[i]);
  return {
    gg, aero, srp, mag, total,
    ggUm: Math.hypot(...gg) * 1e6,
    aeroUm: Math.hypot(...aero) * 1e6,
    srpUm: Math.hypot(...srp) * 1e6,
    magUm: Math.hypot(...mag) * 1e6,
    totalUm: Math.hypot(...total) * 1e6,
    bFieldUt: Math.hypot(...bBody) * 1e6,
  };
}

// ITU-R P.838-3 specific rain attenuation coefficients [freqGHz, kH, alphaH, kV, alphaV]
const ITUR_P838 = [
  [0.437, 0.000018, 0.85, 0.000016, 0.84],
  [1.0, 0.0000259, 0.9691, 0.0000308, 0.8592],
  [2.2, 0.000142, 1.078, 0.000126, 1.02],
  [4.0, 0.0001071, 1.6009, 0.0002461, 1.2476],
  [8.2, 0.00462, 1.281, 0.00412, 1.244],
  [12.0, 0.02386, 1.1825, 0.02455, 1.1216],
  [20.0, 0.09164, 1.0568, 0.09611, 0.9847],
  [30.0, 0.2403, 0.9485, 0.2291, 0.9129],
];

// ITU-R P.618-13 / P.838-3 / P.839-4 slant-path rain & approximate P.676 gaseous attenuation
export function ituRainAndGasLoss({
  freqMHz = 437,
  elevDeg = 20,
  rainRateMmH = 0,
  stationLatDeg = 33.52,
  stationAltKm = 0.5,
} = {}) {
  const fGHz = clamp(freqMHz / 1000, 0.437, 30);
  const elDeg = clamp(elevDeg, 5, 90);
  const elRad = elDeg * DEG;
  const sinEl = Math.sin(elRad);
  const cosEl = Math.cos(elRad);
  const ReEff = 8500; // Effective Earth radius for tropospheric path (km)

  // Interpolate P.838-3 coefficients in log-log space
  let idx = 0;
  for (let i = 0; i < ITUR_P838.length - 1; i++) {
    if (fGHz >= ITUR_P838[i][0]) idx = i;
  }
  const b0 = ITUR_P838[idx], b1 = ITUR_P838[Math.min(ITUR_P838.length - 1, idx + 1)];
  const w = b1[0] > b0[0] ? (Math.log(fGHz) - Math.log(b0[0])) / (Math.log(b1[0]) - Math.log(b0[0])) : 0;
  const kH = Math.exp(Math.log(b0[1]) * (1 - w) + Math.log(b1[1]) * w);
  const aH = b0[2] * (1 - w) + b1[2] * w;
  const kV = Math.exp(Math.log(b0[3]) * (1 - w) + Math.log(b1[3]) * w);
  const aV = b0[4] * (1 - w) + b1[4] * w;
  const kCirc = 0.5 * (kH + kV);
  const aCirc = (kH * aH + kV * aV) / (2 * kCirc);

  // ITU-R P.839-4 effective rain height h_R (km)
  const absLat = Math.abs(stationLatDeg);
  const hR = absLat <= 23 ? 5.0 : Math.max(1.5, 5.0 - 0.075 * (absLat - 23));
  const deltaH = Math.max(0, hR - stationAltKm);

  // Slant-path length L_s and horizontal projection L_G (km)
  const lsKm = elDeg >= 5
    ? deltaH / sinEl
    : (2 * deltaH) / (Math.sqrt(sinEl * sinEl + (2 * deltaH) / ReEff) + sinEl);
  const lgKm = lsKm * cosEl;

  // Specific attenuation gamma_R (dB/km) and P.618-13 effective path reduction
  let rainLossDb = 0;
  let effectivePathKm = lsKm;
  if (rainRateMmH > 0 && deltaH > 0) {
    const gammaR = kCirc * Math.pow(rainRateMmH, aCirc);
    const r001 = 1 / (1 + 0.78 * Math.sqrt((lgKm * gammaR) / fGHz) - 0.38 * (1 - Math.exp(-2 * lgKm)));
    const zetaRad = Math.atan(deltaH / Math.max(0.01, lgKm * r001));
    const lrKm = zetaRad > elRad ? (lgKm * r001) / cosEl : deltaH / sinEl;
    const chi = absLat >= 36 ? 0 : 36 - absLat;
    const v001 = 1 / (1 + Math.sqrt(sinEl) * (31 * (1 - Math.exp(-elDeg / (1 + chi))) * (Math.sqrt(lrKm * gammaR) / (fGHz * fGHz)) - 0.45));
    effectivePathKm = Math.max(0.05, lrKm * v001);
    rainLossDb = Math.max(0, gammaR * effectivePathKm);
  }

  // Approximate ITU-R P.676 zenith gaseous attenuation (O2 + H2O lines) scaled by airmass
  const zenithO2 = 0.032 * Math.pow(Math.min(fGHz, 12) / 2.2, 0.25) + (fGHz > 10 ? 0.008 * (fGHz - 10) : 0);
  const zenithH2O = 0.004 * Math.pow(fGHz, 1.45) + (fGHz > 18 ? 0.09 * Math.exp(-Math.pow(fGHz - 22.2, 2) / 14) : 0);
  const gasLossDb = (zenithO2 + zenithH2O) / sinEl;

  return {
    freqGHz: fGHz,
    rainHeightKm: hR,
    slantPathKm: lsKm,
    effectivePathKm,
    rainLossDb,
    gasLossDb,
    totalAtmLossDb: rainLossDb + gasLossDb,
    kCirc,
    aCirc,
  };
}

// Calibrated RF pass physics: Doppler shift, off-axis antenna pattern, atmospheric/rain loss, FEC gain.
export function rfPassPhysics({
  freqMHz = 437,
  rangeKm = 1000,
  rangeRateKmS = 0,
  elevDeg = 20,
  offAxisDeg = 0,
  txDbm = 27,
  scPeakGainDbi = 2.0,
  scHalfBeamDeg = 60,
  gsGainDbi = 12,
  noiseK = 260,
  rateBps = 9600,
  reqEbNoDb = 8,
  rainRateMmH = 0,
  fecMode = 'none',
  polLossDb = 1.5,
  miscLossDb = 1.5,
  useItu = false,
  stationLatDeg = 33.52,
  stationAltKm = 0.5,
} = {}) {
  const dopplerHz = -(freqMHz * 1e6) * (rangeRateKmS / STK_CONST.C_KM_S);
  const receivedFreqMHz = freqMHz + dopplerHz / 1e6;
  const fsplDb = 32.44 + 20 * Math.log10(Math.max(1, freqMHz)) + 20 * Math.log10(Math.max(1, rangeKm));

  // Cosine-power patch antenna roll-off (realistic smooth off-axis falloff capped at -25 dB)
  const cosTheta = Math.cos(clamp(Math.abs(offAxisDeg), 0, 179) * DEG);
  const beamFactor = Math.max(0.1, Math.min(1, scHalfBeamDeg / 90));
  const scGainDbi = cosTheta > 0
    ? scPeakGainDbi + Math.max(-25, 10 * (1 / beamFactor) * Math.log10(cosTheta))
    : scPeakGainDbi - 25;

  let atmLossDb, rainLossDb, gasLossDb, slantPathKm;
  if (useItu) {
    const itu = ituRainAndGasLoss({ freqMHz, elevDeg, rainRateMmH, stationLatDeg, stationAltKm });
    atmLossDb = itu.totalAtmLossDb;
    rainLossDb = itu.rainLossDb;
    gasLossDb = itu.gasLossDb;
    slantPathKm = itu.effectivePathKm;
  } else {
    const sinEl = Math.sin(clamp(elevDeg, 5, 90) * DEG);
    const airmass = 1 / sinEl;
    const freqFactor = Math.pow(freqMHz / 437, 1.8);
    rainLossDb = 0.015 * rainRateMmH * freqFactor * airmass;
    gasLossDb = 0.04 * freqFactor * airmass;
    atmLossDb = gasLossDb + rainLossDb;
    slantPathKm = 4.2 / sinEl;
  }

  const fecGainDb = fecMode === 'conv-rs' ? 5.5 : fecMode === 'rs' ? 2.5 : 0;
  const eirpDbw = (txDbm - 30) + scGainDbi;
  const gtDbK = gsGainDbi - 10 * Math.log10(Math.max(10, noiseK));
  const cn0DbHz = eirpDbw - fsplDb - atmLossDb - polLossDb - miscLossDb + gtDbK + 228.6;
  const ebNoDb = cn0DbHz - 10 * Math.log10(Math.max(1, rateBps)) + fecGainDb;
  const marginDb = ebNoDb - reqEbNoDb;

  return {
    dopplerHz,
    dopplerKhz: dopplerHz / 1000,
    receivedFreqMHz,
    fsplDb,
    scGainDbi,
    atmLossDb,
    rainLossDb,
    gasLossDb,
    slantPathKm,
    fecGainDb,
    eirpDbw,
    gtDbK,
    cn0DbHz,
    ebNoDb,
    marginDb,
  };
}

// STK EOIR optical chain: slant GSD, motion smear, diffraction limit, radiometric SNR proxy.
export function opticalChain({
  altKm = 564,
  offNadirDeg = 0,
  sunElevDeg = 45,
  exposureMs = 1.5,
  focalMm = 9.6,
  pixelPitchUm = 5.3,
  fNumber = 3.0,
  wavelengthNm = 550,
} = {}) {
  const Re = STK_CONST.R_E_KM;
  const a = Re + altKm;
  const gamma = clamp(Math.abs(offNadirDeg), 0, 75) * DEG;
  const sinInc = clamp((a / Re) * Math.sin(gamma), 0, 0.999);
  const incidenceRad = Math.asin(sinInc);
  const beta = incidenceRad - gamma;
  const slantKm = Math.sqrt(Math.max(1, a * a + Re * Re - 2 * a * Re * Math.cos(beta)));

  const nadirGsdM = (altKm * 1000) * (pixelPitchUm * 1e-6) / (focalMm * 1e-3);
  const crossTrackGsdM = (slantKm * 1000) * (pixelPitchUm * 1e-6) / (focalMm * 1e-3);
  const alongTrackGsdM = crossTrackGsdM / Math.max(0.15, Math.cos(incidenceRad));

  // Ground-track speed (m/s)
  const vOrbKmS = Math.sqrt(STK_CONST.MU_KM3_S2 / a);
  const vGroundMS = vOrbKmS * 1000 * (Re / a);
  const smearM = vGroundMS * (exposureMs / 1000);
  const smearPx = smearM / Math.max(0.1, alongTrackGsdM);

  // Rayleigh diffraction Airy disc radius vs pixel pitch
  const airyRadiusUm = 1.22 * (wavelengthNm * 1e-3) * fNumber;
  const diffractionLimited = airyRadiusUm > pixelPitchUm;

  // Approximate radiometric SNR from solar elevation (scales as sqrt(sin(el) * t_exp))
  const sinSun = Math.max(0, Math.sin(clamp(sunElevDeg, 0, 90) * DEG));
  const snrLinear = 95 * Math.sqrt(sinSun * (exposureMs / 1.5)) / (1 + 0.12 * smearPx);
  const snrDb = snrLinear > 0 ? 20 * Math.log10(snrLinear) : 0;

  return {
    slantKm,
    incidenceDeg: incidenceRad / DEG,
    nadirGsdM,
    crossTrackGsdM,
    alongTrackGsdM,
    vGroundMS,
    smearM,
    smearPx,
    airyRadiusUm,
    diffractionLimited,
    snrLinear,
    snrDb,
    qualityOk: smearPx <= 1.0 && snrDb >= 25 && sunElevDeg >= 10,
  };
}
