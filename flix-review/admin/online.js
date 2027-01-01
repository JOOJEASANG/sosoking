import {planGenreChange,validateGenreSettings} from '../../public/flix/classification.js';
import {mountYoutubePanel} from './youtube-panel.js';
import {refreshCounts} from '../../scripts/flix-admin-youtube-refresh.mjs';
let stopYoutube;
import {searchBudget} from '../../scripts/flix-operations-core.mjs';
import {mountOperations,journal} from './operations.js';
let stopOperations;
import {channelSelection,withoutChannelSelection,verifyChannelSelection} from '../../public/flix/channel-selection.js';
import {assertChannelPublicationAllowed} from '../../public/flix/creator-studio/channel-consent.js';
import {restoreAutoWork} from '../../scripts/flix-auto-journal.mjs';
import {episodeUpdateEligible} from '../../public/flix/curation-core.js';
import {POLICY_VERSION} from '../../scripts/flix-discovery-policy.mjs';
import {cachePublicValue,CATALOG_CACHE,RECOMMENDATIONS_CACHE} from '../../public/flix/data-cache.js';
import {onAuthStateChanged,signInWithEmailAndPassword,signInWithPopup,GoogleAuthProvider} from 'firebase/auth';
import {getFirestore,doc,getDocFromServer,runTransaction,serverTimestamp,setDoc,onSnapshot,collection,query,where,limit,getDocs,getDocsFromServer,updateDoc,orderBy,documentId,startAfter} from 'firebase/firestore';
import {firebaseApp} from '../../scripts/flix-firebase-client.mjs';
import {sharedSiteSession,signOutSiteSessions,hasAdminAccess} from '../../scripts/flix-admin-session.mjs';
import {initStudio,showStudio,studioPanels} from './studio-layout.js';
import {mountAdminAlerts} from '../../scripts/flix-admin-alert-ui.mjs';
let stopAdminAlerts=null;
import {approvalDraftUrl} from './admin.js';
import {adminPublicationWorks,creatorChannel,newWorkRegistrationBudget} from '../../scripts/flix-approval-plan.mjs';
import {connectViewerDashboard,showMembers} from './viewer-dashboard.js';
import {lookupLinks,parseYouTubeLinks} from '../../scripts/flix-link-lookup.mjs';
import {tryDirectLookup,lookupQueueStatus,queueConflict,reusableLookup,registeredLookupIds,createChannelLookupCache,readChannelApprovalRecords,shouldShowLookupSnapshot} from '../../scripts/flix-admin-lookup.mjs';
import {healthSummary} from '../../scripts/flix-operations-core.mjs';
import {vanished,unavailableHeld} from '../../scripts/flix-catalog-care.mjs';
import {validateCatalog} from '../../scripts/flix-catalog-validation.mjs';
import {cleanCuration} from '../../public/flix/curation-core.js';
import {consentOf,videoOwners} from '../../scripts/flix-creator-rows.mjs';
import {holdReasons,releaseRightsHold,sharesHold} from '../../scripts/flix-rights-hold.mjs';
import {removedVideoIds,excludeOriginals,deleteWorksPlan,rightsIntakePolicy,suspendReportedVideo,assertNoNewExcludedPublication} from '../../scripts/flix-moderation.mjs';
import {connectGenreManagement,updateGenreManagement,connectWorkDelete,setWorksHidden,openVideoForRegistration,openPick,getPublishedCatalog,hasEditorChanges,hasCatalogChanges,markCatalogPublished,selectWorkForEditing,connectQuickPublish,acceptQuickCatalog,connectCuration,setCuration,connectOnlineLookup,connectDirectPublish,publicationEvidence,refreshCreatorLookupBoard,setOnlineCatalog,getOnlineCatalog,setOnlineLookupResult,setRegisteredLookupIds,setOnlineCandidates,setEpisodeUpdates,setOnlineHealth,setCatalogReviewFlags} from './admin.js';
const $=id=>document.getElementById(id);let auth,db,siteBase,revision=0,authorizedUid=null,epoch=0,publishing=false,unsubscribers=[];
const status=s=>$('cloudStatus').textContent=s;const authStatus=s=>$('authMessage').textContent=s;
let stopStats=null,latestHealth=[],latestHealthAt=0,latestHeld={};
let lookupMode='idle',lookupRequestId=null,lookupTimer=null,lookupConfigPromise=null,lastLookupSnapshot=null;
const channelCache=createChannelLookupCache();let approvalCache=null,lookupFallback='',lastResolvedChannel=null;
async function readApprovalRecords(channel,states){return readChannelApprovalRecords(channel,states,async(id,cursor,size)=>getDocsFromServer(query(collection(db,'flixWorkApprovals'),where('channelId','==',id),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(size))))}
async function channelExclusions(channel,force=false){if(force||approvalCache?.channel!==channel||Date.now()-approvalCache.at>=60000){const rows=await readApprovalRecords(channel,['pending','approved','declined']);approvalCache={channel,at:Date.now(),rows}}return {ids:registeredLookupIds(getOnlineCatalog(),approvalCache.rows),reservations:registeredLookupIds([],approvalCache.rows)}}

const stopLookupTimer=()=>{clearInterval(lookupTimer);lookupTimer=null};
function resetLookup(){channelCache.clear();approvalCache=null;lastResolvedChannel=null;lookupFallback='';stopLookupTimer();lookupMode='idle';lookupRequestId=null;lastLookupSnapshot=null;}
function browserLookupConfig(){if(!lookupConfigPromise)lookupConfigPromise=fetch('/youtube-config.json',{cache:'no-store'}).then(r=>r.ok?r.json():{}).catch(()=>({}));return lookupConfigPromise;}
function showPendingLookup(data){stopLookupTimer();const paint=()=>{$('lookupStatus').textContent=(lookupFallback?lookupFallback+' · ':'')+lookupQueueStatus(data)};paint();lookupTimer=setInterval(paint,30000);}
function showLookupResult(d,cached=false){if(d.status==='pending')showPendingLookup(d);else if(d.status==='error'){stopLookupTimer();$('lookupStatus').textContent='조회 실패: '+d.error;}else if(d.status==='done'){stopLookupTimer();try{setOnlineLookupResult({...JSON.parse(d.result),...(cached?{cached:true}:{})})}catch{$('lookupStatus').textContent='조회 결과 형식 오류'}}}

function showPublicationLog(uid,entry){
 const host=$('download')?.closest('section');
 if(!host)return;
 let panel=$('manualLog');
 if(!panel){panel=document.createElement('details');panel.id='manualLog';host.append(panel)}
 const summary=document.createElement('summary');
 summary.textContent='직접 공개한 변경 이력 · 이 탭에서 최근 20회';
 panel.replaceChildren(summary);
 try{
  const key='soso.publications.'+uid;
  const rows=JSON.parse(sessionStorage.getItem(key)||'[]');
  if(entry){rows.unshift(entry);rows.splice(20);sessionStorage.setItem(key,JSON.stringify(rows))}
  for(const text of rows){
   const line=document.createElement('p');line.textContent=text;panel.append(line);
  }
  if(!rows.length)panel.append('이 탭에서 공개한 기록이 없습니다.');
 }catch{panel.append('이 브라우저에서 기록을 사용할 수 없습니다.')}
}
function logPublication(uid,revision,baseline,items){
 const old=new Map(baseline.map(w=>[w.id,w]));
 const changes=[];
 for(const w of items){
  const prior=old.get(w.id);
  if(JSON.stringify(prior)!==JSON.stringify(w)){
   const action=!prior?'등록':w.hidden&&!prior.hidden?'숨김':!w.hidden&&prior.hidden?'다시 공개':'수정';
   changes.push(action+' '+(w.displayTitle||w.title));
  }
  old.delete(w.id);
 }
 for(const w of old.values())changes.push('삭제 '+(w.displayTitle||w.title));
 showPublicationLog(uid,new Date().toLocaleString('ko-KR')+' · 버전 '+revision+' · '+(changes.join(', ')||'순서 변경'));
}
let refreshUnlockTimer;function disable(){showMembers(null);stopYoutube?.();stopYoutube=null;stopOperations?.();stopOperations=null;$('manualLog')?.remove();stopAdminAlerts?.();stopAdminAlerts=null;historyEpoch++;if($('autoHistoryList'))$('autoHistoryList').replaceChildren();if($('autoHistoryStatus'))$('autoHistoryStatus').textContent='조회 대기';if($('autoHistoryLoad'))$('autoHistoryLoad').disabled=false;resetLookup();latestHealth=[];latestHealthAt=0;latestHeld={};if($('autoHidden'))$('autoHidden').replaceChildren();if($('healthList'))$('healthList').replaceChildren();if($('healthReport'))$('healthReport').textContent='재생 상태 기록 확인 중';if($('intakeList'))$('intakeList').replaceChildren();if($('intakeStatus'))$('intakeStatus').textContent='조회 대기';clearTimeout(refreshUnlockTimer);if($('candidateRefresh'))$('candidateRefresh').disabled=true;document.body.classList.remove('studio-authenticated');stopStats?.();stopStats=null;for(const stop of unsubscribers)stop();unsubscribers=[];authorizedUid=null;revision=0;$('workspace').hidden=true;$('publish').disabled=true;connectOnlineLookup(null);connectDirectPublish(null);connectQuickPublish(null);connectWorkDelete(null);connectCuration(null);connectGenreManagement(null);setCuration({});setOnlineCatalog([]);setEpisodeUpdates([])}
const sameUser=(uid,token)=>auth?.currentUser?.uid===uid&&epoch===token;
async function loadCloud(uid,token){const snap=await getDocFromServer(doc(db,'flixPublic','catalog'));let items,rev=0;if(snap.exists()){const d=snap.data();if(!Number.isInteger(d.revision)||d.revision<1)throw Error('공개 데이터 버전 오류');items=JSON.parse(d.json);rev=d.revision}else throw Error('운영 카탈로그가 없습니다. 기존 샘플로 대체하지 않습니다.');if(!sameUser(uid,token))return;resetLookup();setOnlineCatalog(items);revision=rev;authorizedUid=uid;showPublicationLog(uid);
connectOnlineLookup(async (text,{force=false,directOnly=false}={})=>{
 if(!sameUser(uid,token)||authorizedUid!==uid)throw Error('관리자 인증 필요');
 const series=text.startsWith('series:'),refs=parseYouTubeLinks(series?text.slice(7):text);
 if(series&&(refs.length!==1||refs[0].type!=='video'))throw Error('1화 영상 링크 한 개만 입력하세요.');
 stopLookupTimer();lookupMode='direct';lookupRequestId=null;lookupFallback='';const channelOnly=!series&&refs.length===1&&['channel','handle'].includes(refs[0].type);let skipVideoIds=[],resolvedChannel='';
 const resolveExclusions=async channel=>{if(!sameUser(uid,token))throw Error('로그인 상태 변경');const result=await channelExclusions(channel,force&&resolvedChannel!==channel);if(!sameUser(uid,token))throw Error('로그인 상태 변경');resolvedChannel=channel;skipVideoIds=result.ids;setRegisteredLookupIds(result.reservations);return skipVideoIds;};
 if(channelOnly){setRegisteredLookupIds([]);$('lookupStatus').textContent='등록·승인 대기 영상 확인 중…';const known=refs[0].type==='channel'?refs[0].id:(!force&&lastResolvedChannel?.text===text&&Date.now()-lastResolvedChannel.at<300000?lastResolvedChannel.channel:'');if(known){await resolveExclusions(known);if(!force){const cached=channelCache.get(text,skipVideoIds);if(cached)return cached;}}}
 if(!series){$('lookupStatus').textContent='유튜브 공식 API로 직접 조회 중…';const result=await tryDirectLookup(text,{config:browserLookupConfig,resolveChannelExclusions:channelOnly?resolveExclusions:undefined,allowExternal:true,onFallback:r=>lookupFallback=r});if(!sameUser(uid,token))throw Error('로그인 상태 변경');if(result){if(channelOnly&&resolvedChannel){channelCache.set(text,skipVideoIds,result);lastResolvedChannel={text,channel:resolvedChannel,at:Date.now()};}return result;}}
 if(directOnly)throw Error('직접 영상 조회 실패: '+(lookupFallback||'브라우저 API 연결을 확인하세요.')+' · 잠시 후 다시 시도하세요.');
 const ref=doc(db,'flixAutomation','lookup'),id=crypto.randomUUID();lookupMode='queued';lookupRequestId=id;
 try{
  const previous=await runTransaction(db,async tx=>{
   if(!sameUser(uid,token))throw Error('로그인 상태 변경');
   const old=(await tx.get(ref)).data(),conflict=queueConflict(old);
   if(reusableLookup(old,{uid,links:text.trim(),force}))return old;
   if(conflict){if(old?.owner===uid&&old.status==='pending'&&old.links===text.trim())return old;throw Error(conflict);}
   tx.set(ref,{owner:uid,id,links:text.trim(),status:'pending',requestedAt:serverTimestamp()});return null;
  });
  if(!sameUser(uid,token))throw Error('로그인 상태 변경');
  if(previous){lookupRequestId=previous.id;const result=lastLookupSnapshot?.id===previous.id?lastLookupSnapshot:previous;if(shouldShowLookupSnapshot(result,{uid,mode:lookupMode,requestId:lookupRequestId}))showLookupResult(result,previous.status==='done');}else if(lookupMode==='queued'&&lastLookupSnapshot?.id!==id){$('lookupStatus').textContent=(lookupFallback||'직접 조회 불가')+' · 서버 예약 조회 접수 완료 (몇 시간 걸릴 수 있음)';}
  // A server snapshot may have already delivered a terminal result.
  return null;
 }catch(e){lookupMode='direct';lookupRequestId=null;if(e.code==='permission-denied')throw Error('조회 요청 제한 또는 관리자 권한 오류입니다. 기존 요청이 있는지 확인하고 다시 시도하세요.');throw e;}
});connectDirectPublish(options=>publishCatalog(true,options));$('workspace').hidden=false;document.body.classList.add('studio-authenticated');$('publish').disabled=false;const requestedWork=new URLSearchParams(location.search).get('work');if(getOnlineCatalog().some(w=>w.id===requestedWork)&&selectWorkForEditing(requestedWork))showStudio('works');else showStudio(studioPanels.includes(new URLSearchParams(location.search).get('panel'))?new URLSearchParams(location.search).get('panel'):'overview');stopOperations?.();stopOperations=mountOperations(db,uid,()=>sameUser(uid,token)&&authorizedUid===uid,()=>revision);
const active=()=>sameUser(uid,token)&&authorizedUid===uid;
stopYoutube?.();
stopYoutube=mountYoutubePanel({
 root:$('youtubeStats'),active,getWorks:getPublishedCatalog,
 watch:(receive,error)=>onSnapshot(doc(db,'flixPublic','recommendations'),{includeMetadataChanges:true},snap=>{
  if(!snap.metadata.fromCache&&!snap.metadata.hasPendingWrites)receive(snap.data()?.youtubeStats);
 },error),
 refresh:(automatic,progress)=>{
  const base=revision;
  return refreshCounts({db,uid,automatic,progress,works:getPublishedCatalog(),revision:base,
   active:()=>active()&&revision===base,config:browserLookupConfig});
 }
});
setEpisodeUpdates([]);connectAutomation(uid,token);await connectSharedGenres(uid,token);stopAdminAlerts?.();stopAdminAlerts=mountAdminAlerts($('alertSettings'),{db,auth,allowed:()=>sameUser(uid,token)&&authorizedUid===uid,onCounts:counts=>{
 if(counts)document.dispatchEvent(new CustomEvent('operator-counts',{detail:counts}));
}});stopStats?.();stopStats=connectViewerDashboard(db,()=>sameUser(uid,token)&&authorizedUid===uid,getOnlineCatalog,uid);status((new TextEncoder().encode(JSON.stringify(items)).length>=600000?'목록 용량 '+Math.ceil(new TextEncoder().encode(JSON.stringify(items)).length/1000)+' / 700 KB · 자동 추가 중지, 분할 저장 검토 필요':''))}
initStudio();
$('loginForm').hidden=true;$('googleLogin').hidden=true;
try{siteBase=await firebaseApp();const shared=await sharedSiteSession(siteBase);auth=shared.auth;db=getFirestore(shared.app);$('loginButton').disabled=false;$('googleLogin').disabled=false;onAuthStateChanged(auth,async user=>{const token=++epoch;disable();$('logout').hidden=!user;$('loginForm').hidden=!!user;$('googleLogin').hidden=!!user;$('accountInfo').hidden=!user;if(!user){authStatus('관리자 계정으로 로그인하세요.');return}$('accountInfo').textContent='계정: '+(user.email||'')+' / UID: '+user.uid;authStatus('운영 화면 불러오는 중…');try{const tokenInfo=await user.getIdTokenResult();const allowed=await hasAdminAccess(db,user,tokenInfo);if(!sameUser(user.uid,token))return;if(!allowed){authStatus('관리자 권한이 없습니다. Firebase admins 컬렉션의 기존 UID 또는 인증된 이메일 문서 ID를 확인하세요. 이메일 방식은 이메일 인증이 필요합니다.');return}await loadCloud(user.uid,token);if(sameUser(user.uid,token))authStatus('관리자 인증 완료')}catch(e){console.error(e);if(sameUser(user.uid,token)){disable();authStatus('관리자 권한 또는 데이터 연결을 확인하세요. 보안 규칙 적용 여부 확인이 필요합니다.')}}})}catch(e){$('loginForm').hidden=false;$('googleLogin').hidden=false;authStatus('Firebase 연결 준비가 필요합니다. '+e.message)}
$('loginForm').onsubmit=async e=>{e.preventDefault();if(!auth)return;$('loginButton').disabled=true;try{await signInWithEmailAndPassword(auth,$('email').value.trim(),$('password').value);$('password').value='';$('password').type='password';if($('passwordToggle')){$('passwordToggle').textContent='비밀번호 표시';$('passwordToggle').setAttribute('aria-pressed','false')}}catch{authStatus('로그인 실패: 이메일, 비밀번호 또는 인증 공급자 설정을 확인하세요.')}finally{$('loginButton').disabled=false}};
$('googleLogin').onclick=async()=>{if(!auth)return;$('googleLogin').disabled=true;try{await signInWithPopup(auth,new GoogleAuthProvider())}catch{authStatus('Google 로그인 실패: 팝업 또는 Firebase Google 로그인 설정을 확인하세요.')}finally{$('googleLogin').disabled=false}};
$('logout').onclick=async()=>{if(publishing||((hasEditorChanges()||hasCatalogChanges())&&!confirm('공개하지 않은 변경사항이 사라집니다. 로그아웃할까요?')))return;$('logout').disabled=true;try{await signOutSiteSessions(siteBase);disable();location.replace('/')}catch{{authStatus('로그아웃 실패. 다시 시도하세요.');$('message').textContent='로그아웃 실패. 다시 시도하세요.'};$('logout').disabled=false}};
$('reloadCloud').onclick=async()=>{if(!authorizedUid||publishing||((hasEditorChanges()||hasCatalogChanges())&&!confirm('저장하지 않았거나 공개하지 않은 초안은 사라집니다. 공개 목록을 다시 불러올까요?')))return;const uid=authorizedUid,token=epoch;try{await loadCloud(uid,token)}catch{status('공개 목록 조회 실패. 현재 초안은 유지합니다.')}};
// A creator who applied has nothing left to wait for once the agreement is recorded and the video is public.
async function finishApplications(items,uid,token){
 try{
  const owners=videoOwners(items),waiting=await getDocsFromServer(query(collection(db,'flixSubmissions'),where('status','==','pending'),where('kind','==','creator'),limit(30)));
  for(const d of waiting.docs){
   const own=owners.get(d.data().videoId);if(!own?.live)continue;
   const [manual,online]=await Promise.all(['flixCreatorOutreach','flixCreatorConsent'].map(name=>getDocFromServer(doc(db,name,own.channelId))));
   if(!sameUser(uid,token))return;
   if(consentOf(manual.data(),online.data())==='agreed')await updateDoc(d.ref,{status:'reviewed',reviewedAt:serverTimestamp()});
  }
  if(waiting.size&&sameUser(uid,token))document.dispatchEvent(new Event('operator-intake'));
 }catch{}
}
async function publishCatalog(direct=false,{stayOnWork=false,confirmed=false}={}){if(!authorizedUid||publishing||auth.currentUser?.uid!==authorizedUid){if(direct)throw Error('관리자 인증 또는 진행 중인 공개 작업을 확인하세요.');return;}const uid=authorizedUid,token=epoch,base=revision;try{if(hasEditorChanges()){showStudio('works');throw Error('수정하던 작품을 먼저 저장하세요.')}const items=getOnlineCatalog(),baseline=getPublishedCatalog(),evidence=publicationEvidence(),json=JSON.stringify(items);if(!hasCatalogChanges())throw Error('공개할 변경사항이 없습니다.');if(new TextEncoder().encode(json).length>700000)throw Error('목록이 너무 큽니다. 분리 저장이 필요합니다.');const work=items.find(w=>w.id===$('works').value);if(!confirmed&&!confirm(direct?'선택한 작품을 홈페이지에 공개할까요? 공식 원본의 권리·재생 가능 여부를 확인하고 공개 중단 요청에 대응해야 합니다.':'변경사항을 홈페이지에 공개할까요?')){if(direct)showStudio('works');return false;}if(items.length===0&&!confirm('모든 작품을 비우는 작업입니다. 정말 공개할까요?'))return;publishing=true;$('publish').disabled=true;$('creatorRegister').disabled=true;let declined=[];const changedChannels=[...new Set(adminPublicationWorks(baseline,items,evidence).map(w=>w.sourceChannelId))];if(changedChannels.length>20)throw Error('한 번에 20개 이하의 제작자 채널을 공개하세요.');if(changedChannels.length){const rejected=(await Promise.all(changedChannels.map(channel=>readApprovalRecords(channel,['declined'])))).flat();declined=[...registeredLookupIds([],rejected)]}await runTransaction(db,async tx=>{if(!sameUser(uid,token))throw Error('로그인이 변경되었습니다.');const ref=doc(db,'flixPublic','catalog'),cur=doc(db,'flixAutomation','curation'),registrationRef=doc(db,'flixAutomation','newWorkBudget'),[snap,settingsSnap]=await Promise.all([tx.get(ref),tx.get(cur)]);const current=snap.exists()?snap.data().revision:0;if(current!==base)throw Error('다른 곳에서 공개 목록을 변경했습니다. 최신 목록을 다시 불러오세요.');const before=snap.exists()?JSON.parse(snap.data().json):baseline,settings=settingsSnap.data()||{},changed=adminPublicationWorks(before,items,evidence,{...settings,excluded:[...new Set([...(settings.excluded||[]),...declined])]});await assertChannelPublicationAllowed(before,items,async channel=>{const [account,manual]=await Promise.all([tx.get(doc(db,'flixCreatorConsent',channel)),tx.get(doc(db,'flixCreatorOutreach',channel))]);return ['declined','withdrawn'].includes(manual.data()?.state)?{state:'withdrawn'}:account.data()});const channels=[...new Map(changed.map(w=>[w.sourceChannelId,w])).values()];if(channels.length>20)throw Error('한 번에 20개 이하의 제작자 채널을 공개하세요.');const registrations=await Promise.all(channels.map(async w=>{const ch=creatorChannel(approvalDraftUrl(w)||'https://www.youtube.com/channel/'+w.sourceChannelId),ref=doc(db,'flixCreatorChannels',w.sourceChannelId),keys=[...new Set([w.sourceChannelId,ch.key])].map(k=>doc(db,'flixCreatorChannelKeys',k)),[old,...mappings]=await Promise.all([tx.get(ref),...keys.map(k=>tx.get(k))]);if(mappings.some(s=>s.exists()&&s.data().channelId!==w.sourceChannelId))throw Error('다른 채널에 등록된 주소입니다.');return {w,ch,ref,keys,old}}));const newWorkCount=newWorkRegistrationBudget(before,items).added;if(newWorkCount){const budget=newWorkRegistrationBudget(before,items,(await tx.get(registrationRef)).data());tx.set(registrationRef,{day:budget.day,used:budget.used,updatedAt:serverTimestamp()});}const removed=removedVideoIds(before,items);if(removed.length)tx.set(cur,{...excludeOriginals(settings,removed),updatedAt:serverTimestamp()});for(const {w,ch,ref,keys,old} of registrations){tx.set(ref,{name:old.data()?.name||w.creator.trim().slice(0,120),url:old.data()?.url||(ch.url.length<=250?ch.url:'https://www.youtube.com/channel/'+w.sourceChannelId),ownerUid:old.data()?.ownerUid||'',updatedAt:serverTimestamp()});for(const k of keys)tx.set(k,{channelId:w.sourceChannelId})}journal(tx,db,snap,uid,'edit');tx.set(ref,{json,revision:base+1,updatedAt:serverTimestamp()});tx.set(doc(db,'flixAutomation','catalogSignal'),{revision:base+1,updatedAt:serverTimestamp()})});if(sameUser(uid,token)){revision=base+1;markCatalogPublished(json);document.dispatchEvent(new Event('operator-published'));logPublication(uid,revision,baseline,items);void finishApplications(items,uid,token);channelCache.clear();approvalCache=null;cachePublicValue(CATALOG_CACHE,items);try{localStorage.removeItem(RECOMMENDATIONS_CACHE)}catch{}status('홈페이지 공개 완료 · 버전 '+revision);$('message').textContent='변경한 내용을 사이트에 반영했습니다.';if(direct&&work&&!stayOnWork){refreshCreatorLookupBoard();showStudio('links');$('creatorNextMessage').textContent=(work.displayTitle||work.title)+' · '+work.episodes.length+'회 · 몰아보기 '+(work.compilations?.length||0)+'개';$('creatorSiteLink').href='/?work='+encodeURIComponent(work.id);$('creatorApprovalLink').href='/admin/creators/?tab=channels&channel='+encodeURIComponent(work.sourceChannelId);$('creatorNextActions').hidden=false;}return true;}}catch(e){if(sameUser(uid,token)){const message=e.code==='permission-denied'?'공개 저장 권한이 거부되었습니다. 관리자 권한 또는 저장 규칙을 확인하세요. 편집한 작품은 유지됩니다.':e.message;status('공개 반영 실패: '+message);if(direct){if(!confirmed)showStudio('works');throw Error(message)}}}finally{publishing=false;if(sameUser(uid,token)){$('publish').disabled=false;refreshCreatorLookupBoard();}}}
$('publish').onclick=()=>{if(publishing)return;if(hasEditorChanges()){showStudio('works');$('editor').requestSubmit();if(hasEditorChanges())return}if(hasCatalogChanges())void publishCatalog();else status('공개할 변경사항이 없습니다.');};

async function connectSharedGenres(uid,token){
 const genreRef=doc(db,'flixPublic','genreSettings');
 const initial=await getDocFromServer(genreRef);
 if(!sameUser(uid,token))return;
 let genreRevision=initial.data()?.revision||0;
 const rows=s=>validateGenreSettings(s.exists()?JSON.parse(s.data().json):null);
 connectGenreManagement(async action=>{
  if(!sameUser(uid,token)||authorizedUid!==uid||publishing||hasEditorChanges()||hasCatalogChanges())throw Error('먼저 진행 중인 작품 편집을 저장하거나 취소하세요.');
  publishing=true;$('publish').disabled=true;
  const base=revision,genreBase=genreRevision;
  try{
   const result=await runTransaction(db,async tx=>{
    if(!sameUser(uid,token))throw Error('로그인 상태가 변경되었습니다.');
    const ref=doc(db,'flixPublic','catalog'),[snap,config]=await Promise.all([tx.get(ref),tx.get(genreRef)]);
    if(snap.data()?.revision!==base||(config.data()?.revision||0)!==genreBase)throw Error('다른 기기에서 변경했습니다. 최신 목록을 다시 불러오세요.');
    const before=validateCatalog(JSON.parse(snap.data().json));
    const plan=planGenreChange(before,rows(config),action),items=validateCatalog(plan.items),json=JSON.stringify(items);
    if(new TextEncoder().encode(json).length>700000)throw Error('공개 목록 용량 한도를 초과했습니다.');
    const settingsJson=JSON.stringify(plan.rows);
    if(new TextEncoder().encode(settingsJson).length>50000)throw Error('장르 설정 용량 한도를 초과했습니다.');
    const rev=base+Number(plan.count>0),nextGenreRevision=genreBase+1;
    if(plan.count){journal(tx,db,snap,uid,'edit');tx.set(ref,{json,revision:rev,updatedAt:serverTimestamp()});tx.set(doc(db,'flixAutomation','catalogSignal'),{revision:rev,updatedAt:serverTimestamp()})}
    tx.set(genreRef,{json:settingsJson,revision:nextGenreRevision,updatedAt:serverTimestamp()});
    return {...plan,items,rev,genreRevision:nextGenreRevision};
   });
   if(!sameUser(uid,token))throw Error('로그인 상태가 변경되었습니다.');
   revision=result.rev;genreRevision=result.genreRevision;
   acceptQuickCatalog(result.items);cachePublicValue(CATALOG_CACHE,result.items);
   cachePublicValue('sosoking.flix.genre-settings.v1',result.rows);
   status('장르 관리 저장 완료 · 작품 '+result.count+'개 변경 · 카탈로그 버전 '+revision);
   return result;
  }finally{publishing=false;if(sameUser(uid,token))$('publish').disabled=false}
 },rows(initial));
 unsubscribers.push(onSnapshot(genreRef,snap=>{
  if(!sameUser(uid,token)||snap.metadata.fromCache||snap.metadata.hasPendingWrites||publishing)return;
  genreRevision=snap.data()?.revision||0;updateGenreManagement(rows(snap));
 },()=>{}));
}
function connectAutomation(uid,token){for(const stop of unsubscribers)stop();unsubscribers=[];const curationRef=doc(db,'flixAutomation','curation');
connectWorkDelete(async ids=>{
 if(!sameUser(uid,token)||authorizedUid!==uid||publishing||hasEditorChanges()||hasCatalogChanges())throw Error('편집 또는 로그인 상태를 확인하세요.');
 publishing=true;$('publish').disabled=true;
 try{
  const baseline=getPublishedCatalog(),base=revision;
  const result=await runTransaction(db,async tx=>{
   if(!sameUser(uid,token))throw Error('로그인 변경');
   const ref=doc(db,'flixPublic','catalog'),[snap,settings]=await Promise.all([tx.get(ref),tx.get(curationRef)]);
   const current=snap.data()?.revision||0;
   if(current!==base)throw Error('다른 곳에서 목록이 변경되었습니다. 목록 새로고침 후 다시 삭제하세요.');
   const plan=deleteWorksPlan(snap.exists()?JSON.parse(snap.data().json):baseline,ids,settings.data());
   const json=JSON.stringify(validateCatalog(plan.items)),rev=current+1;
   journal(tx,db,snap,uid,'delete');tx.set(ref,{json,revision:rev,updatedAt:serverTimestamp()});
   tx.set(curationRef,{...plan.settings,updatedAt:serverTimestamp()});
   tx.set(doc(db,'flixAutomation','catalogSignal'),{revision:rev,updatedAt:serverTimestamp()});
   return {...plan,rev};
  });
  if(!sameUser(uid,token))throw Error('로그인 상태가 변경되었습니다.');
  revision=result.rev;setCuration(result.settings);acceptQuickCatalog(result.items);
  cachePublicValue(CATALOG_CACHE,result.items);try{localStorage.removeItem(RECOMMENDATIONS_CACHE)}catch{}
  document.dispatchEvent(new Event('operator-published'));status('삭제 및 자동 수집 제외 완료 · 버전 '+revision);
  return {count:ids.length,removed:result.removed.length};
 }finally{publishing=false;if(sameUser(uid,token))$('publish').disabled=false}
});
connectQuickPublish(null);connectCuration(async(kind,ids,add)=>{if(!sameUser(uid,token)||authorizedUid!==uid||!['excluded','trusted','held'].includes(kind))throw Error('관리자 인증 필요');return runTransaction(db,async tx=>{if(!sameUser(uid,token))throw Error('로그인 변경');const d=cleanCuration((await tx.get(curationRef)).data()),next=new Set(d[kind]);for(const id of ids)add?next.add(id):next.delete(id);if(next.size>(kind==='trusted'?100:500))throw Error('저장 한도 도달. 일부 제외 설정을 해제하세요.');d[kind]=[...next];const saved=kind==='excluded'&&add?excludeOriginals(d,ids):cleanCuration(d);tx.set(curationRef,{...saved,updatedAt:serverTimestamp()});return saved})});unsubscribers.push(onSnapshot(curationRef,snap=>{if(sameUser(uid,token))setCuration(snap.data())},()=>{if(sameUser(uid,token)){connectCuration(null);$('curationStatus').textContent='제외 및 신뢰 채널 설정 권한 확인 필요'}}));clearTimeout(refreshUnlockTimer);$('candidateRefreshPanel').hidden=false;$('candidateRefresh').disabled=true;unsubscribers.push(onSnapshot(doc(db,'flixAutomation','refresh'),snap=>{if(!sameUser(uid,token))return;clearTimeout(refreshUnlockTimer);const d=snap.data(),at=d?.requestedAt?.toMillis()||0,locked=Date.now()-at<3600000;$('candidateRefresh').disabled=locked;$('candidateRefreshStatus').textContent=!d?'':d.status==='pending'?'다음 예약 작업을 기다리는 중 · '+(d.requestedAt?.toDate().toLocaleString('ko-KR')||''):d.status==='done'?'점검 완료 · 새 회차 '+d.count+'개 · '+(d.finishedAt?.toDate().toLocaleString('ko-KR')||''): '점검 실패 · '+(d.error||'실행 기록 확인');if(locked){$('candidateRefreshStatus').textContent+=' · 다음 요청 가능: '+new Date(at+3600000).toLocaleTimeString('ko-KR');refreshUnlockTimer=setTimeout(()=>{if(sameUser(uid,token))$('candidateRefresh').disabled=false},Math.max(0,at+3600000-Date.now())+1000)}},()=>{if(sameUser(uid,token)){clearTimeout(refreshUnlockTimer);$('candidateRefresh').disabled=true;$('candidateRefreshStatus').textContent='점검 요청 권한 확인 필요'}}));unsubscribers.push(onSnapshot(doc(db,'flixAutomation','lookup'),{includeMetadataChanges:true},snap=>{if(!sameUser(uid,token)||snap.metadata.hasPendingWrites)return;const d=snap.data();if(!d||d.owner!==uid)return;lastLookupSnapshot=d;if(!shouldShowLookupSnapshot(d,{uid,mode:lookupMode,requestId:lookupRequestId}))return;showLookupResult(d);},()=>{if(sameUser(uid,token)&&lookupMode==='queued'&&lookupRequestId){stopLookupTimer();$('lookupStatus').textContent='자동 조회 권한 또는 연결을 확인하세요.'}}));unsubscribers.push(onSnapshot(doc(db,'flixAutomation','report'),snap=>{if(!sameUser(uid,token))return;const d=snap.data();if(!d){$('trackReport').textContent='주의: 아직 후속 회차 검색 기록이 없습니다. GitHub 실행 기록을 확인하세요.';setEpisodeUpdates([]);document.dispatchEvent(new CustomEvent('operator-counts',{detail:{health:null}}));return}showMembers(d.members);try{
 const usageBudget=searchBudget(d.searchQuota);
 let use=$('apiBudget');
 if(!use){use=document.createElement('p');use.id='apiBudget';$('opsAdmin').querySelector('h2').after(use)}
 use.textContent='자동 검색 · 최근 보고 기준 '+usageBudget.used+' / '+usageBudget.limit+'회 (미국 태평양 시간 기준)'+(usageBudget.remaining<=16?' · 일일 한도의 80% 이상 사용':'');
 document.dispatchEvent(new CustomEvent('operator-counts',{detail:{budget:usageBudget.remaining<=16?usageBudget.used:0}}));
 setEpisodeUpdates(JSON.parse(d.episodeUpdates||'[]'),{state:JSON.parse(d.episodeUpdateState||'{}'),eligible:d.episodeUpdateEligible,channels:d.episodeUpdateChannels});const raw=JSON.parse(d.review||'[]'),daily=JSON.parse(d.dailyDiscoveryState||'{}'),today=new Date(Date.now()+32400000).toISOString().slice(0,10),fresh=daily.day===today;setOnlineCandidates(d.policyVersion===POLICY_VERSION&&fresh?raw.filter(c=>c.recommendationReason).slice(0,3):[]);const dailyStatus=$('dailyDiscoveryStatus');if(dailyStatus)dailyStatus.textContent=!fresh?'오늘 추천은 아직 찾기 전입니다. 자동으로 채워집니다.':daily.status==='pending'?'오늘 추천을 찾는 중입니다.':raw.length?'':daily.status==='partial'?'유튜브 조회에 실패해 오늘은 추천이 없습니다.':'오늘은 조건에 맞는 새 작품이 없습니다.';const health=JSON.parse(d.health||'[]');setOnlineHealth(health);renderHealth(health,d.healthAt?.toMillis()||0,uid,token,JSON.parse(d.unavailableHeld||'{}'));setCatalogReviewFlags(JSON.parse(d.contentReview||'[]'));renderCare(d);void syncCareCatalog(d,uid,token);$('trackReport').textContent='최근 검사: '+(d.checkedAt?.toDate().toLocaleString('ko-KR')||'-')+' · '+(d.state==='api-key-missing'?'주의: YouTube API 키 필요':d.state==='conflict'?'주의: 공개 데이터 변경 충돌, 다음 검사에서 재시도':d.state==='partial'?'주의: 일부 조회 실패 · 상세 확인 필요':!d.checkedAt?.toMillis||Date.now()-d.checkedAt.toMillis()>86400000?'주의: 최근 검사 기록이 24시간 이상 지연되었습니다. 실행 기록 확인':'검사 완료')+' · 후속 회차 후보 '+JSON.parse(d.episodeUpdates||'[]').length+'개 · 검색 대상 '+(d.episodeUpdateEligible??0)+'작품 · 제작자 채널 '+(d.episodeUpdateChannels??0)+'개 · 연령 제한 숨김 '+(d.ageHidden??0)+'작품';const budget=$('searchBudget');const q=d.searchQuota;budget.textContent=q?'소소킹 검색 요청 '+q.used+' / '+q.limit+'회 · '+q.day+' (태평양 시간 기준, 최근 수집 시점)':'검색 요청 집계 대기';const root=$('trackDetails');root.replaceChildren();for(const x of JSON.parse(d.autoWorkDetails||'[]')){const p=document.createElement('p');p.textContent='자동 공개: '+x.title+' · '+x.episodes+'회';root.append(p)}for(const id of JSON.parse(d.ageHiddenIds||'[]')){const p=document.createElement('p');p.textContent='연령 제한으로 숨김: '+(getOnlineCatalog().find(w=>w.id===id)?.title||id);root.append(p)}for(const x of JSON.parse(d.details||'[]')){const p=document.createElement('p');p.textContent=x.id+' · '+({'ok':'정상 검사','gap-or-ambiguous':'누락 또는 복수 후보 검토','seed-not-unambiguous':'1화 제목과 공통 제목 확인 필요','search-limit':'검색 범위 초과 · 수동 검토','first-video-unavailable':'1화 재생 제한','tracking-disabled':'추적 중지','registered-series-mismatch':'기존 회차 원본 일치 여부 검토 필요'}[x.reason]||x.reason)+(x.added?' · '+x.added+'회 추가':'');root.append(p)}}catch{$('trackReport').textContent='후속 회차 점검 결과를 읽지 못했습니다.'}},()=>{if(sameUser(uid,token))$('trackReport').textContent='점검 기록 조회 권한 또는 연결 확인 필요.'}));}
$('manualLookup').onclick=async()=>{if(!authorizedUid)return;stopLookupTimer();lookupMode='direct';lookupRequestId=null;try{setOnlineLookupResult(await lookupLinks($('links').value,{key:''}))}catch(e){$('lookupStatus').textContent=e.message}};

$('candidateRefresh').onclick=async()=>{if(!authorizedUid||auth.currentUser?.uid!==authorizedUid)return;const b=$('candidateRefresh');b.disabled=true;try{await setDoc(doc(db,'flixAutomation','refresh'),{owner:authorizedUid,id:crypto.randomUUID(),status:'pending',requestedAt:serverTimestamp()});$('candidateRefreshStatus').textContent='요청했습니다. 다음 예약 작업에서 확인합니다.'}catch(e){$('candidateRefreshStatus').textContent='요청 실패: 1시간 요청 제한 또는 권한을 확인하세요.';b.disabled=false}};


const reportKinds={report_rights:'권리 신고 · 먼저 확인',report_missing:'누락 회차 신고',report_playback:'재생 오류 신고',report_metadata:'작품 정보 오류 신고',report_wrong:'잘못 연결된 영상 신고'};
let historyEpoch=0;
async function loadAutoHistory(){
 if(!authorizedUid)return;const uid=authorizedUid,token=epoch,request=++historyEpoch,root=$('autoHistoryList'),msg=$('autoHistoryStatus'),button=$('autoHistoryLoad');button.disabled=true;msg.textContent='자동 변경 이력 조회 중…';
 try{
 const snap=await getDocs(query(collection(db,'flixAutoHistory'),orderBy('revision','desc'),limit(5)));if(!sameUser(uid,token)||request!==historyEpoch)return;root.replaceChildren();
 msg.textContent=snap.size?'최근 '+snap.size+'회 자동 변경 · 최대 35일 보관':'기록된 자동 변경이 없습니다. 기능 적용 후 발생한 변경부터 기록됩니다.';
 for(const d of snap.docs){const data=d.data(),box=document.createElement('details'),head=document.createElement('summary');head.textContent='버전 '+data.revision+' · '+(data.createdAt?.toDate().toLocaleString('ko-KR')||'')+' · '+data.count+'작품'+(data.skipped?' · 용량 제한으로 '+data.skipped+'건 제외':'');box.append(head);
 for(const entry of JSON.parse(data.json||'[]')){const row=document.createElement('article'),title=document.createElement('strong'),desc=document.createElement('p'),restore=document.createElement('button');title.textContent=entry.after.displayTitle||entry.after.title;desc.textContent=entry.before?entry.before.episodes.length+'회 → '+entry.after.episodes.length+'회 · '+entry.before.status+' → '+entry.after.status+(entry.protected?' · 안전상 숨김 (자동 복구 불가)':''):'신규 자동 등록 · '+entry.after.episodes.length+'회';restore.type='button';restore.textContent=entry.before?'이전 상태 복구':'자동 등록 취소';restore.disabled=entry.protected===true;restore.onclick=async()=>{if(!sameUser(uid,token)||publishing)return;if(hasEditorChanges()||hasCatalogChanges()){msg.textContent='편집 중인 내용을 먼저 공개하거나 백업하세요.';return}if(!confirm('이 작품의 자동 변경만 되돌릴까요? 제거되는 영상은 자동 재등록에서도 제외됩니다. 이후 수동 수정이 있으면 복구하지 않습니다.'))return;publishing=true;restore.disabled=true;try{const result=await runTransaction(db,async tx=>{if(!sameUser(uid,token))throw Error('로그인 변경');const ref=doc(db,'flixPublic','catalog'),cur=doc(db,'flixAutomation','curation');const [latest,settings,log]=await Promise.all([tx.get(ref),tx.get(cur),tx.get(d.ref)]);if(!latest.exists()||!log.exists())throw Error('복구 기록 없음');const saved=JSON.parse(log.data().json).find(x=>x.id===entry.id);if(!saved)throw Error('복구 대상 없음');const current=latest.data(),before=JSON.parse(current.json),plan=restoreAutoWork(before,saved,settings.data()),json=JSON.stringify(plan.items);await assertChannelPublicationAllowed(before,plan.items,async channel=>{const [account,manual]=await Promise.all([tx.get(doc(db,'flixCreatorConsent',channel)),tx.get(doc(db,'flixCreatorOutreach',channel))]);return ['declined','withdrawn'].includes(manual.data()?.state)?{state:'withdrawn'}:account.data()});if(new TextEncoder().encode(json).length>700000)throw Error('목록 크기 한도');const rev=current.revision+1;tx.set(ref,{json,revision:rev,updatedAt:serverTimestamp()});if(plan.removed.length)tx.set(cur,{...plan.settings,updatedAt:serverTimestamp()});tx.set(doc(db,'flixAutomation','catalogSignal'),{revision:rev,updatedAt:serverTimestamp()});return {items:plan.items,settings:plan.settings,rev}});if(!sameUser(uid,token))return;revision=result.rev;setCuration(result.settings);acceptQuickCatalog(result.items);cachePublicValue(CATALOG_CACHE,result.items);try{localStorage.removeItem(RECOMMENDATIONS_CACHE)}catch{};msg.textContent='작품 복구 완료 · 공개 버전 '+revision;restore.textContent='복구 완료'}catch(e){if(sameUser(uid,token)){msg.textContent=e.message||'복구 실패';restore.disabled=false}}finally{publishing=false}};row.append(title,desc,restore);box.append(row)}root.append(box)}
 }catch{if(sameUser(uid,token))msg.textContent='이력 조회 실패. 연결과 권한을 확인하세요.'}finally{if(request===historyEpoch)button.disabled=false}
}

async function loadIntake(){if(!authorizedUid)return;const uid=authorizedUid,token=epoch,b=$('intakeReload'),status=$('intakeStatus'),root=$('intakeList');b.disabled=true;status.textContent='신청 목록 조회 중…';try{const col=collection(db,'flixSubmissions');const [rights,snap]=await Promise.all([getDocs(query(col,where('status','==','pending'),where('kind','==','report_rights'),limit(50))),getDocs(query(col,where('status','==','pending'),limit(50)))]);if(!sameUser(uid,token))return;root.replaceChildren();const pending=[...new Map([...rights.docs,...snap.docs].map(d=>[d.id,d])).values()],docs=pending.filter(d=>d.data().kind!=='creator');if(pending.length>docs.length){const note=document.createElement('p'),go=document.createElement('a');go.href='/admin/creators/?tab=applied';go.textContent='제작자 신청 '+(pending.length-docs.length)+'건은 제작자 화면에서 처리합니다';note.append(go);root.append(note)}status.textContent=docs.length?'처리할 것 '+docs.length+'건'+(rights.size?' · 권리 신고 '+rights.size+'건':''):'처리할 신고나 추천이 없습니다.';for(const d of docs){const x=d.data();let policy;try{policy=rightsIntakePolicy(x)}catch{continue}const channelRequest=policy?.target==='channel',held=x.kind==='report_rights'&&x.hold?.state==='held';if(!channelRequest&&!/^[A-Za-z0-9_-]{11}$/.test(x.videoId||''))continue;const a=document.createElement('article'),t=document.createElement('strong'),p=document.createElement('p'),link=document.createElement('a');t.textContent=reportKinds[x.kind]||'이용자 작품 추천';const channelWorks=channelRequest?getOnlineCatalog().filter(w=>w.sourceChannelId===x.channelId):[];const work=channelRequest?channelWorks[0]:getOnlineCatalog().find(w=>[...w.episodes,...(w.compilations||[])].some(e=>e.videoId===x.videoId));p.textContent=(channelRequest?(work?.creator||'등록 채널 확인 필요')+' · 등록 작품 '+channelWorks.length+'개 · '+x.channelId:(work?(work.displayTitle||work.title)+' · ':'')+x.videoId)+' · '+(x.createdAt?.toDate().toLocaleString('ko-KR')||'');link.href=channelRequest?'https://www.youtube.com/channel/'+x.channelId:'https://www.youtube.com/watch?v='+x.videoId;link.textContent=channelRequest?'공식 채널 확인':'유튜브 원본 확인';link.target='_blank';link.rel='noopener noreferrer';a.append(t,p,link);if(policy){a.dataset.rightsVerification='unverified';const warning=document.createElement('p');warning.className='studio-note';warning.textContent=channelRequest?'본인 미인증 · 누구나 제출할 수 있는 신고입니다. 채널 전체 공개 중단은 본인 인증된 동의 철회 또는 공식 제작자 회신을 증빙으로 기록한 경우에만 처리하세요.':'본인 미인증 · 실제 권리 관계와 신고 범위를 별도로 확인해야 합니다.';a.append(warning);const state=document.createElement('p');state.className='studio-note';state.dataset.rightsHold=x.hold?.state||'waiting';state.textContent=held?'임시 숨김 중 · 작품 '+x.hold.works.length+'개'+(x.hold.compilations.length?' · 몰아보기 '+x.hold.compilations.length+'개':'')+'. 확인 전까지 숨겨 둡니다.':x.hold?'자동 숨김 안 함 · '+(holdReasons[x.hold.reason]||'관리자 확인이 필요합니다.'):'자동 처리 대기 · 다음 정기 점검에서 임시 숨김 여부를 정합니다.';a.append(state)}const btn=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;return b};if(reportKinds[x.kind]&&work)a.append(btn('작품 열기',()=>{if(sameUser(uid,token)&&selectWorkForEditing(work.id))showStudio('works')}));if(channelRequest){const review=document.createElement('a');review.href='/admin/creators/?tab=channels&channel='+encodeURIComponent(x.channelId);review.textContent='제작자 확인 · 공식 회신 기록';a.append(review)}else if(policy){const alternate=work&&!work.episodes.some(e=>e.videoId===x.videoId);a.append(btn(alternate?'몰아보기만 내리기':'작품 내리기',()=>suspendRightsRequest(d,x,uid,token)));if(work)a.append(btn(alternate?'작품 전체 내리기':'내리고 모든 회차 재등록 막기',()=>suspendRightsRequest(d,x,uid,token,true)))}else if(!reportKinds[x.kind]&&!work)a.append(btn('등록하기',()=>{if(sameUser(uid,token))void openVideoForRegistration(x.videoId)}));for(const [s,label] of (x.kind==='report_rights'?(held?[['declined','문제없음 · 다시 공개'],['reviewed','숨긴 채로 끝내기']]:[['declined','문제없음 · 그대로 두기']]):reportKinds[x.kind]||work?[['reviewed','확인 완료']]:[['declined','넘기기']]))a.append(btn(label,async()=>{if(held&&s==='declined')return releaseRightsRequest(d,docs,uid,token);if(!sameUser(uid,token)||!confirm('「'+label+'」로 처리할까요? 사이트에 공개된 작품은 바뀌지 않습니다.'))return;try{await updateDoc(d.ref,{status:s,reviewedAt:serverTimestamp()});if(sameUser(uid,token)){a.remove();status.textContent='현재 표시 중 '+root.querySelectorAll('article').length+'건 · 나머지는 검토함 새로고침으로 확인하세요.';document.dispatchEvent(new Event('operator-intake'))}}catch{status.textContent='상태 저장 실패. 다시 시도해주세요.'}}));root.append(a)}}catch{if(sameUser(uid,token))status.textContent='검토함 조회 실패. 보안 규칙 및 연결을 확인하세요.'}finally{b.disabled=false}}
async function suspendRightsRequest(request,row,uid,token,whole=false){
 if(!sameUser(uid,token)||publishing||hasEditorChanges()||hasCatalogChanges())return status('저장하지 않은 편집을 정리한 뒤 권리 신고를 처리하세요.');
 if(!rightsIntakePolicy(row)?.canSuspendFromIntake)return status('미인증 채널 신고는 제작자 확인 메뉴에서 별도로 검토하세요.');if(!confirm('신고자는 본인 미인증 상태입니다. 공식 회신 또는 별도 권리 자료로 권리 관계와 신고 범위를 독립적으로 확인했습니까?'))return;if(!confirm(whole?'확인된 신고 범위에 따라 작품 전체의 공개를 중지하고 모든 회차 및 몰아보기의 재등록을 차단할까요?':'확인된 신고 범위에 따라 원본의 공개를 중지하고 재등록을 차단할까요? 일반 회차면 작품 전체를, 몰아보기면 해당 통합본을 숨깁니다. 원본 데이터는 삭제하지 않습니다.'))return;
 publishing=true;$('publish').disabled=true;
 try{const base=revision,baseline=getPublishedCatalog(),ref=doc(db,'flixPublic','catalog'),cur=doc(db,'flixAutomation','curation');
 const result=await runTransaction(db,async tx=>{if(!sameUser(uid,token))throw Error('로그인 변경');const [snap,settings,notice]=await Promise.all([tx.get(ref),tx.get(cur),tx.get(request.ref)]);if(notice.data()?.kind!=='report_rights'||notice.data()?.status!=='pending'||notice.data()?.videoId!==row.videoId||notice.data()?.channelId!==row.channelId)throw Error('신고 상태가 변경되었습니다. 새로고침하세요.');if((snap.data()?.revision||0)!==base)throw Error('공개 목록을 새로고침하세요.');const items=snap.exists()?JSON.parse(snap.data().json):baseline,plan=suspendReportedVideo(items,notice.data(),settings.data(),{whole,verifiedByAdmin:true}),json=JSON.stringify(validateCatalog(plan.items)),rev=base+1;journal(tx,db,snap,uid,'rights');tx.set(ref,{json,revision:rev,updatedAt:serverTimestamp()});tx.set(cur,{...plan.settings,updatedAt:serverTimestamp()});tx.set(doc(db,'flixAutomation','catalogSignal'),{revision:rev,updatedAt:serverTimestamp()});tx.update(request.ref,{status:'reviewed',reviewedAt:serverTimestamp()});return {...plan,rev}});
 if(sameUser(uid,token))await acceptRightsResult(result,'권리 신고 공개 중지 및 원본 재등록 차단 완료. 권리 확인 후에만 복원하세요.');
 }catch(e){if(sameUser(uid,token))status('권리 신고 처리 실패: '+e.message)}finally{publishing=false;if(sameUser(uid,token))$('publish').disabled=false}
}
async function acceptRightsResult(result,message){
 revision=result.rev;if(result.settings)setCuration(result.settings);acceptQuickCatalog(result.items);cachePublicValue(CATALOG_CACHE,result.items);try{localStorage.removeItem(RECOMMENDATIONS_CACHE)}catch{}
 channelCache.clear();approvalCache=null;status(message);document.dispatchEvent(new Event('operator-intake'));await loadIntake();
}
// Declining a report undoes only its own temporary hold, unless the channel withdrew or the original was excluded meanwhile.
async function releaseRightsRequest(request,docs,uid,token){
 if(!sameUser(uid,token)||publishing||hasEditorChanges()||hasCatalogChanges())return status('저장하지 않은 편집을 정리한 뒤 권리 신고를 처리하세요.');
 const hold=request.data().hold,others=docs.filter(d=>d.id!==request.id&&d.data().kind==='report_rights'&&sharesHold(hold,getPublishedCatalog(),d.data())).length;
 if(!confirm((others?'같은 작품에 처리하지 않은 다른 권리 신고가 '+others+'건 있습니다. ':'')+'신고를 반려하고 임시로 숨긴 작품을 다시 공개할까요?'))return;
 publishing=true;$('publish').disabled=true;
 try{const base=revision,ref=doc(db,'flixPublic','catalog');
 const result=await runTransaction(db,async tx=>{
  if(!sameUser(uid,token))throw Error('로그인 변경');
  const [snap,settings,notice]=await Promise.all([tx.get(ref),tx.get(doc(db,'flixAutomation','curation')),tx.get(request.ref)]);
  if(notice.data()?.kind!=='report_rights'||notice.data()?.status!=='pending')throw Error('신고 상태가 변경되었습니다. 새로고침하세요.');
  if(!snap.exists()||snap.data().revision!==base)throw Error('공개 목록을 새로고침하세요.');
  const before=JSON.parse(snap.data().json),items=validateCatalog(releaseRightsHold(before,notice.data().hold)),json=JSON.stringify(items);
  assertNoNewExcludedPublication(before,items,settings.data());
  await assertChannelPublicationAllowed(before,items,async channel=>{const [account,manual]=await Promise.all([tx.get(doc(db,'flixCreatorConsent',channel)),tx.get(doc(db,'flixCreatorOutreach',channel))]);return ['declined','withdrawn'].includes(manual.data()?.state)?{state:'withdrawn'}:account.data()});
  const settled={status:'declined',reviewedAt:serverTimestamp()};
  if(json===snap.data().json){tx.update(request.ref,settled);return {items,rev:base}}
  const rev=base+1;journal(tx,db,snap,uid,'rights');
  tx.set(ref,{json,revision:rev,updatedAt:serverTimestamp()});
  tx.set(doc(db,'flixAutomation','catalogSignal'),{revision:rev,updatedAt:serverTimestamp()});
  tx.update(request.ref,settled);return {items,rev};
 });
 if(sameUser(uid,token))await acceptRightsResult(result,'권리 신고 반려 및 다시 공개 완료 · 공개 버전 '+result.rev);
 }catch(e){if(sameUser(uid,token))status('다시 공개 실패: '+e.message)}finally{publishing=false;if(sameUser(uid,token))$('publish').disabled=false}
}
$('intakeReload').onclick=loadIntake;$('autoHistoryLoad').onclick=loadAutoHistory;

const careReason={'no-new-episode':'확인된 신규 회차 없음','candidate-rejected':'후보가 원본·언어·중복 기준에 맞지 않음','ok':'정상 확인','gap-or-ambiguous':'누락·복수 후보 확인','seed-not-unambiguous':'원본 1화 식별 필요','search-limit':'검색 범위 초과','first-video-unavailable':'1화 재생 상태 확인','registered-series-mismatch':'기존 회차 순서·원본 확인','content-review':'AI 본편 여부 검토','catalog-capacity':'목록 용량 한도 · 관리자 검토','explicit-finale':'원본 완결 표시 확인','standalone':'단독 작품으로 확인','review-only':'관리자 승인 대기','not-eligible':'자동 회차 점검 제외'};
let careReloading=false;
async function syncCareCatalog(report,uid,token){if(!Number.isInteger(report.catalogRevision)||report.catalogRevision<=revision||careReloading)return;if(publishing||hasEditorChanges()||hasCatalogChanges()){status('자동 관리에서 최신 작품 목록을 갱신했습니다. 현재 초안을 보존했습니다. 백업 후 공개 목록을 다시 불러오세요.');return}careReloading=true;try{const snap=await getDocFromServer(doc(db,'flixPublic','catalog')),d=snap.data();if(!sameUser(uid,token)||!d||d.revision<=revision||publishing||hasEditorChanges()||hasCatalogChanges())return;const items=validateCatalog(JSON.parse(d.json));revision=d.revision;acceptQuickCatalog(items);cachePublicValue(CATALOG_CACHE,items);renderHealth(JSON.parse(report.health||'[]'),report.healthAt?.toMillis?.()||0,uid,token);renderCare(report);status('자동 관리 최신 목록 반영 · 버전 '+revision)}catch{if(sameUser(uid,token))status('자동 관리 최신 목록 조회 실패 · 공개 목록을 다시 불러오세요.')}finally{careReloading=false}}
function renderCare(report){
 const root=$('careOverview');if(!root)return;
 const items=getPublishedCatalog(),state=JSON.parse(report.episodeUpdateState||'{}'),audit=state.audit||{},health=JSON.parse(report.health||'[]'),healthRows=new Map(healthSummary(items,health).map(x=>[x.id,x])),active=items.filter(episodeUpdateEligible),good=active.filter(w=>audit[w.sourceChannelId]?.status==='ok'),waiting=active.filter(w=>!audit[w.sourceChannelId]||audit[w.sourceChannelId]?.status==='pending'),problems=items.filter(w=>!w.hidden&&(active.includes(w)&&audit[w.sourceChannelId]?.status==='error'||healthRows.get(w.id)?.limited.length)),reopened=JSON.parse(report.reopenedIds||'[]'),hidden=JSON.parse(report.unavailableHiddenIds||'[]'),restored=JSON.parse(report.unavailableRestoredIds||'[]');
 root.replaceChildren();for(const [label,value] of [['전체 작품',items.length],['후속 회차 검색 대상',active.length],['검색 완료 채널',new Set(good.map(w=>w.sourceChannelId)).size],['검색 대기 작품',waiting.length],['확인 필요',problems.length],['후속 회차 후보',JSON.parse(report.episodeUpdates||'[]').length]]){const card=document.createElement('article'),title=document.createElement('small'),n=document.createElement('strong');title.textContent=label;n.textContent=String(value);card.append(title,n);root.append(card)}
 const events=$('careEvents');events.replaceChildren();for(const [ids,label] of [[reopened,'연재 중으로 변경'],[hidden,'재생이 안 되어 자동으로 숨김'],[restored,'다시 열려서 자동으로 공개']])for(const id of ids){const p=document.createElement('p');p.textContent=label+': '+(items.find(w=>w.id===id)?.title||id);events.append(p)}
 if(!events.children.length)events.textContent='최근 점검에서 자동으로 바뀐 작품이 없습니다.';
}

const node=(tag,text='')=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
const openWork=(id,label,uid,token)=>{const b=node('button',label);b.type='button';b.onclick=()=>{if(sameUser(uid,token)&&selectWorkForEditing(id))showStudio('works')};return b};
// One entry per work, with the three things that can be done about it.
function renderHealth(records,checked,uid,token,held=latestHeld){
 latestHealth=records;latestHealthAt=checked;latestHeld=held;
 const items=getPublishedCatalog(),rows=healthSummary(items,records),limited=rows.filter(x=>x.limited.length),sum=key=>rows.reduce((n,x)=>n+x[key].length,0),root=$('healthList');
 const hidden=unavailableHeld(items,held),names=new Map(items.map(w=>[w.id,w.displayTitle||w.title]));
 document.dispatchEvent(new CustomEvent('operator-counts',{detail:{health:checked?limited.length:null,autohidden:hidden.length}}));
 $('healthReport').textContent='공개 영상 '+rows.reduce((n,x)=>n+x.total,0)+'개 · 재생 안 됨 '+sum('limited')+'개 · 확인 전 '+sum('unknown')+'개 · '+(checked?'최근 확인 '+new Date(checked).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'최신 확인 시각 없음')+(checked&&Date.now()-checked>86400000?' · 점검이 하루 넘게 멈춰 있습니다.':'');
 root.replaceChildren();
 for(const w of limited){
  const article=node('article'),actions=node('div'),watch=node('a','유튜브에서 보기'),hide=node('button','숨기기'),all=w.limited.length===w.total;
  const reasons=new Map();for(const x of w.limited)reasons.set(x.reason,[...(reasons.get(x.reason)||[]),...x.episodes]);
  article.dataset.workId=w.id;article.append(node('strong',names.get(w.id)));
  for(const [reason,episodes] of reasons)article.append(node('p',(all&&reasons.size===1?'전체 '+w.total+'편':episodes.join(', ')+'화')+' · '+reason));
  article.append(node('p',all&&w.limited.every(x=>vanished(x.reason))?'다음 자동 점검에서도 안 열리면 자동으로 숨기고, 다시 열리면 자동으로 공개합니다.':'회차를 눌러 새 주소로 바꾸거나, 순서 · 삭제에서 뺄 수 있습니다.'));
  watch.href='https://www.youtube.com/watch?v='+w.limited[0].videoId;watch.target='_blank';watch.rel='noopener noreferrer';
  hide.type='button';hide.onclick=async()=>{if(!sameUser(uid,token))return;hide.disabled=true;if(!await setWorksHidden([w.id]))hide.disabled=false};
  actions.className='health-actions';actions.append(watch,openWork(w.id,'회차 고치기',uid,token),hide);article.append(actions);root.append(article);
 }
 if(!limited.length)root.append(node('p','재생 안 되는 작품이 없습니다.'));
 const box=$('autoHidden');box.replaceChildren();
 if(hidden.length){
  box.append(node('h3','자동으로 숨긴 작품 '+hidden.length+'편'),node('p','유튜브에서 다시 열리면 자동으로 공개합니다.'));
  for(const w of hidden)box.append(openWork(w.id,names.get(w.id),uid,token));
 }
}
document.addEventListener('operator-published',()=>{if(authorizedUid)renderHealth(latestHealth,latestHealthAt,authorizedUid,epoch)});

window.addEventListener('beforeunload',e=>{if(authorizedUid&&(hasEditorChanges()||hasCatalogChanges()||publishing)){e.preventDefault();e.returnValue=''}});document.addEventListener('studio-draft-state',e=>{const b=$('studioDraft');if(b)b.textContent=e.detail.editing?'작품 편집 미저장':e.detail.draft?'공개 대기':'저장된 공개 목록과 동일'});

const requestedPick=new URLSearchParams(location.search).get('pick')||'',requestedChannel=channelSelection(location.href);if(requestedChannel){const watcher=new MutationObserver(async()=>{if($('workspace').hidden||!authorizedUid)return;watcher.disconnect();const uid=authorizedUid,token=epoch;const clean=new URL(withoutChannelSelection(location.href),location.origin);clean.searchParams.delete('pick');history.replaceState(history.state,'',clean.pathname+clean.search+clean.hash);const selected=await verifyChannelSelection(requestedChannel,async channel=>{const snap=await getDocFromServer(doc(db,'flixCreatorChannels',channel));return snap.exists()?snap.data():null});if(!sameUser(uid,token))return;if(selected.state!=='registered'){if(!$('creatorHandle').value&&!$('links').value)$('lookupStatus').textContent=selected.state==='missing'?'등록되지 않은 이전 채널 선택을 해제했습니다. 새 채널 주소를 입력하세요.':'채널 등록 상태를 확인하지 못했습니다. 필요한 채널을 직접 입력하세요.';return;}if($('creatorHandle').value||$('links').value||!$('lookupHandle').isConnected)return;$('creatorHandle').value='https://www.youtube.com/channel/'+requestedChannel;showStudio('links');if(/^[A-Za-z0-9_-]{11}$/.test(requestedPick))await openPick({channelId:requestedChannel,videoId:requestedPick});else $('lookupHandle').click()});watcher.observe($('workspace'),{attributes:true,attributeFilter:['hidden']});}
const prefilledVideos=new URLSearchParams(location.search).get('videos');if(prefilledVideos&&/^[A-Za-z0-9_-]{11}( [A-Za-z0-9_-]{11}){0,39}$/.test(prefilledVideos)){const watcher=new MutationObserver(()=>{if(!$('workspace').hidden){$('links').value=prefilledVideos;$('advancedLookup').open=true;showStudio('links');watcher.disconnect()}});watcher.observe($('workspace'),{attributes:true,attributeFilter:['hidden']});}
