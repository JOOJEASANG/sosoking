import {publishReports} from './flix-studio-reports.mjs';
import {dispatchCreatorNews} from './flix-creator-news-worker.mjs';
import {checkCreatorReplies} from './flix-creator-replies-worker.mjs';
import {runDaily,dailyPlan} from './flix-operator-daily.mjs';
import {channelRenamePlan,channelNamePatches} from './flix-channel-name-sync.mjs';
import {processConsentWithdrawals} from './flix-consent-withdrawal-worker.mjs';
import {processRightsReports} from './flix-rights-hold.mjs';
import {hideNewlyIdentifiedWithdrawnChannels} from '../public/flix/creator-studio/channel-consent.js';
import {registeredLookupIds,readChannelApprovalRecords,LOOKUP_WAIT} from './flix-admin-lookup.mjs';
import {readLookupRequest} from './flix-cost-reads.mjs';
import {shouldReadScan,compactScan,scanFailed} from './flix-worker-state.mjs';
import {initializeApp,applicationDefault} from 'firebase-admin/app';import {getFirestore,FieldValue,Timestamp} from 'firebase-admin/firestore';import {getAuth} from 'firebase-admin/auth';import {lookupLinks,parseYouTubeLinks} from './flix-link-lookup.mjs';import {validateCatalog} from './flix-catalog-validation.mjs';import {POLICY_VERSION} from './flix-discovery-policy.mjs';import {cleanCuration,metadataFields,originalIds,compilationItems,visibleCompilations,compilationIdentity} from '../public/flix/curation-core.js';import {dispatchPush} from './flix-push-worker.mjs';import {dispatchAdminAlerts} from './flix-admin-alert-worker.mjs';import {rankWorks,retainCompleteRankings,RECOMMENDATION_VERSION} from './flix-recommendations.mjs';import {dayOf} from './flix-stats-core.mjs';import {searchBudget,reserveSearch,trackingSuggestions,shouldScan} from './flix-operations-core.mjs';import {isFullEpisode} from './flix-discovery-policy.mjs';import {hideAgeRestricted} from './flix-auto-publish.mjs';
import {episodeIdentity,seriesLookupResult} from './flix-track-series.mjs';
import {careEligible,careSignature,careSchedule,inspectSeed,carePlan,hideUnavailable,unavailableHeld,keepUnavailableHeld,restoreAvailable,uploadCoverage} from './flix-catalog-care.mjs';
import {tidyCatalog} from './flix-catalog-tidy.mjs';
import {countMembers,memberCountDue} from './flix-member-count.mjs';
import {scanEpisodeUpdates} from './flix-episode-updates.mjs';
import {dailyDiscovery,discoveryDay,unwantedPick} from './flix-daily-discovery.mjs';
import {autoJournal} from './flix-auto-journal.mjs';
import {verticalVideos,verticalVideoIds,youtubeSnapshot,chooseYoutubeSnapshot,publicVideoSignature,YOUTUBE_STATS_REFRESH} from '../public/flix/youtube-counts.js';
const key=process.env.YOUTUBE_API_KEY;initializeApp({credential:applicationDefault(),projectId:'sosoking-481e6'});const db=getFirestore(),lookupRef=db.doc('flixAutomation/lookup'),catalogRef=db.doc('flixPublic/catalog'),reportRef=db.doc('flixAutomation/report'),refreshRef=db.doc('flixAutomation/refresh'),recommendRef=db.doc('flixPublic/recommendations'),curationRef=db.doc('flixAutomation/curation');const timestamp=()=>FieldValue.serverTimestamp();const quotaRef=db.doc('flixAutomation/searchQuota');let quota=null;const scanStateRef=db.doc('flixAutomation/scanState'),signalRef=db.doc('flixAutomation/catalogSignal');let latestScan=null,operationFailed=false;async function saveScanState(report,signalRevision,attempted){const summary=compactScan(report,signalRevision);await scanStateRef.set(summary);latestScan={...summary,attempted};return latestScan;}async function meteredSearch(url){quota=await db.runTransaction(async tx=>{const next=reserveSearch((await tx.get(quotaRef)).data());tx.set(quotaRef,{...next,updatedAt:timestamp()});return searchBudget(next)});return fetch(url,{signal:AbortSignal.timeout(20000)})}
async function authorizedOwner(uid){if(typeof uid!=='string'||!uid||uid.includes('/'))return false;const ok=s=>s.exists&&s.data().enabled!==false;const user=await getAuth().getUser(uid);if(user.disabled)return false;const markers=await Promise.all([db.doc('admins/'+uid).get(),db.doc('flixAdmins/'+uid).get()]);if(markers.some(ok))return true;if(!user.emailVerified||!user.email||user.email.includes('/'))return false;return ok(await db.doc('admins/'+user.email).get())}
// A wrong link is answered in the admin screen; only service problems fail the scheduled run.
const wrongLink=message=>Object.assign(Error(message),{input:true});
const checkLink=fn=>{try{return fn()}catch(e){e.input=true;throw e}};
async function processLookup(){
 const d=await readLookupRequest(db,lookupRef);if(!d)return;
 let result,error,expired=false,input=false;
 try{
  if(!await authorizedOwner(d.owner))throw Error('관리자 권한 없음');
  if(Date.now()-d.requestedAt.toMillis()>LOOKUP_WAIT){expired=true;throw Error('조회 요청 만료. 다시 요청하세요.');}
  if(!key)throw Error('YOUTUBE_API_KEY 설정 필요');
  if(d.links.startsWith('series:')){
   const link=d.links.slice(7),refs=checkLink(()=>parseYouTubeLinks(link));
   if(refs.length!==1||refs[0].type!=='video')throw wrongLink('1화 영상 링크 한 개만 입력하세요.');
   const first=await lookupLinks(link,{key}),seed=first.items[0];
   if(!seed)throw first.rejected[0]?wrongLink(first.rejected[0].reason):Error('1화 영상 조회 실패');
   const settings=cleanCuration((await curationRef.get()).data());
   const initial=checkLink(()=>seriesLookupResult(seed,[],{excluded:settings.excluded}));
   const scan=await searchSeries(seed,initial.series.matchTitle);
   result=checkLink(()=>seriesLookupResult(seed,scan.found,{excluded:settings.excluded,truncated:scan.truncated,rejected:scan.rejected}));
  }else{
   checkLink(()=>parseYouTubeLinks(d.links));
   const resolveChannelExclusions=async channel=>{
    const [cat,approvals]=await Promise.all([catalogRef.get(),readChannelApprovalRecords(channel,['pending','approved','declined'],async(id,cursor,size)=>{let q=db.collection('flixWorkApprovals').where('channelId','==',id).orderBy('__name__').select('channelId','state','expiresAt','work').limit(size);if(cursor)q=q.startAfter(cursor);return q.get()})]);
    if(!cat.exists)throw Error('운영 카탈로그가 없습니다.');
    return registeredLookupIds(validateCatalog(JSON.parse(cat.data().json)),approvals);
   };
   result=await lookupLinks(d.links,{key,searchFetcher:meteredSearch,resolveChannelExclusions,allowExternal:true});
  }
  if(Buffer.byteLength(JSON.stringify(result))>600000)throw Error('조회 결과가 너무 큽니다. 링크를 나누세요.');
 }catch(e){error=String(e.message||'조회 실패').slice(0,300);input=e.input===true}
 await db.runTransaction(async tx=>{
  const current=await tx.get(lookupRef);
  if(current.data()?.id!==d.id||current.data()?.status!=='pending')return;
  tx.set(lookupRef,{owner:d.owner,id:d.id,links:d.links,requestedAt:d.requestedAt,status:error?'error':'done',finishedAt:timestamp(),...(error?{error}:{result:JSON.stringify(result)})});
 });
 // An expired request or a wrong link is a completed queue outcome. Keep its notice in the admin UI,
 // but reserve worker failures for real processing, authorization or API errors.
 if(error){if(!expired&&!input)operationFailed=true;console.log(expired?'Admin lookup expired:':input?'Admin lookup needs another link:':'Admin lookup failed:',error)}
 else console.log('Admin lookup completed:',JSON.stringify({items:result.items?.length||0,rejected:result.rejected?.length||0}));
}
async function searchSeries(seed,title){const ids=new Set();let token;for(let page=0;page<2;page++){const url=new URL('https://www.googleapis.com/youtube/v3/search');for(const [k,v] of Object.entries({part:'snippet',channelId:seed.channelId,q:title,type:'video',videoEmbeddable:'true',safeSearch:'strict',maxResults:'50',order:'date',key,...(token?{pageToken:token}:{})}))url.searchParams.set(k,v);let res;try{res=await meteredSearch(url)}catch(e){throw Error(e.message?.includes('일일 검색 상한')?e.message:'YouTube 검색 연결 실패')}if(!res.ok)throw Error('YouTube 검색 오류 '+res.status);const data=await res.json();for(const x of data.items||[])if(/^[\w-]{11}$/.test(x.id?.videoId||''))ids.add(x.id.videoId);token=data.nextPageToken;if(!token)break;}const found=[],rejected=[],all=[...ids];for(let i=0;i<all.length;i+=50){const x=await lookupLinks(all.slice(i,i+50).join(' '),{key});found.push(...x.items);rejected.push(...x.rejected)}return {found,rejected,truncated:!!token}}
async function healthCheck(items,metadata){const ids=[...new Set(items.flatMap(w=>[...w.episodes,...visibleCompilations(w)].map(e=>e.videoId)))],health=[];for(let i=0;i<ids.length;i+=50){const result=await lookupLinks(ids.slice(i,i+50).join(' '),{key,allowExternal:true});for(const c of result.items)metadata?.set(c.videoId,c);health.push(...result.items.map(x=>({videoId:x.videoId,available:true,...(x.externalOnly?{externalOnly:true}:{}),checkedAt:x.checkedAt})),...result.rejected.map(x=>({videoId:x.videoId,available:false,reason:x.reason,checkedAt:new Date().toISOString()})))}return health}
async function scan(force=false){const [stateSnap,signalSnap]=await Promise.all([scanStateRef.get(),signalRef.get()]);const small=stateSnap.data(),signal=signalSnap.data(),signalRevision=signal?.revision||0;if(!shouldReadScan(small,signal,POLICY_VERSION,Date.now(),force||process.env.FORCE_SCAN==='true',!!key)){latestScan={...small,attempted:false};return latestScan;}const [settingsSnap,reportSnap,snap]=await Promise.all([curationRef.get(),reportRef.get(),catalogRef.get()]);const settings=cleanCuration(settingsSnap.data()),excluded=new Set([...settings.excluded,...settings.held]),previous=reportSnap.data()||{},d=snap.data();if(!d)throw Error('운영 카탈로그가 없습니다. 기존 샘플로 대체하지 않습니다.');const base=d.revision,items=validateCatalog(JSON.parse(d.json));const eligible=[]; /* Manual registration only; health checks still run below. */const signature=JSON.stringify([POLICY_VERSION,careSignature(items)]),videoSignature=publicVideoSignature(items),videoChanged=previous.videoSignature!==videoSignature;const generalDue=!!key&&(!previous.generalAt||Date.now()-previous.generalAt.toMillis()>=YOUTUBE_STATS_REFRESH);if(!videoChanged&&!generalDue&&!shouldScan(previous,signature,Date.now(),force||process.env.FORCE_SCAN==='true',!!key))return saveScanState(previous,signalRevision,false);
if(!key){
 const missing={checkedAt:timestamp(),signature,policyVersion:POLICY_VERSION,state:'api-key-missing',tracked:eligible.length,added:0,episodeChannelsChecked:0,episodeChannelsFailed:0,review:'[]',details:'[]'};
 await reportRef.set(missing,{merge:true});
 return saveScanState({...previous,...missing},signalRevision,true);
}
let renamedChannels=new Map();let countMetadata=null,countCheckedAt=0;let contentReview=[];let enriched=0,next=items,added=0,newWorks=[],ageHidden=[],review=[],details=[];const dueGeneral=videoChanged||generalDue||force||process.env.FORCE_SCAN==='true'||previous.policyVersion!==POLICY_VERSION||!previous.generalAt||Date.now()-previous.generalAt.toMillis()>=YOUTUBE_STATS_REFRESH||previous.state==='partial'&&!!previous.retryAfter;let generalAt=previous.generalAt||null,healthAt=previous.healthAt||null,general=[],health=[],trackSuggestions=[];try{general=[];health=JSON.parse(previous.health||'[]');trackSuggestions=JSON.parse(previous.trackSuggestions||'[]')}catch{}let audit={};try{if(previous.policyVersion===POLICY_VERSION)audit=Object.fromEntries(Object.entries(JSON.parse(previous.careAudit||'{}')).filter(([id,row])=>eligible.some(w=>w.id===id)&&Number.isFinite(row?.at)))}catch{}const selected=careSchedule(eligible,audit,Date.now(),30,force||process.env.FORCE_SCAN==='true');let reopened=[],unavailableHidden=[],restored=[],held={};try{held=JSON.parse(previous.unavailableHeld||'{}')||{}}catch{}const beforeHealth=health;const foundCompilations=[],uploadsByChannel=new Map();let fallbackCount=0;const registered=new Map(),registeredIds=[...new Set(selected.flatMap(w=>w.episodes.map(e=>e.videoId)))];let metadataError='';
 try{for(let i=0;i<registeredIds.length;i+=50){const result=await lookupLinks(registeredIds.slice(i,i+50).join(' '),{key});for(const c of result.items)registered.set(c.videoId,c)}}catch(e){metadataError=String(e.message||'원본 조회 실패').slice(0,150)}
 for(const w of selected){let row;try{
  if(metadataError)throw Error(metadataError);const info=inspectSeed(w,registered);
  if(info.reason)row={id:w.id,reason:info.reason,added:0};
  else{
   const channel=info.seed.channelId;
   if(!uploadsByChannel.has(channel)){try{uploadsByChannel.set(channel,await lookupLinks('https://www.youtube.com/channel/'+channel,{key}))}catch(e){uploadsByChannel.set(channel,{verified:false,items:[],truncated:true,error:String(e.message||'채널 조회 실패').slice(0,100)})}}
   const uploads=uploadsByChannel.get(channel);let found=[...uploads.items],truncated=!uploadCoverage(info,uploads),method='channel-uploads';
   if(truncated&&fallbackCount<7){fallbackCount++;const terms=[info.id.title,...(w.seriesAliases||[])].filter(Boolean).map(x=>x.replace(/[|]/g,' ').trim());const result=await searchSeries(info.seed,[...new Set(terms)].join('|').slice(0,450));found.push(...result.found);truncated=result.truncated;method='channel+search';}
   if(w.seriesPlaylist){try{const playlist=await lookupLinks('https://www.youtube.com/playlist?list='+w.seriesPlaylist,{key});if(playlist.verified&&playlist.items.some(c=>c.videoId===info.seed.videoId&&c.channelId===channel)){found.push(...playlist.items.filter(c=>c.channelId===channel));if(uploadCoverage(info,playlist))truncated=false;}}catch(e){console.log('Optional playlist lookup skipped:',String(e.message||'lookup failed').slice(0,120))}}
   found=[...new Map(found.map(c=>[c.videoId,c])).values()];foundCompilations.push(...found.filter(c=>compilationIdentity(c.title)&&info.keys.has(compilationIdentity(c.title).key)));
   const plan=carePlan(next,w.id,registered,found,{excluded:[...excluded],truncated,requireAdminReview:true});next=plan.items;added+=plan.added;review.push(...plan.review);if(plan.reopened)reopened.push(w.id);
   row={id:w.id,reason:plan.reason,added:plan.added,method,reviewCount:plan.review.length,rejections:plan.rejections||{}};
  }
 }catch(e){row={id:w.id,reason:String(e.message||'scan failed').slice(0,150),added:0}}
 details.push(row);audit[w.id]={at:Date.now(),reason:row.reason,added:row.added,method:row.method||'metadata',reviewCount:row.reviewCount||0,rejections:row.rejections||{}};
 }
 console.log('Episode tracking:',JSON.stringify({eligible:eligible.length,selected:selected.length,channels:uploadsByChannel.size,fallbackSearches:fallbackCount,added,results:details}));

let conflict=false,restoring=new Set();
if(dueGeneral){
 try{const metadata=new Map();countCheckedAt=Date.now();const watched=new Set(unavailableHeld(next,held).map(w=>w.id));health=await healthCheck(next.filter(w=>!w.hidden||watched.has(w.id)),metadata);countMetadata=metadata;healthAt=timestamp();if(restoreAvailable(next,health,held,{blocked:[...excluded]}).restored.length){const rights=await db.collection('flixSubmissions').where('kind','==','report_rights').limit(500).get();if(rights.size<500){const back=restoreAvailable(next,health,held,{blocked:[...excluded],reports:rights.docs.map(d=>d.data()).filter(r=>r.status!=='declined')});next=back.items;restored=back.restored;restoring=new Set(restored)}}const restricted=hideAgeRestricted(next,health);if(JSON.stringify(next)!==JSON.stringify(restricted.items))enriched++;next=restricted.items;ageHidden=restricted.hidden;const unavailable=hideUnavailable(next,health,beforeHealth);next=unavailable.items;unavailableHidden=unavailable.hidden;if(unavailable.skipped)console.log('Automatic hiding skipped: too many works at once',unavailable.skipped);next=next.map(w=>{if(w.hidden)return w;let changed=false;const episodes=w.episodes.map(e=>{const c=metadata.get(e.videoId);if(!c||Boolean(e.externalOnly)===Boolean(c.externalOnly))return e;changed=true;const updated={...e};if(c.externalOnly)updated.externalOnly=true;else delete updated.externalOnly;return updated});if(!changed)return w;enriched++;return {...w,episodes}});const blockedAlt=new Set(health.filter(x=>x.available===false||x.externalOnly===true).map(x=>x.videoId));next=next.map(w=>{if(!visibleCompilations(w).some(c=>blockedAlt.has(c.videoId)))return w;enriched++;return {...w,compilations:compilationItems(w).map(c=>blockedAlt.has(c.videoId)?{...c,hidden:true}:c)}});next=next.map(work=>{const c=metadata.get(work.episodes[0].videoId);if(!c||work.hidden)return work;const info=metadataFields(c),patch={};if(info.season!==undefined&&work.season===undefined)patch.season=info.season;if(info.sourceChannelId&&work.sourceChannelId===undefined&&c.creator===work.creator)patch.sourceChannelId=info.sourceChannelId;if(info.sourceSynopsis!==work.sourceSynopsis)patch.sourceSynopsis=info.sourceSynopsis;if(!Object.keys(patch).length)return work;enriched++;const updated={...work,...patch};if(updated.sourceSynopsis===undefined)delete updated.sourceSynopsis;return updated});const rename=channelRenamePlan(next,metadata);renamedChannels=rename.names;next=rename.items;enriched+=renamedChannels.size;contentReview=next.filter(w=>!w.hidden).flatMap(w=>{const rows=[...new Set(w.episodes.map(e=>e.videoId))].flatMap(id=>{const c=metadata.get(id);return c&&(c.nonOriginal===true||c.aiEvidence===false)?[{videoId:id,reason:c.nonOriginal?'요약·리뷰 영상 의심':'AI 제작 근거 부족'}]:[]});return rows.length?[{id:w.id,rows:rows.slice(0,10)}]:[]}).slice(0,100);trackSuggestions=trackingSuggestions(next,metadata,episodeIdentity,isFullEpisode)}catch(e){details.push({id:'health',reason:String(e.message||'재생 상태 검사 실패').slice(0,150)})}
 general=[];if(countMetadata)generalAt=timestamp();

}
if(added||newWorks.length||ageHidden.length||unavailableHidden.length||restored.length||enriched){
 let committedNext=next;
 await db.runTransaction(async tx=>{const [latest,latestSettings]=await Promise.all([tx.get(catalogRef),tx.get(curationRef)]);if(JSON.stringify(cleanCuration(latestSettings.data()))!==JSON.stringify(settings)||(latest.data()?.revision||0)!==base||latest.data()?.json!==d?.json){conflict=true;return}const safe=await hideNewlyIdentifiedWithdrawnChannels(items,next,async channel=>{const [account,manual]=await Promise.all([tx.get(db.doc('flixCreatorConsent/'+channel)),tx.get(db.doc('flixCreatorOutreach/'+channel))]);return ['declined','withdrawn'].includes(manual.data()?.state)?{state:'withdrawn'}:account.data()});const json=JSON.stringify(validateCatalog(safe));if(Buffer.byteLength(json)>700000)throw Error('Catalog size limit');const journal=autoJournal(items,safe);const namePatches=await channelNamePatches(db,tx,renamedChannels);committedNext=safe;tx.set(catalogRef,{json,revision:base+1,updatedAt:timestamp()});for(const [ref,patch] of namePatches)tx.set(ref,patch,{merge:true});if(journal.entries.length||journal.skipped)tx.set(db.doc('flixAutoHistory/'+String(base+1)),{revision:base+1,day:dayOf(),createdAt:timestamp(),count:journal.entries.length,skipped:journal.skipped,json:JSON.stringify(journal.entries)})});
 if(!conflict)next=committedNext;
}
// A creator's withdrawal is read inside the transaction and wins over reopening.
restored=conflict?[]:restored.filter(id=>next.some(w=>w.id===id&&!w.hidden));
if(!conflict)held=Object.fromEntries(Object.entries(keepUnavailableHeld(next,held,unavailableHidden)).filter(([id])=>!restoring.has(id)));
if(dueGeneral||newWorks.length||ageHidden.length||unavailableHidden.length||restored.length){try{await updateRecommendations(conflict?items:next,!!(newWorks.length||ageHidden.length||unavailableHidden.length||restored.length)&&!conflict,countMetadata?youtubeSnapshot(conflict?items:next,countMetadata,countCheckedAt):null,videoChanged,countMetadata)}catch(e){details.push({id:'recommendations',reason:String(e.message||'추천 갱신 실패').slice(0,150)})}}
if(conflict)for(const work of selected)delete audit[work.id];
const publicItems=conflict?items:next;
let episodeUpdateState={},episodeUpdates=[];
try{episodeUpdateState=JSON.parse(previous.episodeUpdateState||'{}')}catch{}
try{episodeUpdates=JSON.parse(previous.episodeUpdates||'[]')}catch{}
const updateResult=await scanEpisodeUpdates(publicItems,episodeUpdateState,episodeUpdates,{
 blocked:[...excluded],
 reserve:state=>reportRef.set({episodeUpdateState:JSON.stringify(state)},{merge:true}),
 lookup:channel=>lookupLinks('https://www.youtube.com/channel/'+channel,{key,allowExternal:true,skipVideoIds:[...publicItems.flatMap(originalIds),...excluded]})
});
if(updateResult.failed)details.push({id:'episode-updates',reason:'후속 회차 채널 '+updateResult.failed+'개 조회 실패'});
console.log('Review-only episode updates:',JSON.stringify({eligible:updateResult.eligible,channels:updateResult.channels,checked:updateResult.checked,failed:updateResult.failed,candidates:updateResult.rows.length,used:updateResult.state.used}));
let discoveryState={},dailyRows=[];
try{discoveryState=JSON.parse(previous.dailyDiscoveryState||'{}');dailyRows=JSON.parse(previous.review||'[]').filter(c=>c.recommendationReason);}catch{}
if(process.env.FLIX_DAILY_DISCOVERY==='true'&&publicItems.length){
 const result=await dailyDiscovery({works:publicItems,settings,previous:discoveryState,
  reserve:state=>reportRef.set({dailyDiscoveryState:JSON.stringify(state),review:'[]'},{merge:true}),
  search:async q=>{const url=new URL('https://www.googleapis.com/youtube/v3/search');for(const [k,v] of Object.entries({part:'snippet',q,type:'video',videoEmbeddable:'true',safeSearch:'strict',maxResults:'25',order:'relevance',relevanceLanguage:'ko',regionCode:'KR',publishedAfter:new Date(Date.now()-90*86400000).toISOString(),key}))url.searchParams.set(k,v);
   const res=await meteredSearch(url);if(!res.ok)throw Error('YouTube 검색 오류 '+res.status);return (await res.json()).items?.map(x=>x.id?.videoId)||[];},
  lookup:async ids=>(await lookupLinks(ids.join(' '),{key})).items});
 if(result){discoveryState=result.state;dailyRows=result.rows;}
}
const discoveryRegistered=new Set([...publicItems.flatMap(originalIds),...excluded]);
dailyRows=discoveryState.day===discoveryDay()?dailyRows.filter(c=>!discoveryRegistered.has(c.videoId)&&!unwantedPick(c)).slice(0,3):[];
console.log('Daily discovery:',JSON.stringify({day:discoveryState.day||null,status:discoveryState.status||null,count:dailyRows.length}));
const retryable=details.some(x=>x.id==='general'||x.id==='health'||x.id==='recommendations'||/검색 오류|API 오류|연결 실패|일일 검색 상한/.test(x.reason));const partial=details.some(x=>x.id==='general'||x.id==='health'||x.id==='recommendations'||!['ok','gap-or-ambiguous','seed-not-unambiguous','search-limit','first-video-unavailable','tracking-disabled','registered-series-mismatch','explicit-finale','not-eligible','review-only','standalone','content-review','catalog-capacity','no-new-episode','candidate-rejected'].includes(x.reason));const pendingCatalogChange=JSON.stringify([POLICY_VERSION,careSignature(conflict?items:next)])!==signature;if(!dueGeneral){try{contentReview=JSON.parse(previous.contentReview||'[]')}catch{}}const report={videoSignature:countMetadata?publicVideoSignature(conflict?items:next):(previous.videoSignature||''),contentReview:JSON.stringify(contentReview),catalogRevision:base+Number(!conflict&&Boolean(added||newWorks.length||ageHidden.length||unavailableHidden.length||restored.length||enriched)),pendingCatalogChange,checkedAt:timestamp(),signature,policyVersion:POLICY_VERSION,state:conflict?'conflict':partial?'partial':'ok',...(retryable?{retryAfter:Timestamp.fromMillis(Date.now()+3600000)}:{}),tracked:eligible.length,scannedWorks:selected.length,scannedChannels:uploadsByChannel.size,fallbackSearches:fallbackCount,added:conflict?0:added,autoWorks:conflict?0:newWorks.length,autoWorkDetails:JSON.stringify(conflict?[]:newWorks),ageHidden:conflict?0:ageHidden.length,ageHiddenIds:JSON.stringify(conflict?[]:ageHidden),careAudit:JSON.stringify(Object.fromEntries(Object.entries(audit).sort((a,b)=>b[1].at-a[1].at).slice(0,1000))),reopenedIds:JSON.stringify(conflict?[]:reopened),unavailableHiddenIds:JSON.stringify(conflict?[]:unavailableHidden),unavailableRestoredIds:JSON.stringify(restored),unavailableHeld:JSON.stringify(held),candidateCount:updateResult.rows.length,episodeChannelsChecked:updateResult.checked,episodeChannelsFailed:updateResult.failed,episodeUpdateState:JSON.stringify(updateResult.state),episodeUpdates:JSON.stringify(updateResult.rows),episodeUpdateEligible:updateResult.eligible,episodeUpdateChannels:updateResult.channels,trackSuggestions:JSON.stringify(trackSuggestions.slice(0,100)),...(quota?{searchQuota:quota}:previous.searchQuota?{searchQuota:previous.searchQuota}:{}),dailyDiscoveryState:JSON.stringify(discoveryState),review:JSON.stringify(dailyRows),details:JSON.stringify(details),general:JSON.stringify(general.slice(0,80)),health:JSON.stringify(health.slice(0,3000)),...(generalAt?{generalAt}:{}),...(healthAt?{healthAt}:{})};await reportRef.set(report);return saveScanState(report,signalRevision,true);}
async function updateRecommendations(items,force=false,sourceStats=null,videoChanged=false,metadata=null){
 const old=(await recommendRef.get()).data();
 if(sourceStats){
  const published=JSON.parse(publicVideoSignature(items)).length;
  console.log('YouTube statistics coverage:',JSON.stringify({collected:sourceStats.rows.length,published,
   withViews:sourceStats.rows.filter(r=>r[1]!==null).length,withLikes:sourceStats.rows.filter(r=>r[2]!==null).length}));
  if(published&&!sourceStats.rows.length){
   console.log('No public YouTube counts available. Keeping the last collection time.');
   sourceStats=null;
  }
 }
 let ranking=null;
 if(force||old?.version!==RECOMMENDATION_VERSION||!old.updatedAt||Date.now()-old.updatedAt.toMillis()>=YOUTUBE_STATS_REFRESH){
  let rows=null,monthRows=null;
  const today=dayOf();
  try{
   const snapshot=await db.collection('flixViewerWorkDays').where('day','>=',today-29).where('day','<=',today).limit(1001).get();
   if(snapshot.size<=1000){
    monthRows=snapshot.docs.map(d=>d.data());rows=monthRows.filter(x=>x.day>=today-6);
   }else{
    console.log('Monthly ranking read cap reached');
    const weekly=await db.collection('flixViewerWorkDays').where('day','>=',today-6).where('day','<=',today).limit(1001).get();
    if(weekly.size<=1000)rows=weekly.docs.map(d=>d.data());
    else console.log('Weekly ranking read cap reached');
   }
  }catch{console.log('Recommendation watch metrics unavailable; using editorial order')}
  const now=Date.now();
  ranking=retainCompleteRankings(rankWorks(items,rows,now,monthRows),items,old,rows,monthRows,now);
 }
 if(!ranking&&!sourceStats)return;
 // A manual refresh may have finished while the worker was reading viewing history.
 await db.runTransaction(async tx=>{
  const current=(await tx.get(recommendRef)).data();
  const chosen=chooseYoutubeSnapshot(current?.youtubeStats,sourceStats,Date.now(),{videoChanged});
  const youtubeStats=chosen?JSON.stringify(chosen):null;
  const saved=verticalVideoIds(current?.verticalVideos),vertical=metadata?verticalVideos(items,metadata,saved):saved;
  const verticalChanged=JSON.stringify(vertical)!==JSON.stringify(saved);
  if(!ranking&&!verticalChanged&&(!youtubeStats||youtubeStats===current?.youtubeStats))return;
  const patch=ranking?{...ranking,updatedAt:timestamp()}:{};
  if(youtubeStats!==null)patch.youtubeStats=youtubeStats;
  if(verticalChanged)patch.verticalVideos=vertical;
  tx.set(recommendRef,patch,{merge:true});
 });
}
async function processRefresh(){
 const req=(await refreshRef.get()).data();if(!req||req.status!=='pending')return false;
 let error='',count=0,expired=false;
 try{
  if(!await authorizedOwner(req.owner))throw Error('관리자 권한 없음');
  // Scheduled runs are often several hours apart, so a request waits for the next one.
  if(Date.now()-req.requestedAt.toMillis()>12*3600000){expired=true;throw Error('점검 요청 만료');}
  if(!key)throw Error('YouTube API 키 필요');
  const result=await scan(true);
  if(result.episodeChannelsFailed)throw Error('후속 회차 채널 '+result.episodeChannelsFailed+'개 조회 실패. 운영 상태에서 확인하세요.');
  if(!result.attempted||result.state!=='ok')throw Error('점검을 끝내지 못했습니다. 실행 기록을 확인하세요.');
  count=result.candidateCount;
 }catch(e){error=String(e.message||'점검 실패').slice(0,300)}
 await db.runTransaction(async tx=>{
  const now=(await tx.get(refreshRef)).data();
  if(now?.id!==req.id||now.status!=='pending')return;
  tx.set(refreshRef,{owner:req.owner,id:req.id,requestedAt:req.requestedAt,status:error?'error':'done',finishedAt:timestamp(),...(error?{error}:{count})});
 });
 if(error&&!expired)operationFailed=true;
 if(expired)console.log('Admin refresh expired:',error);
 // A discarded refresh did not scan anything; let the regular schedule run.
 return !expired;
}
try{const count=await processConsentWithdrawals(db,timestamp);if(count)console.log('Creator public suspension processed:',count)}catch(e){operationFailed=true;console.error('Creator suspension failed:',String(e.code||e.message||'unknown').slice(0,120))}
try{const r=await processRightsReports(db,timestamp);if(r.held||r.review)console.log('Rights reports processed:',JSON.stringify(r))}catch(e){operationFailed=true;console.error('Rights hold failed:',String(e.code||e.message||'unknown').slice(0,120))}
try{if(await tidyCatalog(db,timestamp))console.log('Catalog correction applied: sequel joined to its work.')}catch(e){operationFailed=true;console.error('Catalog correction failed:',String(e.code||e.message||'unknown').slice(0,120))}
await processLookup();if(!await processRefresh())await scan();
// A full report replaces the previous one together with this state, so both are written again after it.
if(memberCountDue(latestScan?.membersAt)){
 try{const members=await countMembers(getAuth());await reportRef.set({members},{merge:true});await scanStateRef.set({membersAt:members.at},{merge:true});console.log('Member totals updated.')}
 catch(e){console.log('Member count failed:',String(e.code||'unknown').slice(0,100))}
}
if(process.env.FLIX_PUSH_ENABLED==='true'){try{const snap=await catalogRef.get(),d=snap.data();if(d)await dispatchPush(db,validateCatalog(JSON.parse(d.json)),d.revision)}catch(e){operationFailed=true;console.log('Push worker failed:',String(e.code||e.message||'unknown').slice(0,120))}}
// Only scheduled runs perform housekeeping. Cache the day on the existing small scan state.
try{
 if(process.env.GITHUB_EVENT_NAME==='schedule'&&latestScan&&dailyPlan(Date.now(),{day:latestScan.operationsDay}).due){
  const now=Date.now();
  try{await publishReports(db,now)}catch(e){console.error('Creator weekly report failed',e.code||'unknown');operationFailed=true}
  if(await runDaily(db,authorizedOwner,now))await scanStateRef.set({operationsDay:dailyPlan(now).day},{merge:true});
 }
}catch(e){operationFailed=true;console.error('Daily operations failed',e.code||'unknown')}
try{await dispatchCreatorNews(db)}catch(e){console.log('Creator answer check failed:',String(e.code||'unknown').slice(0,100))}
try{const r=await checkCreatorReplies(db,{key,timestamp});if(r)console.log('Creator replies:',JSON.stringify(r))}catch(e){console.log('Creator reply check failed:',String(e.code||e.message||'unknown').slice(0,100))}
try{await dispatchAdminAlerts(db,authorizedOwner)}catch(e){console.log('Admin notification check failed:',String(e.code||'unknown').slice(0,100))}
const result=latestScan||{};
const logTime=value=>value?.toDate?.().toISOString()||null;
console.log('Collection report:',JSON.stringify({policyVersion:result.policyVersion||null,state:result.state||null,scanned:result.attempted===true,candidates:result.candidateCount??0,episodeUpdateEligible:result.episodeUpdateEligible??0,episodeChannelsChecked:result.episodeChannelsChecked??0,episodeChannelsFailed:result.episodeChannelsFailed??0,tracked:result.tracked??0,scannedWorks:result.scannedWorks??0,scannedChannels:result.scannedChannels??0,fallbackSearches:result.fallbackSearches??0,added:result.added??0,autoWorks:result.autoWorks??0,ageHidden:result.ageHidden??0,checkedAt:logTime(result.checkedAt),generalAt:logTime(result.generalAt),searchQuota:result.searchQuota||null,trackingSuggestions:result.trackingSuggestions||0}));
if(operationFailed||(result.attempted&&scanFailed(result))){
 console.error('::error::수집 또는 관리자 요청 처리에 실패했습니다. 관리자 대시보드와 작업 로그를 확인하세요.');
 process.exitCode=1;
}
