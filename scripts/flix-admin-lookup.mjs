import {parseYouTubeLinks,lookupLinks} from './flix-link-lookup.mjs';
export async function tryDirectLookup(input,{config,lookup=lookupLinks,skipVideoIds=[],resolveChannelExclusions,allowExternal=false,onFallback=()=>{}}={}){
 const refs=parseYouTubeLinks(input);
 // Explicit video IDs and one official channel use the existing restricted browser key.
 // Upload-list calls are inexpensive; search.list and playlists stay server-side.
 if(!refs.every(r=>r.type==='video')&&!(refs.length===1&&['channel','handle'].includes(refs[0].type)))return null;
 try{
  const key=(await config())?.publicApiKey;
  if(typeof key!=='string'||!key.trim()){onFallback('브라우저 조회 키 미설정');return null;}
  return await lookup(input,{key,skipVideoIds,resolveChannelExclusions,allowExternal});
 }catch(e){onFallback(e?.message||'직접 조회 실패');return null}
}
// Scheduled runs are often several hours apart, so a request waits for the next one.
export const LOOKUP_WAIT=12*3600000;
// A finished answer stays available to the same request, because nobody keeps the screen open that long.
export const LOOKUP_REUSE=6*3600000;
export function lookupQueueStatus(data,now=Date.now()){
 const at=data?.requestedAt?.toMillis?.();
 if(!data||!Number.isFinite(at))return '조회 요청 접수 중…';
 const minutes=Math.max(0,Math.floor((now-at)/60000)),passed=minutes<60?minutes+'분':Math.floor(minutes/60)+'시간 '+minutes%60+'분';
 return now-at>LOOKUP_WAIT?'예약 조회 만료 · '+passed+' 경과 · 다시 요청하세요.':
 '서버 예약 조회 대기 · '+passed+' 경과 · 다음 예약 실행까지 몇 시간 걸릴 수 있습니다. 화면을 닫아도 되며, 나중에 같은 링크로 조회하면 결과가 표시됩니다. 급하면 GitHub 수동 실행을 이용하세요.';
}
export function reusableLookup(data,{uid,links,force=false},now=Date.now()){
 const at=data?.finishedAt?.toMillis?.();
 return !force&&data?.status==='done'&&!!uid&&data.owner===uid&&typeof links==='string'&&data.links===links&&Number.isFinite(at)&&now-at<LOOKUP_REUSE;
}
export function queueConflict(data,now=Date.now()){
 const at=data?.requestedAt?.toMillis?.();
 if(!Number.isFinite(at))return '';
 if(data.status==='pending'&&now-at<=1800000)return '이미 조회 요청이 처리 대기 중입니다. 기존 결과를 기다리거나 아래 GitHub 수동 실행을 이용하세요.';
 if(data.status!=='pending'&&now-at<=60000)return '연속 조회는 1분 간격으로 가능합니다. 잠시 후 다시 시도하세요.';
 return '';
}

export function registeredLookupIds(catalog,approvals=[],now=Date.now()){const ids=new Set();const add=w=>{for(const e of [...(w?.episodes||[]),...(w?.compilations||[])])if(/^[A-Za-z0-9_-]{11}$/.test(e.videoId||''))ids.add(e.videoId)};for(const w of catalog||[])add(w);for(const d of approvals){if(d.state!=='declined'&&d.state!=='approved'&&(d.state!=='pending'||!(d.expiresAt?.toMillis?.()>now)))continue;add(JSON.parse(d.work))}return ids}
export function createChannelLookupCache({ttl=300000,max=12,now=Date.now}={}){const entries=new Map();const signature=ids=>[...ids].sort().join(' ');return {get(key,ids){const e=entries.get(key);if(!e||now()-e.at>=ttl||e.signature!==signature(ids)){entries.delete(key);return null}return {...structuredClone(e.result),cached:true}},set(key,ids,result){if(!result?.verified||result.lookupWarning)return;entries.delete(key);entries.set(key,{at:now(),signature:signature(ids),result:structuredClone(result)});while(entries.size>max)entries.delete(entries.keys().next().value)},clear(){entries.clear()}}}

// Firestore approval rules permit at most 30 documents per query, including administrators.
export async function readApprovalPages(fetchPage,{max=Infinity}={}){const rows=[];let cursor=null;for(;;){const snap=await fetchPage(cursor,30);if(!Array.isArray(snap.docs)||snap.docs.length>30)throw Error('승인 기록 조회 형식 오류');for(const d of snap.docs)rows.push(d.data());if(rows.length>max)throw Error('기존 승인 기록이 저장 한도를 초과합니다. 운영 기록을 확인하세요.');if(snap.docs.length<30)return rows;const next=snap.docs.at(-1);if(cursor&&next.id===cursor.id)throw Error('승인 기록 페이지가 반복되었습니다. 다시 조회하세요.');cursor=next}}

const channelPattern=/^UC[A-Za-z0-9_-]{22}$/;
// Query only an API-verified source channel, using the existing single-field index.
// Read all pages rather than losing earlier rights decisions after 300 records.
export async function readChannelApprovalRecords(channel,states,fetchPage){
 if(!channelPattern.test(channel||''))throw Error('공식 채널 ID 확인 필요');
 const rows=await readApprovalPages((cursor,size)=>fetchPage(channel,cursor,size));
 if(rows.some(row=>row.channelId!==channel))throw Error('승인 기록 채널 불일치');
 return rows.filter(row=>states.includes(row.state));
}

// A persisted queue record belongs to its originating explicit request, not the login session.
// Never revive a previous channel merely because the same administrator signed in again.
export function shouldShowLookupSnapshot(row,{uid,mode,requestId}={}){
 return !!uid&&mode==='queued'&&typeof requestId==='string'&&requestId.length>0&&row?.owner===uid&&row.id===requestId;
}
