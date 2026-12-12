import {doc,getDocFromServer,runTransaction,serverTimestamp} from 'firebase/firestore';
import {ADMIN_COOLDOWN,RETRY_DELAY,canCatchUp,countCoverage,collectCounts} from './flix-youtube-refresh.mjs';

// The browser uses its existing restricted public API key. The server key stays on the worker.
// Take a shared, time-limited reservation before any YouTube request. Never make HTTP calls
// inside a Firestore transaction, since the SDK may replay it.
export async function refreshCounts({db,uid,active,works,revision,automatic=false,config,progress,fetcher}){
 const stats=doc(db,'flixPublic','recommendations'),lock=doc(db,'flixAutomation','youtubeRefresh');
 const id=crypto.randomUUID();
 const check=()=>{if(!active())throw Error('로그인 또는 작품 목록이 변경되었습니다.')};
 const {publicApiKey}=await config();
 check();
 if(!publicApiKey)throw Error('브라우저용 YouTube API 키 설정을 확인해 주세요.');
 const reservation=await runTransaction(db,async tx=>{
  const [current,ticket]=await Promise.all([tx.get(stats),tx.get(lock)]);
  check();
  if(!current.exists())throw Error('첫 서버 수집이 완료된 뒤 이용해 주세요.');
  const before=current.data().youtubeStats,old=ticket.data(),now=Date.now();
  const info=countCoverage(works,before,now);
  if(automatic&&!canCatchUp(info,now))return {skipped:true};
  const end=(old?.startedAt?.toMillis()||0)+(automatic?RETRY_DELAY:ADMIN_COOLDOWN);
  if(now<end)return {skipped:true,retryAt:end};
  tx.set(lock,{id,owner:uid,revision,state:'started',startedAt:serverTimestamp()});
  return {before};
 });
 if(reservation.skipped)return reservation;
 try{
  const claim=(await getDocFromServer(lock)).data();
  check();
  if(claim?.id!==id)throw Error('다른 관리자가 갱신을 시작했습니다.');
  const collected=await collectCounts(works,publicApiKey,{active,progress,fetcher,now:()=>claim.startedAt.toMillis()});
  const json=JSON.stringify(collected);
  check();
  await runTransaction(db,async tx=>{
   const [latest,held]=await Promise.all([tx.get(stats),tx.get(lock)]);
   check();
   if(held.data()?.id!==id||held.data()?.state!=='started')throw Error('갱신 요청이 바뀌었습니다.');
   if(latest.data()?.youtubeStats!==reservation.before)throw Error('다른 작업이 통계를 먼저 갱신했습니다. 최신 값을 유지합니다.');
   tx.update(stats,{youtubeStats:json});
   tx.update(lock,{state:'done'});
  });
  return {json,retryAt:claim.startedAt.toMillis()+ADMIN_COOLDOWN};
 }catch(error){
  if(active())await runTransaction(db,async tx=>{
   const held=(await tx.get(lock)).data();
   if(active()&&held?.id===id&&held.state==='started')tx.update(lock,{state:'failed'});
  }).catch(()=>{});
  throw error;
 }
}
