import {validateCatalog} from './flix-catalog-validation.mjs';
import {combinedForm} from '../public/flix/classification.js';
import {reorganizeWorks} from '../public/flix/curation-core.js';
// One requested correction: the sequel film was registered as a work of its own. Nothing is read after the last day.
const MARK='flixAutomation/tidyDueoksini',LAST_DAY=Date.parse('2027-01-08T00:00:00Z'),BASE='yt-ygaz-h-ikny',SEQUEL='yt-r4vvrqpco0k';
const only=(w,video)=>w&&!w.hidden&&w.finalEpisode===undefined&&w.episodes.length===1&&w.episodes[0].videoId===video;
// Null unless both works are still exactly the two single films that were reviewed.
export function joinDueoksini(items){
 const base=items.find(w=>w.id===BASE),sequel=items.find(w=>w.id===SEQUEL);
 if(!only(base,'YGaZ_h-iKnY')||!only(sequel,'r4vVRQPCO0k')||!base.sourceSynopsis||!sequel.description?.includes('\n'))return null;
 const moved=reorganizeWorks(items,{sourceId:SEQUEL,targetId:BASE,numbers:[1]}).items;
 const names=['돗가비 · 서울을 뒤흔든 도깨비, 전설의 존재들이 모였다','백여시 · 땅끝마을 백여시, 제대로 참교육 간다'];
 // Both introductions stay, in story order; the sequel's first line only says it is the second story.
 const description='1화 돗가비: '+base.sourceSynopsis+'\n\n2화 백여시: '+sequel.description.split('\n').slice(1).join(' ');
 return validateCatalog(combinedForm(moved,BASE).map(w=>w.id===BASE?{...w,description,episodes:w.episodes.map((e,i)=>({...e,displayTitle:names[i]}))}:w));
}
export async function tidyCatalog(db,timestamp,now=Date.now()){
 if(now>=LAST_DAY)return false;
 const mark=db.doc(MARK);if((await mark.get()).exists)return false;
 return db.runTransaction(async tx=>{
  const ref=db.doc('flixPublic/catalog'),[done,snap]=await Promise.all([tx.get(mark),tx.get(ref)]);
  if(done.exists||!snap.exists)return false;
  const data=snap.data(),before=validateCatalog(JSON.parse(data.json)),after=joinDueoksini(before);
  // The two original records stay with the marker so the change can be undone by hand.
  tx.set(mark,{at:timestamp(),joined:!!after,...(after?{before:JSON.stringify(before.filter(w=>w.id===BASE||w.id===SEQUEL))}:{})});
  if(!after)return false;
  const json=JSON.stringify(after);if(Buffer.byteLength(json)>700000)throw Error('Catalogue size limit');
  const revision=data.revision+1;tx.set(ref,{json,revision,updatedAt:timestamp()});tx.set(db.doc('flixAutomation/catalogSignal'),{revision,updatedAt:timestamp()});
  return true;
 });
}
