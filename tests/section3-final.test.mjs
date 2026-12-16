import test from 'node:test';import assert from 'node:assert/strict';
import {finalChecks} from '../src/section3-final-tests.js';
import {radioConfig,radioSample,storyStop,passSummaries} from '../src/section3-extensions.js';
import {simulateSection3} from '../src/section3-engine.js';
for(const c of finalChecks())test(`${c.id}: ${c.configuration}`,()=>assert.ok(c.pass,`${c.actual} vs ${c.expected}`));
test('invalid RF settings reject',()=>{assert.throws(()=>radioConfig({}, {frequencyMHz:0}));assert.throws(()=>radioConfig({}, {efficiency:1.1}));assert.throws(()=>radioConfig({}, {txDbm:NaN}));});
test('negative margin can consume RF power without capacity',()=>{const r=simulateSection3({radio:{txDbm:-30}});assert.ok(r.columns.rf_tx_on.some(Boolean));assert.equal(r.columns.downlink_bytes.at(-1),0);});
test('RF load increment changes actual SOC in default pass',()=>{const on=simulateSection3(),off=simulateSection3({radio:{enabled:false}});const p=on.passes[0];assert.ok(p);assert.ok(p.extraWh>0);assert.ok(on.columns.soc_pct[p.end]<off.columns.soc_pct[p.end]);});
test('missing pass is not fabricated',()=>{const r=simulateSection3({limitSeconds:2});assert.equal(storyStop(r,'pass').available,false);assert.equal(r.passes.length,0);});

test('worker module handles real Node worker-thread message and transferable typed arrays',async()=>{
 const {Worker}=await import('node:worker_threads');
 const url=new URL('../src/section3.worker.js',import.meta.url).href;
 const source=`import {parentPort} from 'node:worker_threads';globalThis.self={postMessage:(data,transfer=[])=>parentPort.postMessage(data,transfer)};await import(${JSON.stringify(url)});parentPort.on('message',data=>self.onmessage({data}));`;
 const w=new Worker(new URL('data:text/javascript,'+encodeURIComponent(source)));
 try{const data=await new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(Error('Worker timeout')),15000);w.once('error',e=>{clearTimeout(timer);reject(e)});w.once('message',d=>{clearTimeout(timer);resolve(d)});w.postMessage({kind:'simulate',input:{scenario:1,limitSeconds:10}});});
 assert.equal(data.kind,'simulate');assert.ok(data.result.columns.soc_pct instanceof Float64Array);assert.equal(data.result.columns.soc_pct.length,11);assert.equal(data.result.guardStudy.rows.filter(x=>x.pass).length,7);
 }finally{await w.terminate();}
});
