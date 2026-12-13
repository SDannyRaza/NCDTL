import test from 'node:test';
import assert from 'node:assert/strict';
import {orbitAt,SUN,subcycles,optimize,gcd,sgp4DesignAt,secularResidual,configFor} from '../src/optimization.js';
test('SSO at 500 km is retrograde with annual nodal precession',()=>{const o=orbitAt(500);assert.ok(o.i>97&&o.i<98);assert.ok(Math.abs(o.node-SUN)<1e-16);});
test('Every trial altitude gets its own SGP4-consistent Sun-synchronous inclination',()=>{
 const low=sgp4DesignAt(400),middle=sgp4DesignAt(500),high=sgp4DesignAt(800);
 assert.ok(low.i<middle.i&&middle.i<high.i);
 for(const design of [low,middle,high]){
  const residual=secularResidual({...design,R:1,D:1});
  assert.ok(Math.abs(residual.nodeDegPerDay-SUN*86400*180/Math.PI)<1e-10);
  assert.equal(configFor({...design,raan:0,ma:0},{epoch:'2026-11-23T00:00:00',horizon:14,tilt:0}).inc,design.i);
 }
});
test('Paper subcycles and cyclic closing gap',()=>{assert.deepEqual(subcycles(457,31,3).days,[0,4,8,12,19,23,27]);assert.equal(subcycles(457,31,3).max,7);assert.equal(subcycles(457,31,4).max,4);assert.equal(subcycles(341,24,2).max,5);assert.equal(subcycles(341,24,0).max,24);assert.equal(subcycles(15,1,0).max,1);});
const settings={low:400,high:800,days:30,tilt:0,lap:10,gsd:450,ltan:10.5,phase:0,epoch:'2026-11-23T00:00:00',coverage:true};
test('Repeat-orbit search propagates the inclination solved for each candidate altitude',()=>{
 const rows=optimize({...settings,coverage:false},sgp4DesignAt);
 assert.ok(rows.length>1);
 assert.ok(Math.max(...rows.map(r=>r.i))-Math.min(...rows.map(r=>r.i))>1);
 for(const row of [rows[0],rows[Math.floor(rows.length/2)],rows.at(-1)]){
  assert.ok(Math.abs(row.i-sgp4DesignAt(row.h).i)<1e-10);
  assert.equal(configFor(row,{...settings,horizon:14}).inc,row.i);
 }
});
test('Candidate roots obey repeat and coverage constraints and Pareto dominance',()=>{const rows=optimize(settings);assert.ok(rows.length);for(const r of rows){assert.equal(gcd(r.R,r.D),1);assert.ok(Math.abs(r.q-r.R/r.D)<1e-10);assert.ok(r.effective>=r.spacing);assert.ok(r.gsd<=450);assert.ok(r.max<=r.D);assert.ok(r.raan>=0&&r.raan<360);if(r.pareto)assert.ok(!rows.some(s=>s.max<=r.max&&s.D<=r.D&&(s.max<r.max||s.D<r.D)));}});
test('Invalid searches are rejected',()=>{assert.throws(()=>optimize({...settings,days:61}));assert.throws(()=>optimize({...settings,high:300}));assert.throws(()=>optimize({...settings,tilt:NaN}));});

test("Original 40 m GSD constraint is infeasible for XCAM standard lens",()=>assert.equal(optimize({...settings,gsd:40,coverage:false}).length,0));
