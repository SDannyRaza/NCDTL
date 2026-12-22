import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAMPLE_TLES,
  parseTLE,
  atmosphereDensityKgM3,
  eclipseFactor,
  gravityAccelKmS2,
  propagateHPOP,
  orbitalThermalFlux,
  multiNodeThermalStep,
  disturbanceTorques,
  rfPassPhysics,
  opticalChain,
  atmosphereDensityHarrisPriester,
  tesseralC22S22AccelKmS2,
  sunPositionKm,
  moonPositionKm,
  thirdBodyAccelKmS2,
  ituRainAndGasLoss,
  estimateDeorbitLifetime,
  STK_CONST,
} from '../src/stk-physics.js';
import { exportCCSDS_OEM, exportKML, exportCZML } from '../src/stk-export.js';
import { parseObjMesh, parseStlMesh } from '../src/cad-import.js';

test('Sample TLEs parse with valid checksums and plausible LEO elements', () => {
  for (const t of SAMPLE_TLES) {
    const p = parseTLE(t.line1, t.line2);
    assert.equal(p.checksum1Valid, true, `${t.id} line 1 checksum`);
    assert.equal(p.checksum2Valid, true, `${t.id} line 2 checksum`);
    assert.ok(p.altKm > 350 && p.altKm < 700, `alt ${p.altKm}`);
    assert.ok(p.inc > 45 && p.inc < 105, `inc ${p.inc}`);
    assert.ok(p.periodMin > 88 && p.periodMin < 105, `period ${p.periodMin}`);
    assert.ok(p.bstar > 0, `bstar ${p.bstar}`);
  }
  assert.throws(() => parseTLE('bad', 'lines'));
});

test('Atmospheric density decreases monotonically with altitude', () => {
  const d400 = atmosphereDensityKgM3(400);
  const d500 = atmosphereDensityKgM3(500);
  const d600 = atmosphereDensityKgM3(600);
  const d800 = atmosphereDensityKgM3(800);
  assert.ok(d400 > d500 && d500 > d600 && d600 > d800 && d800 > 0);
  assert.ok(atmosphereDensityKgM3(500, 2) > d500 * 1.99);
});

test('Conical eclipse detects Sunlit, Umbra, and Penumbra transitions', () => {
  const sun = [1, 0, 0];
  const sunlit = eclipseFactor([7000, 0, 0], sun);
  assert.equal(sunlit.state, 'Sunlit');
  assert.equal(sunlit.nu, 1);

  const umbra = eclipseFactor([-7000, 0, 0], sun);
  assert.equal(umbra.state, 'Umbra');
  assert.equal(umbra.nu, 0);

  // Near Earth's shadow limb at x = -7000 km, y ≈ Re = 6378 km should hit Penumbra
  const pen = eclipseFactor([-7000, 6405, 0], sun);
  assert.equal(pen.state, 'Penumbra');
  assert.ok(pen.nu > 0 && pen.nu < 1, `expected partial fraction, got ${pen.nu}`);
});

test('RK4 HPOP gravity includes J2-J4 and atmospheric drag causes altitude decay', () => {
  const r0 = [STK_CONST.R_E_KM + 400, 0, 0];
  const vCirc = Math.sqrt(STK_CONST.MU_KM3_S2 / r0[0]);
  const v0 = [0, vCirc * Math.cos(97 * Math.PI / 180), vCirc * Math.sin(97 * Math.PI / 180)];
  const gEq = gravityAccelKmS2([STK_CONST.R_E_KM + 500, 0, 0]);
  const gPole = gravityAccelKmS2([0, 0, STK_CONST.R_E_KM + 500]);
  assert.ok(Math.abs(gEq[0]) > 8.0e-3 && Math.abs(gPole[2]) > 8.0e-3);
  assert.ok(Math.abs(gEq[0]) !== Math.abs(gPole[2])); // oblateness breaks spherical symmetry

  const out = propagateHPOP(r0, v0, { durationS: 86400, dt: 20, sampleEveryS: 1800, massKg: 1.17, dragAreaM2: 0.012, cd: 2.2, solarFluxFactor: 3.0 });
  assert.ok(out.length > 40);
  assert.ok(out.every(p => Number.isFinite(p.altKm) && Number.isFinite(p.speedKmS)));
  assert.ok(out.at(-1).altKm < out[0].altKm, `expected drag decay over 24h at 400 km: ${out[0].altKm} -> ${out.at(-1).altKm}`);
});

test('SEET thermal flux and 5-node thermal step behave physically', () => {
  const sun = [1, 0, 0];
  const day = orbitalThermalFlux([6942, 0, 0], sun, 1);
  const night = orbitalThermalFlux([-6942, 0, 0], sun, 0);
  assert.ok(day.solarWm2 > 1300 && day.albedoWm2 > 100 && day.earthIrWm2 > 150);
  assert.equal(night.solarWm2, 0);
  assert.equal(night.albedoWm2, 0);
  assert.ok(night.earthIrWm2 > 150);

  const t0 = { solar: 293.15, structure: 293.15, battery: 293.15, camera: 293.15, obc: 293.15 };
  const t1 = multiNodeThermalStep(t0, day, { solarW: 1, structureW: 0.5, batteryW: 0.2, cameraW: 0.4, obcW: 0.5 }, 1);
  assert.ok(Object.values(t1).every(Number.isFinite));
  assert.ok(t1.solar > t0.solar && t1.obc > t0.obc);
});

test('Environmental disturbance torques are finite and within plausible 1U bounds', () => {
  const r = [6942, 0, 0];
  const v = [0, -0.9, 7.5];
  const q = [1, 0, 0, 0];
  const sun = [0.6, 0.8, 0];
  const trq = disturbanceTorques(r, v, q, sun);
  assert.ok(trq.totalUm > 0 && trq.totalUm < 50, `1U torque ${trq.totalUm} uNm`);
  assert.ok(trq.bFieldUt > 10 && trq.bFieldUt < 80, `LEO dipole B ${trq.bFieldUt} uT`);
});

test('RF Doppler shift, antenna roll-off, attenuation, and FEC gain', () => {
  const approach = rfPassPhysics({ freqMHz: 437, rangeKm: 900, rangeRateKmS: -6.5, elevDeg: 25, offAxisDeg: 0, fecMode: 'none' });
  const recede = rfPassPhysics({ freqMHz: 437, rangeKm: 900, rangeRateKmS: 6.5, elevDeg: 25, offAxisDeg: 0, fecMode: 'none' });
  assert.ok(approach.dopplerKhz > 8 && approach.dopplerKhz < 11);
  assert.ok(recede.dopplerKhz < -8 && recede.dopplerKhz > -11);

  const offAxis = rfPassPhysics({ freqMHz: 437, rangeKm: 900, elevDeg: 25, offAxisDeg: 60, fecMode: 'none' });
  assert.ok(offAxis.scGainDbi < approach.scGainDbi);

  const coded = rfPassPhysics({ freqMHz: 437, rangeKm: 900, elevDeg: 25, offAxisDeg: 0, fecMode: 'conv-rs' });
  assert.ok(Math.abs((coded.marginDb - approach.marginDb) - 5.5) < 1e-9);
});

test('EOIR optical chain matches pinhole nadir GSD and off-nadir foreshortening', () => {
  const nadir = opticalChain({ altKm: 564, offNadirDeg: 0, sunElevDeg: 45, exposureMs: 1.0 });
  const expectedNadir = 564 * 5.3 / 9.6;
  assert.ok(Math.abs(nadir.nadirGsdM - expectedNadir) < 1e-6);
  const tilted = opticalChain({ altKm: 564, offNadirDeg: 28.81, sunElevDeg: 45, exposureMs: 1.0 });
  assert.ok(tilted.alongTrackGsdM > tilted.crossTrackGsdM && tilted.crossTrackGsdM > nadir.nadirGsdM);
  assert.ok(tilted.smearPx > 0 && tilted.snrDb > 20);
});

test('CAD importers parse OBJ and ASCII/Binary STL and check 1U fit', () => {
  const obj = `v 0 0 0\nv 100 0 0\nv 0 100 0\nv 0 0 113.5\nf 1 2 3\nf 1 2 4\n`;
  const parsedObj = parseObjMesh(obj, 'test.obj');
  assert.equal(parsedObj.triangles, 2);
  assert.equal(parsedObj.fits1U, true);
  assert.ok(Math.abs(parsedObj.boundsMm[2] - 113.5) < 1e-6);

  // Oversized binary STL (1 triangle spanning 120 mm)
  const buf = new ArrayBuffer(84 + 50);
  const view = new DataView(buf);
  view.setUint32(80, 1, true);
  view.setFloat32(96, 0, true); view.setFloat32(100, 0, true); view.setFloat32(104, 0, true);
  view.setFloat32(108, 120, true); view.setFloat32(112, 0, true); view.setFloat32(116, 0, true);
  view.setFloat32(120, 0, true); view.setFloat32(124, 50, true); view.setFloat32(128, 0, true);
  const parsedStl = parseStlMesh(buf, 'wide.stl');
  assert.equal(parsedStl.triangles, 1);
  assert.equal(parsedStl.fits1U, false);
});

test('Harris-Priester diurnal bulge yields higher density on dayside than nightside', () => {
  const sun = [1, 0, 0];
  const altR = STK_CONST.R_E_KM + 500;
  // Bulge lags Sun by +30 deg east
  const day = [altR * Math.cos(Math.PI / 6), altR * Math.sin(Math.PI / 6), 0];
  const night = [-day[0], -day[1], 0];
  const rhoDay = atmosphereDensityHarrisPriester(day, sun, { solarFluxFactor: 1.0 });
  const rhoNight = atmosphereDensityHarrisPriester(night, sun, { solarFluxFactor: 1.0 });
  assert.ok(rhoDay > rhoNight * 2, `expected strong diurnal bulge: day=${rhoDay}, night=${rhoNight}`);
});

test('Tesseral C22/S22, Sun/Moon 3rd-body tides, and RK45 agree closely with RK4', () => {
  const epochMs = Date.UTC(2026, 10, 23);
  const r0 = [STK_CONST.R_E_KM + 500, 0, 0];
  const vCirc = Math.sqrt(STK_CONST.MU_KM3_S2 / r0[0]);
  const v0 = [0, vCirc * Math.cos(97.4 * Math.PI / 180), vCirc * Math.sin(97.4 * Math.PI / 180)];
  const t22 = tesseralC22S22AccelKmS2(r0, epochMs);
  assert.ok(Math.hypot(...t22) > 1e-8 && Math.hypot(...t22) < 1e-5);
  const sun = sunPositionKm(epochMs);
  const moon = moonPositionKm(epochMs);
  assert.ok(Math.hypot(...sun) > 1.4e8 && Math.hypot(...sun) < 1.55e8);
  assert.ok(Math.hypot(...moon) > 3.5e5 && Math.hypot(...moon) < 4.15e5);
  const aSun = thirdBodyAccelKmS2(r0, sun, STK_CONST.MU_SUN_KM3_S2);
  const aMoon = thirdBodyAccelKmS2(r0, moon, STK_CONST.MU_MOON_KM3_S2);
  assert.ok(Math.hypot(...aSun) > 0 && Math.hypot(...aMoon) > 0);

  const rk4 = propagateHPOP(r0, v0, { epochMs, durationS: 10800, dt: 15, sampleEveryS: 1800, atmoModel: 'harris-priester', integrator: 'rk4', includeTesseral: true, includeThirdBody: true });
  const rk45 = propagateHPOP(r0, v0, { epochMs, durationS: 10800, dt: 30, sampleEveryS: 1800, atmoModel: 'harris-priester', integrator: 'rk45', includeTesseral: true, includeThirdBody: true });
  assert.equal(rk45.meta.integrator, 'rk45');
  assert.ok(rk45.meta.stepsAccepted > 0);
  const endDiffKm = Math.hypot(rk4.at(-1).r[0] - rk45.at(-1).r[0], rk4.at(-1).r[1] - rk45.at(-1).r[1], rk4.at(-1).r[2] - rk45.at(-1).r[2]);
  assert.ok(endDiffKm < 0.05, `expected RK45 and RK4 to agree within 50 m over 3h, got ${endDiffKm} km`);
});

test('ITU-R P.618/P.838 rain attenuation scales sharply from UHF to X-Band', () => {
  const uhf = ituRainAndGasLoss({ freqMHz: 437, elevDeg: 20, rainRateMmH: 25 });
  const sband = ituRainAndGasLoss({ freqMHz: 2200, elevDeg: 20, rainRateMmH: 25 });
  const xband = ituRainAndGasLoss({ freqMHz: 8200, elevDeg: 20, rainRateMmH: 25 });
  assert.ok(xband.rainLossDb > sband.rainLossDb && sband.rainLossDb > uhf.rainLossDb);
  assert.ok(xband.gasLossDb > uhf.gasLossDb);
  assert.ok(uhf.rainHeightKm > 3.5 && uhf.rainHeightKm < 5.0);
});

test('Deorbit lifetime estimator checks FCC 5-yr rule and shows drag sail reduction', () => {
  const nominal = estimateDeorbitLifetime({ altKm: 564, massKg: 1.171, dragAreaM2: 0.01135, extraSailAreaM2: 0 });
  const sail = estimateDeorbitLifetime({ altKm: 564, massKg: 1.171, dragAreaM2: 0.01135, extraSailAreaM2: 0.5 });
  assert.ok(sail.years < nominal.years, `expected sail ${sail.years} < nominal ${nominal.years}`);
  assert.equal(sail.fcc5YrCompliant, true);
  assert.ok(sail.profile.length >= 2);
});

test('CCSDS OEM, KML, and CZML exporters produce valid interop payloads', () => {
  const samples = [
    { t: 0, r: [6878, 0, 0], v: [0, 7.6, 0] },
    { t: 300, r: [6500, 2200, 100], v: [-2.4, 7.2, 0.3] },
  ];
  const oem = exportCCSDS_OEM(samples);
  assert.match(oem, /CCSDS_OEM_VERS = 2\.0/);
  assert.match(oem, /META_START/);
  assert.match(oem, /META_STOP/);

  const kml = exportKML(samples);
  assert.match(kml, /<kml xmlns=/);
  assert.match(kml, /<LineString>/);
  assert.match(kml, /IST-GS-01/);

  const czml = JSON.parse(exportCZML(samples));
  assert.equal(czml[0].id, 'document');
  assert.equal(czml[1].position.referenceFrame, 'INERTIAL');
  assert.equal(czml[1].position.cartesian.length, 8);
});
