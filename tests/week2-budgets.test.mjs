import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import katex from 'katex';
import {calculateWeek2Budgets,cameraTrade,componentRecords,defaultWeek2Configuration,instanceIds} from '../src/week2-data.js';

test('D05-C fixture values are reproduced without counting the battery twice',()=>{
 const b=calculateWeek2Budgets();
 assert.equal(b.knownMassG,1193.5);
 assert.deepEqual(b.unresolvedMass,['C08']);
 assert.equal(b.reserveBalanceG,-23.5);
 assert.equal(b.nominalLoadW,1.83);
 assert.ok(Math.abs(b.netEnergyWh-(-0.236998))<1e-10);
 assert.equal(b.imageBytes,1228800);
 assert.equal(b.netBytesPerPass,216000);
 assert.equal(b.passEquivalents,6);
 assert.ok(Math.abs(b.marginDb-5.750371260591606)<1e-9);
 const battery=componentRecords.find(c=>c.id==='C03');
 assert.equal(battery.includedIn,'C02');
 assert.equal(battery.massG,null);
});

test('component quantities and RF range update budgets and risks',()=>{
 const p={...defaultWeek2Configuration,quantities:{...defaultWeek2Configuration.quantities,C06:2},rangeKm:2000};
 const b=calculateWeek2Budgets(p);
 assert.equal(b.knownMassG,1133.5);
 assert.ok(Math.abs(b.nominalLoadW-1.65)<1e-12);
 assert.ok(b.marginDb<calculateWeek2Budgets().marginDb-6);
 assert.ok(b.issues.some(x=>x.id==='A-01'&&x.type==='deficit'));
 assert.deepEqual(instanceIds('C06',3),['C06-X','C06-Y','C06-Z']);
});

test('solar panel count changes the energy estimate and missing solar is flagged',()=>{
 const p={...defaultWeek2Configuration,quantities:{...defaultWeek2Configuration.quantities,C04:0}};
 const b=calculateWeek2Budgets(p);
 assert.equal(b.appliedSolarW,0);
 assert.equal(b.deliveredSolarWh,0);
 assert.ok(b.netEnergyWh<0);
 assert.ok(b.issues.some(x=>x.id==='E-01'&&x.type==='deficit'));
});

test('selected premium camera preserves the Task 02 C11 mass and envelope',()=>{
 const chosen=cameraTrade.find(c=>c.model==='KissCAM V2.0');
 const baseline=componentRecords.find(c=>c.id==='C11');
 assert.equal(chosen.priceGbp,1600);
 assert.equal(chosen.massG,baseline.massG);
 assert.deepEqual(chosen.dimensionsMm,baseline.dimensionsMm);
 assert.ok(cameraTrade.find(c=>c.model==='KissCAM Pro').dimensionsMm[0]>chosen.dimensionsMm[0]);
 const b=calculateWeek2Budgets({...defaultWeek2Configuration,cameraCurrentMa:78});
 assert.ok(b.peakLoadW>calculateWeek2Budgets().peakLoadW);
 assert.ok(b.issues.some(x=>x.id==='D-01'));
 assert.ok(b.issues.some(x=>x.id==='E-02'));
});

test('stock KissCAM wide-angle lens fails the 40 m nadir GSD constraint',()=>{
 const b=calculateWeek2Budgets();
 assert.ok(b.stockLensGsdM>800&&b.stockLensGsdM<820);
 assert.ok(b.requiredFovXDeg>5.8&&b.requiredFovXDeg<5.9);
 assert.ok(b.issues.some(x=>x.id==='O-02'&&x.type==='deficit'));
 const higher=calculateWeek2Budgets({...defaultWeek2Configuration,cameraCheckAltitudeKm:600});
 assert.ok(higher.stockLensGsdM>b.stockLensGsdM);
});

test('every Week 2 academic equation renders',()=>{
 const source=readFileSync(new URL('../src/Week2Budgets.jsx',import.meta.url),'utf8');
 const equations=[...source.matchAll(/<MathLine tex=\{String\.raw`([^`]+)`\}/g)].map(m=>m[1]);
 assert.ok(equations.length>=6);
 for(const equation of equations)assert.ok(katex.renderToString(equation,{throwOnError:true}).includes('katex'));
});
