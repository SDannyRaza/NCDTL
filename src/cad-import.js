// Client-side OBJ & STL (ASCII / Binary) CAD mesh importer for Week 2 3D assembly review.
// Zero external dependencies; caps triangle count to stay responsive in browser WebGL/software viewport.

const MAX_TRIANGLES = 12000;

function finalizeFaces(rawTriangles, name, fallbackColor = '#9cc3d6') {
  if (!rawTriangles.length) throw new Error('No valid triangles found in CAD file.');
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  let area = 0;

  const faces = [];
  for (let i = 0; i < rawTriangles.length; i++) {
    const [a, b, c] = rawTriangles[i];
    for (const p of [a, b, c]) {
      if (!Number.isFinite(p[0]) || !Number.isFinite(p[1]) || !Number.isFinite(p[2])) continue;
      if (p[0] < minX) minX = p[0]; if (p[0] > maxX) maxX = p[0];
      if (p[1] < minY) minY = p[1]; if (p[1] > maxY) maxY = p[1];
      if (p[2] < minZ) minZ = p[2]; if (p[2] > maxZ) maxZ = p[2];
    }
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    area += 0.5 * Math.hypot(nx, ny, nz);
    faces.push({ v: [a, b, c], color: fallbackColor, part: 'CAD' });
  }

  const size = [maxX - minX, maxY - minY, maxZ - minZ];
  const center = [(minX + maxX) / 2, (minY + maxY) / 2, (minZ + maxZ) / 2];
  // Re-center imported mesh at spacecraft origin for consistent inspection
  const centeredFaces = faces.map(f => ({
    ...f,
    v: f.v.map(p => [p[0] - center[0], p[1] - center[1], p[2] - center[2]]),
  }));

  return {
    name,
    triangles: faces.length,
    truncated: faces.length >= MAX_TRIANGLES,
    boundsMm: size,
    areaMm2: area,
    faces: centeredFaces,
    fits1U: size[0] <= 100.01 && size[1] <= 100.01 && size[2] <= 113.51,
  };
}

export function parseObjMesh(text, name = 'Imported OBJ') {
  const verts = [];
  const tris = [];
  const lines = String(text).split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('v ')) {
      const parts = line.split(/\s+/);
      if (parts.length >= 4) verts.push([+parts[1], +parts[2], +parts[3]]);
    } else if (line.startsWith('f ')) {
      const idx = line.split(/\s+/).slice(1).map(tok => {
        const raw = parseInt(tok.split('/')[0], 10);
        return raw < 0 ? verts.length + raw : raw - 1;
      }).filter(k => k >= 0 && k < verts.length);
      for (let k = 1; k + 1 < idx.length && tris.length < MAX_TRIANGLES; k++) {
        tris.push([verts[idx[0]], verts[idx[k]], verts[idx[k + 1]]]);
      }
    }
  }
  return finalizeFaces(tris, name);
}

export function parseStlMesh(buffer, name = 'Imported STL') {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const isBinary = bytes.length >= 84 && (84 + view.getUint32(80, true) * 50) === bytes.length;
  const tris = [];

  if (isBinary) {
    const count = Math.min(MAX_TRIANGLES, view.getUint32(80, true));
    let off = 84;
    for (let i = 0; i < count; i++) {
      off += 12; // skip facet normal
      const a = [view.getFloat32(off, true), view.getFloat32(off + 4, true), view.getFloat32(off + 8, true)];
      const b = [view.getFloat32(off + 12, true), view.getFloat32(off + 16, true), view.getFloat32(off + 20, true)];
      const c = [view.getFloat32(off + 24, true), view.getFloat32(off + 28, true), view.getFloat32(off + 32, true)];
      off += 38;
      tris.push([a, b, c]);
    }
  } else {
    const text = new TextDecoder('utf-8').decode(bytes);
    const re = /vertex\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)\s+([-+]?\d*\.?\d+(?:[eE][-+]?\d+)?)/g;
    let cur = [];
    let m;
    while ((m = re.exec(text)) && tris.length < MAX_TRIANGLES) {
      cur.push([+m[1], +m[2], +m[3]]);
      if (cur.length === 3) {
        tris.push(cur);
        cur = [];
      }
    }
  }
  return finalizeFaces(tris, name);
}

export async function importCadFile(file) {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.obj')) return parseObjMesh(await file.text(), file.name);
  if (lower.endsWith('.stl')) return parseStlMesh(await file.arrayBuffer(), file.name);
  throw new Error('Unsupported CAD format. Please upload an .obj or .stl mesh exported from your CAD tool.');
}
