import {genreValue} from '../public/flix/curation-core.js';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {removedVideoIds,excludeOriginals,deleteWorksPlan,assertNoNewExcludedPublication} from './flix-moderation.mjs';
const trim=(s,max)=>{if(typeof s!=='string'||s.trim().length>max)throw Error('입력 길이 또는 형식이 올바르지 않습니다.');return s.trim()};
export function editWorkPlan(items,id,baseline,changes,settings={}){
 validateCatalog(items);
 const old=items.find(w=>w.id===id);
 if(!old||JSON.stringify(old)!==JSON.stringify(baseline))throw Error('작품이 변경되었습니다. 창을 닫고 다시 열어주세요.');
 if(changes.action==='delete')return deleteWorksPlan(items,[id],settings);
 const w=structuredClone(old);
 w.displayTitle=trim(changes.displayTitle,120);w.genre=genreValue(changes.genre);w.description=trim(changes.description,2000);
 w.status=changes.status;w.type=changes.type;if(typeof changes.automationLocked==='boolean')w.automationLocked=changes.automationLocked;
 w.hidden=changes.hidden===true;w.featured=changes.featured===true||changes.featuredFixed===true;w.featuredFixed=changes.featuredFixed===true;
 const enabled=w.status==='연재 중'&&changes.trackingEnabled===true;
 w.tracking={enabled,autoPublish:enabled&&changes.trackingAuto===true,matchTitle:trim(changes.matchTitle,200)||old.tracking?.matchTitle||old.title};
 if(!Array.isArray(changes.episodes)||!changes.episodes.length)throw Error('최소 한 회차를 남겨주세요. 전체 삭제는 작품 삭제를 이용하세요.');
 const seen=new Set();
 w.episodes=changes.episodes.map((patch,i)=>{
  if(!Number.isInteger(patch.sourceIndex)||!old.episodes[patch.sourceIndex]||seen.has(patch.sourceIndex))throw Error('회차 선택 오류');
  seen.add(patch.sourceIndex);
  const e={...old.episodes[patch.sourceIndex],number:i+1,displayTitle:trim(patch.displayTitle,120)};
  if(!Number.isFinite(Number(patch.start||0))||Number(patch.start||0)<0)throw Error('시작 시간 오류');
  e.start=Number(patch.start||0);
  if(patch.end==='')delete e.end;else{e.end=Number(patch.end);if(!Number.isFinite(e.end)||e.end<=e.start)throw Error('종료 시간 오류');}
  return e;
 });
 if(old.finalEpisode!==undefined&&(w.status!=='완결'||w.episodes.length!==old.episodes.length||changes.episodes.some((p,i)=>p.sourceIndex!==i)))throw Error('최종회차가 확정된 작품입니다. 전체 관리자에서 확정을 해제하거나 회차를 다시 확정하세요.');
 const next=validateCatalog(items.map(x=>x.id===id?w:w.featuredFixed&&x.featuredFixed?{...x,featuredFixed:false}:x));
 assertNoNewExcludedPublication(items,next,settings);
 const removed=removedVideoIds(items,next);
 return {items:next,removed,settings:excludeOriginals(settings,removed)};
}
