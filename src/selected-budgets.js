import {solarPower} from './premium-data.js';
import {LINK_FIXTURE, freeSpaceLossDb, linkMarginDb} from './radio-budget.js';

export const budgetDefaults = Object.freeze({
  angle: 0, sunMin: 60, period: 96, eff: 0.9, cameraDutyPct: 100, coreLoadW: null, frames: 1,
  rangeKm: 1000, rateBps: LINK_FIXTURE.rateBps, efficiencyPct: LINK_FIXTURE.efficiency * 100,
  usableSeconds: LINK_FIXTURE.usableSeconds, messageBytes: LINK_FIXTURE.messageBytes
});

export function selectedLink(parts, scenario = {}) {
  const s = {...budgetDefaults, ...scenario};
  const antenna = parts.find(p => p.kind === 'antenna');
  const camera = parts.find(p => p.kind === 'camera');
  const available = Boolean(antenna && parts.some(p => p.kind === 'avionics'));
  const batteryAvailable = parts.some(p => p.kind === 'battery');
  return {
    ...LINK_FIXTURE, available, batteryAvailable,
    operationalAvailable: available && batteryAvailable,
    spacecraftGainDbi: antenna?.boresightGainDbi ?? null,
    imageBytes: camera?.frameBytes ?? 0, rateBps: s.rateBps, efficiency: s.efficiencyPct / 100,
    usableSeconds: s.usableSeconds, messageBytes: s.messageBytes
  };
}

export function selectedBudgets(parts, metrics, scenario = {}) {
  const s = {...budgetDefaults, ...scenario};
  const massRows = Object.values(parts.reduce((rows, part) => {
    const row = rows[part.id] ??= {
      id: part.id, name: part.name, quantity: 0, unitMassG: part.mass, allocatedMassG: 0
    };
    row.quantity += 1;
    row.allocatedMassG += part.mass;
    return rows;
  }, {}));
  const panelRows = parts.filter(p => p.kind === 'solar').map(p => ({
    id: p.key, name: p.name, peakW: p.peakW, projectedW: solarPower([p], s.angle)
  }));
  const sunHours = Math.min(s.sunMin, s.period) / 60;
  const orbitHours = s.period / 60;
  const eclipseHours = Math.max(0, s.period - s.sunMin) / 60;
  const loadRows = parts.filter(p => 'nominalLoadW' in p || 'activeLoadW' in p).map(p => {
    const isCamera = 'activeLoadW' in p;
    const watts = isCamera ? p.activeLoadW * s.cameraDutyPct / 100
      : p.kind === 'avionics' ? s.coreLoadW
      : p.nominalLoadW;
    return {
      id: p.key, name: p.name, watts,
      energyWh: watts === null ? null : watts * (isCamera ? sunHours : orbitHours),
      basis: isCamera ? 'sunlit imaging duty'
        : p.kind === 'avionics' ? 'assumed whole orbit'
        : 'whole orbit nominal'
    };
  });
  const knownLoadW = loadRows.reduce((sum, row) => sum + (row.watts ?? 0), 0);
  const knownLoadEnergyWh = loadRows.reduce((sum, row) => sum + (row.energyWh ?? 0), 0);
  const knownEclipseEnergyWh = loadRows
    .filter(row => row.basis !== 'sunlit imaging duty')
    .reduce((sum, row) => sum + (row.watts ?? 0) * eclipseHours, 0);
  const unresolvedLoads = loadRows.filter(row => row.watts === null).map(row => row.name);
  const generationW = solarPower(parts, s.angle);
  const epsAvailable = parts.some(p => p.kind === 'avionics');
  const busGenerationWh = epsAvailable ? generationW * s.eff * sunHours : 0;
  const balanceBeforeUnknownWh = busGenerationWh - knownLoadEnergyWh;
  const link = selectedLink(parts, s);
  const marginDb = linkMarginDb(s.rangeKm, link);
  const capacityBytes = link.operationalAvailable && marginDb >= 0
    ? Math.floor(link.rateBps * link.efficiency * link.usableSeconds / 8) : 0;
  const imageCapacityBytes = Math.max(0, capacityBytes - link.messageBytes);
  const imageBytes = s.frames * link.imageBytes;
  return {
    massRows, massTargetG: 1300, reserveG: 130, allocatedMassG: metrics.totalMass,
    reserveBalanceG: 1300 - 130 - metrics.totalMass,
    internalVolumeL: metrics.volume, batteryWh: parts.reduce((sum, p) => sum + (p.capacityWh ?? 0), 0),
    panelRows, loadRows, knownLoadW, knownLoadEnergyWh, knownEclipseEnergyWh,
    unresolvedLoads, generationW, epsAvailable, busGenerationWh, balanceBeforeUnknownWh,
    netEnergyWh: epsAvailable && unresolvedLoads.length === 0 ? balanceBeforeUnknownWh : null,
    link, fsplDb: freeSpaceLossDb(link.frequencyMHz, s.rangeKm), marginDb,
    receivedDbm: marginDb === null ? null : marginDb + link.receiverThresholdDbm,
    capacityBytes, imageCapacityBytes, imageBytes,
    passes: imageBytes === 0 ? 0 : imageCapacityBytes > 0 ? Math.ceil(imageBytes / imageCapacityBytes) : null
  };
}
