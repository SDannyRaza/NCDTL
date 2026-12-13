// Independent numerical checks and readiness bounds. No changes to mission search objective.
import {ORB} from './orbit.js';
import {PAYLOAD,halfFov,halfFovX,gsdAt} from './payload.js';
import {premiumInstances,premiumMetrics,solarPower,envelope} from './premium-data.js';
import {regionalDefaults,configFor,secularResidual} from './optimization.js';
// Vallado et al. 2006 test satellite 00005, epoch vector from tcppver.out.
// At epoch the nonzero TLE B* drag does not affect this comparison; later epochs
// cannot be used to claim full SGP4 equivalence because our implementation omits drag.
export function epochBenchmark(){
 const meanMotion=10.82419157*2*Math.PI/1440;
 const alt=ORB.R*(.07436691613317342/meanMotion)**(2/3)-ORB.A;
 const actual=ORB.prop(ORB.init({alt,e:.1859667,inc:34.2682,raan:348.7242,arg:331.7664,ma:19.3264}),0);
 const expected={r:[7022.46529266,-1400.08296755,.03995155],v:[1.893841015,6.405893759,4.534807250]};
 const error=(k)=>Math.hypot(...actual[k].map((x,i)=>x-expected[k][i]));
 return {actual,expected,positionErrorKm:error('r'),velocityErrorKmS:error('v'),source:'https://dirsig-gitlab.cis.rit.edu/dirsig_public/dirsig-sdk/-/blob/2.0.1/thirdparty/sgp4/tcppver.out'};
}
// Spherical Earth, a single ray at off-nadir angle gamma. Ground resolutions
// in the local radial-plane and orthogonal directions (local angular Jacobian).
// This is a geometric bound, not actual PSF/MTF or calibrated image resolution.
export function rayResolution(h,angleDeg){
 const R=ORB.A,r=R+h,g=angleDeg*Math.PI/180;
 if(!Number.isFinite(h)||h<=0||!Number.isFinite(g)||g<0||g>=Math.asin(R/r))return null;
 const incidence=Math.asin(r/R*Math.sin(g));
 const range=r*Math.cos(g)-Math.sqrt(R*R-r*r*Math.sin(g)**2);
 const pitchRatio=PAYLOAD.pitchUm/PAYLOAD.focalMm; // m per km
 const beta=incidence-g;
 return {angleDeg,incidenceDeg:incidence*180/Math.PI,slantKm:range,groundRangeKm:R*beta,radialGsdM:range*pitchRatio/Math.cos(incidence),orthogonalGsdM:range*pitchRatio};
}
export function auditCandidate(best,q={}){
 const parts=premiumInstances(q),m=premiumMetrics(parts),r=secularResidual(best);
 const sunPowerMax=solarPower(parts,45,0),durationMin=96,sunMin=60,eff=.9,load=5;
 const edge=rayResolution(best.h,best.tilt+halfFov*180/Math.PI),boresight=rayResolution(best.h,best.tilt);
 return {benchmark:epochBenchmark(),nominal:{...m,externalEnvelopeMm:envelope,allocatedMassKg:m.totalMass/1000,remainingToCourseTargetG:1300-m.totalMass,remainingWith130gReserveG:1170-m.totalMass},orbit:{altitudeKm:best.h,nadirGsdM:gsdAt(best.h),tiltDeg:best.tilt,fovXDeg:halfFovX*360/Math.PI,fovCircularDeg:halfFov*360/Math.PI,boresight,edge,secular:r,gsdLimitM:regionalDefaults.gsd},power:{sunPowerMaxW:sunPowerMax,assumedBusLoadW:load,assumedSunMin:sunMin,assumedPeriodMin:durationMin,assumedEfficiency:eff,optimisticBalanceWh:sunPowerMax*eff*sunMin/60-load*durationMin/60},frameBytes:PAYLOAD.width*PAYLOAD.height};
}
// A UTC datetime-local input accepts an ISO local-like string, not epoch milliseconds.
export function utcFieldValue(value){const ms=typeof value==='number'?value:Date.parse(String(value).match(/(?:Z|[+-]\d\d:\d\d)$/)?String(value):String(value)+'Z');return Number.isFinite(ms)?new Date(ms).toISOString().slice(0,19):'';}
