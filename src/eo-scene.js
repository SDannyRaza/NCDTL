// Geographic Earth-Observation Optical Scene Renderer for the exact captured swath
// Uses real Natural Earth Pakistan border + Indus/Punjab rivers & cities so viewers see
// the actual ground location captured by NCDTL-1 and progressively reconstructed at IST-GS-01.
import { land } from './orbital-ground-map.js';
import { pakistanBoundary } from './pakistan.js';

// Real approximate river polylines (lon, lat) across Punjab / Indus Basin
const RIVERS = [
  // Indus River
  [[74.5, 35.6], [73.2, 35.4], [72.6, 33.9], [71.5, 32.9], [71.0, 31.5], [70.6, 29.8], [69.7, 28.5], [68.4, 27.1], [67.8, 24.4]],
  // Jhelum River
  [[74.4, 34.1], [73.7, 33.1], [73.1, 32.5], [72.4, 31.8], [72.1, 31.2]],
  // Chenab River
  [[75.0, 32.8], [74.3, 32.5], [73.7, 32.1], [73.0, 31.6], [72.2, 31.1], [71.6, 30.2], [71.0, 29.3]],
  // Ravi River
  [[75.5, 32.4], [74.8, 32.1], [74.3, 31.6], [73.6, 31.1], [72.8, 30.7], [71.8, 30.6]],
  // Sutlej River
  [[75.6, 31.1], [74.6, 31.1], [73.9, 30.6], [73.1, 30.1], [72.0, 29.6], [71.1, 29.3]],
];

const LANDMARKS = [
  { name: 'Islamabad · IST', lat: 33.65, lon: 73.15, isGs: true },
  { name: 'Lahore', lat: 31.55, lon: 74.35 },
  { name: 'Faisalabad', lat: 31.42, lon: 73.08 },
  { name: 'Gujranwala', lat: 32.16, lon: 74.19 },
  { name: 'Sialkot', lat: 32.49, lon: 74.53 },
  { name: 'Multan', lat: 30.20, lon: 71.47 },
  { name: 'Sargodha', lat: 32.08, lon: 72.67 },
  { name: 'Sahiwal', lat: 30.67, lon: 73.11 },
  { name: 'Peshawar', lat: 34.01, lon: 71.58 },
  { name: 'Karachi', lat: 24.86, lon: 67.01 },
];

// Deterministic agricultural/terrain patch grid for realistic EO look without flicker
function drawTerrainTexture(ctx, w, h, centerLon, centerLat, spanLon, spanLat) {
  const stepDeg = 0.22;
  const minLon = Math.floor((centerLon - spanLon * 0.6) / stepDeg) * stepDeg;
  const maxLon = centerLon + spanLon * 0.6;
  const minLat = Math.floor((centerLat - spanLat * 0.6) / stepDeg) * stepDeg;
  const maxLat = centerLat + spanLat * 0.6;
  const toXY = (lo, la) => [
    ((lo - (centerLon - spanLon / 2)) / spanLon) * w,
    ((centerLat + spanLat / 2 - la) / spanLat) * h,
  ];

  for (let la = minLat; la <= maxLat; la += stepDeg) {
    for (let lo = minLon; lo <= maxLon; lo += stepDeg) {
      const seed = Math.sin(lo * 127.1 + la * 311.7) * 43758.5453;
      const frac = seed - Math.floor(seed);
      const [x0, y0] = toXY(lo, la + stepDeg);
      const [x1, y1] = toXY(lo + stepDeg, la);
      const pw = Math.ceil(x1 - x0) + 1;
      const ph = Math.ceil(y1 - y0) + 1;

      // Realistic regional biome coloring:
      // North (>33.2 N): foothills / Himalayan ridges (cool slate/olive)
      // Central Punjab (29.5-33.2 N, 71-75 E): fertile irrigated green agricultural plains
      // West / South (<71 E or <29.5 N): arid desert / plateau tan
      if (la > 33.4) {
        ctx.fillStyle = frac > 0.68 ? '#87989e' : frac > 0.35 ? '#4c5e54' : '#3a4a45';
      } else if (lo > 71.0 && lo < 75.5 && la > 29.2) {
        ctx.fillStyle = frac > 0.66 ? '#3a6646' : frac > 0.33 ? '#4c7852' : '#5e7f52';
      } else {
        ctx.fillStyle = frac > 0.5 ? '#7c7156' : '#6b624c';
      }
      ctx.fillRect(x0, y0, pw, ph);
    }
  }
}

export function renderEoSpotCanvas(canvas, {
  centerLat,
  centerLon,
  swathKm = 398,
  target = null,
  captureMode = 'live', // 'live' | 'capturing' | 'captured' | 'reconstruct'
  revealFrac = 1,       // 0..1 for ground station progressive scanline reconstruction
  label = '',
}) {
  if (!canvas) return;
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');

  // Convert real camera swath (km) to geographic degrees at centerLat
  const spanLat = Math.max(1.8, Math.min(6.0, (swathKm * (h / w)) / 111.0));
  const cosLat = Math.max(0.25, Math.cos((centerLat * Math.PI) / 180));
  const spanLon = Math.max(2.2, Math.min(7.5, swathKm / (111.0 * cosLat)));

  const toXY = (lo, la) => [
    ((lo - (centerLon - spanLon / 2)) / spanLon) * w,
    ((centerLat + spanLat / 2 - la) / spanLat) * h,
  ];

  // Clear dark screen
  ctx.fillStyle = '#06111c';
  ctx.fillRect(0, 0, w, h);

  const revealY = captureMode === 'reconstruct' ? Math.round(Math.max(0, Math.min(1, revealFrac)) * h) : h;

  if (revealY > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, w, revealY);
    ctx.clip();

    // 1. Ocean backdrop (visible if over Arabian Sea)
    ctx.fillStyle = '#12314a';
    ctx.fillRect(0, 0, w, h);

    // 2. Landmasses clipped to continents + textured EO terrain
    ctx.save();
    ctx.beginPath();
    for (const poly of land) {
      for (let i = 0; i < poly.length; i++) {
        const [px, py] = toXY(poly[i][0], poly[i][1]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.closePath();
    }
    ctx.clip();
    drawTerrainTexture(ctx, w, h, centerLon, centerLat, spanLon, spanLat);

    // 3. Indus-Punjab River Network (distinctive natural landmark from orbit!)
    ctx.strokeStyle = '#3f8fb8';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const river of RIVERS) {
      ctx.beginPath();
      for (let i = 0; i < river.length; i++) {
        const [px, py] = toXY(river[i][0], river[i][1]);
        if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
    ctx.restore();

    // 4. Subtle EO atmospheric haze / vignette
    const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, w * 0.2, w * 0.5, h * 0.5, w * 0.72);
    grad.addColorStop(0, 'rgba(190, 235, 245, 0.04)');
    grad.addColorStop(1, 'rgba(6, 17, 28, 0.34)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // 5. Real Pakistan Border overlay
    ctx.beginPath();
    for (let i = 0; i < pakistanBoundary.length; i++) {
      const [px, py] = toXY(pakistanBoundary[i][0], pakistanBoundary[i][1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = '#8ef5ebcc';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // 6. Real cities inside the swath
    ctx.font = '600 9px Manrope, system-ui';
    for (const lm of LANDMARKS) {
      const [px, py] = toXY(lm.lon, lm.lat);
      if (px < 8 || px > w - 34 || py < 12 || py > h - 10) continue;
      ctx.fillStyle = lm.isGs ? '#ffd076' : '#e8f7ff';
      ctx.beginPath(); ctx.arc(px, py, lm.isGs ? 3 : 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#07131fcc';
      ctx.fillText(lm.name, px + 6, py + 4);
      ctx.fillStyle = lm.isGs ? '#ffe09c' : '#e6f6ff';
      ctx.fillText(lm.name, px + 5, py + 3);
    }

    // 7. Target crosshair at Punjab capture spot
    if (target) {
      const [tx, ty] = toXY(target.lon, target.lat);
      if (tx >= -15 && tx <= w + 15 && ty >= -15 && ty <= h + 15) {
        ctx.strokeStyle = captureMode === 'capturing' ? '#ffd076' : '#79ddd7';
        ctx.lineWidth = 1.4;
        ctx.strokeRect(tx - 11, ty - 11, 22, 22);
        ctx.beginPath();
        ctx.moveTo(tx - 16, ty); ctx.lineTo(tx - 6, ty);
        ctx.moveTo(tx + 6, ty); ctx.lineTo(tx + 16, ty);
        ctx.moveTo(tx, ty - 16); ctx.lineTo(tx, ty - 6);
        ctx.moveTo(tx, ty + 6); ctx.lineTo(tx, ty + 16);
        ctx.stroke();
      }
    }

    // 8. Corner coordinate & swath scale stamp
    ctx.fillStyle = 'rgba(5, 16, 26, 0.72)';
    ctx.fillRect(0, h - 17, w, 17);
    ctx.font = '600 9px ui-monospace, Consolas, monospace';
    ctx.fillStyle = '#b9dfef';
    ctx.fillText(`${centerLat.toFixed(2)}°N, ${centerLon.toFixed(2)}°E · ${Math.round(swathKm)} km swath`, 6, h - 5);
    if (label) {
      ctx.textAlign = 'right';
      ctx.fillStyle = '#8ef5eb';
      ctx.fillText(label, w - 6, h - 5);
      ctx.textAlign = 'left';
    }

    // Shutter exposure tint when actively snapping frame
    if (captureMode === 'capturing') {
      ctx.fillStyle = 'rgba(255, 209, 118, 0.14)';
      ctx.fillRect(0, 0, w, h);
    }

    ctx.restore();
  }

  // Unreceived dark area + live glowing reception scanline on Ground Receiver
  if (captureMode === 'reconstruct' && revealY < h) {
    ctx.strokeStyle = '#152b3d';
    ctx.lineWidth = 0.8;
    for (let y = Math.max(12, Math.ceil(revealY / 12) * 12); y < h; y += 12) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
    if (revealY > 0) {
      ctx.fillStyle = '#79ddd7';
      ctx.fillRect(0, revealY - 1, w, 2.2);
    } else {
      ctx.font = '600 10px Manrope, system-ui';
      ctx.fillStyle = '#7da0b8';
      ctx.textAlign = 'center';
      ctx.fillText('AWAITING 437 MHz IMAGE PACKETS', w / 2, h / 2 + 3);
      ctx.textAlign = 'left';
    }
  }
}
