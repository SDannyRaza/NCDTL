// L03 equations. Body-to-ECI quaternions are scalar first. Time is in seconds.
export const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
export const cross = ([a,b,c], [x,y,z]) => [b*z-c*y, c*x-a*z, a*y-b*x];
export const scale = (v, k) => v.map(x => x*k);
export const unit = v => scale(v, 1/(Math.hypot(...v) || 1));
export const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
export const conj = ([w,x,y,z]) => [w,-x,-y,-z];
export function multiply([w,x,y,z], [a,b,c,d]) {
  return [w*a-x*b-y*c-z*d, w*b+x*a+y*d-z*c, w*c-x*d+y*a+z*b, w*d+x*c-y*b+z*a];
}
export function turn(q, v) {
  const u = q.slice(1), twice = scale(cross(u,v),2), correction = cross(u,twice);
  return v.map((x,i) => x + q[0]*twice[i] + correction[i]);
}
export function advanceQuaternion(q, rate, dt) {
  const speed = Math.hypot(...rate);
  if (!speed) return q;
  const half = speed*dt/2;
  return unit(multiply(q,[Math.cos(half), ...scale(rate,Math.sin(half)/speed)]));
}
// Align body +Z with the radial vector and +X with along-track.
export function nadirQuaternion(r,v) {
  const z = unit(r), y = unit(cross(z,v)), x = cross(y,z);
  const candidates = [1+x[0]+y[1]+z[2],1+x[0]-y[1]-z[2],1-x[0]+y[1]-z[2],1-x[0]-y[1]+z[2]];
  const k = candidates.indexOf(Math.max(...candidates));
  return unit([
    [candidates[0],y[2]-z[1],z[0]-x[2],x[1]-y[0]],
    [y[2]-z[1],candidates[1],x[1]+y[0],x[2]+z[0]],
    [z[0]-x[2],x[1]+y[0],candidates[2],y[2]+z[1]],
    [x[1]-y[0],x[2]+z[0],y[2]+z[1],candidates[3]]
  ][k]);
}
export const facePower = (peak, cosine, eclipse) => eclipse ? 0 : peak*Math.max(0,cosine);
export function batteryStep(energy, capacity, arrayW, loadW, eps, charge, discharge, dt=1) {
  const hours = dt/3600, generated = arrayW*eps, net = generated-loadW;
  const delta = clamp(net >= 0 ? net*charge*hours : net*hours/discharge, -energy, capacity-energy);
  const batteryBusW = delta >= 0 ? delta/(charge*hours) : delta*discharge/hours;
  const curtailed = Math.max(0, net-batteryBusW), unmet = Math.max(0,batteryBusW-net);
  const losses = arrayW-generated + batteryBusW-delta/hours;
  return {next:energy+delta, generated, served:loadW-unmet, curtailed, unmet, losses, delta};
}
export function thermalStep(ts,tb, structureW,batteryW, radiatingArea=.01, conductance=.1, dt=1) {
  const conduction = conductance*(ts-tb);
  const radiation = .8*5.670374419e-8*radiatingArea*(ts**4-3**4);
  return {structure:ts+(structureW-conduction-radiation)*dt/100,
    battery:tb+(batteryW+conduction)*dt/80, radiation, conduction};
}
export const railOK = (v,min,max) => v>=min && v<=max;
export const canRecover = (soc,healthy) => soc>=30 && healthy;
export function wheelStep(h,command,limit,torque,dt) {
  const next = clamp(h+clamp(command,-torque,torque)*dt,-limit,limit);
  return {next, busTorque:(h-next)/dt};
}
export function rodDrive(dipole, limit, supply, resistance) {
  const voltage = supply*clamp(dipole/limit,-1,1);
  return {current:voltage/resistance,power:voltage**2/resistance};
}
export function pdTorque(q,target,rate,reference) {
  const error = multiply(conj(q),target);
  return error.slice(1).map((x,i)=>2e-4*(error[0]<0 ? -x : x)-8e-4*(rate[i]-reference[i]));
}
export function inverseInertia(matrix) {
  const [a,b,c] = matrix, adj = [cross(b,c),cross(c,a),cross(a,b)], determinant = dot(a,adj[0]);
  return determinant>1e-18 ? a.map((_,i)=>adj.map(row=>row[i]/determinant)) : null;
}
// Midpoint integration of the coupled bus and wheel momentum. Fast spins
// receive smaller internal steps while the published cadence stays at 1 s.
export function advanceBody(q,rate,inertia,inverse,h,wheelTorque,external) {
  if(!inverse)return {q,rate};
  const steps=Math.max(1,Math.ceil(Math.hypot(...rate)/.12)),dt=1/steps;
  function derivative(w,t) {
    const total=inertia.map((row,i)=>dot(row,w)+h[i]-t*wheelTorque[i]);
    const coupling=cross(w,total),net=external.map((x,i)=>x+wheelTorque[i]-coupling[i]);
    return inverse.map(row=>dot(row,net));
  }
  for(let k=0;k<steps;k++){
    const a=derivative(rate,k*dt),mid=rate.map((x,i)=>x+.5*dt*a[i]);
    const b=derivative(mid,(k+.5)*dt);
    q=advanceQuaternion(q,mid,dt);
    rate=rate.map((x,i)=>x+dt*b[i]);
  }
  return {q,rate};
}
export function seededNormal(seed) {
  let state = seed>>>0;
  const uniform = () => {state=(Math.imul(1664525,state)+1013904223)>>>0; return (state+.5)/4294967296;};
  return () => Math.sqrt(-2*Math.log(uniform()))*Math.cos(2*Math.PI*uniform());
}
