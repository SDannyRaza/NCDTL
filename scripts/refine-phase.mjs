import fs from 'node:fs';
import {refinePhaseStudy} from '../src/optimization.js';
const ref=JSON.parse(fs.readFileSync(new URL('../src/regional-reference.json',import.meta.url)));
const r=refinePhaseStudy(ref,p=>console.log(p.completed,p.total));
for(const file of ['src/phase-reference.json','research-results/Phase_Refinement_10s.json'])fs.writeFileSync(new URL('../'+file,import.meta.url),JSON.stringify(r,null,2)+'\n');
const keys=['rank','h','i','R','D','ma','tilt','score','maxGap','count'];fs.writeFileSync(new URL('../research-results/Phase_Refinement_10s.csv',import.meta.url),[keys,...r.allScores.map(x=>keys.map(k=>x[k]))].map(x=>x.join(',')).join('\n')+'\n');
console.log(JSON.stringify({best:r.rows[0],imaging:r.validation.imaging,communication:r.validation.communication}));
