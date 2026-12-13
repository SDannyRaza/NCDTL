import {frameSolids,rotate,identity} from './premium-data.js';
// Analytic visual solids in mm. Detailed features are illustrative, not supplier CAD.
const faces=[[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
export function meshFor(p){
 const result=[],[w,d,h]=p.dim;
 function box(c,s,color){const vs=[[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]].map(v=>v.map((x,i)=>c[i]+x*s[i]/2));faces.forEach(f=>result.push({v:f.map(i=>vs[i]),color}));}
 function cyl(c,r,len,color,n=20,axis=2){const ring=(z)=>Array.from({length:n},(_,i)=>{const t=i*2*Math.PI/n,v=[r*Math.cos(t),r*Math.sin(t),z];return axis===2?v.map((x,j)=>x+c[j]):[v[2]+c[0],v[0]+c[1],v[1]+c[2]]});const b=ring(-len/2),t=ring(len/2);result.push({v:[...b].reverse(),color},{v:t,color});for(let i=0;i<n;i++){let j=(i+1)%n;result.push({v:[b[i],b[j],t[j],t[i]],color});}}
 const screws=(z)=>{for(const x of [-w*.41,w*.41])for(const y of [-d*.41,d*.41])cyl([x,y,z],Math.min(w,d)*.023,.3,'#d2d7db',8)};
 if(p.kind==='frame'){for(const f of frameSolids())box(f.pos,f.size,'#9aaeb8');return result;}
 if(p.kind==='solar'){box([0,.12,0],[w,d-.24,h], '#788ea0');for(let j=0;j<2;j++){let z=(j-.5)*h*.43;box([0,-d/2+.12,z],[w*.88,.24,h*.40],'#163c78');for(let i=-2;i<=2;i++)box([i*w*.15,-d/2+.02,z],[.18,.04,h*.39],'#b4bdc7');}return result;}
 if(p.kind==='adcs'){box([0,0,-h/2+1],[w,d,2],'#3d6b65');for(const x of [-w*.24,w*.24])cyl([x,-d*.18,0],w*.18,h,'#b9a16c');cyl([0,d*.26,0],w*.16,h,'#b9a16c');box([0,0,h/2-1],[w,d,2],'#87969a');return result;}
 if(p.kind==='board'){box([0,0,-h/2+1],[w,d,2],p.color);for(let i=0;i<3;i++)for(let j=0;j<3;j++){let x=(i-1)*w*.25,y=(j-1)*d*.25;box([x,y,-h/2+2.6],[w*.17,d*.16,1.2],'#273643');}box([0,0,0],[w*.43,d*.38,h-3],'#232d34');for(const y of [-d*.42,d*.42])box([0,y,0],[w*.68,d*.09,h],'#9ba5a8');screws(-h/2+2.2);return result;}
 if(p.kind==='rod'){box([0,0,0],[w,d,h],'#826e4e');box([0,0,0],[w*.74,d*.88,h*.87],'#a26d3e');for(let i=0;i<10;i++)box([(i-4.5)*w*.069,0,0],[w*.018,d*.9,h*.9],'#cf955d');return result;}
 if(p.kind==='camera'&&p.id==='P13'){box([0,0,h/2-1],[w,d,2],'#356b62');box([0,0,1],[w*.48,d*.50,h-4],'#8494a2');cyl([0,0,-h/2+2],Math.min(w,d)*.12,4,'#202f40');cyl([0,0,-h/2+.25],Math.min(w,d)*.087,.5,'#508caa');for(const x of [-w*.32,w*.32])for(const y of [-d*.32,d*.32])box([x,y,h/2-3],[w*.16,d*.16,2],'#273744');return result;}
 if(p.kind==='camera'||p.kind==='optics'){const z=p.kind==='camera'?-h/2:h/2,sgn=p.kind==='camera'?-1:1;box([0,0,-sgn*1.25],[w,d,h-2.5],p.color);box([0,0,z-sgn*1.55],[w,d,1.6],'#535f6b');const r=Math.min(w,d)*.36;for(let i=0;i<4;i++){const zz=z-sgn*(1.3-i*.32);cyl([0,0,zz],r*(1-i*.13),.48,['#26313e','#465b6b','#20364b','#65b7cd'][i]);}for(const x of [-w*.42,w*.42])for(const y of [-d*.42,d*.42])cyl([x,y,z-sgn*.1],Math.min(w,d)*.025,.2,'#d2d7db',10);return result;}
 box([0,0,p.kind==='wheel'?-.3:0],[w,d,p.kind==='wheel'?h-.6:h],p.color);
 if(p.kind==='wheel'){cyl([0,0,h/2-.18],w*.30,.35,'#665841');cyl([0,0,h/2-.03],w*.09,.06,'#213039');screws(h/2-.15);}
 if(p.kind==='avionics'||p.kind==='battery'){for(let i=-2;i<=2;i++)box([i*w*.14,-d*.39,0],[w*.09,d*.12,h*.65],'#263a46');screws(h/2-.15);}
 if(p.kind==='sensor'){box([0,0,h/2-.1],[w*.5,d*.5,.2],'#173548');screws(h/2-.2);}
 if(p.kind==='antenna'){for(let i=-1;i<=1;i++)box([w/2-.12,0,i*h*.26],[.24,d*.65,h*.07],'#d4d7db');}
 return result;
}
export function worldMesh(p,offset=[0,0,0]){const R=p.rotation??identity;return meshFor(p).map(f=>({...f,id:p.key,v:f.v.map(v=>rotate(R,v).map((x,k)=>x+p.pos[k]+offset[k]))}));}
export function exportObj(parts){let n=0;const lines=['# NCDTL 1U candidate concept; mm; illustrative details, not supplier CAD'];for(const p of parts){lines.push('o '+p.key);for(const f of worldMesh(p)){for(const v of f.v)lines.push('v '+v.join(' '));lines.push('f '+f.v.map((_,i)=>n+i+1).join(' '));n+=f.v.length;}}return lines.join('\n')+'\n';}
