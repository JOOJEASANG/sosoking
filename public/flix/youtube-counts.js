// Raw, per-original YouTube values only. A compilation is never counted multiple times.
export const YOUTUBE_STATS_MAX_AGE=24*3600000, YOUTUBE_STATS_REFRESH=6*3600000, YOUTUBE_STATS_LIMIT=3000;
const videoId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{11}$/.test(s);
const count=n=>Number.isSafeInteger(n)&&n>=0?n:null;
export function publicVideoSignature(items){return JSON.stringify([...new Set(items.filter(w=>!w.hidden).flatMap(w=>[...w.episodes,...(w.compilations||[]).filter(c=>!c.hidden)].map(e=>e.videoId)))].sort())}
export function youtubeSnapshot(items,metadata,at=Date.now()){
 const ids=new Set(items.filter(w=>!w.hidden).flatMap(w=>[...w.episodes,...(w.compilations||[]).filter(c=>!c.hidden)].map(e=>e.videoId))),rows=[];
 for(const id of ids){if(rows.length>=YOUTUBE_STATS_LIMIT)break;const c=metadata.get(id);if(!videoId(id)||!c||c.verifiedPublic!==true)continue;const views=count(c.viewCount),likes=count(c.likeCount);if(views!==null||likes!==null)rows.push([id,views,likes])}
 return {at,rows};
}
export function validYoutubeSnapshot(value,now=Date.now()){
 try{if(typeof value==='string'){if(value.length>180000)return null;value=JSON.parse(value)}if(!value||!Number.isFinite(value.at)||value.at>now||now-value.at>=YOUTUBE_STATS_MAX_AGE||!Array.isArray(value.rows)||value.rows.length>YOUTUBE_STATS_LIMIT)return null;const seen=new Set(),rows=[];for(const r of value.rows){if(!Array.isArray(r)||r.length!==3||!videoId(r[0])||seen.has(r[0]))continue;const v=count(r[1]),l=count(r[2]);if(v===null&&l===null)continue;seen.add(r[0]);rows.push([r[0],v,l])}return {at:value.at,rows}}catch{return null}
}
export function youtubeStatsIndex(snapshot,now=Date.now()){const x=validYoutubeSnapshot(snapshot,now);return {at:x?.at||0,byId:new Map((x?.rows||[]).map(([id,views,likes])=>[id,{views,likes}]))}}
export function youtubeValue(index,id,now=Date.now()){if(!index?.at||index.at>now||now-index.at>=YOUTUBE_STATS_MAX_AGE)return null;return index.byId.get(id)||null}
export function youtubeCountLabel(index,id,now=Date.now()){const s=youtubeValue(index,id,now);if(!s)return '';return 'YouTube '+[s.views===null?'':'조회 '+s.views.toLocaleString('ko-KR')+'회',s.likes===null?'':'좋아요 '+s.likes.toLocaleString('ko-KR')].filter(Boolean).join(' · ')}
export function sortYoutubeWorks(works,field,index,now=Date.now()){
 if(!['views','likes'].includes(field))return works;
 return [...works].sort((a,b)=>{const x=youtubeValue(index,a.episodes[0]?.videoId,now)?.[field],y=youtubeValue(index,b.episodes[0]?.videoId,now)?.[field];return (y??-1)-(x??-1)});
}
// Reuse the recommendation write. Do not repeatedly write counts during forced scans.
export function chooseYoutubeSnapshot(previous,next,now=Date.now(),{videoChanged=false}={}){
 const old=validYoutubeSnapshot(previous,now),fresh=validYoutubeSnapshot(next,now);
 return fresh&&(!old||videoChanged&&fresh.at>=old.at||fresh.at>=old.at+YOUTUBE_STATS_REFRESH)?fresh:old;
}

 // Never fabricate zeroes or copy the counts from a different video ID.
export function youtubeCountDisplay(index,id,now=Date.now()){
 const s=youtubeValue(index,id,now);
 if(!s)return 'YouTube 조회수·좋아요 확인 중';
 const parts=[s.views===null?'조회수 정보 없음':'조회 '+s.views.toLocaleString('ko-KR')+'회',s.likes===null?'좋아요 정보 없음':'좋아요 '+s.likes.toLocaleString('ko-KR')];
 return 'YouTube '+parts.join(' · ');
}
// Cards show one short figure; the watch page keeps the full statistics.
export function youtubeCountCompact(index,id,{likes=false}={},now=Date.now()){
 const s=youtubeValue(index,id,now),n=likes?s?.likes:s?.views;
 return n===undefined||n===null?'':'YouTube '+(likes?'좋아요 ':'조회 ')+n.toLocaleString('ko-KR')+(likes?'':'회');
}
// Upright originals are stored apart from the counts, whose saved format is fixed by the database rules.
export function verticalVideoIds(value){return Array.isArray(value)?[...new Set(value.filter(videoId))].slice(0,YOUTUBE_STATS_LIMIT):[]}
export function verticalVideos(items,metadata,previous=[]){
 const known=new Set(verticalVideoIds(previous));
 return JSON.parse(publicVideoSignature(items)).filter(id=>{const c=metadata.get(id);return videoId(id)&&(c?.verifiedPublic===true?c.vertical===true:known.has(id))}).slice(0,YOUTUBE_STATS_LIMIT);
}
