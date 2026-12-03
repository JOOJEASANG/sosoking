import {verifyReply} from './flix-comment-evidence.mjs';
export async function checkCommentEvidence(db,key,{now=Date.now(),fetcher=fetch}={}){
 if(!key)return;
 const pending=await db.collection('flixCommentEvidence').where('nextCheck','<=',now).orderBy('nextCheck').limit(10).get();
 async function api(resource,params){
  const url=new URL('https://www.googleapis.com/youtube/v3/'+resource);
  for(const [k,v] of Object.entries({...params,key}))url.searchParams.set(k,v);
  const r=await fetcher(url,{signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('YouTube API '+r.status);return r.json();
 }
 for(const doc of pending.docs){
  const d=doc.data();if(d.state!=='pending')continue;
  let evidence=null,error='';
  try{
   const [v,p]=await Promise.all([api('videos',{part:'snippet',id:d.videoId}),api('comments',{part:'snippet',id:d.commentId,textFormat:'plainText'})]);
   const replies=[];let token;
   for(let page=0;page<5;page++){
    const r=await api('comments',{part:'snippet',parentId:d.commentId,maxResults:'100',textFormat:'plainText',...(token?{pageToken:token}:{})});
    replies.push(...(r.items||[]));token=r.nextPageToken;if(!token)break;
   }
   if(token)error='답글이 많아 관리자 확인 필요';else evidence=verifyReply(d,v.items?.[0],p.items?.[0],replies);
  }catch(e){error='유튜브 댓글 확인 실패';}
  await db.runTransaction(async tx=>{
   const fresh=await tx.get(doc.ref);if(!fresh.exists||fresh.data().state!=='pending'||fresh.data().nextCheck!==d.nextCheck)return;
   if(evidence)tx.update(doc.ref,{state:'agreed',evidence,verifiedAt:new Date(now),nextCheck:null,lastError:''});
   else tx.update(doc.ref,{nextCheck:now+6*60*60*1000,lastError:error||'일치하는 동의 답글 대기'});
  });
 }
}
