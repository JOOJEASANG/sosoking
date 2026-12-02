import {validateCatalog} from './flix-catalog-validation.mjs';
import {removedVideoIds,excludeOriginals,assertNoNewExcludedPublication} from './flix-moderation.mjs';
// Compare exact content rather than just revision: unrelated catalog edits do not block a safe rollback.
export function autoJournal(before,after,maxBytes=250000){
 const old=new Map(before.map(w=>[w.id,w])),entries=[];let skipped=0,bytes=2;
 for(const next of after){const prev=old.get(next.id)||null;if(prev&&JSON.stringify(prev)===JSON.stringify(next))continue;
  const entry={id:next.id,before:prev,after:next,protected:!!(prev&&(!prev.hidden&&next.hidden||(next.compilations||[]).some(c=>c.hidden&&!(prev.compilations||[]).find(x=>x.videoId===c.videoId)?.hidden)))};
  const size=new TextEncoder().encode(JSON.stringify(entry)).length+1;if(bytes+size>maxBytes){skipped++;continue}entries.push(entry);bytes+=size;
 }
 return {entries,skipped};
}
export function restoreAutoWork(items,entry,settings={}){
 validateCatalog(items);
 if(!entry||entry.protected||!entry.after||entry.after.id!==entry.id||entry.before&&entry.before.id!==entry.id)throw Error('안전상 자동 복구할 수 없는 변경입니다.');
 const current=items.find(w=>w.id===entry.id);
 if(!current||JSON.stringify(current)!==JSON.stringify(entry.after))throw Error('이후 작품 정보가 변경되었습니다. 현재 내용을 보호하기 위해 복구하지 않습니다.');
 const afterIds=new Set(entry.after.episodes.map(e=>e.videoId));
 if(entry.before&&(entry.before.hidden&&!entry.after.hidden||entry.before.episodes.some(e=>!afterIds.has(e.videoId))))throw Error('이전 원본 재검증이 필요한 변경입니다. 작품 관리에서 직접 확인하세요.');
 const next=validateCatalog(entry.before?items.map(w=>w.id===entry.id?entry.before:w):items.filter(w=>w.id!==entry.id)),removed=removedVideoIds(items,next);
 assertNoNewExcludedPublication(items,next,settings);
 return {items:next,removed,settings:excludeOriginals(settings,removed)};
}
