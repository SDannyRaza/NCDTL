import test from 'node:test';
import assert from 'node:assert/strict';
import {ORB} from '../src/orbit.js';
import {readFileSync,statSync} from 'node:fs';
import {createHash} from 'node:crypto';
const c={alt:500,e:0,inc:97.4,raan:0,arg:0,ma:0,epoch:Date.parse('2026-11-23T00:00:00Z'),span:24,step:30,lat:33.51981,lon:73.17582,height:500,mask:10,fov:30};
for(const hours of [24,168,336,720])test(`${hours} h propagation produces finite states`,()=>{const o=ORB.init(c),a=[];for(let t=0;t<=hours*3600;t+=30){const s=ORB.sample(o,t);assert.ok([...s.r,...s.v,...s.f,...s.g,s.range,s.az,s.el].every(Number.isFinite));a.push(s)}assert.equal(a.length,hours*120+1);assert.ok(ORB.intervals(a,'contact').length>0);assert.ok(ORB.intervals(a,'eclipse').length>0)});
test('Exact approved titles and all participant files preserved',()=>{const d=JSON.parse(readFileSync(new URL('../src/course.json',import.meta.url)));assert.deepEqual(d.weeks.map(w=>w.title),['Mission Definition, Systems Engineering & Orbital Design','Digital Spacecraft Design & Engineering Budgets','Spacecraft Bus Subsystem Modelling','Optical Payload, Communication & Mission Operations','Digital Twin Integration & Verification']);assert.deepEqual(d.weeks.map(w=>w.sources.length),[11,49,4,3,3]);assert.equal(d.shared.length,10);for(const s of [...d.shared,...d.weeks.flatMap(w=>w.sources)]){const f=readFileSync(new URL('../public/resources/'+s.path.split('/').map(encodeURIComponent).join('/'),import.meta.url));assert.equal(f.length,s.bytes);assert.equal(createHash('sha256').update(f).digest('hex'),s.sha256)}});

import {orbitalPeriodMinutes} from '../src/simulator.js';
test('Mean orbital period at 500 km is plausible and increases with altitude',()=>{const p=orbitalPeriodMinutes(ORB.init(c));assert.ok(p>94&&p<96);assert.ok(orbitalPeriodMinutes(ORB.init({...c,alt:700}))>p);assert.ok(orbitalPeriodMinutes(ORB.init({...c,alt:300}))<p);});

test('Lazy course metadata, search and all document previews reproduce authoritative course data exactly',()=>{
 const read=p=>JSON.parse(readFileSync(new URL(p,import.meta.url),'utf8'));
 const original=read('../src/course.json'),metadata=read('../src/course-index.json'),search=read('../public/course-content/search-index.json');
 for(const s of [...original.shared,...original.weeks.flatMap(w=>w.sources)]){
  assert.equal(search[s.id],s.search||'');
  if(s.content)assert.equal(read('../public/course-content/'+s.id+'.json').content,s.content);
  s.hasContent=Boolean(s.content);delete s.content;delete s.search;
 }
 assert.deepEqual(metadata,original);
 assert.equal(Object.keys(search).length,80);
});
test('Responsive artwork variants exist and are smaller than original JPEGs at 768px',()=>{
 for(const name of ['digital-twin','orbit-dynamics','engineering-budgets','spacecraft-bus','payload-comms-obsw','integration-verification']){
  const original=statSync(new URL('../design-assets/cards/'+name+'.jpg',import.meta.url)).size;
  for(const width of [480,768,1280]){
   const data=readFileSync(new URL('../public/images/cards/'+name+'-'+width+'.webp',import.meta.url));
   assert.equal(data.toString('ascii',0,4),'RIFF');assert.equal(data.toString('ascii',8,12),'WEBP');
   if(width===768)assert.ok(data.length<original);
  }
 }
});
