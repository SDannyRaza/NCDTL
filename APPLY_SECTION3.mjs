// Run from NCDTL_React after merging the overlay, or double-click the .cmd.
// Applies only two exact, idempotent replacements and saves one backup.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.dirname(fileURLToPath(import.meta.url));
const target=path.join(root,'src','main.jsx');
const installed=fs.readFileSync(target,'utf8');
if (installed.includes('const Section3Reference = lazy(() => import("./Section3Dashboard.jsx"));')
    && installed.includes('"week-3/reference-lab"')) {
 console.log('Section 3 is already connected at #week-3/bus and #week-3/reference-lab. No changes.');
 process.exit(0);
}
for(const f of ['src/Section3Dashboard.jsx','src/section3.worker.js','src/Section3FinalPanels.jsx'])if(!fs.existsSync(path.join(root,f)))throw Error(`Missing ${f}; merge the full overlay into your NCDTL_React folder first.`);
const original=installed;let next=original;
const replacements=[
 ['const BusLab = lazy(() => import("./Section3Dashboard.jsx"));',['const BusLab = lazy(() => import("./BusLab.jsx"));','const BusLab = lazy(() => import("./Section3Stage1.jsx"));']],
 ['<BusLab orbit={simulationConfig} configuration={week2Configuration}/>', ['<BusLab orbit={simulationConfig} configuration={premiumConfiguration} session={busSession}/>']]
];
for(const [desired,old] of replacements){
 if(next.split(desired).length===2)continue;
 const matches=old.filter(s=>next.split(s).length===2);
 if(matches.length!==1)throw Error('Exact navigation patch not found uniquely. No file was changed. Review SECTION3_INSTALL_AND_VERIFICATION.txt.');
 next=next.replace(matches[0],desired);
}
if(next===original){console.log('Section 3 is already connected. No changes.');}
else{const backup=target+'.section3-original.bak';if(!fs.existsSync(backup))fs.writeFileSync(backup,original);fs.writeFileSync(target,next);console.log('Section 3 connected. Original main.jsx backed up once.');}
