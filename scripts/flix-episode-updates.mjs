import {episodeUpdateEligible as updateEligible,episodeScanCoverage,mergeEpisodeScan,sourceEpisode,followupMatch,originalIds} from '../public/flix/curation-core.js';
import {excludedFormat} from './flix-discovery-policy.mjs';
import {durationSeconds} from './flix-catalog-validation.mjs';
export const DAILY_CHANNEL_LIMIT=100;
export const CHANNEL_BATCH_LIMIT=50;
const H=3600000,video=/^[A-Za-z0-9_-]{11}$/;
export {updateEligible};
export function updatePlan(items,previous={},now=Date.now()){
 const day=new Date(now+9*H).toISOString().slice(0,10),groups=new Map();
 for(const w of items.filter(updateEligible)){const list=groups.get(w.sourceChannelId)||[];list.push(w);groups.set(w.sourceChannelId,list)}
 const audit=Object.fromEntries(Object.entries(previous.audit||{}).filter(([id,row])=>groups.has(id)&&Number.isFinite(row?.at)&&row.at<=now));
 // A page's video IDs only matter while a manually discovered candidate can still be valid.
 for(const [id,row] of Object.entries(audit)){
  if(row.inspected&&now-row.at>7*24*H){
   const {inspected,...summary}=row;
   audit[id]=summary;
  }
 }
 const used=previous.day===day&&Number.isSafeInteger(previous.used)?Math.max(0,Math.min(DAILY_CHANNEL_LIMIT,previous.used)):0;
 const due=[...groups.keys()].filter(id=>now-(audit[id]?.at||0)>=24*H).sort((a,b)=>(audit[a]?.at||0)-(audit[b]?.at||0)||a.localeCompare(b)).slice(0,Math.min(CHANNEL_BATCH_LIMIT,DAILY_CHANNEL_LIMIT-used));
 return {groups,due,state:{day,used,audit},eligible:[...groups.values()].reduce((n,x)=>n+x.length,0)};
}
export function channelCandidates(items,works,found,blocked=[],now=Date.now()){
 const used=new Set([...items.flatMap(originalIds),...blocked]),out=[];
 for(const w of works){for(const c of found){const x=sourceEpisode(c.title),match=followupMatch(w,x,items);if(!match||c.channelId!==w.sourceChannelId||!video.test(c.videoId)||used.has(c.videoId)||c.verifiedPublic!==true||excludedFormat(c)||c.typeHint!=='review'||!durationSeconds(c.duration)||!Number.isFinite(Date.parse(c.publishedAt)))continue;
 out.push({workId:w.id,videoId:c.videoId,channelId:c.channelId,title:String(c.title).slice(0,200),episode:x.number,duration:durationSeconds(c.duration),publishedAt:c.publishedAt.slice(0,10),externalOnly:c.externalOnly===true,match,checkedAt:now});
 }}
 return out;
}
export function retainUpdates(items,rows,blocked=[],now=Date.now()){const byId=new Map(items.filter(updateEligible).map(w=>[w.id,w])),used=new Set([...items.flatMap(originalIds),...blocked]),unique=new Map();for(const c of rows){const w=byId.get(c?.workId),x=sourceEpisode(c?.title);if(!w||!x||x.number!==c.episode||!followupMatch(w,x,items)||w.sourceChannelId!==c.channelId||!video.test(c.videoId)||used.has(c.videoId)||!Number.isFinite(c.checkedAt)||c.checkedAt>now||now-c.checkedAt>7*24*H)continue;unique.set(w.id+':'+c.videoId,{...c,match:followupMatch(w,x,items)})}return [...unique.values()].sort((a,b)=>a.workId.localeCompare(b.workId)||a.episode-b.episode||a.videoId.localeCompare(b.videoId)).slice(0,100)}
export async function scanEpisodeUpdates(items,previous,rows,{now=Date.now(),blocked=[],reserve,lookup}){
 const plan=updatePlan(items,previous,now),state=plan.state;
 let candidates=retainUpdates(items,rows,blocked,now),failed=0;
 if(plan.due.length){
  state.used+=plan.due.length;
  for(const id of plan.due)state.audit[id]={at:now,status:'pending'};
  await reserve(state);
 }
 for(const id of plan.due){
  try{
   const result=await lookup(id);
   if(!result?.verified||!result.channels?.includes(id))throw Error('채널 확인 실패');
   const fresh=channelCandidates(items,plan.groups.get(id),result.items||[],blocked,now);
   const previousRows=candidates.filter(c=>c.channelId===id),coverage=episodeScanCoverage(result);
   candidates=[...candidates.filter(c=>c.channelId!==id),...mergeEpisodeScan(previousRows,fresh,coverage)];
   state.audit[id]={at:now,status:'ok',truncated:!!result.truncated,...(coverage?{inspected:coverage}:{})};
  }catch{
   failed++;
   state.audit[id]={at:now,status:'error'};
  }
 }
 return {state,rows:retainUpdates(items,candidates,blocked,now),eligible:plan.eligible,channels:plan.groups.size,checked:plan.due.length,failed};
}
