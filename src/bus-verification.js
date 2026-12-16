import {advanceQuaternion,batteryStep,canRecover,cross,facePower,pdTorque,railOK,rodDrive,seededNormal,thermalStep,wheelStep} from './bus-physics.js';

export function lectureChecks() {
  const checks=[];
  const check=(id,label,actual,expected,tolerance,unit)=>{
    checks.push({id,label,actual,expected,tolerance,unit,pass:Math.abs(actual-expected)<=tolerance});
  };
  for(const [cos,eclipse,w,label] of [[1,false,2.46,'Normal incidence'],[.5,false,1.23,'60° incidence'],[1,true,0,'Eclipse']])
    check('EPS-001',label,facePower(2.46,cos,eclipse),w,w*.01,'W');
  const eclipse=batteryStep(18,22.5,0,1.83,.9,.9,.9,2145.24);
  check('EPS-002','Eclipse withdrawal',18-eclipse.next,1.212,.01212,'Wh');
  check('EPS-003','Final eclipse SOC',100*eclipse.next/22.5,74.61,.05,'%');
  const light=batteryStep(18,22.5,3,1.83,.9,.9,.9,58.862*60);
  check('EPS-003','Orbit bus balance',(light.generated-1.83)*58.862/60-1.83*35.754/60,-.237,.00237,'Wh');
  const a=thermalStep(293.15,293.15,2,0,0,0,600);
  check('THM-001','Isolated node warming',a.structure-293.15,12,.12,'K');
  const b=thermalStep(303.15,293.15,0,0,0);
  check('THM-002','Isolated conduction residual',100*(b.structure-303.15)+80*(b.battery-293.15),0,1e-9,'J');
  let q=[1,0,0,0];
  for(let t=0;t<10;t++) q=advanceQuaternion(q,[0,0,.01],1);
  check('ADC-001','Constant-rate rotation',2*Math.acos(q[0])*180/Math.PI,5.72958,.01,'°');
  check('ADC-002','Quaternion norm',Math.hypot(...q),1,1e-6,'');
  const n1=seededNormal(42),n2=seededNormal(42);
  check('ADC-002','Sensor replay difference',Math.max(...Array.from({length:20},()=>Math.abs(n1()-n2()))),0,0,'rad/s');
  const rod=rodDrive(.2,.2,5,51);
  check('ADC-003','Rod current',rod.current*1000,98.04,.98,'mA');
  check('ADC-003','Rod power',rod.power,.4902,.0049,'W');
  check('ADC-003','Magnetic torque, Y',cross([.2,0,0],[0,0,40e-6])[1]*1e6,-8,.08,'µN·m');
  let h=0,time=0;
  while(h<.00177 && time<10){h=wheelStep(h,.00023,.00177,.00023,.001).next;time+=.001;}
  check('ADC-003','Time to wheel saturation',time,7.696,.008,'s');
  q=advanceQuaternion([1,0,0,0],[0,0,1],10*Math.PI/180);
  let rate=0;h=0;
  for(let t=0;t<60;t++){
    const torque=pdTorque(q,[1,0,0,0],[0,0,rate],[0,0,0])[2];
    const wheel=wheelStep(h,-torque,.00177,.00023,1);
    const acceleration=wheel.busTorque/.002;
    q=advanceQuaternion(q,[0,0,rate+.5*acceleration],1);
    rate+=acceleration;h=wheel.next;
  }
  check('ADC-004','Fixed-target error at 60 s',2*Math.acos(Math.min(1,Math.abs(q[0])))*180/Math.PI,0,1,'°');
  check('EPS-004','Reference motor inhibit at 6.3 V',Number(railOK(6.3,6.4,16.8)),0,0,'');
  check('EPS-004','Reference motor eligible at 6.4 V',Number(railOK(6.4,6.4,16.8)),1,0,'');
  check('FSW','Recovery guard at 29% / healthy',Number(canRecover(29,true)),0,0,'');
  check('FSW','Recovery guard at 30% / healthy',Number(canRecover(30,true)),1,0,'');
  return checks;
}
