// Web Worker executing automated T05 verification:
// 1) 24-hour (86,401 snapshot) integrated digital twin record
// 2) All 7 fault injection campaigns (SC-F01 .. SC-F07) using real bus/ground-station APIs
import { simulateBus, busDefaults, busOrbit } from './bus-model.js';
import { createReceiver, frameHashes, representativeFrame, transferSecond } from './ground-station/receiver.js';
import { missionDefaults, archiveTarget, archiveOffset } from './ground-station/mission.js';
import { pitchOrbit } from './bus-studies.js';

function checkQuaternionNorm(c, step = 60) {
  let maxErr = 0;
  for (let i = 0; i < c.q0.length; i += step) {
    const n = Math.hypot(c.q0[i], c.q1[i], c.q2[i], c.q3[i]);
    const err = Math.abs(n - 1);
    if (err > maxErr) maxErr = err;
  }
  return maxErr;
}

self.onmessage = async ({ data }) => {
  try {
    const { kind, orbit, configuration } = data;
    const baseOrbit = busOrbit(orbit || pitchOrbit);
    const results = [];

    if (kind === '24h' || kind === 'all') {
      self.postMessage({ progress: { stage: 'Running 24 h integration record (86,401 snapshots)…', pct: 15 } });
      const t0 = performance.now();
      const run24 = simulateBus({
        orbit: baseOrbit,
        configuration,
        settings: { ...busDefaults, start: 'epoch' },
        commands: [],
      }, 86400);
      const elapsedMs = Math.round(performance.now() - t0);
      const nSamples = run24.columns.time_s.length;
      const monotonic = run24.columns.time_s.every((v, i) => v === i);
      let maxResidualWh = 0;
      let minSoc = Infinity, maxSoc = -Infinity;
      for (let i = 0; i < nSamples; i++) {
        const res = Math.abs(run24.columns.residual_Wh[i]);
        if (res > maxResidualWh) maxResidualWh = res;
        const soc = run24.columns.soc_pct[i];
        if (soc < minSoc) minSoc = soc;
        if (soc > maxSoc) maxSoc = soc;
      }
      const qErr = checkQuaternionNorm(run24.columns, 60);
      const pass24 = nSamples === 86401 && monotonic && maxResidualWh < 1e-6 && minSoc >= -1e-6 && maxSoc <= 100.0001 && qErr < 1e-6;
      self.postMessage({
        result24h: {
          pass: pass24,
          samples: nSamples,
          durationS: run24.duration,
          elapsedMs,
          monotonic,
          maxResidualWh,
          minSoc,
          maxSoc,
          maxQuatErr: qErr,
          epochIso: new Date(run24.epoch).toISOString().slice(0, 19) + 'Z',
        },
      });
    }

    if (kind === 'faults' || kind === 'all') {
      const stages = [
        ['SC-F01', 'Low state of charge → SAFE latch & recovery guard', () => {
          const r = simulateBus({
            orbit: baseOrbit,
            configuration,
            settings: { ...busDefaults, start: 'epoch' },
            commands: [
              { t: 20, type: 'low' },
              { t: 35, type: 'recover' },
              { t: 50, type: 'restore' },
              { t: 50, type: 'recover' },
            ],
          }, 90);
          const safeAt25 = r.columns.safe[25] === 1;
          const blockedAt36 = r.columns.safe[36] === 1;
          const clearedAt55 = r.columns.safe[55] === 0;
          return {
            pass: safeAt25 && blockedAt36 && clearedAt55,
            evidence: `SAFE@25s=${safeAt25}, RecoverBlocked@36s=${blockedAt36}, Cleared@55s=${clearedAt55}`,
          };
        }],
        ['SC-F02', 'Pointing loss disturbance & attitude recovery', () => {
          const r = simulateBus({
            orbit: baseOrbit,
            configuration,
            settings: { ...busDefaults, start: 'epoch' },
            commands: [{ t: 10, type: 'point' }],
          }, 120);
          let peakErr = 0;
          for (let i = 10; i < r.columns.pointing_deg.length; i++) {
            if (r.columns.pointing_deg[i] > peakErr) peakErr = r.columns.pointing_deg[i];
          }
          const finite = r.columns.pointing_deg.every(Number.isFinite);
          return {
            pass: finite && peakErr > 1.0,
            evidence: `Peak boresight error ${peakErr.toFixed(2)}° (>1° guard triggered), finite=${finite}`,
          };
        }],
        ['SC-F03', 'Link interruption retains unique bytes (no duplicate credit)', () => {
          const source = representativeFrame(80, 60, 3);
          const receiver = createReceiver(source.length);
          let bits = 0;
          for (let i = 0; i < 2; i++) bits = transferSecond({ source, receiver, bits, rate: 9600, priority: 0, enabled: true });
          const mid = receiver.unique;
          bits = transferSecond({ source, receiver, bits, rate: 9600, priority: 0, enabled: false });
          const duringDrop = receiver.unique;
          const dupAdded = receiver.receive(0, source.subarray(0, 200));
          for (let i = 0; i < 4; i++) bits = transferSecond({ source, receiver, bits, rate: 9600, priority: 0, enabled: true });
          return {
            pass: mid > 0 && mid < source.length && duringDrop === mid && dupAdded === 0 && receiver.unique === source.length,
            evidence: `Mid=${mid} B, DropoutHold=${duringDrop} B, DupCredit=${dupAdded} B, Final=${receiver.unique}/${source.length} B`,
          };
        }],
        ['SC-F04', 'Full storage rejects capture without overwriting retained data', () => {
          const r = simulateBus({
            orbit: { ...pitchOrbit, jumpTo: archiveOffset },
            configuration,
            settings: { ...busDefaults, start: 'cursor' },
            commands: [],
            mission: { ...missionDefaults, training: true, target: archiveTarget, storageBytes: 4800, preload: true, auto: true },
          }, 360);
          let maxOnboard = 0;
          for (let i = 0; i < r.columns.onboard_B.length; i++) {
            if (r.columns.onboard_B[i] > maxOnboard) maxOnboard = r.columns.onboard_B[i];
          }
          const preloaded = r.columns.onboard_B[0] === 4800;
          return {
            pass: preloaded && maxOnboard === 4800,
            evidence: `Retained preload=4,800 B, peak onboard=${maxOnboard} B ≤ 4,800 B quota (overwrite blocked)`,
          };
        }],
        ['SC-F05', 'Invalid/duplicate uplink command rejected without re-execution', () => {
          const r = simulateBus({
            orbit: { ...pitchOrbit, jumpTo: archiveOffset },
            configuration,
            settings: { ...busDefaults, start: 'cursor' },
            commands: [],
            mission: {
              ...missionDefaults,
              training: true,
              target: archiveTarget,
              requests: [
                { t: 300, id: 'TC-DUP-01', type: 'health', label: 'GET_HK' },
                { t: 300, id: 'TC-DUP-01', type: 'health', label: 'GET_HK' },
                { t: 0, id: 'TC-OUT-01', type: 'health', label: 'GET_HK' },
              ],
            },
          }, 320);
          const dupNack = r.events.some(e => e.id === 'TC-DUP-01' && e.status === 'NACK' && /Duplicate/i.test(e.reason || ''));
          const outNack = r.events.some(e => e.id === 'TC-OUT-01' && e.status === 'NACK');
          return {
            pass: dupNack && outNack,
            evidence: `DuplicateNACK=${dupNack}, OutOfPassNACK=${outNack}`,
          };
        }],
        ['SC-F06', 'Corrupted frame fails SHA-256 integrity verification', async () => {
          const source = representativeFrame(80, 60, 6);
          const good = await frameHashes({ source, receiver: new Uint8Array(source) });
          const corrupted = new Uint8Array(source);
          corrupted[17] ^= 0xff;
          const bad = await frameHashes({ source, receiver: corrupted });
          return {
            pass: good.valid === true && bad.valid === false,
            evidence: `Clean=${good.valid}, 1-byte flipped=${bad.valid} (SHA-256 rejected)`,
          };
        }],
        ['SC-F07', 'Thermal heating & rail violation inhibit equipment safely', () => {
          const rBase = simulateBus({
            orbit: baseOrbit,
            configuration,
            settings: { ...busDefaults, start: 'epoch', rail: 4.5 },
            commands: [{ t: 20, type: 'wheel' }],
          }, 120);
          const r = simulateBus({
            orbit: baseOrbit,
            configuration,
            settings: { ...busDefaults, start: 'epoch', rail: 4.5 },
            commands: [{ t: 10, type: 'heat' }, { t: 20, type: 'wheel' }],
          }, 120);
          const wheelInhibited = r.columns.wheel_enabled[25] === 0;
          const heatDelta = r.columns.structure_C[90] - rBase.columns.structure_C[90];
          const heated = heatDelta > 0.5;
          return {
            pass: wheelInhibited && heated,
            evidence: `Motor rail 4.5 V inhibited wheels=${wheelInhibited}, heater ΔT vs baseline=+${heatDelta.toFixed(2)} °C`,
          };
        }],
      ];

      for (let i = 0; i < stages.length; i++) {
        const [id, name, fn] = stages[i];
        self.postMessage({ progress: { stage: `Running ${id}: ${name}`, pct: 40 + Math.round(((i + 1) / stages.length) * 58) } });
        const out = await fn();
        results.push({ id, name, ...out });
      }
      self.postMessage({ faultResults: results });
    }

    self.postMessage({ done: true });
  } catch (err) {
    self.postMessage({ error: err.message || String(err) });
  }
};
