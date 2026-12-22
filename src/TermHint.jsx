import React from 'react';

// Plain-English tooltip dictionary for advanced spacecraft/STK acronyms.
export const TERM_TIPS = Object.freeze({
  TLE: 'Two-Line Element set: standard 2-line orbital parameters published by NORAD/Space-Track.',
  SGP4: 'Simplified General Perturbations 4: fast standard propagator for TLE mean orbital elements.',
  HPOP: 'High-Precision Orbit Propagator: numerical integrator adding drag, SRP, oblateness, and Sun/Moon gravity.',
  RK45: 'Dormand–Prince 5(4) adaptive Runge–Kutta integrator: adjusts step size automatically for accuracy.',
  RK4: 'Classical 4th-order Runge–Kutta fixed-step numerical integrator.',
  'C22/S22': 'Tesseral gravity harmonics modeling Earth’s slight equatorial bulge asymmetry (not a perfect circle).',
  'J2–J4': 'Zonal gravity harmonics modeling Earth’s polar flattening (J2 drives Sun-synchronous precession).',
  SRP: 'Solar Radiation Pressure: gentle push of sunlight photons hitting the satellite surfaces.',
  'Harris–Priester': 'Thermospheric density model with a dayside bulge (~14:00 local solar time) driven by solar heating.',
  'B*': 'SGP4 atmospheric drag coefficient (fixed to zero in the baseline zero-drag simulator).',
  SEET: 'Space Environment Effects Tool: thermal flux (solar + albedo + Earth IR) and disturbance torque analysis.',
  Albedo: 'Sunlight reflected off Earth’s clouds and surface back toward the satellite (zero in eclipse).',
  RW25: 'CubeSpace RW25 reaction wheel baseline with 0.6 mN·m·s angular momentum storage limit.',
  'Cp–Cg': 'Offset between Centre of Pressure (drag/light push) and Centre of Mass — creates tipping torque.',
  EOIR: 'Electro-Optical / Infrared payload performance model: slant GSD, motion blur, diffraction, and SNR.',
  'ITU-R P.618': 'International standard predicting rain and atmospheric radio signal loss along a satellite slant path.',
  FEC: 'Forward Error Correction: extra coding bits (e.g., Reed-Solomon) that boost effective radio link margin.',
  Doppler: 'Frequency shift caused by satellite motion: higher (+kHz) while approaching, 0 at peak, lower (−kHz) while receding.',
  GSD: 'Ground Sampling Distance: physical width on Earth covered by a single camera pixel.',
  SNR: 'Signal-to-Noise Ratio: image brightness quality relative to sensor noise (higher dB = cleaner image).',
  HIL: 'Hardware-in-the-Loop: connecting real FlatSat/OBC electronics to simulated sensors and ground links.',
  FlatSat: 'Flight electronics wired flat on a lab bench before putting them inside the 1U aluminum frame.',
  RLS: 'Recursive Least Squares (1D Kalman filter): automatically tracks and removes drifting bias from residuals.',
  '±3σ': 'Three standard deviations — 99.73% of normal Gaussian variations fall inside this guard band.',
  'CCSDS OEM': 'Standard Orbit Ephemeris Message (.oem) file format opened directly by Ansys STK and NASA GMAT.',
  CZML: 'Cesium Language (.czml): time-dynamic 3D orbit format for CesiumJS and STK Cesium globes.',
  KML: 'Keyhole Markup Language (.kml): 3D ground-track format for Google Earth and STK Globe.',
  'FCC 5-Yr': 'Rule requiring LEO small satellites to naturally deorbit within 5 years after mission end.',
  'SHA-256': '256-bit cryptographic fingerprint confirming received data matches the source bit-for-bit.',
});

export function TermHint({ id, children }) {
  const tip = TERM_TIPS[id];
  if (!tip) return children ?? id;
  return (
    <abbr className="nc-term" title={tip} tabIndex={0} aria-label={`${id}: ${tip}`}>
      {children ?? id}
    </abbr>
  );
}
