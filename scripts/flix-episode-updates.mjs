import {sourceEpisode,workSeriesKeys,originalIds,displayedEpisodeNumber} from '../public/flix/curation-core.js';
import {excludedFormat} from './flix-discovery-policy.mjs';
import {durationSeconds} from './flix-catalog-validation.mjs';
export const DAILY_CHANNEL_LIMIT=10;
const H=3600000,channel=/^UC[A-Za-z0-9_-]{22}$/,video=/^[A-Za-z0-9_-]{11}$/;
export const updateEligible=w=>!w.hidden&&w.status==='연재 중'&&w.finalEpisode===undefined&&channel.test(w.sourceChannelId||'')&&w.episodes.length>0&&new Set(w.episodes.map(e=>e.videoId)).size===w.episodes.length&&!w.episodes.some(e=>e.start>0||e.end);
function identities(w){const keys=workSeriesKeys(w),rows=w.episodes.map(e=>sourceEpisode(e.title));return rows.every((x,i)=>x&&x.number===displayedEpisodeNumber(w.episodes[i])&&keys.has(x.key))?keys:null}
export function updatePlan(items,previous={},now=Date.now()){
 const day=new Date(now+9*H).toISOString().slice(0,10),groups=new Map();
 for(const w of items.filter(updateEligible)){const list=groups.get(w.sourceChannelId)||[];list.push(w);groups.set(w.sourceChannelId,list)}
 const audit=Object.fromEntries(Object.entries(previous.audit||{}).filter(([id,row])=>groups.has(id)&&Number.isFinite(row?.at)&&row.at<=now));
 const used=previous.day===day&&Number.isSafeInteger(previous.used)?Math.max(0,Math.min(DAILY_CHANNEL_LIMIT,previous.used)):0;
 const due=[...groups.keys()].filter(id=>now-(audit[id]?.at||0)>=24*H).sort((a,b)=>(audit[a]?.at||0)-(audit[b]?.at||0)||a.localeCompare(b)).slice(0,DAILY_CHANNEL_LIMIT-used);
 return {groups,due,state:{day,used,audit},eligible:[...groups.values()].reduce((n,x)=>n+x.length,0)};
}
export function channelCandidates(items,works,found,blocked=[],now=Date.now()){
 const used=new Set([...items.flatMap(originalIds),...blocked]),out=[];
 for(const w of works){const keys=identities(w);if(!keys)continue;for(const c of found){const x=sourceEpisode(c.title);if(!x||w.episodes.some(e=>displayedEpisodeNumber(e)===x.number)||!keys.has(x.key)||c.channelId!==w.sourceChannelId||!video.test(c.videoId)||used.has(c.videoId)||c.verifiedPublic!==true||excludedFormat(c)||c.typeHint!=='review'||!durationSeconds(c.duration)||!Number.isFinite(Date.parse(c.publishedAt)))continue;
 if(items.some(other=>other.id!==w.id&&other.sourceChannelId===w.sourceChannelId&&workSeriesKeys(other).has(x.key)))continue;
 out.push({workId:w.id,videoId:c.videoId,channelId:c.channelId,title:String(c.title).slice(0,200),episode:x.number,duration:durationSeconds(c.duration),publishedAt:c.publishedAt.slice(0,10),externalOnly:c.externalOnly===true,checkedAt:now});
 }}
 return out;
}
export function retainUpdates(items,rows,blocked=[],now=Date.now()){const byId=new Map(items.filter(updateEligible).map(w=>[w.id,w])),used=new Set([...items.flatMap(originalIds),...blocked]),unique=new Map();for(const c of rows){const w=byId.get(c?.workId),x=sourceEpisode(c?.title);if(!w||!x||x.number!==c.episode||w.episodes.some(e=>displayedEpisodeNumber(e)===x.number)||!identities(w)?.has(x.key)||w.sourceChannelId!==c.channelId||!video.test(c.videoId)||used.has(c.videoId)||!Number.isFinite(c.checkedAt)||c.checkedAt>now||now-c.checkedAt>7*24*H)continue;unique.set(w.id+':'+c.videoId,c)}return [...unique.values()].sort((a,b)=>a.workId.localeCompare(b.workId)||a.episode-b.episode||a.videoId.localeCompare(b.videoId)).slice(0,100)}
export async function scanEpisodeUpdates(items,previous,rows,{now=Date.now(),blocked=[],reserve,lookup}){
 const plan=updatePlan(items,previous,now),state=plan.state;let candidates=retainUpdates(items,rows,blocked,now);
 if(plan.due.length){state.used+=plan.due.length;for(const id of plan.due)state.audit[id]={at:now,status:'pending'};await reserve(state);
 for(const id of plan.due){try{const result=await lookup(id);if(!result?.verified||!result.channels?.includes(id))throw Error('채널 확인 실패');const ids=new Set(plan.groups.get(id).map(w=>w.id)),fresh=channelCandidates(items,plan.groups.get(id),result.items||[],blocked,now);candidates=retainUpdates(items,[...candidates.filter(c=>!ids.has(c.workId)),...fresh],blocked,now);state.audit[id]={at:now,status:'ok',truncated:!!result.truncated}}catch{state.audit[id]={at:now,status:'error'}}}}
 return {state,rows:candidates,eligible:plan.eligible,channels:plan.groups.size,checked:plan.due.length};
}
