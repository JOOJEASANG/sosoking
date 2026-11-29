import {sourceEpisode} from '../public/flix/curation-core.js';
import {isFullEpisode} from './flix-discovery-policy.mjs';
import {durationSeconds,validateCatalog} from './flix-catalog-validation.mjs';
const H=3600000;
const finalPattern=/(?:[\[(]\s*(?:완결|최종화|최종회|마지막\s*회)\s*[\])]|(?:^|\s)(?:완결|최종화|최종회|마지막\s*회)\s*$)/i;
export function explicitlyFinal(title){return finalPattern.test(String(title||'').trim())}
export function careEligible(w){return !w.hidden&&w.automationLocked!==true&&w.type!=='영화'&&w.episodes.length>0&&new Set(w.episodes.map(e=>e.videoId)).size===w.episodes.length&&!w.episodes.some(e=>e.start>0||e.end)}
export function careSignature(items){return items.filter(careEligible).map(w=>[w.id,w.status,w.tracking,w.episodes.map(e=>e.videoId)])}
export function careSchedule(items,records,now=Date.now(),limit=7,force=false){
 return items.filter(careEligible).map(w=>({w,last:records[w.id]?.at||0,interval:w.status==='연재 중'&&w.tracking?.enabled?6*H:24*H})).filter(x=>force||now-x.last>=x.interval).sort((a,b)=>a.last-b.last||a.w.episodes.length-b.w.episodes.length||a.w.id.localeCompare(b.w.id)).slice(0,limit).map(x=>x.w);
}
export function careIdentity(title){
 const t=String(title||'').normalize('NFKC').trim();
 if(/몰아보기|통합본|모아보기|전편|전\s*회차|예고|쇼츠|shorts|trailer|teaser|recap|하이라이트|메이킹|비하인드/i.test(t))return null;
 const clean=t.replace(finalPattern,'').trim();
 // The original grouping is safest; an explicit separator after the episode number may introduce a subtitle.
 const m=clean.match(/^(.*?)\s*(?:\bEP(?:ISODE)?\.?\s*(\d{1,3})|(?:제\s*)?(\d{1,3})\s*화)(?=\s*[:|·–—-]\s*|\s*$)(?:\s*[:|·–—-]\s*.*)?$/i);
 if(m&&m[1].trim()&&!/\bS\d{1,2}\s*$/i.test(m[1])&&[...clean.matchAll(/(?:\bEP(?:ISODE)?\.?\s*\d{1,3}|\d{1,3}\s*화(?![가-힣\d]))/gi)].length===1){
  const common=m[1].replace(/[\s|:·._-]+$/g,'').trim(),key=common.toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
  if((key.length>=3||/^[가-힣]{2}$/.test(key))&&!/^(?:ai드라마|ai영화|ai애니메이션|드라마|영화|애니메이션|시즌\d+)$/i.test(key))return {number:Number(m[2]||m[3]),key,title:common};
 }
 const id=sourceEpisode(clean);return id&&(id.key.length>=3||/^[가-힣]{2}$/.test(id.key))&&!/^(?:ai드라마|ai영화|ai애니메이션|드라마|영화|애니메이션|시즌\d+)$/i.test(id.key)?id:null;
}
export function inspectSeed(w,metadata){
 if(!careEligible(w))return {reason:'not-eligible'};
 const seed=metadata.get(w.episodes[0].videoId);
 if(!seed)return {reason:'first-video-unavailable'};
 const id=careIdentity(seed.title);
 if(!id&&w.status==='완결'&&!/(?:\bEP(?:ISODE)?\.?\s*\d|\d+\s*화|\bS\d+E\d+)/i.test(seed.title))return {reason:'standalone'};
 if(!id||id.title.length>200||id.number!==1||!seed.channelId||seed.creator!==w.creator||!isFullEpisode(seed))return {reason:'seed-not-unambiguous'};
 if(w.status==='완결'&&[w.title,...w.episodes.map(e=>metadata.get(e.videoId)?.title)].some(explicitlyFinal))return {reason:'explicit-finale'};
 const existing=new Map();let last=0;
 for(const e of w.episodes){const c=metadata.get(e.videoId),x=careIdentity(c?.title);if(!c||!isFullEpisode(c)||c.channelId!==seed.channelId||c.creator!==seed.creator||x?.key!==id.key||x.number<=last)return {reason:'registered-series-mismatch'};last=x.number;existing.set(x.number,e)}
 return {seed,id,existing};
}
export function carePlan(items,id,metadata,found,{excluded=[],truncated=false}={}){
 validateCatalog(items);const w=items.find(x=>x.id===id);if(!w)return {items,added:0,review:[],reason:'not-eligible'};
 const info=inspectSeed(w,metadata);if(info.reason)return {items,added:0,review:[],reason:info.reason};
 const {seed,existing}=info,used=new Set([...items.flatMap(x=>x.episodes.map(e=>e.videoId)),...excluded]),groups=new Map();
 for(const c of found){const x=careIdentity(c.title);if(!x||x.number<2||x.number>999||x.key!==info.id.key||c.channelId!==seed.channelId||c.creator!==seed.creator||c.verifiedPublic!==true||!isFullEpisode(c)||c.typeHint!=='review'||!c.publishedAt||used.has(c.videoId)||existing.has(x.number))continue;const g=groups.get(x.number)||new Map();g.set(c.videoId,{...c,episodeHint:x.number,workId:id});groups.set(x.number,g)}
 const review=[...groups.values()].flatMap(g=>[...g.values()]);
 if(truncated)return {items,added:0,review,reason:'search-limit'};
 const combined=new Map(existing),accepted=[];
 const max=Math.max(...existing.keys(),...groups.keys());
 for(let n=1;n<=max;n++){if(combined.has(n))continue;const group=groups.get(n);if(group?.size!==1)break;const c=[...group.values()][0];combined.set(n,{number:n,title:c.title,videoId:c.videoId,start:0,duration:durationSeconds(c.duration),publishedAt:c.publishedAt.slice(0,10)});accepted.push(c)}
 const ordered=[...combined].sort((a,b)=>a[0]-b[0]),contiguous=ordered.every(([n],i)=>n===i+1);
 if(!contiguous)return {items,added:0,review,reason:'gap-or-ambiguous'};
 if(!accepted.length)return {items,added:0,review,reason:review.length?'gap-or-ambiguous':'ok'};
 // Explicit review-only mode remains review-only, even if a new episode exists.
 if(w.tracking?.enabled&&w.tracking.autoPublish===false)return {items,added:0,review,reason:'review-only'};
 const remaining=review.filter(c=>!accepted.some(x=>x.videoId===c.videoId));
 const last=ordered.at(-1)[1],lastTitle=accepted.find(c=>c.videoId===last.videoId)?.title||metadata.get(last.videoId)?.title;
 const status=explicitlyFinal(lastTitle)?'완결':'연재 중';
 const next={...w,status,tracking:{enabled:status==='연재 중',autoPublish:status==='연재 중',matchTitle:info.id.title.slice(0,200)},episodes:ordered.map(([n,e])=>({...e,number:n}))};
 return {items:validateCatalog(items.map(x=>x.id===id?next:x)),added:accepted.length,reopened:w.status==='완결'&&status==='연재 중',review:remaining,reason:remaining.length?'gap-or-ambiguous':'ok'};
}
const permanent=new Set(['영상 없음','비공개 영상']);
export function hideUnavailable(items,health,previous,now=Date.now()){
 const current=new Map(health.map(x=>[x.videoId,x])),old=new Map(previous.map(x=>[x.videoId,x])),hidden=[];
 const next=items.map(w=>{if(w.hidden||w.automationLocked===true)return w;const ids=[...new Set(w.episodes.map(e=>e.videoId))];if(!ids.length||!ids.every(id=>{const a=current.get(id),b=old.get(id);return a?.available===false&&b?.available===false&&permanent.has(a.reason)&&permanent.has(b.reason)&&Number.isFinite(Date.parse(b.checkedAt))&&now-Date.parse(b.checkedAt)>=5*H}))return w;hidden.push(w.id);return {...w,hidden:true}});
 return {items:next,hidden};
}
