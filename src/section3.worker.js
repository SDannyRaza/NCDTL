import {simulateSection3} from './section3-engine.js';
import {guardStudy} from './section3-actuators-obsw.js';
import {runSection3Tests} from './section3-tests.js';
import {finalChecks} from './section3-final-tests.js';

self.onmessage=({data:{kind,input}})=>{
  try {
    if(kind==='verify'){
      self.postMessage({kind,checks:[...runSection3Tests(input),...finalChecks(input)]});
    }else if(kind==='simulate'){
      const result=simulateSection3(input);
      result.guardStudy=guardStudy(input);
      self.postMessage({kind,result},Object.values(result.columns).map(c=>c.buffer));
    }else throw Error('Unknown worker request');
  }catch(error){self.postMessage({kind,error:error.message});}
};
