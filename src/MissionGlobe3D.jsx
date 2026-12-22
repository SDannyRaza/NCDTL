import React, { useEffect, useRef } from 'react';
import { ORB } from './orbit.js';
import { land } from './orbital-ground-map.js';
import { pakistanBoundary } from './pakistan.js';
import { eclipseFactor } from './stk-physics.js';

// Module-level cached textures and starfield for zero-GC 60 FPS rendering
let cachedEarthTex = null;
const cachedStars = Array.from({ length: 130 }, (_, i) => {
  const s1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  const s2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
  const s3 = Math.sin(i * 419.2 + 71.9) * 43758.5453;
  return [s1 - Math.floor(s1), s2 - Math.floor(s2), 0.35 + 0.65 * (s3 - Math.floor(s3)), i % 5 === 0 ? 1.5 : 1.0];
});

function getEarthTexture() {
  if (cachedEarthTex) return cachedEarthTex;
  const w = 1024, h = 512;
  const el = document.createElement('canvas');
  el.width = w;
  el.height = h;
  const ctx = el.getContext('2d');
  const xy = (lo, la) => [((lo + 180) / 360) * w, ((90 - la) / 180) * h];

  // Deep aerospace ocean
  ctx.fillStyle = '#15344f';
  ctx.fillRect(0, 0, w, h);

  // Subtle lat/lon graticule
  ctx.strokeStyle = '#9fd3e81f';
  ctx.lineWidth = 0.7;
  for (let lon = -180; lon < 180; lon += 30) {
    const [x] = xy(lon, 0);
    ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
  }
  for (let lat = -60; lat <= 60; lat += 30) {
    const [, y] = xy(0, lat);
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
  }

  // World continents
  ctx.fillStyle = '#5e7e78';
  ctx.strokeStyle = '#8eb1a7';
  ctx.lineWidth = 0.75;
  for (const poly of land) {
    ctx.beginPath();
    for (let i = 0; i < poly.length; i++) {
      const [px, py] = xy(poly[i][0], poly[i][1]);
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Highlight Pakistan ROI directly on the 3D Earth surface
  ctx.beginPath();
  for (let i = 0; i < pakistanBoundary.length; i++) {
    const [px, py] = xy(pakistanBoundary[i][0], pakistanBoundary[i][1]);
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fillStyle = '#2d8b84';
  ctx.fill();
  ctx.strokeStyle = '#8ef5eb';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  cachedEarthTex = { w, h, data: ctx.getImageData(0, 0, w, h).data };
  return cachedEarthTex;
}

// Strict right-handed camera basis so EAST is RIGHT, WEST is LEFT, NORTH is UP:
//   Forward (toward viewer, +depth): F = [ cos(pitch)*cos(yaw),  cos(pitch)*sin(yaw),  sin(pitch) ]
//   Right   (+screen X, pure East):  R = [ -sin(yaw),            cos(yaw),             0          ]
//   Up      (-screen Y, North-up):   U = [ -sin(pitch)*cos(yaw), -sin(pitch)*sin(yaw), cos(pitch) ]
function buildSphereLUT(n, yaw, pitch) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const rxR = -sy, ryR = cy;
  const ux = -sp * cy, uy = -sp * sy, uz = cp;
  const fx = cp * cy, fy = cp * sy, fz = sp;

  const maxN = n * n;
  const idx = new Uint32Array(maxN);
  const rx = new Float32Array(maxN);
  const ry = new Float32Array(maxN);
  const rz = new Float32Array(maxN);
  const rim = new Float32Array(maxN);
  let count = 0;
  const half = n * 0.5;
  for (let py = 0; py < n; py++) {
    const yS = 1 - (py + 0.5) / half; // +1 at top (North), -1 at bottom (South)
    for (let px = 0; px < n; px++) {
      const xS = (px + 0.5) / half - 1; // -1 at left (West), +1 at right (East)
      const r2 = xS * xS + yS * yS;
      if (r2 > 1) continue;
      const dS = Math.sqrt(1 - r2);
      idx[count] = (py * n + px) * 4;
      rx[count] = xS * rxR + yS * ux + dS * fx;
      ry[count] = xS * ryR + yS * uy + dS * fy;
      rz[count] = yS * uz + dS * fz;
      rim[count] = Math.pow(1 - dS, 2.6);
      count++;
    }
  }
  return { n, yaw, pitch, count, idx, rx, ry, rz, rim };
}

function defaultCameraForPass(run, midTime) {
  const c = run.orbit;
  const theta = ORB.gmst(run.epoch + midTime * 1000);
  const stEcef = ORB.station(c.lat ?? 33.52, c.lon ?? 73.17, (c.height ?? 500) / 1000);
  const stEci = ORB.rot(stEcef, -theta);
  const mag = Math.hypot(stEci[0], stEci[1], stEci[2]) || 1;
  const ux = stEci[0] / mag, uy = stEci[1] / mag, uz = stEci[2] / mag;
  const yaw = Math.atan2(uy, ux);
  const pitch = Math.asin(Math.max(-1, Math.min(1, uz))) - 0.05;
  return { yaw, pitch, zoom: 1.22 };
}

export default function MissionGlobe3D({
  run,
  milestones,
  playTimeRef,
  target,
  resetSignal,
}) {
  const canvasRef = useRef(null);
  const camRef = useRef(null);
  const dragRef = useRef(null);

  useEffect(() => {
    if (!run || !milestones) return;
    camRef.current = defaultCameraForPass(run, milestones.captureStart);
  }, [run, milestones, resetSignal]);

  useEffect(() => {
    const el = canvasRef.current;
    if (!el || !run || !milestones) return;
    const ctx = el.getContext('2d', { alpha: false });
    if (!camRef.current) camRef.current = defaultCameraForPass(run, milestones.captureStart);

    const cols = run.columns;
    const orbitObj = run.orbit;
    const totalLen = cols.r_X_km.length;
    const periodS = Math.min(totalLen - 1, Math.round(run.period || 5760));
    const maskDeg = run.stationMaskDeg ?? 10;
    const stEcef = ORB.station(orbitObj.lat ?? 33.52, orbitObj.lon ?? 73.17, (orbitObj.height ?? 500) / 1000);
    const tgtEcef = target ? ORB.station(target.lat, target.lon, 0.2) : null;

    // Pre-sample 1 orbital ring (200 vertices) once per run
    const ringPts = [];
    const ringStep = Math.max(1, Math.floor(periodS / 200));
    for (let s = 0; s <= periodS; s += ringStep) {
      ringPts.push({
        r: [cols.r_X_km[s], cols.r_Y_km[s], cols.r_Z_km[s]],
        eclipse: Boolean(cols.eclipse[s]),
      });
    }

    let sphereCanvas = document.createElement('canvas');
    let sphereCtx = sphereCanvas.getContext('2d');
    let sphereImg = null;
    let lut = null;
    let lastShadeKey = '';

    const tex = getEarthTexture();

    const ensureSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cw = Math.max(200, Math.round(el.clientWidth));
      const ch = Math.max(200, Math.round(el.clientHeight));
      if (el.width !== Math.round(cw * dpr) || el.height !== Math.round(ch * dpr)) {
        el.width = Math.round(cw * dpr);
        el.height = Math.round(ch * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      return { w: cw, h: ch };
    };

    const drawFrame = (nowMs) => {
      const { w, h } = ensureSize();
      const cam = camRef.current;
      const tFloat = Math.max(0, Math.min(totalLen - 1, playTimeRef.current || 0));
      const t0 = Math.floor(tFloat);
      const t1 = Math.min(totalLen - 1, t0 + 1);
      const frac = tFloat - t0;

      const rSat = [
        cols.r_X_km[t0] + (cols.r_X_km[t1] - cols.r_X_km[t0]) * frac,
        cols.r_Y_km[t0] + (cols.r_Y_km[t1] - cols.r_Y_km[t0]) * frac,
        cols.r_Z_km[t0] + (cols.r_Z_km[t1] - cols.r_Z_km[t0]) * frac,
      ];
      const msNow = run.epoch + tFloat * 1000;
      const theta = ORB.gmst(msNow);
      const sun = ORB.sun(msNow);

      const cx = w * 0.5;
      const cy = h * 0.5;
      const scale = (Math.min(w, h) * 0.375 * cam.zoom) / ORB.A;
      const rad = ORB.A * scale;

      const cyaw = Math.cos(cam.yaw), syaw = Math.sin(cam.yaw);
      const cpitch = Math.cos(cam.pitch), spitch = Math.sin(cam.pitch);
      const proj = (r) => {
        const horiz = cyaw * r[0] + syaw * r[1];
        const sx = -syaw * r[0] + cyaw * r[1];
        const syUp = -spitch * horiz + cpitch * r[2];
        const depth = cpitch * horiz + spitch * r[2];
        return [cx + sx * scale, cy - syUp * scale, depth];
      };
      const vis = (p) => p[2] >= 0 || Math.hypot(p[0] - cx, p[1] - cy) > rad;

      // 1. Deep space background + stars
      ctx.fillStyle = '#06111c';
      ctx.fillRect(0, 0, w, h);
      const bgGrad = ctx.createRadialGradient(cx, cy, rad * 0.6, cx, cy, Math.max(w, h) * 0.72);
      bgGrad.addColorStop(0, '#0e283d');
      bgGrad.addColorStop(0.55, '#071421');
      bgGrad.addColorStop(1, '#040b12');
      ctx.fillStyle = bgGrad;
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#cce7f8';
      for (const [sx, sy, alpha, sz] of cachedStars) {
        ctx.globalAlpha = alpha * 0.45;
        ctx.fillRect(sx * w, sy * h, sz, sz);
      }
      ctx.globalAlpha = 1;

      // 2. Shaded 3D Earth sphere (re-shaded only when camera moves or Earth rotates >= 15 s)
      const res = Math.max(160, Math.min(380, Math.round(rad * 1.65)));
      const shadeBucket = Math.floor(tFloat / 15);
      const shadeKey = `${res}|${cam.yaw.toFixed(3)}|${cam.pitch.toFixed(3)}|${shadeBucket}`;
      if (shadeKey !== lastShadeKey) {
        lastShadeKey = shadeKey;
        if (!lut || lut.n !== res || Math.abs(lut.yaw - cam.yaw) > 1e-4 || Math.abs(lut.pitch - cam.pitch) > 1e-4) {
          lut = buildSphereLUT(res, cam.yaw, cam.pitch);
        }
        if (sphereCanvas.width !== res) {
          sphereCanvas.width = res;
          sphereCanvas.height = res;
          sphereImg = sphereCtx.createImageData(res, res);
        }
        const data = sphereImg.data;
        const ct = Math.cos(theta), st = Math.sin(theta);
        const texW = tex.w, texH = tex.h, texData = tex.data;
        const halfW = 0.5 * texW, invPi = 1 / Math.PI;
        const sunX = sun[0], sunY = sun[1], sunZ = sun[2];
        const { count, idx, rx: rxA, ry: ryA, rz: rzA, rim: rimA } = lut;
        for (let i = 0; i < count; i++) {
          const rx = rxA[i], ry = ryA[i], rz = rzA[i];
          const ex = ct * rx + st * ry;
          const ey = -st * rx + ct * ry;
          const lon = Math.atan2(ey, ex);
          const lat = Math.asin(rz > 1 ? 1 : rz < -1 ? -1 : rz);
          let tx = ((lon * invPi + 1) * halfW) | 0;
          if (tx < 0) tx = 0; else if (tx >= texW) tx = texW - 1;
          let ty = ((0.5 - lat * invPi) * texH) | 0;
          if (ty < 0) ty = 0; else if (ty >= texH) ty = texH - 1;
          const k = (ty * texW + tx) * 4;
          const j = idx[i];
          const lit = rx * sunX + ry * sunY + rz * sunZ;
          const factor = lit > 0 ? 0.38 + 0.62 * Math.sqrt(lit) : 0.35;
          const rim = rimA[i];
          const rV = texData[k] * factor + rim * 46;
          const gV = texData[k + 1] * factor + rim * 138;
          const bV = texData[k + 2] * factor + rim * 176;
          data[j] = rV > 255 ? 255 : rV;
          data[j + 1] = gV > 255 ? 255 : gV;
          data[j + 2] = bV > 255 ? 255 : bV;
          data[j + 3] = 255;
        }
        sphereCtx.putImageData(sphereImg, 0, 0);
      }

      ctx.save();
      ctx.shadowColor = '#46c2e866';
      ctx.shadowBlur = 28;
      ctx.drawImage(sphereCanvas, cx - rad, cy - rad, rad * 2, rad * 2);
      ctx.restore();
      ctx.strokeStyle = '#7ad4ec77';
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.stroke();

      // 3. 3D Orbital Track Ring
      let prev = null;
      ctx.lineWidth = 1.8;
      for (let i = 0; i < ringPts.length; i++) {
        const pt = ringPts[i];
        const p = proj(pt.r);
        if (prev && vis(prev) && vis(p)) {
          ctx.strokeStyle = pt.eclipse ? '#f0b64da0' : '#72e3e8a8';
          ctx.beginPath();
          ctx.moveTo(prev[0], prev[1]);
          ctx.lineTo(p[0], p[1]);
          ctx.stroke();
        }
        prev = p;
      }

      const drawCap = (centerUnit, betaRad, strokeCol, fillCol, dashed = false) => {
        if (!(betaRad > 0.002)) return [];
        const cn = Math.hypot(centerUnit[0], centerUnit[1], centerUnit[2]) || 1;
        const uz = [centerUnit[0] / cn, centerUnit[1] / cn, centerUnit[2] / cn];
        const ref = Math.abs(uz[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
        const ux0 = [uz[1] * ref[2] - uz[2] * ref[1], uz[2] * ref[0] - uz[0] * ref[2], uz[0] * ref[1] - uz[1] * ref[0]];
        const un = Math.hypot(ux0[0], ux0[1], ux0[2]) || 1;
        const ux = [ux0[0] / un, ux0[1] / un, ux0[2] / un];
        const uy = [uz[1] * ux[2] - uz[2] * ux[1], uz[2] * ux[0] - uz[0] * ux[2], uz[0] * ux[1] - uz[1] * ux[0]];
        const cb = Math.cos(betaRad), sb = Math.sin(betaRad);
        const pts = [];
        for (let k = 0; k <= 44; k++) {
          const a = (k / 44) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const v = [
            (cb * uz[0] + sb * (ca * ux[0] + sa * uy[0])) * ORB.A,
            (cb * uz[1] + sb * (ca * ux[1] + sa * uy[1])) * ORB.A,
            (cb * uz[2] + sb * (ca * ux[2] + sa * uy[2])) * ORB.A,
          ];
          const pr = proj(v);
          if (pr[2] >= 0) pts.push(pr);
          else if (pts.length && pts[pts.length - 1] !== null) pts.push(null);
        }
        ctx.save();
        if (dashed) ctx.setLineDash([4, 4]);
        ctx.strokeStyle = strokeCol;
        ctx.fillStyle = fillCol;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        let open = false;
        for (const p of pts) {
          if (!p) { open = false; continue; }
          if (!open) { ctx.moveTo(p[0], p[1]); open = true; }
          else ctx.lineTo(p[0], p[1]);
        }
        ctx.stroke();
        if (fillCol && pts.every(Boolean) && pts.length > 4) {
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        return pts.filter(Boolean);
      };

      const rSatMag = Math.hypot(rSat[0], rSat[1], rSat[2]) || ORB.A;
      const inPass = Boolean(cols.station_visible[t0]);
      const isCapturing = tFloat >= milestones.captureStart && tFloat < milestones.imageTime;
      const isDownlinking = tFloat >= milestones.downlinkStart && tFloat <= milestones.deliveryComplete && (cols.received_B[t0] > 0 || tFloat <= milestones.downlinkStart + 1);

      // 4. IST-GS-01 Ground Station & 10 deg RF visibility cone
      const stEci = ORB.rot(stEcef, -theta);
      const maskRad = maskDeg * ORB.D;
      const gsBeta = Math.max(0, Math.acos(Math.min(1, (ORB.A / rSatMag) * Math.cos(maskRad))) - maskRad);
      drawCap(stEci, gsBeta, inPass ? '#79ddd7cc' : '#f5bf7088', inPass ? '#79ddd714' : '#f5bf700d', true);

      const stScreen = proj(stEci);
      if (stScreen[2] >= 0) {
        ctx.fillStyle = inPass ? '#79ddd733' : '#f5bf7033';
        ctx.beginPath(); ctx.arc(stScreen[0], stScreen[1], inPass ? 10 : 7, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = inPass ? '#8ef5eb' : '#f5bf70';
        ctx.beginPath(); ctx.arc(stScreen[0], stScreen[1], 3.8, 0, Math.PI * 2); ctx.fill();
        ctx.font = '700 11px Manrope, system-ui';
        ctx.fillStyle = '#07131e';
        ctx.fillText('IST-GS-01', stScreen[0] + 9, stScreen[1] - 5);
        ctx.fillStyle = inPass ? '#9efaf0' : '#f8cc82';
        ctx.fillText('IST-GS-01', stScreen[0] + 8, stScreen[1] - 6);
      }

      // 5. Punjab / Pakistan Imaging Target Pin
      if (tgtEcef) {
        const tgtEci = ORB.rot(tgtEcef, -theta);
        const tgtScreen = proj(tgtEci);
        if (tgtScreen[2] >= 0) {
          const pulse = isCapturing ? 8 + 4 * Math.sin(nowMs * 0.015) : 5;
          ctx.strokeStyle = isCapturing ? '#ffd17a' : '#79ddd7aa';
          ctx.lineWidth = isCapturing ? 2 : 1.2;
          ctx.beginPath(); ctx.arc(tgtScreen[0], tgtScreen[1], pulse, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = isCapturing ? '#ffd17a' : '#79ddd7';
          ctx.beginPath(); ctx.arc(tgtScreen[0], tgtScreen[1], 2.8, 0, Math.PI * 2); ctx.fill();
        }
      }

      // 6. Camera Optical FOV Cone & Footprint on Earth Surface
      const satScreen = proj(rSat);
      const satEdge = Math.min(((orbitObj.fov ?? 31.57) / 2 + (orbitObj.tilt ?? 0)) * ORB.D, Math.asin(Math.min(1, ORB.A / rSatMag)));
      const satBeta = Math.max(0.015, Math.asin(Math.min(1, (rSatMag / ORB.A) * Math.sin(satEdge))) - satEdge);
      const fovRing = drawCap(
        rSat,
        satBeta,
        isCapturing ? '#ffd076' : '#79ddd7cc',
        isCapturing ? '#ffd07638' : '#79ddd71c',
        false,
      );

      if (vis(satScreen)) {
        if (fovRing.length >= 6) {
          ctx.save();
          ctx.strokeStyle = isCapturing ? '#ffd076aa' : '#79ddd755';
          ctx.lineWidth = isCapturing ? 1.5 : 1;
          for (const k of [0, Math.floor(fovRing.length / 4), Math.floor(fovRing.length / 2), Math.floor((3 * fovRing.length) / 4)]) {
            ctx.beginPath();
            ctx.moveTo(satScreen[0], satScreen[1]);
            ctx.lineTo(fovRing[k][0], fovRing[k][1]);
            ctx.stroke();
          }
          ctx.restore();
        }

        // 7. Animated RF Downlink Beam to IST-GS-01
        if (inPass && stScreen[2] >= 0) {
          ctx.save();
          ctx.strokeStyle = isDownlinking ? '#84f6ea' : '#f5bf70aa';
          ctx.lineWidth = isDownlinking ? 2.2 : 1.3;
          ctx.setLineDash([6, 5]);
          ctx.lineDashOffset = -(nowMs * (isDownlinking ? 0.065 : 0.025));
          ctx.beginPath();
          ctx.moveTo(satScreen[0], satScreen[1]);
          ctx.lineTo(stScreen[0], stScreen[1]);
          ctx.stroke();
          ctx.setLineDash([]);

          if (isDownlinking) {
            for (let p = 0; p < 4; p++) {
              const u = ((nowMs * 0.0014) + p * 0.25) % 1;
              const px = satScreen[0] + (stScreen[0] - satScreen[0]) * u;
              const py = satScreen[1] + (stScreen[1] - satScreen[1]) * u;
              ctx.fillStyle = '#ffffff';
              ctx.shadowColor = '#79ddd7';
              ctx.shadowBlur = 10;
              ctx.beginPath(); ctx.arc(px, py, 3.2, 0, Math.PI * 2); ctx.fill();
            }
          }
          ctx.restore();
        }

        // 8. Stylized 3D CubeSat marker
        ctx.save();
        ctx.translate(satScreen[0], satScreen[1]);
        ctx.shadowColor = isCapturing ? '#ffd076' : '#7ef4eb';
        ctx.shadowBlur = 14;
        ctx.fillStyle = '#4cb3d9';
        ctx.fillRect(-13, -2.5, 8, 5);
        ctx.fillRect(5, -2.5, 8, 5);
        ctx.fillStyle = isCapturing ? '#ffe39f' : '#f2feff';
        ctx.fillRect(-4, -4, 8, 8);
        ctx.restore();

        // Callout badge shifted left when close to IST-GS-01
        const nearGs = stScreen[2] >= 0 && Math.hypot(satScreen[0] - stScreen[0], satScreen[1] - stScreen[1]) < 74;
        const lx = nearGs
          ? Math.max(12, satScreen[0] - 66)
          : Math.max(12, Math.min(w - 92, satScreen[0] + 15));
        const ly = nearGs
          ? Math.max(20, satScreen[1] - 14)
          : Math.max(20, satScreen[1] - 10);
        ctx.font = '700 11px Manrope, system-ui';
        ctx.fillStyle = '#06121e';
        ctx.fillText('NCDTL-1', lx + 1, ly + 1);
        ctx.fillStyle = '#f2feff';
        ctx.fillText('NCDTL-1', lx, ly);
      }

      // 9. Sun vector arrow at limb (clamped clear of bottom HUD bar)
      const solar = proj([sun[0] * ORB.A * 1.18, sun[1] * ORB.A * 1.18, sun[2] * ORB.A * 1.18]);
      const dx = solar[0] - cx, dy = solar[1] - cy, dm = Math.hypot(dx, dy);
      if (dm > 1) {
        const ex = cx + (dx / dm) * rad * 1.04, ey = cy + (dy / dm) * rad * 1.04;
        const tx = cx + (dx / dm) * rad * 1.15, ty = cy + (dy / dm) * rad * 1.15;
        const safeTy = Math.max(20, Math.min(h - 46, ty));
        ctx.strokeStyle = '#f5bf70';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(ex, ey); ctx.lineTo(tx, safeTy); ctx.stroke();
        ctx.fillStyle = '#f5bf70';
        ctx.beginPath(); ctx.arc(tx, safeTy, 3.5, 0, Math.PI * 2); ctx.fill();
        ctx.font = '700 10px Manrope, system-ui';
        ctx.fillText('SUN', Math.max(12, Math.min(w - 36, tx + 7)), Math.max(18, Math.min(h - 46, safeTy + 3)));
      }

      // 10. Minimal corner HUD caption
      const ec = eclipseFactor(rSat, sun);
      ctx.font = '700 10px Manrope, system-ui';
      ctx.fillStyle = '#8eb3ca';
      ctx.fillText('3D ECI ORBITAL VIEW', 14, 22);
      ctx.fillStyle = ec.state === 'Umbra' ? '#f5bf70' : '#79ddd7';
      ctx.fillText(`${ec.state.toUpperCase()} · ν ${(ec.nu * 100).toFixed(0)}%`, 14, 37);
    };

    let rafId = 0;
    const loop = (now) => {
      drawFrame(now);
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    // Interactive drag-to-rotate (right-handed: drag right -> yaw decreases, drag down -> pitch increases)
    const onDown = (e) => {
      el.setPointerCapture?.(e.pointerId);
      dragRef.current = { x: e.clientX, y: e.clientY, yaw: camRef.current.yaw, pitch: camRef.current.pitch };
    };
    const onMove = (e) => {
      if (!dragRef.current) return;
      const dx = e.clientX - dragRef.current.x;
      const dy = e.clientY - dragRef.current.y;
      camRef.current = {
        ...camRef.current,
        yaw: dragRef.current.yaw - dx * 0.007,
        pitch: Math.max(-1.45, Math.min(1.45, dragRef.current.pitch + dy * 0.007)),
      };
    };
    const onUp = () => { dragRef.current = null; };
    const onWheel = (e) => {
      e.preventDefault();
      const nextZoom = Math.max(0.82, Math.min(2.2, camRef.current.zoom * (e.deltaY > 0 ? 0.92 : 1.09)));
      camRef.current = { ...camRef.current, zoom: nextZoom };
    };

    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(rafId);
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('wheel', onWheel);
    };
  }, [run, milestones, playTimeRef, target]);

  return (
    <canvas
      ref={canvasRef}
      className="mc-globe-canvas"
      aria-label="Live 3D Earth globe showing NCDTL-1 orbit, Pakistan imaging cone, and IST-GS-01 RF downlink beam"
    />
  );
}
