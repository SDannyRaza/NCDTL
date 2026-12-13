// Regenerate the web indexes from the authoritative, unmodified course JSON.
import {readFileSync,writeFileSync,mkdirSync,readdirSync,unlinkSync} from 'node:fs';
const base=new URL('../',import.meta.url);
const d=JSON.parse(readFileSync(new URL('src/course.json',base),'utf8'));
const folder=new URL('public/course-content/',base);
mkdirSync(folder,{recursive:true});
const search={};const expected=new Set(['search-index.json']);
for(const s of [...d.shared,...d.weeks.flatMap(w=>w.sources)]){
  search[s.id]=s.search||'';const content=s.content||'';s.hasContent=Boolean(content);
  delete s.search;delete s.content;
  if(content){const name=s.id+'.json';expected.add(name);writeFileSync(new URL(name,folder),JSON.stringify({content}));}
}
for(const name of readdirSync(folder))if(/^src-[a-f0-9]+\.json$/.test(name)&&!expected.has(name))unlinkSync(new URL(name,folder));
writeFileSync(new URL('search-index.json',folder),JSON.stringify(search));
writeFileSync(new URL('src/course-index.json',base),JSON.stringify(d));
