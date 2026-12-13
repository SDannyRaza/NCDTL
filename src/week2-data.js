// NCDTL D05-A/B/C v0.1 teaching baseline. These are candidate allocations, not a flight BOM.
// null means no defensible value is available. Do not coerce it to zero.
export const componentRecords = [
  {id:'C01',subsystem:'Structure',name:'ISISPACE 1U structure',quantity:1,massG:200,dimensionsMm:[100,100,113.5],powerPorts:[],dataPorts:[],basis:'V / D05-A BOM row 5',source:'R1',location:'Primary bus',cost:null},
  {id:'C02',subsystem:'Power',name:'ISISPACE ICEPS2 Type A',quantity:1,massG:189,dimensionsMm:[96,92,26.45],powerPorts:['3.3 V output','5 V output','battery rail','PV / MPPT input'],dataPorts:['I²C candidate'],basis:'D / D05-A BOM row 6; 184 ± 5 g upper allocation',source:'R2',location:'Internal stack',cost:null},
  {id:'C03',subsystem:'Power',name:'Integrated 2S battery',quantity:1,massG:null,dimensionsMm:null,includedIn:'C02',powerPorts:['2S battery rail'],dataPorts:[],basis:'V child / D05-A BOM row 7; 22.5 Wh product page, 28.8 Wh option unresolved',source:'R2',location:'Inside C02',cost:null},
  {id:'C04',subsystem:'Power',name:'ISISPACE 1U body solar panel',quantity:4,massG:50,dimensionsMm:null,powerPorts:['PV string; two cells per face assumed'],dataPorts:[],basis:'V/A / D05-A BOM row 8; 50 g typical per panel',source:'R3',location:'External body faces',cost:null},
  {id:'C05',subsystem:'Computer',name:'ISISPACE iOBC',quantity:1,massG:100,dimensionsMm:[96,90,12.4],powerPorts:['3.3 V'],dataPorts:['I²C candidate','UART candidate'],basis:'A / D05-A BOM row 9; flight mass unconfirmed',source:'R4',location:'Internal stack',cost:null},
  {id:'C06',subsystem:'ADCS',name:'CubeSpace CW0017 reaction wheel',quantity:3,massG:60,dimensionsMm:[28,28,26],powerPorts:['3.3 V digital','6.4–16.8 V motor'],dataPorts:['controller interface TBD'],basis:'V/A / D05-A BOM row 10',source:'R5',location:'Three orthogonal axes proposed',cost:null},
  {id:'C07',subsystem:'ADCS',name:'CubeSpace CR0002 magnetorquer',quantity:3,massG:16.5,dimensionsMm:[10.5,47,10.5],powerPorts:['≤5 V coil drive'],dataPorts:['driver input TBD'],basis:'V/A / D05-A BOM row 11',source:'R5',location:'Three axes proposed',cost:null},
  {id:'C08',subsystem:'ADCS',name:'CubeSpace Gen2 CubeADCS Core',quantity:1,massG:null,dimensionsMm:null,powerPorts:['rail TBD'],dataPorts:['CAN/UART/RS485 candidate'],basis:'TBD / D05-A BOM row 12; exact variant, mass and envelope unresolved',source:'R6',location:'Internal placement TBD',cost:null},
  {id:'C09',subsystem:'Communications',name:'ISISPACE TRXVU transceiver',quantity:1,massG:75,dimensionsMm:[90,95,15],powerPorts:['rail/current TBD'],dataPorts:['I²C candidate','VHF RX / UHF TX'],basis:'V secondary / D05-A BOM row 13',source:'R7',location:'Internal stack',cost:null},
  {id:'C10',subsystem:'Communications',name:'ISISPACE VHF/UHF antenna',quantity:1,massG:90,dimensionsMm:[98,98,7],powerPorts:['deployment 2 W bound'],dataPorts:['VHF RX / UHF TX RF'],basis:'A cap / D05-A BOM row 14; source states <90 g',source:'R8',location:'External deployable',cost:null},
  {id:'C11',subsystem:'Payload',name:'MVP Aerospace KissCAM V2.0',quantity:1,massG:10,dimensionsMm:[38,20,17],powerPorts:['3.3–5 V; 70 mA listing / 78 mA typical datasheet'],dataPorts:['RS422/RS485, 115200 baud'],fieldOfViewDeg:[92,76],basis:'V / D05-A BOM row 15 and KissCAM V2 datasheet rev 1.3 pp. 2–4; stock M12 lens, storage/current revision checks open',source:'R9',location:'Optical aperture',cost:{from:1600,currency:'GBP',url:'https://mvpaerospace.com/products/',note:'Manufacturer public listing; exact lens, flight variant and quote pending'}},
  {id:'AUX',subsystem:'Integration',name:'Harness, brackets and conversion allocation',quantity:1,massG:100,dimensionsMm:null,powerPorts:['converter specification TBD'],dataPorts:['harness specification TBD'],basis:'A / D05-A BOM row 16; allowance',source:'D05',location:'Distributed',cost:null}
];

// Current manufacturer public starting prices; not procurement quotes.
export const cameraTrade = [
  {model:'KissCAM V1.0',priceGbp:800,pixels:'480 × 360',massG:10,dimensionsMm:[38,20,17],disposition:'Lower resolution; same listed envelope.'},
  {model:'KissCAM V2.0',priceGbp:1600,pixels:'1280 × 960',massG:10,dimensionsMm:[38,20,17],disposition:'Selected C11 baseline; higher list price than V1.'},
  {model:'KissCAM Pro',priceGbp:2400,pixels:'1280 × 960',massG:12,dimensionsMm:[45,35,17],disposition:'More storage; outside D05-A C11 envelope and mass allocation. Needs a new fit and budget trade.'}
];

export const defaultWeek2Configuration = {
  quantities:Object.fromEntries(componentRecords.map(c=>[c.id,c.quantity])),
  massTargetG:1300,reserveFraction:0.1,
  periodMin:94.616,eclipseMin:35.754,batteryWh:22.5,solarW:3,efficiency:0.9,
  cameraVoltageV:3.3,cameraCurrentMa:70,
  cameraCheckAltitudeKm:500,requiredGsdM:40,
  imageWidthPx:1280,imageHeightPx:960,bytesPerPixel:1,bitrateBps:9600,netEfficiency:0.6,usablePassS:300,
  frequencyMHz:437,rangeKm:1000,txPowerDbm:27,spacecraftGainDbi:0,groundGainDbi:12,otherLossDb:3,receiverThresholdDbm:-115
};

export const physicalInterfaces = [
  ['IF-01','C04 → C02','PV strings → MPPT','Verify cold Voc, hot Vmp, current and channel grouping.'],
  ['IF-02','C02 ↔ C03','Integrated battery','Confirm product capacity, heater, cells and discharge limits.'],
  ['IF-03','C02 → C05/C10','3.3 V rail','Confirm load current, inrush, grounding and protection.'],
  ['IF-04','C02 → C06','3.3 V digital + motor rail','Wheel motor requires 6.4–16.8 V; prove rail or converter.'],
  ['IF-05','C02/C08 → C07','Bipolar torquer drive','Verify current, polarity and harness.'],
  ['IF-06','C05 ↔ C02/C09/C10','I²C candidate','Verify addresses, pull-ups and voltage.'],
  ['IF-07','C05 ↔ C08','CAN/UART/RS485 candidate','Confirm exact controller option and adapter.'],
  ['IF-08','C05 ↔ C11','UART through RS422/RS485','Confirm adapter; direct TTL connection is unverified.'],
  ['IF-09','C09 ↔ C10','VHF RX / UHF TX','Verify bands, impedance, connectors and isolation.'],
  ['IF-10','C01 ↔ all','Mechanical and thermal','Verify CAD mounting, rail keep-out, thermal path and centre of gravity.'],
  ['IF-11','C02 → C08/C09/C11','Actual supply option','Confirm each voltage and peak current.']
];

export const digitalInterfaces = [
  ['DIF-01','Orbit → environment','t_s, r_eci_m, v_eci_mps, sun_vector_eci, eclipse flag'],
  ['DIF-02','Environment + ADCS → power','Sun vector in body frame, panel normals, eclipse flag'],
  ['DIF-03','EPS → OBSW / models','rail_voltage_V, rail_enabled, available_power_W, battery_soc_pct'],
  ['DIF-04','ADCS → payload / power','q_body_to_eci (scalar-first), omega_rad_s, pointing_error_deg'],
  ['DIF-05','Payload → OBC','capture status, image_id, bytes generated, timestamp'],
  ['DIF-06','Ground → radio / OBSW','visibility, range_m, elevation_deg, link_margin_dB'],
  ['DIF-07','OBSW → hardware','validated command, target, arguments, timestamp; ACK/NACK'],
  ['DIF-08','Models → dashboard','read-only telemetry snapshot; validated commands for configuration']
];

export function instanceIds(id,quantity){
  const count=Math.max(0,Math.min(100,Math.floor(Number(quantity)||0)));
  if(id==='C06'||id==='C07')return Array.from({length:count},(_,i)=>`${id}-${'XYZ'[i]??i+1}`);
  if(id==='C04')return Array.from({length:count},(_,i)=>`${id}-${['+X','-X','+Y','-Y'][i]??i+1}`);
  return Array.from({length:count},(_,i)=>count===1?id:`${id}-${i+1}`);
}

export function calculateWeek2Budgets(input={}){
  const p={...defaultWeek2Configuration,...input,quantities:{...defaultWeek2Configuration.quantities,...input.quantities}};
  const quantity=id=>Math.max(0,Math.floor(Number(p.quantities[id])||0));
  const knownMassG=componentRecords.reduce((sum,c)=>sum+(c.includedIn||c.massG===null?0:quantity(c.id)*c.massG),0);
  const unresolvedMass=componentRecords.filter(c=>!c.includedIn&&c.massG===null&&quantity(c.id)>0).map(c=>c.id);
  const reserveG=p.massTargetG*p.reserveFraction;
  const remainingG=p.massTargetG-knownMassG;
  const reserveBalanceG=remainingG-reserveG;
  const internal=componentRecords.filter(c=>!['C01','C03','C04','C10','AUX'].includes(c.id));
  const knownInternalEnvelopeMm3=internal.reduce((sum,c)=>sum+(c.dimensionsMm?quantity(c.id)*c.dimensionsMm.reduce((a,b)=>a*b,1):0),0);
  const missingInternalGeometry=internal.filter(c=>quantity(c.id)>0&&!c.dimensionsMm).map(c=>c.id);
  // D05-C loads are allocations. Scale hardware rows by configured quantity.
  const loadRows=[
    ['C05','iOBC',0.4,0.4],['C02','EPS overhead',0.15,0.15],['C08','ADCS core/sensors',0.35,0.35],
    ['C06','Reaction wheels',0.18,0.85],['C07','Magnetorquers',0,0.49],['C09','Radio',0.25,2],
    ['C10','Antenna',0.04,2],['C11','Camera',0,p.cameraVoltageV*p.cameraCurrentMa/1000],['AUX','Other',0.1,0.1]
  ].map(([id,name,nominalPerUnitW,activePerUnitW])=>({id,name,quantity:quantity(id),nominalW:quantity(id)*nominalPerUnitW,activeW:quantity(id)*activePerUnitW}));
  const nominalLoadW=loadRows.reduce((s,row)=>s+row.nominalW,0);
  const peakLoadW=loadRows.reduce((s,row)=>s+row.activeW,0);
  const sunMin=Math.max(0,p.periodMin-p.eclipseMin);
  // A deliberately simple what-if assumption: scale the D05-C four-panel
  // effective generation linearly with the number of selected panels.
  const appliedSolarW=p.solarW*quantity('C04')/4;
  const deliveredSolarWh=appliedSolarW*p.efficiency*sunMin/60;
  const orbitLoadWh=nominalLoadW*p.periodMin/60;
  const netEnergyWh=deliveredSolarWh-orbitLoadWh;
  const eclipseEnergyWh=nominalLoadW*p.eclipseMin/60;
  const installedBatteryWh=p.batteryWh*quantity('C02');
  const eclipseSocPct=installedBatteryWh>0?100*eclipseEnergyWh/installedBatteryWh:null;
  const imageBytes=p.imageWidthPx*p.imageHeightPx*p.bytesPerPixel;
  // Rectilinear pinhole near-nadir central-pixel approximation. Stock V2 lens;
  // flat ground and ideal optics. This is not a measured resolved GSD.
  const stockFovXDeg=componentRecords.find(c=>c.id==='C11').fieldOfViewDeg[0];
  const stockLensIfovRad=2*Math.tan(stockFovXDeg*Math.PI/360)/1280;
  const stockLensGsdM=p.cameraCheckAltitudeKm*1000*stockLensIfovRad;
  const requiredFovXDeg=2*Math.atan(1280*p.requiredGsdM/(2*p.cameraCheckAltitudeKm*1000))*180/Math.PI;
  const netBytesPerPass=p.bitrateBps*p.netEfficiency*p.usablePassS/8;
  const passEquivalents=netBytesPerPass>0?Math.ceil(imageBytes/netBytesPerPass):null;
  const txSeconds=p.bitrateBps*p.netEfficiency>0?8*imageBytes/(p.bitrateBps*p.netEfficiency):null;
  const fsplDb=32.44+20*Math.log10(p.frequencyMHz)+20*Math.log10(p.rangeKm);
  const receivedDbm=p.txPowerDbm+p.spacecraftGainDbi+p.groundGainDbi-p.otherLossDb-fsplDb;
  const marginDb=receivedDbm-p.receiverThresholdDbm;
  const issues=[
    {id:'M-01',type:reserveBalanceG<0?'deficit':'open',title:'Mass reserve',detail:`Known allocation leaves ${reserveBalanceG.toFixed(1)} g against the ${(p.reserveFraction*100).toFixed(0)}% reserve. ${unresolvedMass.length?'Missing masses: '+unresolvedMass.join(', ')+'.':''}`},
    {id:'P-01',type:netEnergyWh<0?'deficit':'provisional',title:'Orbit-average energy',detail:`Net ${netEnergyWh.toFixed(3)} Wh/orbit under illustrative constant generation/load assumptions.`},
    {id:'V-01',type:'open',title:'Mechanical fit and clearance',detail:`Internal usable volume, C08 envelope, rail keep-outs, harness routing and collision-free placement remain unverified.`},
    {id:'IF-04',type:'open',title:'Wheel motor supply',detail:'C06 requires 6.4–16.8 V motor supply; verify the battery rail voltage range or specify a converter.'},
    {id:'IF-08',type:'open',title:'Camera data interface',detail:'C11 RS422/RS485 requires a verified OBC adapter.'},
    {id:'B-01',type:'open',title:'Battery capacity variant',detail:'Confirm whether the selected battery variant is rated at 22.5 Wh or 28.8 Wh.'},
    {id:'R-01',type:marginDb<0?'deficit':'provisional',title:'RF link margin',detail:`Illustrative ${marginDb.toFixed(2)} dB; station gain, losses, threshold and exact radio variant need confirmation.`},
    {id:'O-01',type:'open',title:'Optical payload consistency',detail:'The historical C11 KissCAM configuration requires its own field of view, GSD and pointing model.'},
    {id:'O-02',type:stockLensGsdM>p.requiredGsdM?'deficit':'provisional',title:'Stock-lens GSD constraint',detail:`First-order central nadir GSD is about ${stockLensGsdM.toFixed(0)} m/pixel at ${p.cameraCheckAltitudeKm.toFixed(0)} km for the 92° stock horizontal FOV, versus the ${p.requiredGsdM.toFixed(0)} m requirement. Evaluate a narrower lens against the GSD requirement and verify pointing and optical performance.`},
    {id:'D-01',type:'open',title:'Image queue storage',detail:'KissCAM V2 stores one HD frame on camera at a time. A multi-image queue requires verified OBC storage, transfer, overwrite policy and downlink scheduling.'},
    {id:'E-02',type:'open',title:'Camera current revision',detail:'Current product page says 70 mA; V2 datasheet rev 1.3 lists 78 mA typical. The D05-C 0.231 W active allocation uses 3.3 V × 70 mA; re-evaluate when the purchased variant is confirmed.'},
    {id:'Q-01',type:'open',title:'Procurement',detail:'Supplier quotations, currency, lead time and flight-variant availability are not supplied; prices remain unknown.'}
  ];
  if(quantity('C06')<3)issues.push({id:'A-01',type:'deficit',title:'Three-axis wheel allocation',detail:`${quantity('C06')} wheels selected; the proposed three-axis baseline uses three orthogonal wheels.`});
  if(quantity('C04')<1)issues.push({id:'E-01',type:'deficit',title:'Solar generation unavailable',detail:'No panels selected, so effective solar generation is zero in this budget.'});
  const absent=['C01','C02','C05','C08','C09','C10','C11'].filter(id=>quantity(id)===0);
  if(absent.length)issues.push({id:'S-01',type:'deficit',title:'Essential subsystem removed',detail:`Missing ${absent.join(', ')}; mission chain is incomplete.`});
  return {configuration:p,knownMassG,unresolvedMass,reserveG,remainingG,reserveBalanceG,knownInternalEnvelopeMm3,missingInternalGeometry,externalEnvelopeMm3:100*100*113.5,loadRows,nominalLoadW,peakLoadW,sunMin,appliedSolarW,installedBatteryWh,deliveredSolarWh,orbitLoadWh,netEnergyWh,eclipseEnergyWh,eclipseSocPct,stockFovXDeg,stockLensIfovRad,stockLensGsdM,requiredFovXDeg,imageBytes,netBytesPerPass,passEquivalents,txSeconds,fsplDb,receivedDbm,marginDb,issues};
}
