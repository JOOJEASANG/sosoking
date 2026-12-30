import {WAITING_STATES,noticeThreads,ownerReplies,replyDue,unread,watched} from './flix-creator-replies-core.mjs';
const API='https://www.googleapis.com/youtube/v3/',HOUR=3600000,DAY=24*HOUR;
// These concern one channel. Anything else (quota, key, outage) stops the round and is tried again later.
const channelOnly=new Set(['commentsDisabled','channelNotFound','videoNotFound','forbidden']);
async function read(fetcher,name,params){
 const items=[];
 for(let page=0,token='';page<10;page++){
  const url=new URL(API+name);url.search=new URLSearchParams({...params,...token?{pageToken:token}:{}}).toString();
  const response=await fetcher(url,{signal:AbortSignal.timeout(15000)}),data=await response.json().catch(()=>({}));
  if(!response.ok){const reason=String(data.error?.errors?.[0]?.reason||response.status).slice(0,60);throw Object.assign(Error('YouTube '+reason),{channelOnly:channelOnly.has(reason)})}
  items.push(...data.items||[]);token=data.nextPageToken||'';if(!token)break;
 }
 return items;
}
/** One request usually covers every video of the channel; more only for further pages or a notice with more replies than it carries. */
export async function findReplies(channelId,{key,fetcher=fetch}){
 const threads=noticeThreads(await read(fetcher,'commentThreads',{part:'snippet,replies',allThreadsRelatedToChannelId:channelId,searchTerms:'소소킹',maxResults:'100',textFormat:'plainText',key}),channelId),replies=[];
 for(const t of threads){
  let comments=t.replies?.comments||[];
  if((t.snippet.totalReplyCount||0)>comments.length)comments=await read(fetcher,'comments',{part:'snippet',parentId:t.id,maxResults:'100',textFormat:'plainText',key});
  replies.push(...ownerReplies(t,comments,channelId));
 }
 return {notice:threads.length>0,replies:replies.sort((a,b)=>a.at-b.at)};
}
/**
 * Looks for answers from creators who got the notice. Consent is never recorded here: the operator reads and decides.
 * flixCreatorReplies/{channel} holds where the answer is, never its words; flixCreatorReplies/status when and what was checked.
 */
export async function checkCreatorReplies(db,{key,timestamp,now=Date.now(),fetcher=fetch}={}){
 if(!key)return null;
 const statusRef=db.doc('flixCreatorReplies/status'),status=(await statusRef.get()).data()||{};
 if(now-(status.checkedAt?.toMillis?.()||0)<55*60000)return null;
 const [records,saved]=await Promise.all([db.collection('flixCreatorOutreach').where('state','in',WAITING_STATES).get(),db.collection('flixCreatorReplies').get()]);
 const waiting=new Map(records.docs.map(d=>[d.id,d.data()]).filter(([id,r])=>watched(id,r))),prior=new Map(saved.docs.filter(d=>d.id!=='status').map(d=>[d.id,d.data()]));
 const keep=list=>new Set((list||[]).filter(id=>waiting.has(id))),missing=keep(status.missing),failed=keep(status.failed);
 const checked=Object.fromEntries(Object.entries(status.checked||{}).filter(([id])=>waiting.has(id)));
 const due=[...waiting].filter(([id,r])=>replyDue(r,checked[id],now)).sort((a,b)=>(checked[a[0]]||0)-(checked[b[0]]||0)).slice(0,100);
 let found=0,stopped='';
 const one=async([id,record])=>{
  const ref=db.doc('flixCreatorReplies/'+id),old=prior.get(id);let result;
  try{result=await findReplies(id,{key,fetcher})}
  catch(e){if(!e.channelOnly){stopped||=String(e.message||'unknown').slice(0,100);return}failed.add(id);missing.delete(id);checked[id]=now;return}
  failed.delete(id);checked[id]=now;
  // YouTube may need a while to list a new comment, so a missing notice is reported only after a day.
  if(!result.notice&&now-(record.sentAt?.toMillis?.()||now)>DAY)missing.add(id);else missing.delete(id);
  const fresh=result.replies.filter(r=>unread(record,r.at)),last=fresh.at(-1);
  if(last){
   const data={ids:fresh.slice(-3).map(r=>r.id),videoId:last.videoId,at:last.at,seenAt:now};
   if(old?.ids?.at(-1)!==last.id){found++;await ref.set({...data,updatedAt:timestamp()})}
   else if(now-(old.seenAt||0)>7*DAY)await ref.set({...data,updatedAt:old.updatedAt});
  }else if(old&&(result.notice||now-(old.seenAt||0)>30*DAY))await ref.delete();
 };
 for(let i=0;i<due.length&&!stopped;i+=5)await Promise.all(due.slice(i,i+5).map(one));
 for(const id of prior.keys())if(!waiting.has(id))await db.doc('flixCreatorReplies/'+id).delete();
 await statusRef.set({checkedAt:timestamp(),checked,missing:[...missing],failed:[...failed]});
 return {waiting:waiting.size,checked:due.length,found,missing:missing.size,failed:failed.size,stopped};
}
