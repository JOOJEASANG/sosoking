// Creators register their own videos; nothing is public until the operator approves it.
import {candidateEpisodes,displayedEpisodeNumber,episodeEnd,followupMatch,isNumberedEpisodeCandidate,manualSeriesWarning,manualVideoWarnings,metadataFields,looksLikeBinge,numberFromTitles,originalIds,seriesKey,singleFilmWork,sourceEpisode} from '../public/flix/curation-core.js';
import {classificationFields,distinctLabels,MAX_SELECTED_CLASSES} from '../public/flix/classification.js';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {parseYouTubeLinks} from './flix-link-lookup.mjs';
export const WORKS='flixCreatorWorks',DAILY_SUBMISSIONS=3,SUBMISSION_VIDEOS=30;
export const submissionStates={pending:'확인 중',approved:'공개됨',declined:'반려'};
export const submissionKinds={new:'새 작품 등록',episodes:'새 회차 추가'};
export const submissionForms={single:'단편 · 영상 하나로 끝나는 작품',ongoing:'연재 중',finished:'완결'};
export const videoIds=submission=>String(submission?.videos||'').split(' ').filter(Boolean);
const shown=w=>w.displayTitle||w.title;

export function submissionLinks(input){
 const refs=parseYouTubeLinks(input);
 if(refs.some(r=>r.type!=='video'))throw Error('재생목록이나 채널이 아닌 영상 주소를 넣어 주세요.');
 const ids=[...new Set(refs.map(r=>r.id))];
 if(ids.length>SUBMISSION_VIDEOS)throw Error('한 번에 영상 '+SUBMISSION_VIDEOS+'개까지 신청할 수 있습니다. 나머지는 공개된 뒤 새 회차 추가로 신청해 주세요.');
 return ids;
}
/** Three applications a day; the record id is the limit, so the server counts without another record. */
export function freeSlot(uid,day,ids){
 for(let n=1;n<=DAILY_SUBMISSIONS;n++)if(!ids.includes(uid+'_'+day+'_'+n))return uid+'_'+day+'_'+n;
 throw Error('등록 신청은 하루 '+DAILY_SUBMISSIONS+'건까지 할 수 있습니다. 내일 다시 신청해 주세요.');
}
const reasons={'영상 없음':'찾을 수 없는 영상입니다. 주소를 확인해 주세요.','비공개 영상':'공개 상태가 아닙니다. 유튜브에서 공개로 바꿔 주세요.','연령 제한':'연령 제한이 있는 영상은 등록할 수 없습니다.','국내 재생 제한':'한국에서 재생되지 않는 영상입니다.','외부 재생 제한':'다른 사이트에서 재생할 수 없습니다. 유튜브 스튜디오에서 ‘퍼가기 허용’을 켜 주세요.'};
/** Splits the asked videos into usable ones and ones with a reason the creator can act on. */
export function checkVideos(ids,{items:found=[],rejected=[]}={},{channelId,items=[],workId=''}={}){
 const byId=new Map(found.map(c=>[c.videoId,c])),refused=new Map(rejected.map(r=>[r.videoId,r.reason])),owner=new Map(items.flatMap(w=>originalIds(w).map(id=>[id,w]))),ready=[],problems=[],already=[];
 for(const id of ids){
  const c=byId.get(id),work=owner.get(id),problem=reason=>problems.push({videoId:id,title:c?.title||'',reason});
  if(work&&workId&&work.id===workId)already.push(id);
  else if(work)problem(work.hidden?'소소킹에서 숨긴 작품의 영상입니다. 요청사항으로 문의해 주세요.':'이미 등록된 영상입니다: '+shown(work));
  else if(!c)problem(reasons[refused.get(id)]||'유튜브에서 확인하지 못한 영상입니다.');
  else if(c.verifiedPublic!==true)problem('유튜브에서 확인하지 못한 영상입니다.');
  else if(c.channelId!==channelId)problem('인증한 채널의 영상이 아닙니다.');
  else if(c.adultLabel)problem('성인 영상으로 표시되어 등록할 수 없습니다.');
  else if(c.typeHint==='trailer')problem('예고편은 등록할 수 없습니다. 본편 영상을 넣어 주세요.');
  else ready.push(c);
 }
 return {ready,problems,already};
}
/** By the creator's own episode numbers when every title has one, otherwise the oldest first. */
export function orderVideos(rows){
 const numbers=rows.map(c=>sourceEpisode(c.title)?.number),known=numbers.every(Boolean)&&new Set(numbers).size===rows.length;
 return rows.map((c,i)=>({c,n:numbers[i]})).sort((a,b)=>known?a.n-b.n:String(a.c.publishedAt).localeCompare(String(b.c.publishedAt))).map(x=>x.c);
}
export const suggestedTitle=rows=>String(sourceEpisode(rows[0]?.title)?.title||rows[0]?.title||'').trim().slice(0,100);
/** Works that can take another episode. A finished work or a film is changed by the operator. */
export const openSeries=items=>items.filter(w=>!w.hidden&&w.status==='연재 중'&&w.type!=='영화'&&w.finalEpisode===undefined);

/** A later number next to the name of the work. A longer name of another work in the title, such as a spin-off, decides against it. */
function continues(c,work,items){
 if(!isNumberedEpisodeCandidate(c))return false;
 const episode=sourceEpisode(c.title);if(followupMatch(work,episode,items))return true;
 const key=text=>seriesKey(String(text||'')),title=key(c.title),names=w=>[w.title,w.displayTitle,w.seriesTitle,...(w.seriesAliases||[])].map(key).filter(k=>k.length>=3&&title.includes(k)),best=w=>Math.max(0,...names(w).map(k=>k.length)),own=best(work);
 return own>0&&episode.number>episodeEnd(numberFromTitles(work).episodes.at(-1))&&!items.some(o=>o.id!==work.id&&o.sourceChannelId===work.sourceChannelId&&best(o)>=own);
}
/** The channel's videos that can be registered now, newest first. Those that continue the chosen work come first and are marked. */
export function uploadChoices(rows,{channelId,items=[],work=null,waiting=new Set()}={}){
 const {ready}=checkVideos(rows.map(c=>c.videoId),{items:rows},{channelId,items,workId:work?.id||''});
 return ready.filter(c=>!waiting.has(c.videoId)).map(c=>({video:c,next:!!work&&continues(c,work,items)}))
  .sort((a,b)=>b.next-a.next||String(b.video.publishedAt).localeCompare(String(a.video.publishedAt)));
}
export function submissionFields(input){
 const title=String(input.title||'').replace(/\s+/g,' ').trim(),description=String(input.description||'').trim(),genres=distinctLabels(input.genres||[]);
 if(!title||title.length>100)throw Error('작품 이름을 1자에서 100자로 써 주세요.');
 if(!description||description.length>500)throw Error('작품 소개를 1자에서 500자로 써 주세요.');
 if(!genres.length||genres.length>MAX_SELECTED_CLASSES)throw Error('장르를 1개에서 '+MAX_SELECTED_CLASSES+'개까지 골라 주세요.');
 if(!Object.hasOwn(submissionForms,input.form))throw Error('작품 형태를 골라 주세요.');
 return {title,description,genre:genres.join('·'),form:input.form};
}
/** The number in the original title is shown when it moves forward; otherwise the order counts. */
function appended(episodes,rows){
 const next=[...episodes];
 for(const c of rows){
  const last=next.at(-1),after=last?episodeEnd(last):0,own=sourceEpisode(c.title)?.number,number=next.length+1,display=own>after?own:after+1;
  next.push({...candidateEpisodes({...c,chapters:[]},number)[0],...(display===number?{}:{sourceNumber:display})});
 }
 return next;
}
function evidence(submission,lookup,items,workId=''){
 const ids=videoIds(submission),{ready,problems,already}=checkVideos(ids,{items:lookup},{channelId:submission.channelId,items,workId});
 if(!ids.length||problems.length)throw Error(problems.length?(problems[0].title||problems[0].videoId)+' · '+problems[0].reason:'신청한 영상이 없습니다.');
 return {ready,already};
}
/** Adds an approved application to the public list. Videos that another path registered meanwhile are skipped. */
export function applySubmission(items,submission,lookup,{now=Date.now()}={}){
 if(submission.kind==='episodes'){
  const w=items.find(x=>x.id===submission.workId);
  if(!w||w.sourceChannelId!==submission.channelId)throw Error('회차를 추가할 작품을 찾지 못했습니다.');
  const {ready}=evidence(submission,lookup,items,w.id),finished=submission.form==='finished';
  // Every episode may have arrived another way; the creator's final mark still has to be kept.
  if(!ready.length&&!(finished&&openSeries([w]).length))return {items,workId:w.id,added:0};
  if(!openSeries([w]).length)throw Error('연재 중으로 공개된 작품에만 회차를 추가할 수 있습니다. 작품 상태를 먼저 확인하세요.');
  const next={...w,adminReviewed:true,...(finished?{status:'완결',tracking:{...(w.tracking||{matchTitle:w.title.slice(0,200)}),enabled:false,autoPublish:false}}:{}),episodes:appended(w.episodes,ready)};
  return {items:validateCatalog(items.map(x=>x.id===w.id?next:x)),workId:w.id,added:ready.length};
 }
 if(submission.kind!=='new')throw Error('신청 내용을 확인할 수 없습니다.');
 const fields=submissionFields({...submission,genres:String(submission.genre||'').split('·')}),{ready}=evidence(submission,lookup,items),labels=distinctLabels(fields.genre.split('·')),first=ready[0];
 if(fields.form==='single'&&ready.length!==1)throw Error('단편은 영상 하나만 등록할 수 있습니다.');
 const base=fields.form==='single'?singleFilmWork(first,{genre:labels.join('·'),now}):{
  id:'yt-'+first.videoId.toLowerCase().replace(/_/g,'-'),creator:first.creator,...metadataFields(first),...classificationFields(labels),workForm:'시리즈',language:'한국어',
  status:fields.form==='ongoing'?'연재 중':'완결',adminReviewed:true,automationLocked:true,addedAt:new Date(now).toISOString().slice(0,10),episodes:appended([],ready)};
 const work={...base,title:fields.title,description:fields.description,tracking:{enabled:false,autoPublish:false,matchTitle:fields.title}};
 if(items.some(w=>w.id===work.id))throw Error('같은 영상으로 만든 작품이 이미 있습니다. 작품 관리에서 확인하세요.');
 return {items:validateCatalog([...items,work]),workId:work.id,added:ready.length};
}
/** Points for the operator to look at; none of them blocks the approval. */
export function reviewNotes(submission,rows,items){
 const own=items.filter(w=>w.sourceChannelId===submission.channelId),target=submission.kind==='episodes'&&own.find(w=>w.id===submission.workId),notes=new Set();
 for(const c of rows)for(const text of manualVideoWarnings(c))notes.add(text);
 if(rows.some(c=>c.vertical))notes.add('세로 영상이 있습니다.');
 if(rows.length>1&&rows.some(looksLikeBinge)||target&&rows.some(looksLikeBinge))notes.add('몰아보기로 보이는 영상이 있습니다. 회차가 겹치는지 확인하세요.');
 const series=(rows.length>1||target)&&manualSeriesWarning(rows,target||undefined);if(series)notes.add(series);
 if(submission.kind==='new'&&own.some(w=>[w.title,w.displayTitle].includes(submission.title)))notes.add('같은 이름의 작품이 이미 있습니다. 새 회차인지 확인하세요.');
 if(target){const numbers=rows.map(c=>sourceEpisode(c.title)?.number).filter(Boolean),next=displayedEpisodeNumber(target.episodes.at(-1))+1;if(numbers.length&&Math.min(...numbers)!==next)notes.add('다음 회차는 '+next+'화인데 신청한 영상은 '+Math.min(...numbers)+'화부터입니다.')}
 return [...notes];
}
