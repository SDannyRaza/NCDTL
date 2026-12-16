import test from 'node:test';
import assert from 'node:assert/strict';
import {runSection3Tests} from '../src/section3-tests.js';

for(const c of runSection3Tests()){
  test(`${c.id}: ${c.configuration}`,()=>{
    assert.ok(c.pass,`${c.actual} vs ${c.expected}, tolerance ${c.tolerance}`);
  });
}
