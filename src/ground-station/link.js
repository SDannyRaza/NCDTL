import {LINK_FIXTURE, freeSpaceLossDb, linkMarginDb} from '../radio-budget.js';

export const bands = Object.freeze({
  vhf: {name: 'M² 2MCP22', count: 2, mhz: 145.9, peak: 15, beam: 38, polarization: 'Circular, assumed'},
  uhf: {name: 'M² 436CP42UG', count: 4, mhz: 437, peak: 22, beam: 14, polarization: 'Circular, assumed'}
});
export const rfDefaults = Object.freeze({feedLoss: 1, antennaTemp: 150, cableTemp: 290, rxTemp: 80,
  polLoss: 3, otherLoss: 2, ebNo: 8, txPowerW: 1.6, listenPowerW: .35});
export const antennaGain = (band, error) => band.peak - Math.min(35, 12 * (error / band.beam) ** 2);
export const referenceMargin = () => linkMarginDb(1000, LINK_FIXTURE);

export function stationLink({rangeKm, error, angle, link, rf, training}) {
  if (!link.available) return null;
  const downlinkGain = antennaGain(bands.uhf, error);
  const uplinkGain = antennaGain(bands.vhf, error);
  const lineLoss = 10 ** (rf.feedLoss / 10);
  // Refer all noise to the antenna port, ahead of the passive feed.
  const noiseK = rf.antennaTemp + (lineLoss - 1) * rf.cableTemp + lineLoss * rf.rxTemp;
  const gt = downlinkGain - 10 * Math.log10(noiseK);
  const downPath = freeSpaceLossDb(bands.uhf.mhz, rangeKm);
  const upPath = freeSpaceLossDb(bands.vhf.mhz, rangeKm);
  const spaceGain = training ? 0 : link.spacecraftGainDbi - Math.min(35, 12 * (angle / 100) ** 2);
  const eirp = LINK_FIXTURE.txDbm + spaceGain - 30;
  const cn0 = eirp - downPath - rf.polLoss - rf.otherLoss + gt + 228.6;
  const ebno = cn0 - 10 * Math.log10(link.rateBps);
  const uplink = 30 + uplinkGain - rf.feedLoss - upPath - rf.polLoss - rf.otherLoss + 110;
  return {gt, noiseK, downlinkGain, uplinkGain, eirp, cn0, ebno, downPath, upPath,
    downlink: ebno - rf.ebNo, uplink: training ? uplink : NaN};
}
