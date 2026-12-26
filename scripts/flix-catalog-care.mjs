import {sourceEpisode,seriesKey,workSeriesKeys,sameCreator,originalIds} from '../public/flix/curation-core.js';
import {isFullEpisode} from './flix-discovery-policy.mjs';
import {durationSeconds,validateCatalog} from './flix-catalog-validation.mjs';
const H=3600000;
const finalPattern=/(?:[\[(]\s*(?:완결|최종화|최종회|마지막\s*회)\s*[\])]|(?:^|\s)(?:완결|최종화|최종회|마지막\s*회)\s*$)/i;
export function explicitlyFinal(title){return finalPattern.test(String(title||'').trim())}
export function careEligible(w){return !w.hidden&&w.finalEpisode===undefined&&w.automationLocked!==true&&w.type!=='영화'&&w.episodes.length>0&&new Set(w.episodes.map(e=>e.videoId)).size===w.episodes.length&&!w.episodes.some(e=>e.start>0||e.end)}
export function careSignature(items){return items.filter(careEligible).map(w=>[w.id,w.status,w.tracking,w.seriesAliases||[],w.seriesPlaylist||'',w.episodes.map(e=>e.videoId)])}
export function careSchedule(items,records,now=Date.now(),limit=30,force=false){
 return items.filter(careEligible).map(w=>({w,last:records[w.id]?.at||0,interval:w.status==='연재 중'?6*H:24*H})).filter(x=>force||now-x.last>=x.interval).sort((a,b)=>Number(now-b.last>=24*H)-Number(now-a.last>=24*H)||Number(b.w.status==='연재 중')-Number(a.w.status==='연재 중')||a.last-b.last||a.w.id.localeCompare(b.w.id)).slice(0,limit).map(x=>x.w);
}
export const careIdentity=sourceEpisode;
export function inspectSeed(w,metadata){
 if(!careEligible(w))return {reason:'not-eligible'};
 const seed=metadata.get(w.episodes[0].videoId);
 if(!seed)return {reason:'first-video-unavailable'};if(seed.nonOriginal===true||seed.aiEvidence===false)return {reason:'content-review'};
 const id=careIdentity(seed.title);
 if(!id&&w.status==='완결'&&!/(?:\bEP(?:ISODE)?\.?\s*\d|\d+\s*화|\bS\d+E\d+)/i.test(seed.title))return {reason:'standalone'};
 if(!id||id.title.length>200||id.number!==1||!seed.channelId||w.sourceChannelId&&w.sourceChannelId!==seed.channelId||(!w.sourceChannelId&&seed.creator!==w.creator)||!isFullEpisode(seed))return {reason:'seed-not-unambiguous'};
 if(w.status==='완결'&&[w.title,...w.episodes.map(e=>metadata.get(e.videoId)?.title)].some(explicitlyFinal))return {reason:'explicit-finale'};
 const keys=new Set([id.key,...(w.seriesAliases||[]).map(seriesKey)]);const existing=new Map();let last=0;
 for(const e of w.episodes){const c=metadata.get(e.videoId),x=careIdentity(c?.title);if(!c||c.nonOriginal===true||!isFullEpisode(c)||c.channelId!==seed.channelId||!keys.has(x?.key)||x.number<=last)return {reason:'registered-series-mismatch'};last=x.number;existing.set(x.number,e)}
 return {seed,id,existing,keys};
}
export function carePlan(items,id,metadata,found,{excluded=[],truncated=false,requireAdminReview=false}={}){
 validateCatalog(items);const w=items.find(x=>x.id===id);if(!w)return {items,added:0,review:[],reason:'not-eligible'};
 const info=inspectSeed(w,metadata);if(info.reason)return {items,added:0,review:[],reason:info.reason};
 const {seed,existing,keys}=info,used=new Set([...items.flatMap(originalIds),...excluded]),groups=new Map(),rejections={};const reject=k=>{rejections[k]=(rejections[k]||0)+1};
 for(const c of found){const x=careIdentity(c.title);if(!x||x.number<2||x.number>999||!keys.has(x.key)||c.channelId!==seed.channelId )continue;if(used.has(c.videoId)||existing.has(x.number)){reject('already-or-excluded');continue}if(c.verifiedPublic!==true||c.nonOriginal===true||!isFullEpisode(c)||c.typeHint!=='review'||!c.publishedAt||c.koreanEvidence===false){reject('format-or-language');continue}if(c.aiEvidence===false&&seed.aiEvidence!==true){reject('ai-evidence');continue}const rivals=items.filter(other=>other.id!==id&&sameCreator(other,{creator:w.creator,sourceChannelId:seed.channelId})&&workSeriesKeys(other).has(x.key));if(rivals.length){reject('duplicate-work');continue;}const g=groups.get(x.number)||new Map();g.set(c.videoId,{...c,episodeHint:x.number,workId:id,seriesMatchTitle:info.id.title});groups.set(x.number,g)}
 const review=[...groups.values()].flatMap(g=>[...g.values()]);
 if(truncated)return {items,added:0,review,rejections,reason:'search-limit'};
 const combined=new Map(existing),accepted=[];
 const max=Math.max(...existing.keys(),...groups.keys());
 for(let n=1;n<=max;n++){if(combined.has(n))continue;const group=groups.get(n);if(group?.size!==1)break;const c=[...group.values()][0];combined.set(n,{number:n,title:c.title,videoId:c.videoId,start:0,duration:durationSeconds(c.duration),publishedAt:c.publishedAt.slice(0,10)});accepted.push(c)}
 const ordered=[...combined].sort((a,b)=>a[0]-b[0]),contiguous=ordered.every(([n],i)=>n===i+1);
 if(!contiguous)return {items,added:0,review,rejections,reason:'gap-or-ambiguous'};
 if(!accepted.length)return {items,added:0,review,rejections,reason:review.length?'gap-or-ambiguous':rejections['format-or-language']||rejections['ai-evidence']||rejections['duplicate-work']?'candidate-rejected':'no-new-episode'};
 // Explicit review-only mode remains review-only, even if a new episode exists.
 if(requireAdminReview&&!(w.adminReviewed===true&&w.tracking?.enabled===true&&w.tracking.autoPublish===true)||w.tracking?.enabled&&w.tracking.autoPublish===false)return {items,added:0,review,rejections,reason:'review-only'};
 const remaining=review.filter(c=>!accepted.some(x=>x.videoId===c.videoId));
 const last=ordered.at(-1)[1],lastTitle=accepted.find(c=>c.videoId===last.videoId)?.title||metadata.get(last.videoId)?.title;
 const status=explicitlyFinal(lastTitle)?'완결':'연재 중';
 const next={...w,status,tracking:{enabled:status==='연재 중',autoPublish:status==='연재 중',matchTitle:info.id.title.slice(0,200)},episodes:ordered.map(([n,e])=>({...e,number:n}))};
 const proposed=validateCatalog(items.map(x=>x.id===id?next:x));
 if(new TextEncoder().encode(JSON.stringify(proposed)).length>600000)return {items,added:0,review,rejections,reason:'catalog-capacity'};
 return {items:proposed,added:accepted.length,rejections,reopened:w.status==='완결'&&status==='연재 중',review:remaining,reason:remaining.length?'gap-or-ambiguous':'ok'};
}
const permanent=new Set(['영상 없음','비공개 영상']);
export const vanished=reason=>permanent.has(reason);
const gone=row=>row?.available===false&&permanent.has(row.reason);
// Hiding many works at once points to a faulty lookup, not to creators removing videos.
const hideLimit=items=>Math.max(5,Math.floor(items.filter(w=>!w.hidden).length/5));
/** Hide works whose every episode is deleted or private in two checks at least five hours apart. */
export function hideUnavailable(items,health,previous,now=Date.now()){
 const current=new Map(health.map(x=>[x.videoId,x])),old=new Map(previous.map(x=>[x.videoId,x])),hidden=[];
 const next=items.map(w=>{if(w.hidden)return w;const ids=[...new Set(w.episodes.map(e=>e.videoId))];if(!ids.length||!ids.every(id=>{const a=current.get(id),b=old.get(id);return gone(a)&&gone(b)&&Number.isFinite(Date.parse(b.checkedAt))&&now-Date.parse(b.checkedAt)>=5*H}))return w;hidden.push(w.id);return {...w,hidden:true}});
 return hidden.length>hideLimit(items)?{items,hidden:[],skipped:hidden.length}:{items:next,hidden};
}
// Works hidden above are remembered in the private report, so nothing else is ever reopened.
// The key covers the originals: an edited episode list is the administrator's to publish.
const heldKey=w=>[w.sourceChannelId||'',...w.episodes.map(e=>e.videoId)].join(' ');
export function unavailableHeld(items,held){return items.filter(w=>w.hidden===true&&Object.hasOwn(held||{},w.id)&&held[w.id]?.key===heldKey(w))}
export function keepUnavailableHeld(items,held,hidden=[],now=Date.now()){
 return Object.fromEntries([...unavailableHeld(items,held).map(w=>[w.id,held[w.id]]),...items.filter(w=>w.hidden===true&&hidden.includes(w.id)).map(w=>[w.id,{at:now,key:heldKey(w)}])]);
}
/** Reopen an automatically hidden work once an original plays again and nobody has objected meanwhile. */
export function restoreAvailable(items,health,held,{blocked=[],reports=[]}={}){
 const rows=new Map(health.map(x=>[x.videoId,x])),stop=new Set(blocked),restored=[],waiting=new Set(unavailableHeld(items,held).map(w=>w.id));
 const next=items.map(w=>{
  if(!waiting.has(w.id))return w;
  const list=[...new Set(w.episodes.map(e=>e.videoId))].map(id=>rows.get(id)),own=originalIds(w);
  if(!list.some(x=>x?.available===true)||!list.every(x=>x?.available===true||gone(x)))return w;
  if(own.some(id=>stop.has(id))||reports.some(r=>r.channelId?r.channelId===w.sourceChannelId:own.includes(r.videoId)))return w;
  restored.push(w.id);const {hidden,...rest}=w;return rest;
 });
 return {items:next,restored};
}

export function uploadCoverage(info,uploads){if(!uploads?.verified)return false;if(!uploads.truncated)return true;const numbers=[...info.existing.keys()];const last=info.existing.get(numbers.at(-1));return numbers.every((n,i)=>n===i+1)&&uploads.items.some(x=>x.videoId===last?.videoId);}
