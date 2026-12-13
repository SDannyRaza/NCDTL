import test from 'node:test';
import assert from 'node:assert/strict';
import {premiumInstances, premiumMetrics} from '../src/premium-data.js';
import {selectedBudgets} from '../src/selected-budgets.js';
import {assessOrbit} from '../src/week2-orbit-model.js';
import reference from '../src/regional-reference.json' with {type:'json'};

function budgets(quantities={}, scenario={}) {
  const parts = premiumInstances(quantities);
  return selectedBudgets(parts, premiumMetrics(parts), scenario);
}

test('installed components drive power, mass, storage and RF results', () => {
  const b = budgets();
  assert.ok(Math.abs(b.reserveBalanceG + 1.3) < 1e-9);
  assert.equal(b.knownLoadW, 1.805);
  assert.ok(Math.abs(b.knownLoadEnergyWh - 2.381) < 1e-12);
  assert.ok(Math.abs(b.knownEclipseEnergyWh - .576) < 1e-12);
  assert.ok(Math.abs(b.balanceBeforeUnknownWh + .167) < 1e-12);
  assert.equal(b.batteryWh, 22.2);
  assert.equal(b.netEnergyWh, null);
  assert.ok(Math.abs(b.marginDb - 7.25037126) < 1e-6);
  assert.equal(b.capacityBytes, 216000);
  assert.equal(b.imageCapacityBytes, 215872);
  assert.equal(b.passes, 7);
  const noCamera = budgets({P13:0});
  assert.equal(noCamera.allocatedMassG, b.allocatedMassG - 85);
  assert.equal(noCamera.knownLoadW, .960);
  assert.equal(noCamera.imageBytes, 0);
  assert.equal(noCamera.passes, 0);
  const noCameraOrbit = assessOrbit(reference.rows[0], reference.inputs, noCamera.link, reference.validation);
  assert.equal(noCameraOrbit.imageOpportunities, 0);
  assert.equal(noCameraOrbit.imageBytesGenerated, 0);
  const noBattery = budgets({P03:0});
  assert.equal(noBattery.batteryWh, 0);
  assert.equal(noBattery.link.available, true);
  assert.equal(noBattery.link.operationalAvailable, false);
  assert.ok(noBattery.marginDb > 0);
  assert.equal(noBattery.capacityBytes, 0);
  assert.equal(noBattery.passes, null);
  const noBatteryOrbit = assessOrbit(reference.rows[0], reference.inputs, noBattery.link, reference.validation);
  assert.equal(noBatteryOrbit.totalCapacityBytes, 0);
  assert.equal(noBatteryOrbit.messagesDelivered, 0);
  assert.equal(budgets({P04:0}).generationW, 0);
  assert.equal(budgets({}, {cameraDutyPct:0}).knownLoadW, .960);
  const assumedCore = budgets({}, {coreLoadW:1});
  assert.ok(Math.abs(assumedCore.netEnergyWh + 1.767) < 1e-12);
});

test('loss of either RF component or insufficient margin prevents downlink', () => {
  for (const id of ['P02','P12']) {
    const b = budgets({[id]:0});
    assert.equal(b.marginDb, null);
    assert.equal(b.passes, null);
    const result = assessOrbit(reference.rows[0], reference.inputs, b.link, reference.validation);
    assert.ok(result.passes.length > 0);
    assert.equal(result.qualifiedContactSeconds, 0);
    assert.equal(result.totalCapacityBytes, 0);
    assert.equal(result.messagesDelivered, 0);
  }
  assert.equal(budgets({P02:0}).busGenerationWh, 0);
  assert.equal(budgets({P02:0}).netEnergyWh, null);
  assert.equal(budgets({}, {rangeKm:5000}).capacityBytes, 0);
  assert.equal(budgets({}, {usableSeconds:1, messageBytes:1000}).passes, null);
});
