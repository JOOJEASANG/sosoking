import {groupCandidates,batchEligible,cleanCuration,sourceEpisode,candidateEpisodes,metadataFields,comparisonTitle,compilationRange,workSeriesKeys,sameCreator,originalIds,matchingCompilationWorks,addCompilation,compilationIdentity} from './curation-core.js';
const seconds=s=>{const m=String(s).match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);return m?Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0):0};
const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
const adult=/19\s*금|청소년\s*관람\s*불가|성인\s*전용|성인\s*인증|연령\s*제한|age[\s-]*restricted|nsfw|(?:^|[\s[(])(?:18|19)\+(?=$|[\s)\]])/i;
const unwanted=/(?:줄거리|스토리|내용|결말)\s*(?:요약|정리|해석|설명|리뷰)|(?:영화|드라마)\s*(?:리뷰|요약|해설|해석|줄거리)|명장면\s*모음|결말\s*포함|recap|shorts\b|쇼츠|숏폼|숏츠|예고|티저|trailer|teaser|하이라이트|highlight|비하인드|메이킹|튜토리얼|제작\s*(?:방법|과정|강의)|단편|short\s*film/i;
const types=['드라마','영화','애니메이션'];
export function candidateSafe(c,now=Date.now()){const checked=Date.parse(c.checkedAt),published=Date.parse(c.publishedAt);return c.verifiedPublic===true&&c.nonOriginal!==true&&c.aiEvidence!==false&&!c.adultLabel&&!adult.test(c.title||'')&&!unwanted.test([c.title,c.formatTags].join(' '))&&c.typeHint!=='trailer'&&/^[A-Za-z0-9_-]{11}$/.test(c.videoId||'')&&/^UC[A-Za-z0-9_-]{22}$/.test(c.channelId||'')&&!!c.creator?.trim()&&!!c.title?.trim()&&Number.isFinite(checked)&&checked<=now+60000&&now-checked<=24*3600000&&Number.isFinite(published)&&published<=now+60000&&seconds(c.duration)>=300}
export function candidateType(c){return types.includes(c.autoKind)?c.autoKind:/애니메이션|animation/i.test(c.title)?'애니메이션':/영화|film|movie/i.test(c.title)?'영화':/드라마|사극|drama/i.test(c.title)?'드라마':''}
function genre(title,type){return /사극|역사/.test(title)?'사극':/로맨스|멜로/.test(title)?'로맨스':/판타지/.test(title)?'판타지':/스릴러|추리/.test(title)?'스릴러':/코미디|개그/.test(title)?'코미디':type==='애니메이션'?'애니메이션':'기타'}
export function quickReviewPlan(catalog,groups,settings={},now=Date.now()){
 const next=structuredClone(catalog),clean=cleanCuration(settings),excluded=new Set(clean.excluded),held=new Set(clean.held||[]),used=new Set(next.flatMap(originalIds)),published=[];
 for(const g of groups){
  const rows=g.items||[],first=rows[0];if(!first||rows.length>40||rows.some(c=>!candidateSafe(c,now)||used.has(c.videoId)||excluded.has(c.videoId)||held.has(c.videoId)||c.channelId!==first.channelId||c.creator!==first.creator))throw Error('재생 검증 실패, 중복, 보류 또는 제외 후보입니다. 재수집하거나 상세 검토하세요.');
  if(rows.length===1&&(first.typeHint==='compilation'||compilationIdentity(first.title))){const matches=matchingCompilationWorks(next,first);if(matches.length>1||!matches.length&&next.some(w=>sameCreator(w,{creator:first.creator,sourceChannelId:first.channelId})&&workSeriesKeys(w).has(compilationIdentity(first.title)?.key)))throw Error('기존 작품 가능성이 있습니다. 영상 관리에서 직접 연결하세요.');if(matches.length===1){const proposed=addCompilation(next,matches[0].id,first,{manual:true});next.splice(0,next.length,...proposed);used.add(first.videoId);published.push({id:matches[0].id,title:matches[0].title,count:1});continue;}}
  if(rows.length===1&&compilationIdentity(first.title)&&!compilationRange(first.title))throw Error('통합본의 기존 작품과 범위를 직접 확인하세요.');
  const target=g.workId?next.find(w=>w.id===g.workId):null;
  if(g.workId&&(!target||target.hidden||target.finalEpisode!==undefined||!sameCreator(target,{creator:first.creator,sourceChannelId:first.channelId})||target.status!=='연재 중'||!batchEligible(g,target.episodes.length+1)||!rows.every(c=>workSeriesKeys(target).has(sourceEpisode(c.title)?.key))))throw Error('기존 작품과 연속 회차가 일치하지 않습니다.');
  const series=!target&&batchEligible(g,1)&&rows.every(c=>c.typeHint!=='compilation'&&sourceEpisode(c.title)?.key===sourceEpisode(first.title)?.key);
  const feature=!target&&!series&&rows.length===1&&!sourceEpisode(first.title)&&['popular','series-compilation'].includes(first.discoveryKind)&&seconds(first.duration)>=600;
  const type=target?.type||candidateType(first)||(series?'드라마':'');
  if(!target&&(!type||(!series&&!feature)))throw Error('작품 유형 또는 연속 회차를 확인해야 합니다.');
  const title=String((feature&&compilationRange(first.title)?.title)||g.title||first.title).trim();if(!target&&(!title||title.length>200||next.some(w=>sameCreator(w,{creator:first.creator,sourceChannelId:first.channelId})&&(workSeriesKeys(w).has(comparisonTitle(title))||comparisonTitle(w.tracking?.matchTitle||w.title)===comparisonTitle(title)))))throw Error('같은 작품이 이미 있거나 작품명이 올바르지 않습니다.');
  const work=target||{id:'yt-'+first.videoId.toLowerCase().replace(/_/g,'-'),title,...metadataFields(first),creator:first.creator,genre:genre(title,type),type,status:series?'연재 중':'완결',language:'한국어',description:'제작자가 공개한 AI 영상입니다. 자세한 작품 정보는 원본 영상에서 확인할 수 있습니다.',addedAt:new Date(now).toISOString().slice(0,10),tracking:{enabled:series,autoPublish:series,matchTitle:series?title:''},episodes:[]};
  if(!target&&next.some(w=>w.id===work.id))throw Error('작품 ID 중복');
  for(const c of rows){work.episodes.push(...candidateEpisodes(c,work.episodes.length+1));used.add(c.videoId)}
  if(!target)next.push(work);published.push({id:work.id,title:work.title,count:rows.length});
 }
 return {items:next,published};
}
export function currentReviewGroups(items,settings={}){return groupCandidates(items,settings)}
