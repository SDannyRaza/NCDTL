// Web Worker running reproducible Monte Carlo dispersion campaigns (N trials)
// across drag, mass, solar flux, albedo, RF margin, pointing jitter, and initial SOC.
import { estimateDeorbitLifetime, rfPassPhysics } from './stk-physics.js';
import { busDefaults, busOrbit } from './bus-model.js';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function normal(rand) {
  const u1 = Math.max(1e-9, rand());
  const u2 = rand();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function stats(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const n = sorted.length;
  const mean = sorted.reduce((s, v) => s + v, 0) / n;
  const variance = sorted.reduce((s, v) => s + (v - mean) ** 2, 0) / Math.max(1, n - 1);
  const std = Math.sqrt(variance);
  const pct = (p) => sorted[Math.min(n - 1, Math.max(0, Math.floor((p / 100) * (n - 1))))];
  // Build 12-bin histogram
  const lo = sorted[0], hi = sorted[n - 1];
  const bins = Array(12).fill(0);
  const span = Math.max(1e-6, hi - lo);
  for (const v of sorted) {
    const idx = Math.min(11, Math.max(0, Math.floor(((v - lo) / span) * 12)));
    bins[idx]++;
  }
  return { mean, std, min: lo, max: hi, p05: pct(5), p50: pct(50), p95: pct(95), sigma3Lo: mean - 3 * std, sigma3Hi: mean + 3 * std, bins };
}

self.onmessage = ({ data }) => {
  try {
    const { trials = 100, seed = 2026, orbit, sailAreaM2 = 0 } = data;
    const c = busOrbit(orbit);
    const rand = mulberry32(seed);

    const minSocs = [];
    const peakTemps = [];
    const rfMargins = [];
    const lifetimes = [];
    let fccPassCount = 0;

    for (let i = 0; i < trials; i++) {
      // Perturbed spacecraft & environment parameters (1-sigma realistic Phase C dispersions)
      const cd = Math.max(1.4, 2.2 * (1 + 0.08 * normal(rand)));
      const massKg = Math.max(0.6, 1.171 * (1 + 0.03 * normal(rand)));
      const areaM2 = Math.max(0.005, 0.01135 * (1 + 0.05 * normal(rand)));
      const solarFlux = Math.max(0.4, 1.0 * (1 + 0.18 * normal(rand)));
      const albedo = Math.max(0.15, Math.min(0.55, 0.30 + 0.05 * normal(rand)));
      const eirpOffsetDb = 1.2 * normal(rand);
      const rainMmH = Math.max(0, 4.0 * Math.abs(normal(rand)));
      const initSoc = Math.max(60, Math.min(100, busDefaults.soc + 2.0 * normal(rand)));

      // Analytical orbit-averaged thermal/SOC equilibrium dispersion proxy
      const eclipseDrop = 14.5 + 3.2 * (1 / Math.max(0.6, solarFlux)) + 1.5 * normal(rand);
      const minSoc = Math.max(5, Math.min(100, initSoc - eclipseDrop));
      const peakTemp = 28.0 + 18.0 * (albedo - 0.30) + 9.0 * (solarFlux - 1.0) + 2.2 * normal(rand);

      const rf = rfPassPhysics({
        freqMHz: 437,
        rangeKm: Math.max(550, c.alt * 1.9 + 120 * normal(rand)),
        elevDeg: Math.max(10, 22 + 6 * normal(rand)),
        offAxisDeg: Math.max(0, 18 + 8 * Math.abs(normal(rand))),
        txDbm: 27 + eirpOffsetDb,
        rainRateMmH: rainMmH,
        fecMode: 'rs',
        useItu: true,
      });

      const life = estimateDeorbitLifetime({
        altKm: c.alt,
        massKg,
        dragAreaM2: areaM2,
        extraSailAreaM2: sailAreaM2,
        cd,
        solarFluxFactor: solarFlux,
      });

      minSocs.push(minSoc);
      peakTemps.push(peakTemp);
      rfMargins.push(rf.marginDb);
      lifetimes.push(life.years);
      if (life.fcc5YrCompliant) fccPassCount++;

      if (i % 20 === 0 || i === trials - 1) {
        self.postMessage({ progress: Math.round(((i + 1) / trials) * 100) });
      }
    }

    self.postMessage({
      done: true,
      result: {
        trials,
        seed,
        altKm: c.alt,
        sailAreaM2,
        fccPassPct: (fccPassCount / trials) * 100,
        minSoc: stats(minSocs),
        peakTemp: stats(peakTemps),
        rfMargin: stats(rfMargins),
        lifetime: stats(lifetimes),
      },
    });
  } catch (err) {
    self.postMessage({ error: err.message || String(err) });
  }
};
