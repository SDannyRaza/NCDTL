import test from 'node:test';
import assert from 'node:assert/strict';
import {simulateBus,busDefaults} from '../src/bus-model.js';
import {pitchOrbit} from '../src/bus-studies.js';
import {mountDefaults,stationPasses,trackMount} from '../src/ground-station/access.js';
import {antennaGain,bands,referenceMargin,rfDefaults,stationLink} from '../src/ground-station/link.js';
import {archiveOffset,archiveTarget} from '../src/ground-station/mission.js';
import {createReceiver,frameHashes,representativeFrame,transferSecond} from '../src/ground-station/receiver.js';
import {LINK_FIXTURE} from '../src/radio-budget.js';

test('GND-002 interpolates mask crossings and identifies run boundary clips',()=>{
  assert.deepEqual(stationPasses({elevation_deg:[8,12,12,8]},10),
    [{id:1,start:.5,end:2.5,peak:1,partialStart:false,partialEnd:false}]);
  assert.deepEqual(stationPasses({elevation_deg:[11,12,11]},10),
    [{id:1,start:0,end:2,peak:1,partialStart:true,partialEnd:true}]);
});

test('GND-004 applies the published travel envelope and configurable axis rates across north',()=>{
  const initial={az:359,el:15,flipped:false};
  const next=trackMount(initial,1,30,true,mountDefaults);
  assert.equal(next.az,361);
  assert.ok(Math.abs(next.el-17.77)<1e-10);
  assert.ok(next.limited);
  assert.ok(trackMount(next,90,90,true,mountDefaults).zenith);
  const clipped=trackMount({az:395,el:20,flipped:false},55,22,true,mountDefaults);
  assert.ok(clipped.az<=400&&clipped.el<=180);
});

test('GND-005 checks Gaussian half-power response and independent receiver noise calculation',()=>{
  assert.equal(antennaGain(bands.uhf,0),22);
  assert.equal(antennaGain(bands.uhf,7),19);
  const sample=stationLink({rangeKm:1000,error:7,angle:20,link:{...LINK_FIXTURE,available:true},rf:rfDefaults,training:true});
  const temperature=150+(10**.1-1)*290+10**.1*80;
  const gt=19-10*Math.log10(temperature);
  const margin=-3-(32.44+20*Math.log10(437)+60)-5+gt+228.6-10*Math.log10(9600)-8;
  assert.ok(Math.abs(sample.noiseK-temperature)<1e-9);
  assert.ok(Math.abs(sample.gt-gt)<1e-9);
  assert.ok(Math.abs(sample.downlink-margin)<1e-9);
  assert.ok(Math.abs(referenceMargin()-5.75)<.1);
  const candidate=stationLink({rangeKm:1000,error:7,angle:20,link:{...LINK_FIXTURE,available:true},rf:rfDefaults,training:false});
  assert.ok(Number.isNaN(candidate.uplink));
});

test('GND-006 credits 216 kB per ideal 300 seconds, pauses, and completes without duplicate credit',async()=>{
  const source=representativeFrame(1280,960);
  const receiver=createReceiver(source.length);
  let bits=0;
  const tick=enabled=>{bits=transferSecond({source,receiver,bits,rate:5760,priority:0,enabled});};
  for(let i=0;i<300;i++)tick(true);
  assert.equal(receiver.unique,216000);
  for(let i=0;i<100;i++)tick(false);
  assert.equal(receiver.unique,216000);
  assert.equal(receiver.receive(0,source.slice(0,200)),0);
  for(let pass=1;pass<6;pass++){
    for(let i=0;i<300;i++)tick(true);
    tick(false);
  }
  assert.equal(receiver.unique,source.length);
  const hashes=await frameHashes({source,receiver:receiver.bytes});
  assert.equal(hashes.valid,true);
  receiver.bytes[0]^=1;
  assert.equal((await frameHashes({source,receiver:receiver.bytes})).valid,false);
});

test('GND-007 archives a real simulated mask pass, captures the AOI, and verifies image delivery',async()=>{
  const settings={...busDefaults,start:'cursor'};
  const orbit={...pitchOrbit,jumpTo:archiveOffset};
  const mission={training:true,target:archiveTarget,auto:true,requests:[
    {t:0,id:'TC-000',type:'health',label:'GET_HK'},
    {t:313,id:'TC-001',type:'delete',label:'DELETE_IMAGE'}
  ]};
  const result=simulateBus({orbit,settings,mission},650), c=result.columns;
  const [pass]=stationPasses(c,10);
  assert.ok(Math.abs(pass.start-54.4744)<.01);
  assert.ok(Math.abs(pass.end-612.134)<.01);
  assert.equal(result.mission.imageTime,302);
  assert.equal(result.mission.completion,309);
  assert.equal(c.received_B[308]<4800,true);
  assert.equal(c.received_B[309],4800);
  assert.equal(c.onboard_B[309],4800);
  assert.equal(c.onboard_B[313],0);
  assert.equal(c.received_B[313],4800);
  assert.equal((await frameHashes(result.mission)).valid,true);
  assert.ok(c.radio_W[305]>0);
  assert.ok(result.events.some(e=>e.id==='TC-000'&&e.status==='NACK'));
  for(let t=0;t<650;t++)if(c.sent_B[t+1]>c.sent_B[t]){
    assert.ok(t>=pass.start&&t+1<=pass.end);
    assert.ok(c.image_eligible[t]);
  }
  const safe=simulateBus({orbit,settings,mission:{...mission,preload:true},commands:[{id:'LOW',type:'low',t:20}]},650);
  assert.equal(safe.columns.received_B[650],0);
  assert.equal(safe.columns.health_eligible[300],1);
  assert.equal(safe.columns.image_eligible[300],0);
});
test('shared ground-map geometry projects consistent coordinates and an attitude-driven footprint',async()=>{
  const [{groundXY,opticalReachRadius},{opticalFootprint},{ORB},{nadirQuaternion}]=await Promise.all([
    import('../src/orbital-ground-map.js'),import('../src/optical-footprint.js'),import('../src/orbit.js'),import('../src/bus-physics.js')
  ]);
  assert.deepEqual(groundXY(0,0,360,180),[180,90]);
  assert.deepEqual(groundXY(90,-180,360,180),[0,0]);
  assert.ok(opticalReachRadius(680,15)>opticalReachRadius(500,15));
  const model=ORB.init(pitchOrbit);
  const sample=ORB.sample(model,archiveOffset+300);
  const points=opticalFootprint(sample.r,nadirQuaternion(sample.r,sample.v),sample.ms);
  assert.equal(points.length,4);
  for(const [lat,lon] of points){
    assert.ok(Math.abs(lat-sample.g[0])<4);
    assert.ok(Math.abs(lon-sample.g[1])<4);
  }
});
test('automatic scenarios capture, report housekeeping, and deliver without ground commands',()=>{
  const orbit={...pitchOrbit,jumpTo:archiveOffset};
  const settings={...busDefaults,start:'cursor'};
  const run=simulateBus({orbit,settings,mission:{training:true,target:archiveTarget}},650);
  assert.equal(run.mission.imageTime,302);
  assert.equal(run.mission.completion,309);
  assert.equal(run.columns.automatic_housekeeping_B[650],32);
  assert.ok(run.events.some(e=>e.id==='AUTO-HK'&&e.status==='RECEIVED'));
  assert.ok(run.events.some(e=>e.id==='IMAGE-DOWNLINK'&&e.status==='STARTED'));
  const noView=simulateBus({orbit,settings,mission:{training:true,target:2}},650);
  assert.equal(noView.mission.imageTime,undefined);
  assert.equal(noView.columns.received_B[650],0);
  assert.equal(noView.columns.automatic_housekeeping_B[650],32);
});

test('manual hold preserves progress and resume returns transfer to the scenario',()=>{
  const orbit={...pitchOrbit,jumpTo:archiveOffset};
  const settings={...busDefaults,start:'cursor'};
  const run=simulateBus({orbit,settings,mission:{training:true,target:archiveTarget,requests:[
    {t:304,id:'TC-1',type:'stop',label:'STOP_DOWNLINK'},
    {t:340,id:'TC-2',type:'auto',label:'RESUME_SCENARIO'}
  ]}},650);
  const held=run.columns.received_B[304];
  assert.ok(held>0&&held<4800);
  assert.equal(run.columns.downlink_policy[304],2);
  assert.equal(run.columns.received_B[340],held);
  assert.equal(run.columns.downlink_policy[340],0);
  assert.equal(run.columns.received_B[650],4800);
  assert.ok(run.events.some(e=>e.id==='IMAGE-DOWNLINK'&&e.status==='RESUMED'));
});

test('manual mode waits for capture and downlink commands over the simulated uplink',()=>{
  const orbit={...pitchOrbit,jumpTo:archiveOffset};
  const settings={...busDefaults,start:'cursor'};
  const run=simulateBus({orbit,settings,mission:{auto:false,training:true,target:archiveTarget,requests:[
    {t:299,id:'TC-1',type:'capture',label:'CAPTURE_IMAGE'},
    {t:320,id:'TC-2',type:'start',label:'START_DOWNLINK'}
  ]}},650);
  assert.equal(run.mission.imageTime,302);
  assert.equal(run.columns.sent_B[320],0);
  assert.equal(run.columns.downlink_policy[320],1);
  assert.equal(run.columns.automatic_housekeeping_B[650],0);
  assert.equal(run.columns.received_B[650],4800);
  assert.equal(run.events.filter(e=>e.id.startsWith('TC-')&&e.status==='ACK').length,2);
});
test('priority demo delivers the highest-ranked product and makes both capacity limits visible',async()=>{
  const {archiveQueue}=await import('../src/ground-station/mission.js');
  const {forecastMission}=await import('../src/ground-station/forecast.js');
  const orbit={...pitchOrbit,jumpTo:archiveOffset};
  const settings={...busDefaults,start:'cursor'};
  const configuration={budget:{rateBps:400}};
  const run=(targetOrder)=>simulateBus({orbit,configuration,settings,
    mission:{training:true,targetOrder,storageBytes:9600}},650);
  const result=run(archiveQueue);
  const [high,low,third]=archiveQueue;
  const delivered=result.mission.products.filter(image=>image.completion!==null);
  assert.deepEqual(delivered.map(image=>image.index),[high]);
  assert.equal((await frameHashes(delivered[0])).valid,true);
  assert.equal(result.columns['target_'+low+'_received_B'][650],4400);
  assert.equal(result.mission.products.some(image=>image.index===third),false);
  assert.ok(result.columns['target_'+third+'_block'].includes(9));
  assert.ok(result.columns.onboard_B.every((value,i)=>value+result.columns.reserved_B[i]<=9600));
  const initial=forecastMission(result,0);
  assert.equal(initial.capture.start,299);
  assert.equal(initial.capture.bytes,4800);
  assert.equal(initial.capture.available,9600);
  assert.equal(initial.downlink.start,55);
  assert.equal(initial.downlink.capacity,7320);
  assert.equal(initial.downlink.scheduledBytes,0);
  const later=forecastMission(result,315);
  assert.equal(later.capture,null);
  assert.equal(later.captureLimit,9);
  assert.ok(later.downlink.scheduledBytes>0);
  const reversed=run([low,high,third]);
  assert.deepEqual(reversed.mission.products.filter(p=>p.completion!==null).map(p=>p.index),[low]);
});
