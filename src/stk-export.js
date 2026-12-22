// Interoperability exporters for Ansys STK, NASA GMAT, CesiumJS, and Google Earth.
// Pure JS (Node-testable, zero DOM dependencies).

const R_EQ = 6378.137;
const F = 1 / 298.257223563;
const E2 = F * (2 - F);

function gmstRad(ms) {
  const jd = ms / 86400000 + 2440587.5;
  const T = (jd - 2451545) / 36525;
  const deg = (280.46061837 + 360.98564736629 * (jd - 2451545) + 0.000387933 * T * T - (T * T * T) / 38710000) % 360;
  return (((deg + 360) % 360) * Math.PI) / 180;
}

function eciToLatLonAlt(rEci, ms) {
  const theta = gmstRad(ms);
  const ct = Math.cos(theta), st = Math.sin(theta);
  const x = ct * rEci[0] + st * rEci[1];
  const y = -st * rEci[0] + ct * rEci[1];
  const z = rEci[2];
  const p = Math.hypot(x, y);
  let lat = Math.atan2(z, p * (1 - E2));
  for (let i = 0; i < 6; i++) {
    const sinL = Math.sin(lat);
    const N = R_EQ / Math.sqrt(1 - E2 * sinL * sinL);
    lat = Math.atan2(z + E2 * N * sinL, p);
  }
  const sinL = Math.sin(lat);
  const N = R_EQ / Math.sqrt(1 - E2 * sinL * sinL);
  const altKm = p * Math.cos(lat) + z * Math.sin(lat) - N * (1 - E2 * sinL * sinL);
  return {
    latDeg: (lat * 180) / Math.PI,
    lonDeg: (Math.atan2(y, x) * 180) / Math.PI,
    altKm,
  };
}

// Standards-compliant CCSDS 502.0-B-2 Orbit Ephemeris Message (opens in STK & GMAT)
export function exportCCSDS_OEM(samples, {
  objectName = 'NCDTL-1',
  objectId = '2026-001A',
  epochMs = Date.UTC(2026, 10, 23),
  refFrame = 'TEME',
  originator = 'NCDTL',
} = {}) {
  if (!samples?.length) throw new Error('No ephemeris samples to export.');
  const iso = (ms) => new Date(ms).toISOString().replace('Z', '');
  const startIso = iso(epochMs + samples[0].t * 1000);
  const stopIso = iso(epochMs + samples.at(-1).t * 1000);
  const nowIso = iso(Date.now());
  const fmt = (n) => n.toFixed(6).padStart(14, ' ');
  const header = [
    'CCSDS_OEM_VERS = 2.0',
    `CREATION_DATE  = ${nowIso}`,
    `ORIGINATOR     = ${originator}`,
    '',
    'META_START',
    `OBJECT_NAME    = ${objectName}`,
    `OBJECT_ID      = ${objectId}`,
    'CENTER_NAME    = EARTH',
    `REF_FRAME      = ${refFrame}`,
    'TIME_SYSTEM    = UTC',
    `START_TIME     = ${startIso}`,
    `STOP_TIME      = ${stopIso}`,
    'INTERPOLATION  = HERMITE',
    'INTERPOLATION_DEGREE = 5',
    'META_STOP',
    '',
  ];
  const rows = samples.map(
    (s) => `${iso(epochMs + s.t * 1000)} ${fmt(s.r[0])} ${fmt(s.r[1])} ${fmt(s.r[2])} ${fmt(s.v[0])} ${fmt(s.v[1])} ${fmt(s.v[2])}`,
  );
  return [...header, ...rows, ''].join('\n');
}

// KML 2.2 3D ground track & IST ground station placemark (opens in Google Earth / STK Globe)
export function exportKML(samples, {
  name = 'NCDTL-1 HPOP Ground Track',
  epochMs = Date.UTC(2026, 10, 23),
  station = { name: 'IST-GS-01 (Islamabad)', lat: 33.51981, lon: 73.17582, altM: 500 },
} = {}) {
  if (!samples?.length) throw new Error('No ephemeris samples to export.');
  const coords = samples.map((s) => {
    const g = eciToLatLonAlt(s.r, epochMs + s.t * 1000);
    return `${g.lonDeg.toFixed(5)},${g.latDeg.toFixed(5)},${(g.altKm * 1000).toFixed(1)}`;
  });
  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    <name>${name}</name>
    <Style id="orbitLine">
      <LineStyle><color>ffd7dd79</color><width>2.5</width></LineStyle>
      <PolyStyle><color>22d7dd79</color></PolyStyle>
    </Style>
    <Placemark>
      <name>${station.name}</name>
      <Point><coordinates>${station.lon},${station.lat},${station.altM}</coordinates></Point>
    </Placemark>
    <Placemark>
      <name>${name}</name>
      <styleUrl>#orbitLine</styleUrl>
      <LineString>
        <altitudeMode>absolute</altitudeMode>
        <coordinates>${coords.join(' ')}</coordinates>
      </LineString>
    </Placemark>
  </Document>
</kml>
`;
}

// CesiumJS / STK Cesium CZML packet (time-dynamic inertial satellite orbit)
export function exportCZML(samples, {
  name = 'NCDTL-1',
  epochMs = Date.UTC(2026, 10, 23),
} = {}) {
  if (!samples?.length) throw new Error('No ephemeris samples to export.');
  const startIso = new Date(epochMs + samples[0].t * 1000).toISOString();
  const stopIso = new Date(epochMs + samples.at(-1).t * 1000).toISOString();
  const cartesian = [];
  for (const s of samples) {
    cartesian.push(s.t, s.r[0] * 1000, s.r[1] * 1000, s.r[2] * 1000);
  }
  return JSON.stringify([
    {
      id: 'document',
      name: `${name} Digital Twin Orbit`,
      version: '1.0',
      clock: {
        interval: `${startIso}/${stopIso}`,
        currentTime: startIso,
        multiplier: 60,
        range: 'LOOP_STOP',
      },
    },
    {
      id: `Satellite/${name}`,
      name,
      availability: `${startIso}/${stopIso}`,
      path: {
        material: { solidColor: { color: { rgba: [121, 221, 215, 220] } } },
        width: 2,
        leadTime: 1800,
        trailTime: 5400,
      },
      point: {
        color: { rgba: [245, 191, 112, 255] },
        pixelSize: 8,
      },
      position: {
        interpolationAlgorithm: 'LAGRANGE',
        interpolationDegree: 5,
        referenceFrame: 'INERTIAL',
        epoch: startIso,
        cartesian,
      },
    },
  ], null, 2);
}
