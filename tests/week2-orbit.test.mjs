import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import reference from '../src/regional-reference.json' with {type:'json'};
import targetReference from '../src/week2-target-reference.json' with {type:'json'};
import {LINK_FIXTURE,compareOrbits,freeSpaceLossDb,linkMarginDb} from '../src/week2-orbit-model.js';
import {analyzePakistanTargets} from '../src/week2-target-model.js';

test('D05-C RF fixture and XCAM raw image pass equivalents',()=>{
 assert.ok(Math.abs(freeSpaceLossDb(437,1000)-145.2496287394084)<1e-9);
 assert.ok(Math.abs(linkMarginDb(1000)-5.750371260591606)<1e-9);
 const nominalBytes=Math.floor(LINK_FIXTURE.rateBps*LINK_FIXTURE.efficiency*LINK_FIXTURE.usableSeconds/8);
 assert.equal(nominalBytes,216000);
 assert.equal(Math.ceil(LINK_FIXTURE.imageBytes/nominalBytes),7);
});

test('per-target diagnostic exposes uncovered Pakistan samples hidden by the any-part score',()=>{
 const selected=reference.rows[0],baseline={h:500,i:97.4,raan:selected.raan,ma:selected.ma,tilt:selected.tilt};
 const control=analyzePakistanTargets(baseline,reference.inputs).summary;
 const proposed=analyzePakistanTargets(selected,reference.inputs).summary;
 assert.equal(control.sampleCount,1751);
 assert.equal(control.unobserved,0);
 assert.equal(control.worstScoreS,346530);
 assert.equal(proposed.unobserved,1240);
 assert.equal(proposed.worstScoreS,reference.inputs.horizon*86400);
 assert.ok(proposed.coveragePct<30);
});

test('Historical per-target study remains archived and is not used as current XCAM results',()=>{assert.equal(targetReference.settings.inputs.gsd,40);assert.notDeepEqual(targetReference.settings.inputs,reference.inputs);const digest=createHash('sha256').update(JSON.stringify(targetReference.settings)).digest('hex');assert.equal(digest,targetReference.settingsDigestSha256);});

test('30-day baseline and selected orbit have separate imaging and RF events with a shared comparison basis',()=>{
 const best=reference.rows[0],result=compareOrbits(best,reference.inputs,LINK_FIXTURE,reference.validation);
 assert.equal(result.baseline.h,500);
 assert.equal(result.baseline.i,97.4);
 assert.equal(result.baseline.raan,best.raan);
 assert.equal(result.baseline.ma,best.ma);
 assert.equal(result.reference.validation.imaging.score,85320);
 assert.equal(result.optimized.validation.imaging.score,80760);
 assert.equal(result.reference.validation.passes.length,88);
 assert.equal(result.optimized.validation.passes.length,60);
 assert.ok(result.gapImprovementPct>5&&result.gapImprovementPct<6);
 assert.ok(result.optimized.messagesDelivered>0);
 assert.ok(result.optimized.imageBacklogBytes>0);
 assert.ok(result.optimized.passes.every(p=>p.capacityBytes<=216000));
 assert.notEqual(result.optimized.validation.images[0].start,result.optimized.validation.passes[0].start);
 const weakLink={...LINK_FIXTURE,receiverThresholdDbm:-80};
 const weak=compareOrbits(best,reference.inputs,weakLink,reference.validation);
 assert.equal(weak.optimized.totalCapacityBytes,0);
 assert.equal(weak.optimized.messagesDelivered,0);
 assert.equal(weak.optimized.completeImagesDelivered,0);
});
