import {ORB} from './orbit.js';
import {turn} from './bus-physics.js';
import {halfFovX, halfFovY} from './payload.js';

export function opticalFootprint(position, q, utc) {
  if (!position?.every(Number.isFinite)||!q?.every(Number.isFinite)) return null;
  const theta=ORB.gmst(utc), station=ORB.rot(position,theta);
  const a=ORB.A,b=a*(1-1/298.257223563),s=[a,a,b];
  const x=Math.tan(halfFovX),y=Math.tan(halfFovY);
  const points=[];
  for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    const direction=ORB.rot(turn(q,[i*x,j*y,-1]),theta);
    const p=station.map((v,k)=>v/s[k]),d=direction.map((v,k)=>v/s[k]);
    const dd=d.reduce((sum,v)=>sum+v*v,0),dp=d.reduce((sum,v,k)=>sum+v*p[k],0);
    const pp=p.reduce((sum,v)=>sum+v*v,0);
    const discriminant=dp*dp-dd*(pp-1);
    if(discriminant<0)return null;
    const t=(-dp-Math.sqrt(discriminant))/dd;
    if(t<=0)return null;
    const [eastX,eastY,upZ]=station.map((v,k)=>v+t*direction[k]);
    points.push([Math.atan2(upZ*a*a,Math.hypot(eastX,eastY)*b*b)/ORB.D,Math.atan2(eastY,eastX)/ORB.D]);
  }
  return points;
}
