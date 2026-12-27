import {publicVideoSignature,validYoutubeSnapshot,youtubeSnapshot,YOUTUBE_STATS_MAX_AGE,YOUTUBE_STATS_REFRESH,YOUTUBE_STATS_LIMIT} from '../public/flix/youtube-counts.js';
import {lookupLinks} from './flix-link-lookup.mjs';
import {episodeLabel,numberFromTitles} from '../public/flix/curation-core.js';

export const ADMIN_COOLDOWN=10*60000, FALLBACK_DELAY=15*60000, RETRY_DELAY=60*60000;
export const BATCH_SIZE=50;

// Keep counts and missing rows at the level of unique public originals, including compilations.
export function countCoverage(works,raw,now=Date.now()){
 const labels=new Map();
 for(const w of works){
  if(w.hidden)continue;
  const title=w.displayTitle||w.title;
  for(const [i,e] of numberFromTitles(w).episodes.entries()){
   const name=title+' · '+episodeLabel({...e,number:e.number||i+1})+'화';
   if(!labels.has(e.videoId))labels.set(e.videoId,name);
  }
  for(const c of w.compilations||[]){
   if(!c.hidden&&!labels.has(c.videoId))labels.set(c.videoId,title+' · 몰아보기');
  }
 }
 let data=raw;
 if(typeof data==='string'){
  try{data=data.length<=180000?JSON.parse(data):null}catch{data=null}
 }
 // Still show the last collection time after the 24-hour display limit.
 const saved=Number.isSafeInteger(data?.at)&&data.at>0&&data.at<=now?validYoutubeSnapshot(data,data.at):null;
 const at=saved?.at||0,expired=!!at&&now-at>=YOUTUBE_STATS_MAX_AGE;
 const rows=new Map((expired?[]:saved?.rows||[]).map(([id,views,likes])=>[id,{views,likes}]));
 const missing=[],partial=[];
 for(const [id,name] of labels){
  const row=rows.get(id);
  if(!row)missing.push({id,name});
  else if(row.views===null||row.likes===null)partial.push({id,name,field:row.likes===null?'좋아요':'조회수'});
 }
 return {at,expired,total:labels.size,missing,partial,covered:labels.size-missing.length,
  due:at?at+YOUTUBE_STATS_REFRESH:0,requests:Math.ceil(labels.size/BATCH_SIZE)};
}

export function canCatchUp(coverage,now){
 return coverage.total>0&&coverage.total<=YOUTUBE_STATS_LIMIT&&(!coverage.at||now>=coverage.due+FALLBACK_DELAY);
}

export async function collectCounts(works,key,{active=()=>true,progress=()=>{},fetcher=fetch,now=Date.now}={}){
 const ids=JSON.parse(publicVideoSignature(works)),metadata=new Map();
 if(!ids.length||ids.length>YOUTUBE_STATS_LIMIT)throw Error('공개 원본 수를 확인해 주세요.');
 if(!key)throw Error('브라우저용 YouTube API 설정을 확인해 주세요.');
 const at=now();
 for(let offset=0;offset<ids.length;offset+=BATCH_SIZE){
  if(!active())throw Error('관리자 세션이 변경되었습니다.');
  const batch=ids.slice(offset,offset+BATCH_SIZE);
  const result=await lookupLinks(batch.join(' '),{key,allowExternal:true,fetcher});
  for(const row of result.items)metadata.set(row.videoId,row);
  progress(offset+batch.length,ids.length);
 }
 const counts=youtubeSnapshot(works,metadata,at);
 if(!counts.rows.length)throw Error('수집된 통계가 없어 이전 값을 유지합니다.');
 return counts;
}
