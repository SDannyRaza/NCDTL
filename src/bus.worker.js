import {simulateBus} from './bus-model.js';
import {frameHashes} from './ground-station/receiver.js';
self.onmessage=async ({data})=>{
  try {
    const result=simulateBus(data);
    const buffers=Object.values(result.columns).map(column=>column.buffer);
    if (result.mission) {
      const mission=result.mission;
      for(const product of mission.products) {
        product.hashes=await frameHashes(product);
        if(product.hashes?.valid)result.events.push({t:product.completion,id:product.id,status:'VERIFIED',
          reason:'Delivery verified by SHA-256. Onboard copy retained pending authorized deletion.'});
        buffers.push(product.source.buffer);
        if(product.receiver)buffers.push(product.receiver.buffer);
      }
      mission.hashes=mission.products[0]?.hashes??null;
      result.events.sort((a,b)=>a.t-b.t);
    }
    self.postMessage({result},buffers);
  } catch(error) {
    self.postMessage({error:error.message});
  }
};
