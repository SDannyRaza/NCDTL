import {analyzePakistanTargets} from './week2-target-model.js';
import {searchPerTarget} from './week2-target-search.js';
try{
 self.onmessage=event=>{
  try{
   const {baseline,candidate,study,searchOnly,link}=event.data;
   if(searchOnly){const searchResult=searchPerTarget(study,link,p=>self.postMessage({searchProgress:p}));self.postMessage({searchResult});return;}
   const reference=analyzePakistanTargets(baseline,study,30,p=>self.postMessage({progress:{stage:'Reference orbit',...p}}));
   const optimized=analyzePakistanTargets(candidate,study,30,p=>self.postMessage({progress:{stage:'Selected orbit',...p}}));
   self.postMessage({result:{reference,optimized}});
  }catch(error){self.postMessage({error:String(error?.message??error)})}
 };
}catch(error){self.postMessage({error:String(error?.message??error)})}
