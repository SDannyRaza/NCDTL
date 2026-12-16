import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateBus,busOrbit} from '../src/bus-model.js';
import {batteryStep,turn,unit,nadirQuaternion} from '../src/bus-physics.js';
import {lectureChecks} from '../src/bus-verification.js';
import {ORB} from '../src/orbit.js';
import {antennaPasses,antennaSnapshot,eclipseStudy,observedWindows,pitchMilestones,pitchOrbit,safeDemoCommands,stationStudy,thermalExperiment} from '../src/bus-studies.js';

const close=(actual,expected,tolerance=1e-9)=>assert.ok(Math.abs(actual-expected)<=tolerance,`${actual} versus ${expected}`);
test('L03 reference fixtures meet their stated tolerances',()=>{
  for(const fixture of lectureChecks())assert.ok(fixture.pass,fixture.label);
});
test('battery accounts for curtailment at full charge and unserved demand at empty',()=>{
  const full=batteryStep(22.2,22.2,4,1,.9,.9,.9);
  close(full.next,22.2);close(full.curtailed,2.6);close(full.losses,.4);
  const empty=batteryStep(0,22.2,0,2,.9,.9,.9);
  close(empty.next,0);close(empty.served,0);close(empty.unmet,2);
});
test('nadir quaternion maps +Z to orbit radial at different phases',()=>{
  const o=ORB.init(busOrbit());
  for(const t of [0,1000,2500,4000,5500]){
    const {r,v}=ORB.prop(o,t),out=turn(nadirQuaternion(r,v),[0,0,1]);
    out.forEach((x,i)=>close(x,unit(r)[i]));
  }
});
test('selected orbit cursor uses UTC and retains the original SGP4 phase',()=>{
  const orbit={alt:'675',inc:'98.1',epoch:'2026-12-09T12:00:00',jumpTo:1350};
  const config=busOrbit(orbit),run=simulateBus({orbit,settings:{start:'cursor'}},2);
  assert.equal(new Date(run.epoch).toISOString(),'2026-12-09T12:22:30.000Z');
  close(run.columns.range_km[0],ORB.sample(ORB.init(config),1350).range);
});
test('two-orbit run maintains energy closure, bounded SOC, normalized attitude and independent access windows',()=>{
  const run=simulateBus({}),c=run.columns;
  assert.equal(c.time_s.length,Math.ceil(2*run.period)+1);
  let passes=0,eclipse=0,sun=0;
  for(let t=0;t<=run.duration;t++){
    assert.ok(c.soc_pct[t]>=0 && c.soc_pct[t]<=100);close(c.residual_Wh[t],0,1e-8);
    close(Math.hypot(...[0,1,2,3].map(i=>c['q'+i][t])),1,1e-8);
    if(c.eclipse[t]){eclipse++;close(c.array_W[t],0);assert.equal(c.sun_valid[t],0);}else sun++;
    if(c.station_visible[t]){passes++;assert.ok(Number.isFinite(c.margin_dB[t]));}
    else assert.ok(Number.isNaN(c.margin_dB[t]));
  }
  assert.ok(eclipse && sun && passes);
});
test('selected hardware, panel count, core assumption and EPS efficiency propagate from Section 2',()=>{
  const run=simulateBus({configuration:{P03:0,P04:0,P12:0,P13:0,budget:{coreLoadW:1.25,eff:.75}}},10);
  assert.equal(run.capacity,0);assert.equal(run.eps,.75);assert.equal(run.coreW,1.25);
  assert.ok(run.columns.soc_pct.every(Number.isNaN));assert.ok(run.columns.array_W.every(w=>w===0));
  assert.ok(run.columns.antenna_angle_deg.every(Number.isNaN));assert.ok(run.columns.camera_W.every(w=>w===0));
  assert.equal(run.columns.obc_online[0],0);assert.equal(run.columns.unmet_W[0],1.25);
  const noCore=simulateBus({configuration:{P02:0}},0).columns;
  assert.equal(noCore.obc_online[0],0);assert.equal(noCore.wheel_enabled[0],0);
});
test('SAFE is latched until a healthy, explicit recovery command',()=>{
  // At epoch the orbit is eclipsed. One second after the bench is set to
  // exactly 30%, discharge has already put SOC below the recovery threshold.
  const commands=['low','recover','restore','recover','restore','recover'].map((type,i)=>({type,id:type+i,t:[0,1,2,3,4,4][i]}));
  const run=simulateBus({commands},6),c=run.columns;
  assert.deepEqual([...c.safe.slice(0,5)],[1,1,1,1,0]);
  assert.deepEqual(run.events.filter(e=>e.status==='ACK'||e.status==='NACK').map(e=>e.status),['ACK','NACK','ACK','NACK','ACK','ACK']);
  assert.ok(c.residual_Wh.every(v=>Math.abs(v)<1e-9));
  const failed=simulateBus({settings:{rail:6.3},commands:[{type:'wheel',id:'w',t:1}]},3);
  assert.equal(failed.events.find(e=>e.id==='w').status,'NACK');
  assert.ok(failed.columns.wheel_enabled.every(v=>v===0));
});
test('thermal disturbance lasts 600 intervals and seeded sensor histories replay exactly',()=>{
  const config={settings:{seed:123},commands:[{type:'heat',id:'heat1',t:5},{type:'point',id:'p1',t:8}]};
  const a=simulateBus(config,605),b=simulateBus(config,605),base=simulateBus({},605);
  assert.deepEqual(a.columns.gyro_X_rad_s,b.columns.gyro_X_rad_s);
  assert.deepEqual(a.events,b.events);
  close(a.columns.internal_heat_W[5]-base.columns.internal_heat_W[5],2);
  close(a.columns.internal_heat_W[605]-base.columns.internal_heat_W[605],0);
  assert.ok(a.columns.structure_C[605]>base.columns.structure_C[605]);
  assert.ok(a.columns.pointing_deg[8]>20);
});
test('continuous rod disturbance is numerically finite at one-second reporting cadence',()=>{
  const c=simulateBus({commands:[{type:'rods',id:'rod1',t:0}]}).columns;
  assert.ok(c.rate_X_rad_s.every(Number.isFinite));assert.ok(c.rate_Y_rad_s.every(Number.isFinite));
  assert.ok(c.wheel_X_mNms.every(v=>Math.abs(v)<=.600001));
  assert.ok(c.rod_Y_uNm.some(v=>Math.abs(v)>.001));
});
test('guided studies account for clipped windows, energy, and identical thermal forcing',()=>{
  assert.deepEqual(observedWindows([1,1,0,0,1,1],5),[
    {start:0,end:2,partialStart:true,partialEnd:false},
    {start:4,end:5,partialStart:false,partialEnd:true}
  ]);
  const run=simulateBus({}),c=run.columns;
  const eclipse=eclipseStudy(run);
  assert.equal(eclipse.partialStart,false);
  close(eclipse.withdrawal,c.battery_Wh[eclipse.start]-c.battery_Wh[eclipse.end],1e-8);
  const thermal=thermalExperiment(run,eclipse.start);
  assert.equal(thermal.heatJ,1200);
  close(thermal.control[0],thermal.heated[0]);
  assert.ok(thermal.delta>0 && thermal.delta<12);
  assert.equal(thermalExperiment(run,run.duration-599),null);
  const pass=stationStudy(run);
  assert.equal(pass.elevation,Math.max(...c.elevation_deg.subarray(pass.start,pass.end)));
  assert.equal(c.station_visible[pass.peak],1);
  assert.equal(c.station_visible[pass.end],0);
});
test('pitch replay yields three ordered complete events with the selected spacecraft',()=>{
  const run=simulateBus({orbit:pitchOrbit,configuration:{P12:0},settings:{start:'cursor'}});
  assert.equal(new Date(run.epoch).toISOString(),'2026-11-25T03:14:00.000Z');
  const stops=pitchMilestones(run);
  assert.deepEqual(Object.values(stops).map(w=>[w.start,w.end]),[[128,2216],[4992,5271],[10758,11143]]);
  assert.equal(run.columns.eclipse[stops.imaging.start],0);
  assert.equal(run.columns.station_visible[stops.station.peak],1);
  close(stops.eclipse.withdrawal,.8764444444444);
  assert.ok(Number.isNaN(stops.station.margin),'antenna removal removes RF margin without removing visibility');
  assert.ok(run.columns.antenna_angle_deg.every(Number.isNaN));
});
test('SAFE demonstration reports actual load shedding, latched SOC and recovery guards',()=>{
  const input={orbit:pitchOrbit,settings:{start:'cursor'},commands:safeDemoCommands};
  const run=simulateBus(input,80),c=run.columns;
  close(c.demand_W[19],1.36);
  close(c.demand_W[20],.4);
  assert.equal(c.adcs_inhibited_by_safe[20],1);
  assert.equal(c.camera_inhibited_by_safe[20],1);
  const early=run.events.find(e=>e.id==='DEMO-02');
  assert.equal(early.status,'NACK');
  assert.deepEqual(early.guards.filter(g=>!g.pass).map(g=>g.name),['Battery SOC ≥30%']);
  close(c.soc_pct[50],30);
  assert.equal(c.safe[50],1);
  const recovered=run.events.find(e=>e.id==='DEMO-04');
  assert.equal(recovered.status,'ACK');
  assert.ok(recovered.guards.every(g=>g.pass));
  assert.equal(c.safe[65],0);
  close(c.demand_W[65],1.36);
  const badRail=simulateBus({...input,settings:{...input.settings,rail:6.3}},80);
  const denied=badRail.events.find(e=>e.id==='DEMO-04');
  assert.equal(denied.status,'NACK');
  assert.deepEqual(denied.guards.filter(g=>!g.pass).map(g=>g.name),['Motor rail 7.6–8.4 V']);
  assert.equal(badRail.columns.safe[65],1);
});
test('pitch pass separates mask visibility, antenna pointing and the boresight budget',()=>{
  const config={orbit:pitchOrbit,settings:{start:'cursor'}};
  const run=simulateBus(config);
  const pass=antennaPasses(run).at(-1);
  assert.equal(pass.end-pass.start,385);
  assert.equal(run.stationMaskDeg,10);
  const peak=antennaSnapshot(run,pass.peak);
  assert.equal(peak.visible,true);
  close(peak.offAxis,121.02584,.00001);
  close(peak.margin,3.024,.001);
  assert.equal(peak.status,'Station lies behind the antenna face');
  const exit=antennaSnapshot(run,pass.end);
  assert.equal(exit.visible,false);
  assert.ok(Number.isNaN(exit.margin));
  const missing=simulateBus({...config,configuration:{P12:0}});
  const noPatch=antennaSnapshot(missing,pass.peak);
  assert.equal(noPatch.visible,true);
  assert.ok(Number.isNaN(noPatch.offAxis));
  assert.ok(Number.isNaN(noPatch.margin));
  assert.equal(noPatch.status,'Antenna absent');
});
