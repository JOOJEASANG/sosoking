import {classificationText} from '../public/flix/classification.js';
import {mountAdminAlerts,setAdminAlertBadge,totalAlertCount} from './flix-admin-alert-ui.mjs';
import {creatorTabs,normalizeCreatorTab,ownedPublicWorks,creatorWorkMetrics,creatorBrandName} from '../public/flix/creator-studio/workspace-core.js';
import {readCastPhotos,readRecommendations,readPublicCatalog} from './flix-public-cloud.mjs';
import {channelSelection,withoutChannelSelection} from '../public/flix/channel-selection.js';
import {mountChannelConsent,mountConsentEntry,mountCreatorNotice,consentTermsVersion,consentStatus} from '../public/flix/creator-studio/channel-consent.js';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {getAuth,GoogleAuthProvider,signInWithPopup,signInWithEmailAndPassword,signOut,onAuthStateChanged} from 'firebase/auth';
import {getFirestore,doc,getDocFromServer,getDocsFromServer,collection,query,where,limit,orderBy,documentId,startAfter,setDoc,deleteDoc,serverTimestamp,runTransaction} from 'firebase/firestore';
import {firebaseApp} from './flix-firebase-client.mjs';
import {memberApp,sharedSiteSession,signOutSiteSessions,hasAdminAccess} from './flix-admin-session.mjs';
import {creatorChannel} from './flix-approval-plan.mjs';
import {outreachStates,outreachMethods,outreachEmailHtml,officialChannelLink,mailDraft,defaultOutreachTemplate,recommendedOutreachTemplate,validateOutreachTemplate,registeredChannelNotice,validateManualConsent} from './flix-creator-outreach.mjs';
import {accountNumber,resolveCreatorLink,ownerComment,resolveClaimChannel} from './flix-reply-verification.mjs';
import {mountCreatorBoard,channelHide,forgetHidden} from './flix-creator-board.mjs';
import {claimAddress} from './flix-creator-rows.mjs';
import {leaveStudio,mountLeave} from './flix-creator-leave.mjs';
import {mountInvitation,readInvitation} from './flix-creator-invite.mjs';
import {mountWorkRegister} from './flix-creator-works.mjs';
import {mountRatings} from './flix-creator-ratings.mjs';
import {readQuickConsentConfig,mountQuickConsent} from '../public/flix/creator-studio/quick-consent.js';
import {readChannelDescription} from '../public/flix/creator-studio/channel-description.js';
import {sendTicket,profileInputs,requestPanel,adminRequest,editorialPanel} from './flix-studio-requests.mjs';
import {loadCreatorNews,markCreatorNews,forgetCreatorNews,showCreatorNews,mountCreatorPush} from './flix-creator-news.mjs';
import {mountPromotion,renderReport} from '../public/flix/creator-studio/promotion.js';
import {submitWork} from './flix-intake-client.mjs';
import {feedbackCategories,feedbackStates,feedbackOpen} from '../public/flix/creator-studio/feedback.js';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),mode=params.get('mode'),id=params.get('id'),root=$('body');
const el=(tag,t)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;return x},status=t=>$('status').textContent=t,link=(t,url)=>{const a=el('a',t);a.href=url;return a},btn=(t,fn)=>{const b=el('button',t);b.type='button';b.onclick=fn;return b};
const states={pending:'승인 대기',approved:'제작자 동의 완료',declined:'거절',published:'공개 완료',cancelled:'취소',reviewed:'검토 완료'};
const tabsByName={services:'flixStudioRequests',claims:'flixCreatorClaims',profiles:'flixCreatorDrafts',channels:'flixCreatorChannels',outreach:'flixCreatorOutreach',approvals:'flixWorkApprovals',feedback:'flixCreatorFeedback',roles:'flixCreatorRoles',consent:'flixCreatorConsent'};const applyVideo=/^[A-Za-z0-9_-]{11}$/.test(params.get('apply')||'')?params.get('apply'):'',applying=!!applyVideo||params.get('apply')==='1',invite=location.hash.match(/^#invite=([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/)?.[1]||'';let scope=channelSelection(location.href);let preview=false,adminPreview=false;const previewRole={enabled:true,name:'예시 AI 스튜디오',channelId:'UC'+'a'.repeat(22)};const previewWorks=[{id:'preview-only',title:'예시 작품 · 새로운 세계',creator:previewRole.name,genre:'판타지·드라마',sourceChannelId:previewRole.channelId,episodes:[{number:1,title:'1화 · 새로운 시작',videoId:'aaaaaaaaaaa'},{number:2,title:'2화 · 새로운 만남',videoId:'bbbbbbbbbbb'}]}];const previewSnapshot=data=>({data:()=>data,exists:()=>!!data});let stopCreatorAlerts=null;let db,auth,epoch=0,admin=false,activeAdminTab=recordTab(params.get('tab')),boardGroup=params.get('tab')||'';let approvalFilter='all';const profileKeys=['name','bio','tools','noteTitle','note','news','channel','video'];const creatorHome='/creator-studio/approval/',adminHome='/admin/creators/';
function markState(card,state){const tag=el('span',states[state]||state);tag.className='state-label';tag.dataset.state=state;card.prepend(tag)}
function tone(button,kind='primary'){button.dataset.tone=kind;return button}
function showWork(card,w){card.append(el('h2',w.displayTitle||w.title),el('p',[w.creator,classificationText(w),w.status,w.episodes.length+'회','몰아보기 '+(w.compilations?.length||0)+'개'].join(' · ')),el('p',w.description));const list=el('ol');for(const [i,e] of [...w.episodes,...(w.compilations||[])].entries()){const row=el('li',i<w.episodes.length?(i+1)+'회 · ':'몰아보기 · ');if(/^[A-Za-z0-9_-]{11}$/.test(e.videoId)){const a=link(e.title,'https://www.youtube.com/watch?v='+e.videoId);a.target='_blank';a.rel='noopener noreferrer';row.append(a)}list.append(row)}card.append(list)}
async function action(b,fn){b.disabled=true;try{await fn()}catch(e){status(e.message||'처리 실패')}finally{b.disabled=false}}
function creatorTab(){return normalizeCreatorTab(new URLSearchParams(location.search).get('tab'))}
function creatorUrl(tab,showPreview=false){tab=normalizeCreatorTab(tab);const q=new URLSearchParams();if(tab!=='works')q.set('tab',tab);if(scope)q.set('channel',scope);if(showPreview)q.set('preview','creator');return creatorHome+(q.size?'?'+q.toString():'')}
function previewUrl(tab){return adminPreview?adminHome+'?preview=creator&tab='+tab:creatorUrl(tab,true)}
function setCreatorBrand(role=null){const brand=$('workspaceCreatorBrand');$('workspaceCreatorName').textContent=creatorBrandName(role);brand.href=preview?previewUrl('works'):creatorUrl('works');}
function creatorNav(tab,role){setCreatorBrand(role);const guide=document.querySelector('.creator-rights-access a[href^="/for-creators/"]');if(guide)guide.href='/for-creators/#'+(tab==='consent'?'stop':tab);const rights=document.querySelector('.creator-rights-access a[href*="tab=consent"]');if(rights){rights.href=preview?previewUrl('consent'):creatorUrl('consent');if(tab==='consent')rights.setAttribute('aria-current','page');else rights.removeAttribute('aria-current')}const nav=$('creatorWorkspaceNav');nav.replaceChildren();nav.hidden=false;for(const [key,label,path] of creatorTabs){const a=link('',preview?previewUrl(key):creatorUrl(key)),svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),shape=document.createElementNS('http://www.w3.org/2000/svg','path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');shape.setAttribute('d',path);svg.append(shape);a.append(svg,el('span',label));if(key===tab)a.setAttribute('aria-current','page');a.onclick=e=>{if(e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||adminPreview)return;e.preventDefault();void navigateCreator(key,a.href)};nav.append(a)}}
function studioContext(user,version,role){
 return {db,user,role,active:()=>version===epoch&&!preview&&auth.currentUser?.uid===user.uid,
  reload:async()=>{if(version!==epoch)return;root.replaceChildren();await creatorFeedback(user,version);status('요청 내역을 업데이트했습니다.')}};
}
async function creatorFeedback(user,version){
 const role=preview?previewSnapshot(previewRole):await getDocFromServer(doc(db,'flixCreatorRoles',user.uid));if(version!==epoch)return;root.hidden=false;if(!role.data()?.enabled){await claim(user,version);return}creatorNav('feedback',role.data());
 const ref=preview?null:doc(db,'flixCreatorFeedback',user.uid),record=preview?{category:'feature',title:'작품별 통계 기능 제안',body:'작품별 시청 현황을 쉽게 확인할 수 있으면 좋겠습니다.',state:'reviewing',reply:'검토 중인 예시 요청입니다.'}:(await getDocFromServer(ref)).data();if(version!==epoch)return;
 const works=preview?previewWorks:ownedPublicWorks(await readPublicCatalog().catch(()=>[])||[],role.data().channelId);
 if(version!==epoch)return;
 requestPanel(root,studioContext(user,version,role.data()),works,record,preview);

}
function creatorOverview(role,works,user){const summary=el('div');summary.className='creator-work-summary';const metrics=[['공개 작품',works.length+'개'],['공개 회차',works.reduce((n,w)=>n+w.episodes.length,0)+'회'],['몰아보기',works.reduce((n,w)=>n+(w.compilations||[]).filter(c=>!c.hidden).length,0)+'개']];for(const [label,value] of metrics){const item=el('div');item.append(el('span',label),el('strong',value));summary.append(item)}const wrap=el('section');wrap.className='creator-overview';wrap.append(summary);return wrap}
async function mountConsentPanel(user,version,role,tab='works'){
 if(!preview&&scope&&scope!==role.channelId){mountCreatorNotice(root);root.append(el('p','선택한 채널과 로그인한 제작자의 인증 채널이 다릅니다. 해당 채널은 공개 해제 요청으로 접수할 수 있습니다.'),link('선택 채널 공개 해제 요청','/rights/?channel='+encodeURIComponent(scope)),link('내 채널 동의·철회 관리',creatorHome+'?tab=consent'));return}
 const ref=preview?null:doc(db,'flixCreatorConsent',role.channelId);
 const record=preview?null:(await getDocFromServer(ref)).data();if(version!==epoch)return;if(!preview&&record?.uid&&record.uid!==user.uid){root.append(el('p','이 채널의 동의 기록은 자동 인증으로 관리됩니다. 다시 인증하여 동의 또는 철회해 주세요.'),link('YouTube 채널 자동 인증',creatorUrl('consent')),link('로그인 없이 공개 해제 요청','/rights/?channel='+encodeURIComponent(role.channelId)));return}
 const reload=async()=>{if(version!==epoch)return;root.replaceChildren();await consent(user,version,tab)};
 async function change(state){
  if(preview||version!==epoch||auth.currentUser?.uid!==user.uid)throw Error('로그인 및 채널 인증을 확인하세요.');
  await runTransaction(db,async tx=>{const fresh=await tx.get(ref),old=fresh.data();if(version!==epoch||auth.currentUser?.uid!==user.uid)throw Error('로그인 변경');if(state==='agreed'&&old?.state==='agreed'||state==='withdrawn'&&old?.state==='withdrawn'||state==='agreed'&&old?.state==='withdrawn'&&!old.processedAt)throw Error('동의 상태가 변경되었습니다. 새로고침하세요.');tx.set(ref,{channelId:role.channelId,uid:user.uid,name:role.name,state,termsVersion:consentTermsVersion,agreedAt:state==='agreed'?serverTimestamp():old?.agreedAt||null,updatedAt:serverTimestamp(),processedAt:null})});
  await reload();if(version===epoch)status(state==='agreed'?'작품 소개 및 시청 제공 동의 완료':'공개 중단 요청 접수 · 자동 처리 대기 중입니다.');
 }
 mountChannelConsent(root,{record,preview,channelName:role.name,channelId:preview?scope:role.channelId,save:()=>change('agreed'),withdraw:()=>change('withdrawn')});
}
async function applyConsentWithdrawal(snap,version){
 if(!admin||preview||version!==epoch)throw Error('관리자 권한 필요');const channel=snap.id;
 if(!confirm('이 채널의 현재 공개 작품을 모두 숨기고 동의 철회 요청을 처리할까요? 작품 정보는 삭제하지 않습니다.'))return;
 const result=await runTransaction(db,async tx=>{
  const fresh=await tx.get(snap.ref);
  if(!admin||preview||version!==epoch)throw Error('로그인 변경');
  if(fresh.data()?.state!=='withdrawn'||fresh.data()?.processedAt||!fresh.data()?.updatedAt.isEqual(snap.data().updatedAt))throw Error('철회 상태가 변경되었습니다. 새로고침하세요.');
  const hide=await channelHide(tx,db,channel);hide.write();
  tx.set(snap.ref,{processedAt:serverTimestamp()},{merge:true});return hide;
 });
 if(version===epoch){forgetHidden(result);status('동의 철회 처리 완료 · 공개 작품 '+result.count+'개 숨김');await listAdmin(version)}
}
async function creatorDashboard(user,version,tab='stats'){
 const role=preview?previewSnapshot(previewRole):await getDocFromServer(doc(db,'flixCreatorRoles',user.uid));if(version!==epoch)return;root.hidden=false;if(!role.data()?.enabled){await claim(user,version);return}
 creatorNav(tab,role.data());const channel=role.data().channelId;const panel=el('section');panel.className='creator-stats-panel';root.append(panel);panel.append(el('h2','YouTube 원본 통계'));
 let works=null;try{const items=preview?previewWorks:await readPublicCatalog();if(version!==epoch)return;if(!Array.isArray(items))throw Error('catalog');works=ownedPublicWorks(items,channel)}catch{if(preview)works=previewWorks;else if(version===epoch)panel.append(el('p','작품 목록을 확인하지 못했습니다. 새로고침하세요.'))}if(version!==epoch)return;
 panel.append(el('p','YouTube 원본 전체 누적 조회수와 좋아요입니다. 소소킹을 통해 발생한 조회수만 따로 집계한 값은 아닙니다.'));
 if(!works)return;
 const sample={at:Date.now(),rows:[['aaaaaaaaaaa',1420,86],['bbbbbbbbbbb',980,52]]};const stats=preview?sample:(await readRecommendations().catch(()=>null))?.youtubeStats;if(version!==epoch)return;
 const {at,rows}=creatorWorkMetrics(works,stats);
 panel.append(el('p',preview?'예시 통계 · 실제 수치가 아닙니다.':at?'최근 집계: '+new Date(at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'최근 원본 통계가 없거나 만료되었습니다.'));
 const list=el('div');list.className='creator-stat-rows';for(const row of rows){const card=el('article');card.append(el('h3',row.title),el('p','조회수 '+(row.views===null?'확인 중':row.views.toLocaleString('ko-KR')+'회')+' · '+row.viewCoverage+'/'+row.originals+'개 원본 확인'),el('p','좋아요 '+(row.likes===null?'확인 중':row.likes.toLocaleString('ko-KR')+'개')+' · '+row.likeCoverage+'/'+row.originals+'개 원본 확인'));list.append(card)}if(!rows.length)list.append(el('p','공개 작품이 없습니다.'));panel.append(list);
 const week=el('div'),ratings=el('div');panel.before(week,ratings);void mountRatings(ratings,works,{db,preview,live:()=>version===epoch});
 try{
  const report=preview?{range:'예시 주간 · 월~일',rows:[{id:works[0].id,current:{seconds:50400,count:84,days:[75,90,105,110,95,210,155].map(n=>n*60)},previous:{seconds:36000,count:70},poll:{story:22,character:13,mood:9,next:6},youtube:32}],channelVisits:11}:
   (await getDocFromServer(doc(db,'flixStudioReports',channel))).data();
  if(version===epoch)renderReport(week,works,report,preview);
 }catch{if(version===epoch)week.append(el('p','주간 집계를 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.'))}

}
async function consent(user,version,tab='works'){const role=preview?previewSnapshot(previewRole):await getDocFromServer(doc(db,'flixCreatorRoles',user.uid));if(version!==epoch)return;root.hidden=false;if(!role.data()?.enabled){await claim(user,version);return}creatorNav(tab,role.data());if(tab==='consent'){root.append(el('h2','작품 소개 및 시청 제공 설정'),el('p','작품 소개 동의 상태를 확인하고 원하는 경우 동의하거나 철회할 수 있습니다.'));try{await mountConsentPanel(user,version,role.data(),tab)}catch{if(version===epoch)root.append(el('p','동의 상태를 확인하지 못했습니다. 새로고침하세요.'),link('로그인 없이 공개 해제 요청','/rights/'))}return}const head=el('div');head.className='creator-work-head';head.append(el('h2',role.data().name+' · 내 작품'));root.append(head,el('p','작품을 등록하고 소개와 홍보 카드를 준비하세요. 이미 공개된 회차의 수정은 요청사항에서 신청할 수 있습니다.'));const consentLink=link('작품 소개 동의·철회 관리',preview?previewUrl('consent'):creatorUrl('consent'));if(version!==epoch)return;const publicList=el('section');publicList.className='creator-owned-works';root.append(publicList,consentLink);try{const items=preview?previewWorks:await readPublicCatalog();if(version!==epoch)return;if(!Array.isArray(items))throw Error('catalog');const works=ownedPublicWorks(items,role.data().channelId);publicList.before(creatorOverview(role.data(),works,user));const registerPart=el('div');publicList.before(registerPart);void mountWorkRegister(registerPart,{ctx:studioContext(user,version,role.data()),works,items,preview,notify:status});for(const w of works){const card=el('article');card.className='creator-owned-card';if(!preview&&/^[A-Za-z0-9_-]{11}$/.test(w.episodes[0]?.videoId||'')){const img=el('img');img.className='creator-owned-thumb';img.src='https://i.ytimg.com/vi/'+w.episodes[0].videoId+'/hqdefault.jpg';img.alt='';img.loading='lazy';card.append(img)}card.append(el('h3',w.displayTitle||w.title),el('p',classificationText(w)+' · '+w.episodes.length+'회 · 몰아보기 '+(w.compilations||[]).filter(c=>!c.hidden).length+'개'));if(!preview)card.append(link('작품 보기','/?work='+encodeURIComponent(w.id)));else card.append(el('span','작품 보기 (미리보기)'));const details=el('details');details.append(el('summary','영상별 공개 해제 요청'));for(const e of [...w.episodes,...(w.compilations||[]).filter(c=>!c.hidden)]){const row=el('p');row.append(preview?el('span',e.title):link(e.title,'/rights/?video='+encodeURIComponent(e.videoId)));details.append(row)}mountPromotion(card,w,{preview,readPhotos:readCastPhotos,submit:data=>sendTicket(studioContext(user,version,role.data()),data)});card.append(details);publicList.append(card)}if(!works.length)publicList.append(el('p','현재 공개된 작품이 없습니다. 위의 새 작품 등록에서 첫 작품을 신청해 보세요.'))}catch{publicList.append(el('p','공개 목록을 확인하지 못했습니다.'))}
 if(version!==epoch)return;
 mountLeave(root,{preview,leave:async()=>{
  const live=()=>!preview&&version===epoch&&auth.currentUser?.uid===user.uid;if(!live())throw Error('로그인 및 채널 인증을 확인하세요.');
  await leaveStudio(db,user.uid,live);if(version!==epoch)return;
  root.replaceChildren();await claim(user,version);if(version===epoch){status('제작자 공간을 탈퇴했습니다. 작품 공개 중단은 자동으로 처리됩니다.');window.scrollTo(0,0)}
 }});
}
async function editProfile(user,version,tab='profile'){
 const [role,draft,review]=preview?[previewSnapshot(previewRole),previewSnapshot(null),previewSnapshot(null)]:await Promise.all(['flixCreatorRoles','flixCreatorDrafts','flixCreatorReviews'].map(col=>getDocFromServer(doc(db,col,user.uid))));if(version!==epoch)return;root.hidden=false;if(!role.data()?.enabled){await claim(user,version);return}creatorNav(tab,role.data());const r=review.data(),d=draft.data(),channel=role.data().channelId;
 root.append(el('h2','내 소개'),el('p','인증된 YouTube 채널의 소개 내용을 그대로 불러오거나 직접 입력하세요. 운영자 검토 후 공개됩니다.'));root.append(el('p',d&&(!r||!d.updatedAt.isEqual(r.sourceUpdatedAt))?'검토 대기':r?.approved?'공개 중':r?'공개 중단':'아직 제출하지 않았습니다.'));
 let original=d;if(!original&&r?.approved){try{original=(await getDocFromServer(doc(db,'flixCreatorPublic',r.publicId))).data();if(!original)throw Error('public profile missing')}catch{if(version===epoch)root.append(el('p','기존 공개 소개를 확인하지 못했습니다. 데이터 보호를 위해 새로고침 후 수정하세요.'));return}}
 if(version!==epoch)return;if(r?.approved)root.append(link('내 공개 페이지 보기','/creator-studio/?id='+encodeURIComponent(r.publicId)));
 const form=el('form'),name=el('input'),bio=el('textarea');name.maxLength=80;name.required=true;name.value=original?.name||role.data().name.slice(0,80);bio.maxLength=1500;bio.rows=8;bio.value=original?.bio||'';
 const nl=el('label','제작자명');nl.append(name);const bl=el('label','소개');bl.append(bio);form.append(nl,bl);
 const counter=el('p');const update=()=>{counter.textContent=bio.value.length+' / 1500자'};bio.addEventListener('input',update);update();form.append(counter);
 const controls=el('div');controls.className='profile-import-actions';const notice=el('p');notice.setAttribute('role','status');const importButton=btn('YouTube 채널 소개 가져오기',async()=>{if(preview||version!==epoch||auth.currentUser?.uid!==user.uid)return;const before=bio.value;importButton.disabled=true;notice.textContent='채널 소개 확인 중…';try{const value=await readChannelDescription(channel,{signal:AbortSignal.timeout(15000)});if(version!==epoch||auth.currentUser?.uid!==user.uid)return;if(bio.value!==before){notice.textContent='입력 내용이 변경되어 가져오기를 중단했습니다.';return}if(before&&before!==value&&!confirm('현재 소개를 YouTube 채널 소개로 바꿀까요?')){notice.textContent='가져오기를 취소했습니다.';return}bio.value=value;update();notice.textContent=value?'YouTube 소개를 가져왔습니다. 확인 후 소개 검토 요청을 눌러주세요.':'YouTube 채널 소개가 비어 있습니다.'}catch(e){if(version===epoch)notice.textContent=e.message||'소개 가져오기 실패. 직접 붙여넣어 주세요.'}finally{importButton.disabled=false}});importButton.type='button';const visit=link('공식 채널 소개 확인','https://www.youtube.com/channel/'+channel+'/about');visit.target='_blank';visit.rel='noopener noreferrer';controls.append(importButton,visit);form.append(controls,notice);
 const works=preview?previewWorks:ownedPublicWorks(await readPublicCatalog().catch(()=>[])||[],channel);
 if(version!==epoch)return;
 const profileData=profileInputs(form,original,works);
 const b=el('button','소개 검토 요청');b.type='submit';form.append(b);form.onsubmit=e=>{e.preventDefault();if(preview)return;action(b,async()=>{if(version!==epoch)return;const data=Object.fromEntries(['tools','noteTitle','note','news','video'].map(k=>[k,typeof original?.[k]==='string'?original[k]:'']));data.name=name.value.trim();data.bio=bio.value;data.extra=profileData();if(!data.name)throw Error('제작자명을 입력하세요.');if(data.bio.length>1500)throw Error('소개는 1500자 이하로 입력하세요.');const ref=doc(db,'flixCreatorDrafts',user.uid);await runTransaction(db,async tx=>{const fresh=await tx.get(ref);if(version!==epoch||auth.currentUser?.uid!==user.uid)throw Error('로그인 변경');if(fresh.exists()!==!!d||(d&&!fresh.data()?.updatedAt?.isEqual(d.updatedAt)))throw Error('다른 화면에서 소개를 변경했습니다. 새로고침하세요.');tx.set(ref,{...data,channel:'https://www.youtube.com/channel/'+channel,updatedAt:serverTimestamp()})});root.replaceChildren();await editProfile(user,version,tab);status('소개 검토 요청 완료')})};root.append(form);
}
async function reviewProfile(snap,approve,version){if(!confirm(approve?'인증 채널과 소개 내용을 확인하고 공개할까요?':'소개 공개를 중단할까요? 작품 영상은 유지됩니다.'))return;await runTransaction(db,async tx=>{if(!admin||version!==epoch)throw Error('로그인 변경');const rr=doc(db,'flixCreatorReviews',snap.id),roleRef=doc(db,'flixCreatorRoles',snap.id),[fresh,previous,role]=await Promise.all([tx.get(snap.ref),tx.get(rr),tx.get(roleRef)]);if(!fresh.exists()||!fresh.data().updatedAt.isEqual(snap.data().updatedAt))throw Error('신청 내용이 변경되었습니다. 새로고침하세요.');const publicId=previous.data()?.publicId||crypto.randomUUID(),pub=doc(db,'flixCreatorPublic',publicId),oldPublic=await tx.get(pub);if(!previous.exists()&&oldPublic.exists())throw Error('주소 충돌');if(approve){if(!role.data()?.enabled)throw Error('채널 인증을 먼저 승인하세요.');const channel=role.data().channelId,content=Object.fromEntries(profileKeys.map(k=>[k,typeof fresh.data()[k]==='string'?fresh.data()[k]:'']));if(fresh.data().channel!=='https://www.youtube.com/channel/'+channel)throw Error('현재 인증 채널과 신청 채널이 다릅니다. 소개를 다시 신청해 주세요.');tx.set(pub,{...content,extra:fresh.data().extra||{},channel:'https://www.youtube.com/channel/'+channel,catalogName:role.data().name,sourceChannelId:channel,updatedAt:serverTimestamp()})}else tx.delete(pub);tx.set(rr,{publicId,approved:approve,sourceUpdatedAt:fresh.data().updatedAt,reviewedAt:serverTimestamp()})});status(approve?'소개 공개 완료':'소개 공개 중단 완료');await listAdmin(version)}
async function deleteRequest(snap,col,version){if(!['flixCreatorClaims','flixCreatorDrafts'].includes(col))throw Error('삭제할 수 없는 기록입니다.');if(!confirm('이 신청 기록을 삭제할까요? 공개 작품, 공개 소개, 제작자 권한 및 권리 보호 기록은 유지됩니다. 삭제한 신청은 복구할 수 없습니다.'))return;await runTransaction(db,async tx=>{if(!admin||version!==epoch)throw Error('로그인이 변경되었습니다.');const fresh=await tx.get(snap.ref);if(!fresh.exists())throw Error('이미 삭제되었습니다.');if(!fresh.data().updatedAt?.isEqual(snap.data().updatedAt))throw Error('신청이 변경되었습니다. 새로고침하세요.');tx.delete(snap.ref)});status('신청 기록 삭제 완료');await listAdmin(version)}
/** One address is enough: a video names its own channel, so both applications start from it. */
async function applicationTarget(input){
 try{return {channel:creatorChannel(input),videoId:''}}catch{}
 const found=await resolveCreatorLink(input);
 return {channel:creatorChannel('https://www.youtube.com/channel/'+found.channelId),videoId:found.videoId||''};
}
/** The creator space is already applied for, so a video that cannot be added only changes the message. */
async function applyWork(videoId){
 if(!videoId)return '제작자 공간을 신청했습니다. 아래 확인번호를 남겨 주세요.';
 const items=await readPublicCatalog({force:true}).catch(()=>null);
 if(items?.some(w=>!w.hidden&&[...w.episodes,...(w.compilations||[])].some(e=>e.videoId===videoId)))return '이미 소개 중인 작품이라 제작자 공간만 신청했습니다. 아래 확인번호를 남겨 주세요.';
 try{await submitWork(videoId,'creator');return '작품 등록과 제작자 공간을 함께 신청했습니다. 아래 확인번호를 남겨 주세요.'}
 catch(e){return '제작자 공간을 신청했습니다. '+(String(e?.message).includes('하루')?'작품 신청은 하루 한 번이라':'작품은 접수하지 못해')+' 승인된 뒤 작품 등록에서 넣어 주세요. 먼저 아래 확인번호를 남겨 주세요.'}
}
function readInviteMark(){try{return localStorage.getItem('sosoking.creatorInvite')||' '}catch{return ' '}}
/** The private link of the first mail. False when there is nothing to answer here, so the page goes on as usual. */
async function openInvitation(user,version){
 delete document.documentElement.dataset.answering;
 if(!invite||preview)return false;
 const show=(title,intro)=>{root.hidden=false;root.replaceChildren();$('creatorWorkspaceNav').hidden=true;$('heading').textContent=title;$('intro').textContent=intro};
 let invitation,role;try{[invitation,role]=await Promise.all([readInvitation(db,invite),user?getDocFromServer(doc(db,'flixCreatorRoles',user.uid)).then(s=>s.data()):null])}catch{if(version===epoch){show('제작자 안내','');root.append(el('p','안내를 불러오지 못했습니다. 인터넷 연결을 확인하고 다시 열어 주세요.'),btn('다시 불러오기',()=>location.reload()))}return true}
 if(version!==epoch)return true;if(!invitation)return false;
 // Whoever opened the space with this link simply continues to it.
 if(invitation.state==='accepted'&&role?.enabled&&role.channelId===invitation.channelId)return false;
 const works=ownedPublicWorks(await readPublicCatalog().catch(()=>[])||[],invitation.channelId);if(version!==epoch)return true;
 show(invitation.name+'님, 안녕하세요','AI 영상 큐레이션 사이트 소소킹입니다. 버튼 하나로 답하실 수 있습니다.');scope=invitation.channelId;document.documentElement.dataset.answering='';
 mountInvitation(root,{db,code:invite,invitation,works,user,otherChannel:!!role&&role.channelId!==invitation.channelId,login:()=>{const google=new GoogleAuthProvider();google.setCustomParameters({prompt:'select_account'});signInWithPopup(auth,google).catch(()=>status('Google 로그인 실패'))},live:()=>version===epoch,onAccepted:async()=>{delete document.documentElement.dataset.answering;history.replaceState(history.state,'',creatorHome);$('heading').textContent='제작자 공간';$('intro').textContent='';root.replaceChildren();await showCreatorTab(user,version,'works');if(version===epoch)status('동의해 주셔서 감사합니다. 제작자 공간이 열렸습니다.')}});
 return true;
}
async function renderApplyEntry(version){
 if(await openInvitation(null,version)||version!==epoch)return;
 preview=false;root.hidden=false;root.replaceChildren();$('creatorWorkspaceNav').hidden=true;$('heading').textContent='제작자 신청';$('intro').textContent=invite?'운영자가 보낸 전용 링크로 신청합니다.':'작품 등록과 제작자 공간을 한 번에 신청합니다.';
 const section=el('section'),steps=el('ol');section.className='channel-consent consent-entry';section.id='applyEntry';
 for(const step of invite?['Google 로그인','확인 버튼 한 번 누르기']:['Google 로그인','내 작품의 유튜브 주소 넣기','확인번호를 내 영상 댓글이나 채널 설명에 남기기'])steps.append(el('li',step));
 section.append(el('h2',invite?'초대받은 제작자님, 반갑습니다':'세 단계면 끝납니다'),steps,tone(btn('Google 로그인하고 신청하기',()=>$('login').click())),el('p',invite?'운영자가 승인하면 제작자 공간이 열립니다. 비용은 없습니다.':'운영자가 확인하면 제작자 공간이 열리고 작품도 이어서 등록합니다. 비용은 없습니다.'),link('제작자 공간 먼저 둘러보기',creatorUrl('works',true)));root.append(section);
}
async function claim(user,version){const ref=doc(db,'flixCreatorClaims',user.uid),snap=await getDocFromServer(ref);if(version!==epoch)return;root.hidden=false;$('creatorWorkspaceNav').hidden=true;if(creatorTab()==='consent'){mountConsentEntry(root,{channelId:scope,signedIn:true,pending:snap.data()?.state==='pending'});mountCreatorNotice(root)}root.append(link('제작자 공간 먼저 둘러보기',creatorUrl('works',true)),link('공개 해제 요청 (인증 없이 가능)','/rights/'+(scope?'?channel='+encodeURIComponent(scope):'')),el('h2','제작자 신청'));const d=snap.data();if(d?.state!=='pending')root.append(el('p',invite&&scope?'승인되면 이 계정으로 통계, 등장인물 소개, 홍보 카드를 무료로 쓸 수 있습니다. 만 14세 이상만 신청할 수 있습니다.':'내 작품 주소 하나로 작품 등록과 제작자 공간을 함께 신청합니다. 승인되면 이 계정으로 통계, 등장인물 소개, 홍보 카드를 무료로 쓸 수 있습니다. 만 14세 이상만 신청할 수 있습니다.'));if(d?.state==='pending'&&d.code===(invite||readInviteMark())){root.append(el('h3','신청을 받았습니다'),el('p','운영자가 승인하면 이 화면에서 제작자 공간이 열립니다. 더 하실 일은 없습니다.'));void mountCreatorPush(root,{db,app:auth.app,uid:user.uid,active:()=>version===epoch&&auth.currentUser?.uid===user.uid}).catch(()=>{});return}const confirming=d?.state==='pending'&&!!invite&&!!scope;if(d?.state==='pending'&&!confirming){const number=await accountNumber(user.uid),text=ownerComment(number);if(version!==epoch)return;root.append(el('p','신청 채널: '+d.url),el('p','이제 한 가지만 하시면 됩니다. 남이 내 채널로 신청하는 일을 막기 위한 본인 확인입니다.'),el('h3','확인번호 '+number),el('p',text),btn('확인 문구 복사',async()=>{try{await navigator.clipboard.writeText(text);status('복사했습니다. 본인 영상의 댓글이나 채널 설명에 붙여넣으세요.')}catch{status('위 문구를 직접 복사하세요.')}}));const steps=el('ol');for(const step of ['위 문구를 복사해 둘 중 편한 곳 하나에 남겨 주세요. ① 본인 채널의 영상에 채널 계정으로 댓글 달기 ② 유튜브 스튜디오의 맞춤설정에서 채널 설명에 잠깐 적기.','둘 다 어려우시면 그대로 기다려 주세요. 운영자가 채널에 공개된 이메일로 확인 링크를 보내 드립니다.','작품 소개에 동의하지 않으시면 확인번호까지만 남기셔도 됩니다.','운영자가 확인하면 이 화면에서 제작자 공간이 열리고, 함께 신청한 작품도 이어서 등록합니다. 그 뒤에는 남긴 문구를 지우셔도 됩니다.'])steps.append(el('li',step));root.append(steps);void mountCreatorPush(root,{db,app:auth.app,uid:user.uid,active:()=>version===epoch&&auth.currentUser?.uid===user.uid}).catch(()=>{});return}if(d?.state==='declined')root.append(el('p','이전 인증 신청이 승인되지 않았습니다. 채널 주소를 확인하고 다시 신청해 주세요.'));if(d?.state==='approved'){root.append(el('p','인증이 완료되었으나 현재 제작자 권한이 중단되었습니다. 관리자에게 문의하세요.'));return}if(invite&&scope){const start=tone(btn(confirming?'본인 확인하고 동의하기':'동의하고 제작자 공간 신청하기',()=>action(start,async()=>{if(version!==epoch||preview)return;await setDoc(ref,{...creatorChannel('https://www.youtube.com/channel/'+scope),code:invite,state:'pending',updatedAt:serverTimestamp()});try{localStorage.setItem('sosoking.creatorInvite',invite)}catch{}root.replaceChildren();await claim(user,version);if(version===epoch)status(confirming?'본인 확인을 마쳤습니다.':'제작자 공간을 신청했습니다.')})));const policy=link('개인정보 안내','/privacy/');policy.target='_blank';policy.rel='noopener';root.append(...(confirming?[el('h3','본인 확인'),el('p','메일로 받은 전용 링크입니다. 아래 버튼을 누르면 확인번호를 남기지 않아도 됩니다.')]:[]),el('p','버튼을 누르면 이 채널이 현재와 앞으로 공개할 작품을 소소킹에서 소개하는 데 동의합니다. 동의는 제작자 공간에서 언제든 거둘 수 있습니다.'),el('p','확인을 위해 신청 계정과 채널 주소, 접수일을 저장합니다.'),start,policy);return}const form=el('form'),input=el('input');input.required=true;input.maxLength=250;input.placeholder='https://www.youtube.com/watch?v=...';input.inputMode='url';if(applyVideo)input.value='https://www.youtube.com/watch?v='+applyVideo;else if(scope)input.value='https://www.youtube.com/channel/'+scope;input.autocomplete='off';input.autocapitalize='none';input.spellcheck=false;const label=el('label','내 작품의 유튜브 주소');label.append(input,el('small','영상 하나만 넣으면 됩니다. 나머지 회차는 승인 후 등록할 수 있습니다. 채널 주소를 넣으면 제작자 공간만 신청합니다.'));const agree=el('input'),agreeLabel=el('label');agree.type='checkbox';agree.required=true;agreeLabel.className='channel-consent-check';const policy=link('개인정보 안내','/privacy/');policy.target='_blank';policy.rel='noopener';agreeLabel.append(agree,el('span','확인을 위해 신청 계정, 익명 기기 식별자, 채널 주소, 영상 ID와 접수일을 저장하는 데 동의합니다.'));const b=tone(el('button','작품 등록 · 제작자 공간 함께 신청'));form.append(label,agreeLabel,policy,b);form.onsubmit=e=>{e.preventDefault();if(preview)return;action(b,async()=>{if(version!==epoch)return;const {channel,videoId}=await applicationTarget(input.value);if(version!==epoch)return;await setDoc(ref,{...channel,code:crypto.randomUUID(),state:'pending',updatedAt:serverTimestamp()});const note=await applyWork(videoId);if(version!==epoch)return;root.replaceChildren();await claim(user,version);if(version===epoch)status(note)})};root.append(form)}
/** An unregistered address is looked up once and registered together with the approval. */
async function findClaim(snap){
 const d=snap.data();if(!claimAddress(d))throw Error('신청한 주소와 채널이 서로 다릅니다. 승인하지 마세요.');
 const key=await getDocFromServer(doc(db,'flixCreatorChannelKeys',d.key));
 if(!key.exists())return {...await resolveClaimChannel(d),mapped:false};
 const known=await getDocFromServer(doc(db,'flixCreatorChannels',key.data().channelId));if(!known.exists())throw Error('등록 채널 없음');
 return {channelId:known.id,name:known.data().name,mapped:true};
}
async function approveClaim(snap,{channelId,name,mapped}){
 if(!admin||preview)throw Error('관리자 권한 필요');
 const d=snap.data(),keyRef=doc(db,'flixCreatorChannelKeys',d.key),channelRef=doc(db,'flixCreatorChannels',channelId),idRef=doc(db,'flixCreatorChannelKeys',channelId);
 await runTransaction(db,async tx=>{
  const roleRef=doc(db,'flixCreatorRoles',snap.id);
  const [fresh,ch,role,mapping,idKey]=await Promise.all([tx.get(snap.ref),tx.get(channelRef),tx.get(roleRef),tx.get(keyRef),tx.get(idRef)]);
  if(fresh.data()?.state!=='pending'||fresh.data()?.code!==d.code||fresh.data()?.key!==d.key||mapping.exists()!==mapped||mapped&&(mapping.data().channelId!==channelId||!ch.exists()))throw Error('신청이 변경되었습니다. 새로고침하세요.');
  if(ch.data()?.ownerUid&&ch.data().ownerUid!==snap.id||role.exists()&&role.data().channelId!==channelId)throw Error('이미 다른 계정 또는 채널에 연결되어 있습니다.');
  const record=ch.exists()?ch.data():{name,url:d.url};
  tx.set(channelRef,{...record,ownerUid:snap.id,updatedAt:serverTimestamp()});
  if(!mapping.exists())tx.set(keyRef,{channelId});
  if(!idKey.exists()&&channelId!==d.key)tx.set(idRef,{channelId});
  tx.set(roleRef,{channelId,name:record.name,enabled:true,updatedAt:serverTimestamp()});
  tx.set(snap.ref,{state:'approved',updatedAt:serverTimestamp()},{merge:true});
 });
 return true;
}
// Records that need no daily attention. The creators themselves are managed on one board.
const recordTabs=[['flixStudioRequests','작품 요청·협업'],['flixCreatorDrafts','소개 신청'],['flixCreatorFeedback','이전 요청사항'],['flixCreatorRoles','제작자 공간 권한'],['flixCreatorOutreach','안내·동의 기록'],['flixCreatorConsent','온라인 동의 기록'],['flixCreatorClaims','인증 신청 기록'],['flixWorkApprovals','이전 동의 기록']];
function recordTab(tab){return !Object.hasOwn(tabsByName,tab||'')||['claims','consent','channels'].includes(tab)?'':tabsByName[tab]}
const seoul=time=>time?.toDate().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})||'—';
function leaveScope(){scope='';params.delete('channel');history.replaceState(history.state,'',withoutChannelSelection(location.href))}
async function listAdmin(version){
 stopCreatorAlerts?.();stopCreatorAlerts=null;root.hidden=false;
 const live=()=>admin&&!preview&&version===epoch,board=el('div'),records=el('details'),manage=el('details'),summary=el('summary','다른 신청과 지난 기록'),nav=$('adminMobileNav').querySelector('a[href="'+adminHome+'"]');
 records.id='creatorRecords';manage.id='creatorManage';records.className=manage.className='workspace-extra';records.append(summary);manage.append(el('summary','추가 관리 · 채널 등록, 안내문, 알림'));
 // A task that links to one record list opens it first; otherwise the creators come first.
 root.replaceChildren(...(activeAdminTab?[records,board,manage]:[board,records,manage]));

 // The list knows best which applications are left; the counts cover everything else.
 let waiting=null,counts=null;
 const badge=()=>setAdminAlertBadge(nav,totalAlertCount({...counts,claims:waiting??counts?.claims,works:waiting===null?counts?.works:0}));
 const tabs=el('nav');tabs.className='approval-tabs';tabs.setAttribute('aria-label','다른 신청과 지난 기록');records.append(tabs);
 const lists=recordTabs.map(([col,title])=>{
  const list=recordList(col,title,version,live),tab=btn(title,()=>open(list));
  tab.setAttribute('aria-pressed','false');list.col=col;list.tab=tab;tabs.append(tab);records.append(list.section);return list;
 });
 async function open(list){
  activeAdminTab=list.col;
  for(const x of lists){x.section.hidden=x!==list;x.tab.setAttribute('aria-pressed',String(x===list))}
  await list.show();
 }
 const chosen=lists.find(x=>x.col===activeAdminTab);if(chosen){records.open=true;void open(chosen)}

 const tools=el('div'),alerts=el('div');tools.className='studio-actions creator-admin-actions';
 const register=btn('제작자 채널 사전 등록',()=>action(register,async()=>{await registerChannel();activeAdminTab='';await listAdmin(version)}));
 const template=btn('기본 안내문 관리',()=>action(template,()=>openOutreachTemplate(version)));
 tools.append(register,template,link('제작자 공간 미리보기',adminHome+'?preview=creator'));manage.append(tools,alerts);
 stopCreatorAlerts=mountAdminAlerts(alerts,{db,auth,allowed:live,onCounts:next=>{
  counts=next;badge();
  for(const [kind,col] of Object.entries(tabsByName))if(recordTab(kind))setAdminAlertBadge(lists.find(x=>x.col===col)?.tab,counts?.[kind]||0);
  setAdminAlertBadge(summary,['services','profiles','feedback'].reduce((sum,kind)=>sum+(counts?.[kind]||0),0));
 }});

 await mountCreatorBoard(board,{db,uid:auth.currentUser.uid,active:live,status,tab:boardGroup,scope,
  onTab:tab=>{boardGroup=tab;activeAdminTab='';status('');const url=new URL(location.href);url.searchParams.set('tab',tab);history.replaceState(history.state,'',url.pathname+url.search)},
  onWaiting:n=>{waiting=n;badge()},
  onUnscope:missing=>{leaveScope();if(missing)status('등록되지 않은 채널입니다. 전체 제작자를 표시합니다.')},
  readNotice:(row,invite)=>readChannelNotice(row.channelId,row.name,version,invite),
  openDetails:(row,saved)=>openOutreach(row.channelId,row.name,version,saved),
  findClaim,approveClaim,withdraw:snap=>applyConsentWithdrawal(snap,version)});
}
function recordList(col,title,version,live){
 const section=el('section'),rows=el('div'),more=btn('더 보기',()=>load());section.className='approval-list';section.hidden=true;section.append(el('h2',title));
 let cursor=null,loaded=false,state='',works=null;
 const services={db,user:auth.currentUser,active:()=>live()&&auth.currentUser?.uid===services.user.uid,reload:()=>listAdmin(version)};
 function filter(label,options,value,change){
  const select=el('select');select.setAttribute('aria-label',label);for(const [key,name] of Object.entries(options))select.add(new Option(name,key));
  select.value=value;select.onchange=async()=>{select.disabled=true;change(select.value);cursor=null;rows.replaceChildren();try{await load()}finally{select.disabled=false}};section.append(select);
 }
 if(col==='flixWorkApprovals')filter('공개 동의 상태',{all:'전체 기록',declined:'기존 거절',approved:'기존 동의',pending:'기존 대기'},approvalFilter,value=>{approvalFilter=value});
 if(col==='flixStudioRequests'&&!scope)filter('작품 요청 처리 상태',{'':'전체 내역',pending:'새 요청',reviewing:'검토 중',forwarded:'제작자에게 전달',published:'승인 및 공개',completed:'처리 완료',declined:'반려',accepted:'제안 수락',passed:'제안 거절'},'',value=>{state=value});
 section.append(rows,more);
 async function load(){
  more.disabled=true;loaded=true;
  try{
   if(col==='flixStudioRequests'&&!works){
    const items=await readPublicCatalog({force:true});if(!services.active())return;
    works=(items||[]).filter(w=>!w.hidden&&(!scope||w.sourceChannelId===scope));
    const box=el('div');rows.before(box);editorialPanel(box,works,services);
   }
   const byField=scope&&['flixWorkApprovals','flixCreatorRoles','flixCreatorFeedback','flixStudioRequests'].includes(col),byId=scope&&['flixCreatorOutreach','flixCreatorConsent'].includes(col),wanted=col==='flixWorkApprovals'&&approvalFilter!=='all'?approvalFilter:'';
   const constraints=state?[where('state','==',state)]:byField?[where('channelId','==',scope)]:byId?[where(documentId(),'==',scope)]:wanted?[where('state','==',wanted)]:[];
   const s=await getDocsFromServer(query(collection(db,col),...constraints,orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(30)));
   if(!live())return;
   for(const snap of s.docs)if(!(byField&&wanted&&snap.data().state!==wanted))rows.append(recordCard(col,snap,version,services,works));
   cursor=s.docs.at(-1)||cursor;more.hidden=s.size<30;
   if(!rows.children.length)rows.append(el('p',col==='flixCreatorConsent'?'아직 온라인 동의 기록이 없습니다. 답글로 받은 동의는 제작자 목록에 표시됩니다.':'내역이 없습니다.'));
  }catch(e){loaded=false;status('목록 조회 실패: '+e.message)}finally{more.disabled=false}
 }
 return {section,show:async()=>{if(!loaded)await load()}};
}
function recordCard(col,snap,version,services,works){
 const d=snap.data(),card=el('article');if(states[d.state])markState(card,d.state);
 if(col==='flixStudioRequests')adminRequest(card,snap,services,works);
 else if(col==='flixCreatorClaims')card.append(el('h3',d.url),el('p',({pending:'신청 확인 필요 · 제작자 목록의 "제작자가 먼저 신청"에서 처리합니다.',approved:'제작자 공간 승인 완료',declined:'제외'})[d.state]||d.state),el('p','신청 시각: '+seoul(d.updatedAt)));
 else if(col==='flixCreatorConsent')card.append(el('h3',d.name),el('p',consentStatus(d)+' · '+d.channelId),el('p','동의 일시: '+seoul(d.agreedAt)),el('p','최근 변경: '+seoul(d.updatedAt)+' · 운영 안내 버전 '+d.termsVersion),...(d.processedAt?[el('p','처리 일시: '+seoul(d.processedAt))]:[]),link('제작자 보기',adminHome+'?channel='+encodeURIComponent(snap.id)));
 else if(col==='flixCreatorOutreach')card.append(el('h3',d.name),el('p',(outreachStates[d.state]||d.state)+' · '+(outreachMethods[d.method]||d.method)),el('p',d.sentAt?'최근 발송: '+seoul(d.sentAt):'발송 기록 없음'),el('p',d.note||''),el('p',d.promoPostedAt?'홍보 댓글 1회 게시 완료 · 추가 게시 금지':d.state==='agreedPromo'?'홍보 댓글 1회 게시 동의 확인':'홍보 댓글 게시 동의 미확인'),recordButton(snap.id,d.name,version));
 else if(col==='flixWorkApprovals'){showWork(card,JSON.parse(d.work));card.append(el('p',states[d.state]+' · '+d.channelId),el('p','이전 정책 기록 · 직접 공개는 관리자 영상 등록에서 검토 후 진행합니다.'))}
 else if(col==='flixCreatorDrafts')profileRecord(card,snap,version);
 else if(col==='flixCreatorFeedback')feedbackRecord(card,snap,version);
 else roleRecord(card,snap,version);
 if(['flixCreatorClaims','flixCreatorDrafts'].includes(col)&&d.state!=='pending'){const del=btn('신청 삭제',()=>action(del,()=>deleteRequest(snap,col,version)));del.className='request-delete';card.append(del)}
 return card;
}
function recordButton(channelId,name,version){const b=btn('기록 보기·수정',()=>action(b,()=>openOutreach(channelId,name,version,()=>listAdmin(version))));return b}
function profileRecord(card,snap,version){
 const d=snap.data();card.append(el('h3',d.name),el('p',d.channel),el('p',d.bio||'소개 없음'),el('p',d.tools||''),el('p',d.noteTitle||''),el('p',d.note||''),el('p',d.news||''));
 if(d.extra)for(const [key,label] of Object.entries({lead:'대표작 ID',social:'공식 SNS',milestones:'활동 이력',openFor:'협업 분야',premiere:'신작 예고'}))if(d.extra[key])card.append(el('p',label+' · '+d.extra[key]));
 const approve=btn('소개 공개',()=>action(approve,()=>reviewProfile(snap,true,version))),hide=btn('소개 공개 중단',()=>action(hide,()=>reviewProfile(snap,false,version))),state=el('p','검토 상태 확인 중…');card.append(approve,hide,state);
 getDocFromServer(doc(db,'flixCreatorReviews',snap.id)).then(r=>{if(version!==epoch)return;state.textContent=r.exists()&&d.updatedAt.isEqual(r.data().sourceUpdatedAt)?(r.data().approved?'공개 중':'공개 중단'):'검토 대기'}).catch(()=>{state.textContent='검토 상태 확인 실패'});
}
function feedbackRecord(card,snap,version){
 const d=snap.data(),tag=el('span',feedbackStates[d.state]||d.state);tag.className='state-label';tag.dataset.state=d.state;
 card.replaceChildren(tag,el('h3',d.title),el('p',d.name+' · '+(feedbackCategories[d.category]||d.category)),el('p',d.body),link('제작자 채널','https://www.youtube.com/channel/'+d.channelId));
 const reply=el('textarea'),label=el('label','운영자 답변');reply.value=d.reply||'';reply.rows=3;reply.maxLength=1000;reply.setAttribute('aria-label','운영자 답변');label.append(reply);card.append(label);
 if(!feedbackOpen(d.state)){reply.readOnly=true;return}
 const state=el('select');state.setAttribute('aria-label','처리 상태');for(const [key,title] of Object.entries(feedbackStates))if(key!=='pending')state.append(new Option(title,key));state.value='reviewing';
 const save=tone(btn('답변 및 상태 저장',()=>action(save,async()=>{
  if(!admin||version!==epoch)throw Error('로그인 변경');const response=reply.value.trim();if(state.value!=='reviewing'&&!response)throw Error('처리 결과를 입력하세요.');
  await runTransaction(db,async tx=>{const fresh=await tx.get(snap.ref);if(!fresh.exists()||!fresh.data().updatedAt.isEqual(d.updatedAt)||!feedbackOpen(fresh.data().state))throw Error('요청 상태가 변경되었습니다. 새로고침하세요.');tx.set(snap.ref,{state:state.value,reply:response,updatedAt:serverTimestamp()},{merge:true})});
  status('요청사항 답변 저장 완료');await listAdmin(version);
 })));card.append(state,save);
}
function roleRecord(card,snap,version){
 const d=snap.data();card.append(el('h3',d.name),el('p',d.channelId+' · '+(d.enabled?'제작자 공간 사용 중':'사용 중단')));
 const b=btn(d.enabled?'사용 중단':'다시 사용',()=>action(b,async()=>{
  if(!confirm('제작자 공간 권한을 변경할까요?'))return;
  await runTransaction(db,async tx=>{
   if(!admin||version!==epoch)throw Error('로그인 변경');const channelRef=doc(db,'flixCreatorChannels',d.channelId),[fresh,channel]=await Promise.all([tx.get(snap.ref),tx.get(channelRef)]);if(!fresh.exists()||fresh.data().enabled!==d.enabled)throw Error('권한이 변경되었습니다. 새로고침하세요.');
   const rr=doc(db,'flixCreatorReviews',snap.id),review=await tx.get(rr),owner=channel.data()?.ownerUid;
   // A disconnected account gets its channel back only while nobody else has it.
   if(!d.enabled&&channel.exists()&&owner!==snap.id){if(owner)throw Error('이 채널은 이미 다른 계정에 연결되어 있습니다.');tx.set(channelRef,{...channel.data(),ownerUid:snap.id,updatedAt:serverTimestamp()})}
   tx.set(snap.ref,{...fresh.data(),enabled:!d.enabled,updatedAt:serverTimestamp()});
   if(d.enabled&&review.data()?.approved){tx.delete(doc(db,'flixCreatorPublic',review.data().publicId));tx.set(rr,{...review.data(),approved:false,reviewedAt:serverTimestamp()})}
  });
  card.replaceChildren(el('p',d.enabled?'사용 중단 완료 · 공개 프로필도 내렸습니다.':'다시 사용할 수 있습니다. 프로필은 따로 다시 승인해야 합니다.'));
 }));card.append(b);
}
let creatorNavigationBusy=false;
async function navigateCreator(tab,href){
 if(creatorNavigationBusy)return;const user=auth?.currentUser;if(!preview&&!user)return;
 if(!preview&&[...root.querySelectorAll('form,.studio-promo,.creator-feedback,.studio-history')].some(f=>f.dataset.dirty==='true')&&!confirm('저장하지 않은 입력 내용이 있습니다. 다른 메뉴로 이동할까요?'))return;
 creatorNavigationBusy=true;const v=++epoch;try{history.pushState(history.state,'',href);root.replaceChildren();root.hidden=false;if(preview)await renderPreview(tab,v);else{status('');await showCreatorTab(user,v,tab)}if(v===epoch)window.scrollTo(0,0)}catch(e){if(v===epoch)status('메뉴를 불러오지 못했습니다. 새로고침하세요.')}finally{creatorNavigationBusy=false}
}
root.addEventListener('input',e=>{const form=e.target.closest('form,.studio-promo,.creator-feedback,.studio-history');if(form)form.dataset.dirty='true'});
// Dashboard and work shortcuts use the same in-page navigation as the menu.
root.addEventListener('click',e=>{const a=e.target.closest('a[href]');if(!a||e.defaultPrevented||e.button!==0||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||admin||adminPreview||a.target==='_blank'||!$('creatorWorkspaceNav').children.length||$('creatorWorkspaceNav').hidden)return;const url=new URL(a.href,location.href);if(url.origin!==location.origin||url.pathname!==creatorHome||channelSelection(url.href)!==scope)return;const explicitPreview=url.searchParams.get('preview')==='creator',currentPreview=new URLSearchParams(location.search).get('preview')==='creator';if(explicitPreview!==currentPreview)return;e.preventDefault();void navigateCreator(normalizeCreatorTab(url.searchParams.get('tab')),url.href)});

window.addEventListener('popstate',()=>{if(document.documentElement.dataset.workspace==='creator')location.reload()});
async function showCreatorTab(user,version,tab){
 if(tab==='profile')await editProfile(user,version,tab);else if(tab==='feedback')await creatorFeedback(user,version);else if(tab==='works'||tab==='consent')await consent(user,version,tab);else await creatorDashboard(user,version,tab);
 if(!preview||tab==='works')await creatorAnswers(user,version,tab).catch(()=>{});
}
/** New answers stand above every studio tab until they are read or confirmed. */
async function creatorAnswers(user,version,tab){
 const nav=$('creatorWorkspaceNav');if(version!==epoch||nav.hidden)return;
 if(preview){showCreatorNews(root,nav,[{at:Date.now(),text:'추천작 심사 · 소개 공개'}],{href:previewUrl('feedback'),onSeen(){},example:true});return}
 const active=()=>version===epoch&&auth.currentUser?.uid===user.uid,opened=Date.now();
 if(tab==='feedback')void mountCreatorPush(root,{db,app:auth.app,uid:user.uid,active}).catch(()=>{});
 const role=(await getDocFromServer(doc(db,'flixCreatorRoles',user.uid))).data();if(!active()||!role?.enabled)return;
 const items=await loadCreatorNews(db,user.uid,role.channelId,opened);if(!active()||!items.length)return;
 const seen=()=>{markCreatorNews(user.uid,items[0].at);forgetCreatorNews()};
 showCreatorNews(root,nav,items,{href:creatorUrl(items.every(x=>x.tab==='works')?'works':'feedback'),onSeen:seen});
 if(tab==='feedback')seen();
}
// Guest browsing uses the same UI and existing example fixtures, not any private account.
async function renderPreview(tab,version,{administrator=false,user={uid:'preview-only'}}={}){
 preview=true;adminPreview=administrator;root.replaceChildren();root.hidden=false;
 $('modeLabel').textContent=administrator?'관리자 · 제작자 미리보기':'제작자 공간 둘러보기';
 $('heading').textContent='제작자 공간';
 $('intro').textContent='내 작품과 통계, 요청사항, 소개를 한곳에서 관리하세요.';
 status(administrator?'관리자 전용 미리보기 · 예시 데이터 · 실제 저장 및 신청은 실행되지 않습니다.':'예시 데이터입니다. 저장과 신청은 채널 인증 후 가능합니다.');
 await showCreatorTab(user,version,tab);
 if(version!==epoch)return;
 if(tab==='consent'&&!administrator){const a=link('실제 작품 소개 동의하기',creatorUrl('consent'));a.className='consent-entry-link';root.prepend(a)}
 for(const b of root.querySelectorAll('form button')){b.disabled=true;b.title='미리보기에서는 저장할 수 없습니다.'}
 for(const form of root.querySelectorAll('form'))form.addEventListener('submit',e=>{e.preventDefault();e.stopImmediatePropagation()},true);
}
function mountAdminMobileNav(){
 const nav=$('adminMobileNav');nav.replaceChildren();for(const old of $('workspaceHeader').querySelectorAll('[data-admin-link]'))old.remove();
 const paths={overview:'M9 5h11 M9 12h11 M9 19h11 M3 5l1 1 2-2 M3 12l1 1 2-2 M3 19l1 1 2-2',links:'M12 5v14 M5 12h14',works:'M4 5h16v14H4z M4 9h16 M9 5v4 M15 5v4',review:'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21c0-4 4-6 8-6s8 2 8 6',more:'M4 12h1 M11 12h1 M18 12h1'};
 function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width',name==='more'?'3':'1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');p.setAttribute('d',paths[name]);svg.append(p);return svg}
 for(const [label,href,glyph] of [['할 일','/admin/','overview'],['영상 등록','/admin/?panel=links','links'],['작품','/admin/?panel=works','works'],['제작자',adminHome,'review'],['더보기','/admin/?panel=stats','more']]){const a=link('',href);a.append(icon(glyph),el('span',label));const top=link(label,href);top.dataset.adminLink='';$('workspaceHeader').lastElementChild.before(top);if(href===adminHome)for(const x of [a,top])x.setAttribute('aria-current','page');nav.append(a)}
}
function setAdminMobileNav(visible){const nav=$('adminMobileNav');nav.hidden=!visible;}
function renderConsentEntry({retry=false}={}){preview=false;root.hidden=false;root.replaceChildren();$('creatorWorkspaceNav').hidden=true;$('heading').textContent='작품 소개 동의';$('intro').textContent='제작자님의 선택을 확인하는 페이지입니다.';mountConsentEntry(root,{channelId:scope,retry,login:()=>retry?location.reload():$('login').click()});}
async function start(){if(mode==='admin'&&location.pathname!==adminHome){const q=new URLSearchParams(location.search);q.delete('mode');location.replace(adminHome+(q.size?'?'+q.toString():''));return}const isAdmin=location.pathname===adminHome||location.pathname===adminHome.slice(0,-1),tab=creatorTab(),nav=$('workspaceHeader');document.documentElement.dataset.workspace=isAdmin?'admin':'creator';$('modeLabel').textContent=isAdmin?'관리자 모드':'제작자 모드';if(!isAdmin){const primary=document.querySelector('.creator-rights-access a[href*="tab=consent"]');if(primary)primary.href=creatorUrl('consent',params.get('preview')==='creator');}if(isAdmin)mountAdminMobileNav();if(!isAdmin&&params.get('preview')==='creator'){const v=++epoch;await renderPreview(tab,v);$('login').textContent='제작자 로그인 · 인증';$('login').onclick=()=>location.assign(creatorUrl(creatorTab()));return}if(!isAdmin&&tab==='consent'&&params.get('manual')!=='1'){const config=await readQuickConsentConfig();$('heading').textContent='작품 소개 동의·철회';$('intro').textContent=config?'YouTube 계정으로 본인 채널을 인증한 후 선택하세요.':'이메일 회신으로 작품 소개에 대한 의사를 알려주세요.';$('auth').hidden=true;mountQuickConsent(root,{config,channelId:scope});return}if(isAdmin){$('login').hidden=true;$('adminLogin').hidden=true;status('운영 화면 불러오는 중…')}const base=await firebaseApp(),shared=isAdmin?await sharedSiteSession(base):null,app=isAdmin?shared.app:memberApp(base);db=getFirestore(app);auth=shared?.auth||getAuth(app);$('heading').textContent=isAdmin?'제작자':'제작자 공간';if(isAdmin)root.after($('auth'));for(const a of document.querySelectorAll('header nav a'))if(new URL(a.href).pathname==='/creator-studio/approval/')a.setAttribute('aria-current','page');$('login').onclick=()=>signInWithPopup(auth,new GoogleAuthProvider()).catch(()=>status('Google 로그인 실패'));$('logout').onclick=async()=>{const b=$('logout');b.disabled=true;try{await signOutSiteSessions(base);location.replace('/')}catch{status('로그아웃 실패. 다시 시도하세요.');b.disabled=false}};$('adminLogin').onsubmit=async e=>{e.preventDefault();try{await signInWithEmailAndPassword(auth,$('email').value,$('password').value)}catch{status('관리자 로그인 실패')}finally{$('password').value=''}};onAuthStateChanged(auth,async u=>{const v=++epoch;creatorNavigationBusy=false;stopCreatorAlerts?.();stopCreatorAlerts=null;admin=false;preview=false;adminPreview=false;setAdminMobileNav(false);document.documentElement.dataset.workspace=isAdmin?'admin':'creator';setCreatorBrand();$('modeLabel').textContent=isAdmin?'관리자 모드':'제작자 모드';root.hidden=true;root.replaceChildren();$('creatorWorkspaceNav').hidden=true;$('login').hidden=!!u;$('logout').hidden=!u;$('adminLogin').hidden=!isAdmin||!!u;if(!u){if(isAdmin)status('로그인 후 이용하세요.');else if(creatorTab()==='consent'){status('Google 로그인 및 채널 인증 후 동의할 수 있습니다.');renderConsentEntry()}else if(applying){status('');await renderApplyEntry(v)}else await renderPreview(creatorTab(),v);return}try{const token=await u.getIdTokenResult();if(v!==epoch)return;if(isAdmin){const ok=await hasAdminAccess(db,u,token);if(v!==epoch)return;if(!ok)throw Error('관리자 권한이 없습니다.');admin=true;status('');if(params.get('preview')==='creator'){document.documentElement.dataset.workspace='creator';nav.replaceChildren(link('관리자 화면으로 돌아가기',adminHome));await renderPreview(tab,v,{administrator:true,user:u});}else{setAdminMobileNav(true);await listAdmin(v)}}else{const google=token.signInProvider==='google.com'&&token.claims.email_verified===true;if(invite){status('');if(await openInvitation(google?u:null,v)||v!==epoch)return}if(!google)throw Error('인증된 Google 계정으로 로그인하세요.');status('');await showCreatorTab(u,v,creatorTab());if(v===epoch&&applying&&!invite&&!$('creatorWorkspaceNav').hidden)status('이미 제작자 공간을 쓰고 있습니다. 작품 등록에서 주소를 넣어 신청하세요.')}}catch(e){if(v===epoch)status('접근 또는 연결 확인: '+(e.code==='permission-denied'?'등록된 승인 대상 계정이 아닙니다.':e.message))}})}
start().catch(async()=>{if(location.pathname===adminHome||location.pathname===adminHome.slice(0,-1)||mode==='admin'){$('login').hidden=false;status('Firebase 연결을 확인하세요.');return}const v=++epoch;if(creatorTab()==='consent'){renderConsentEntry({retry:true});$('login').textContent='Google 로그인 · 연결 재시도';$('login').onclick=()=>location.reload();status('로그인 연결을 확인하지 못했습니다. 다시 시도하거나 안내문에 직접 회신해 주세요.');return}await renderPreview(creatorTab(),v);$('login').textContent='Google 로그인 · 연결 재시도';$('login').onclick=()=>location.assign(creatorUrl(creatorTab()));status('예시 데이터로 자유롭게 둘러보세요. 로그인 연결이 준비되지 않았습니다. 실제 저장 및 신청은 인증 후 가능합니다.');});

async function registerChannel(){if(!admin)throw Error('관리자 권한 필요');const name=prompt('제작자명');if(!name?.trim())return;const input=prompt('공식 유튜브 채널 전체 주소를 붙여넣으세요. (예: https://www.youtube.com/@anasienstudio)');if(!input)return;const ch=creatorChannel(input);const channelId=ch.key.startsWith('UC')?ch.key:prompt('공식 채널의 UC ID');if(!/^UC[A-Za-z0-9_-]{22}$/.test(channelId||''))throw Error('채널 ID 확인 필요');if(!confirm('공식 채널 주소와 채널 ID가 일치하는지 확인했습니까?'))return;await runTransaction(db,async tx=>{const ref=doc(db,'flixCreatorChannels',channelId),old=await tx.get(ref),keys=[...new Set([ch.key,channelId])].map(k=>doc(db,'flixCreatorChannelKeys',k)),snapshots=await Promise.all(keys.map(k=>tx.get(k)));if(snapshots.some(s=>s.exists()&&s.data().channelId!==channelId))throw Error('다른 채널에 이미 등록된 주소입니다.');tx.set(ref,{name:name.trim().slice(0,120),url:ch.url,ownerUid:old.data()?.ownerUid||'',updatedAt:serverTimestamp()});for(const k of keys)tx.set(k,{channelId})});status('제작자 채널 저장 완료')}


/** Copies the notice for one creator, opens the official channel and calls done() once the text is in the clipboard. */
async function readChannelNotice(channelId,name,version,inviteUrl){
 const [template,catalog,consentConfig]=await Promise.all([
  getDocFromServer(doc(db,'flixCreatorSettings','outreachTemplate')),getDocFromServer(doc(db,'flixPublic','catalog')).catch(()=>null),readQuickConsentConfig()
 ]);
 if(!admin||preview||version!==epoch)throw Error('관리자 권한이 필요합니다.');
 let published=false;try{published=validateCatalog(JSON.parse(catalog.data().json)).some(w=>!w.hidden&&w.sourceChannelId===channelId)}catch{}
 const draft=registeredChannelNotice(template.data(),name,channelId,{published,quickConsentAvailable:!!consentConfig,inviteUrl});
 // The operator's own wording may already say the works are shown.
 return {...draft,early:!published&&/소개하고 있/.test(draft.body)};
}
async function openOutreachTemplate(version){
 if(!admin||version!==epoch||preview)throw Error('관리자 권한이 필요합니다.');const ref=doc(db,'flixCreatorSettings','outreachTemplate');
 const [snapshot,consentConfig]=await Promise.all([getDocFromServer(ref),readQuickConsentConfig()]);
 const options={quickConsentAvailable:!!consentConfig};
 if(!admin||version!==epoch||preview)return;const d=recommendedOutreachTemplate(snapshot.data(),options),dialog=el('dialog');dialog.className='outreach-dialog';dialog.setAttribute('aria-label','기본 안내문 관리');
 const heading=el('h2','기본 안내문 관리'),note=el('p','저장하면 모든 제작자의 기본 안내 메일에 적용됩니다. {{creator}} = 제작자명, {{work}} = 작품 소개 문구, {{studioUrl}} = 로그인 없이 제작자 공간 둘러보기 주소, {{consentUrl}} = 제작자 동의 안내 주소. 각 안내창에서 개별 수정도 가능합니다. '+(consentConfig?'현재 기본 안내문은 YouTube 채널 인증을 안내합니다.':'현재 기본 안내문은 이메일 답장을 안내합니다.')),subject=el('input'),body=el('textarea'),msg=el('p');msg.setAttribute('role','status');subject.maxLength=300;subject.value=d.subject;subject.setAttribute('aria-label','기본 안내문 제목');body.maxLength=6000;body.rows=15;body.value=d.body;body.setAttribute('aria-label','기본 안내문 본문');
 const form=el('form');form.method='dialog';for(const [label,input] of [['제목',subject],['본문',body]]){const l=el('label',label);l.append(input);form.append(l)}const actions=el('div');actions.className='studio-actions';
 const save=tone(btn('기본 안내문 저장',()=>action(save,async()=>{if(!admin||version!==epoch||preview)throw Error('로그인 변경');const clean=validateOutreachTemplate({subject:subject.value,body:body.value});await setDoc(ref,{...clean,updatedAt:serverTimestamp()});if(version!==epoch)return;msg.textContent='기본 안내문 저장 완료';status('기본 안내문 저장 완료')})));
 const reset=btn('기본 문구 초기화',()=>action(reset,async()=>{if(!admin||version!==epoch||preview)throw Error('로그인 변경');if(!confirm('저장한 공통 안내문을 삭제하고 소소킹 기본 문구로 되돌릴까요?'))return;await deleteDoc(ref);if(version!==epoch)return;const base=defaultOutreachTemplate(options);subject.value=base.subject;body.value=base.body;msg.textContent='기본 문구 초기화 완료';status('기본 문구 초기화 완료')}));
 const loadRecommended=btn('최신 추천 문구 불러오기',()=>{if(!confirm('편집란을 최신 추천 안내문으로 바꿀까요? 저장하기 전까지 기존 공통 안내문은 유지됩니다.'))return;const base=defaultOutreachTemplate(options);subject.value=base.subject;body.value=base.body;msg.textContent='최신 추천 문구 불러오기 완료 · 내용을 확인하고 기본 안내문 저장을 누르세요.'});const close=btn('닫기',()=>dialog.close());actions.append(save,loadRecommended,reset,close);form.append(actions);form.addEventListener('submit',e=>e.preventDefault());dialog.append(heading,note,form,msg);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);dialog.showModal();
}
async function openOutreach(channelId,name,version,saved){if(!admin||version!==epoch)throw Error('관리자 권한이 필요합니다.');const channelUrl=officialChannelLink(channelId),ref=doc(db,'flixCreatorOutreach',channelId),channelRef=doc(db,'flixCreatorChannels',channelId);const [before,channel,template,catalog,consentConfig]=await Promise.all([getDocFromServer(ref),getDocFromServer(channelRef),getDocFromServer(doc(db,'flixCreatorSettings','outreachTemplate')),getDocFromServer(doc(db,'flixPublic','catalog')).catch(()=>null),readQuickConsentConfig()]);if(!admin||version!==epoch)return;if(!channel.exists())throw Error('먼저 제작자 채널을 등록하세요.');let published=false;try{published=validateCatalog(JSON.parse(catalog.data().json)).some(w=>!w.hidden&&w.sourceChannelId===channelId)}catch{}const noticeOptions={published,quickConsentAvailable:!!consentConfig},old=before.data(),d=registeredChannelNotice(template.data(),channel.data().name||name,channelId,noticeOptions),dialog=el('dialog');dialog.className='outreach-dialog';dialog.setAttribute('aria-labelledby','outreachTitle');const title=el('h2','제작자 지원 및 참여 안내');title.id='outreachTitle';const hint=el('p','제작자에게 전달할 참여 안내문입니다. 내용을 수정한 뒤 이메일로 보내세요. 유튜브 댓글로 올리면 스팸으로 처리될 수 있습니다. 자동 발송되지 않으며 실제 발송 후 연락 상태를 기록할 수 있습니다. 공식 채널 또는 공식 이메일에서 직접 확인한 명시적 회신만 동의로 기록하세요. 미응답은 동의가 아닙니다.'+(!published?' 현재 공개 작품을 확인하지 못했습니다. 직접 작성한 공통 문구를 사용하는 경우 실제 공개 여부에 맞게 수정하세요.':''));const msg=el('p');msg.setAttribute('role','status');msg.setAttribute('aria-live','polite');const form=el('form');form.method='dialog';const subject=el('input'),body=el('textarea'),email=el('input'),state=el('select'),method=el('select'),note=el('textarea');subject.value=d.subject;subject.maxLength=300;body.value=d.body;body.rows=12;body.maxLength=6000;email.type='email';email.placeholder='제작자가 공개한 업무용 이메일 (선택)';note.maxLength=500;note.rows=3;note.value=old?.note||'';for(const [value,label] of Object.entries(outreachStates)){if(value==='agreedPromo'&&old?.state!==value)continue;const o=el('option',label);o.value=value;state.append(o)}for(const [value,label] of Object.entries(outreachMethods)){const o=el('option',label);o.value=value;method.append(o)}state.value=old?.state||'ready';method.value=old?.method||'none';function field(label,input){const l=el('label',label);l.append(input);return l}const top=el('div');top.className='studio-actions';const visit=link('공식 채널 방문',channelUrl);visit.target='_blank';visit.rel='noopener noreferrer';const mail=btn('이메일 앱에서 작성',()=>{try{location.href=mailDraft(email.value,subject.value,body.value);msg.textContent='이메일 앱을 열었습니다. 실제 발송 후 연락 상태를 저장하세요.'}catch(e){msg.textContent=e.message}});const richMail=btn('이메일용 안내문 복사',async()=>{if(!admin||version!==epoch)return;try{if(typeof ClipboardItem==='function'&&navigator.clipboard?.write){await navigator.clipboard.write([new ClipboardItem({'text/plain':new Blob([body.value],{type:'text/plain'}),'text/html':new Blob([outreachEmailHtml(body.value)],{type:'text/html'})})]);msg.textContent='공통 안내문 복사 완료 · 서식 있는 이메일 편집기에 붙여넣으면 소소킹AI플레이 링크가 표시됩니다.'}else{await navigator.clipboard.writeText(body.value);msg.textContent='일반 텍스트로 복사했습니다. 홈페이지 주소는 본문에 유지됩니다.'}}catch{try{await navigator.clipboard.writeText(body.value);msg.textContent='일반 텍스트로 복사했습니다. 홈페이지 주소는 본문에 유지됩니다.'}catch{body.focus();body.select();msg.textContent='자동 복사 실패 · 본문을 직접 복사하세요.'}}});top.append(mail,richMail,visit);const last=el('p',old?.sentAt?'최근 발송 기록: '+new Date(old.sentAt.toMillis()).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'발송 기록 없음');const resent=el('input');resent.type='checkbox';const resentLabel=el('label');resentLabel.className='outreach-check';resentLabel.append(resent,el('span','이번에 실제로 안내문을 발송했습니다.'));const promo=el('input');promo.type='checkbox';promo.checked=!!old?.promoPostedAt;promo.disabled=!!old?.promoPostedAt||state.value!=='agreedPromo';state.addEventListener('change',()=>{promo.disabled=!!old?.promoPostedAt||state.value!=='agreedPromo';if(!old?.promoPostedAt&&promo.disabled)promo.checked=false});const promoLabel=el('label');promoLabel.className='outreach-check';promoLabel.hidden=old?.state!=='agreedPromo'&&!old?.promoPostedAt;promoLabel.append(promo,el('span',old?.promoPostedAt?'홍보 댓글 게시 완료 · 추가 게시 금지':'승인받은 홍보 댓글을 실제로 1회 게시했습니다.'));const save=tone(btn('연락 상태 저장',()=>action(save,async()=>{if(!admin||version!==epoch)throw Error('로그인이 변경되었습니다.');if(resent.checked&&method.value==='none')throw Error('실제 발송 방법을 선택하세요.');if(state.value!=='ready'&&!old?.sentAt&&!resent.checked)throw Error('실제 발송을 확인한 후 기록하세요.');if(old?.sentAt&&method.value==='none')throw Error('발송 방법을 선택하세요.');const nextState=resent.checked&&state.value==='ready'?'sent':state.value;validateManualConsent(nextState,note.value);if(['declined','withdrawn'].includes(old?.state)&&!['declined','withdrawn','agreed','agreedPromo'].includes(nextState))throw Error('거부 또는 철회 채널은 명시적인 재동의 확인 전까지 상태를 변경할 수 없습니다.');if(promo.checked&&!old?.promoPostedAt&&(old?.state!=='agreedPromo'||nextState!=='agreedPromo'))throw Error('먼저 홍보 동의를 저장한 뒤 실제 게시 완료를 기록하세요.');if(['declined','withdrawn'].includes(nextState)&&!confirm('해당 채널의 공개 작품을 모두 숨길까요? 기존 작품 정보는 유지합니다.'))return;const hidden=await runTransaction(db,async tx=>{const fresh=await tx.get(ref);if(!admin||version!==epoch)throw Error('로그인이 변경되었습니다.');if(fresh.exists()!==before.exists()||(fresh.exists()&&!fresh.data().updatedAt.isEqual(old.updatedAt)))throw Error('연락 기록이 변경되었습니다. 창을 닫고 다시 열어주세요.');const hide=['declined','withdrawn'].includes(nextState)?await channelHide(tx,db,channelId):null;hide?.write();tx.set(ref,{name:String(channel.data().name||name).slice(0,120),state:nextState,method:method.value,note:note.value.trim(),promoPostedAt:old?.promoPostedAt||(promo.checked?serverTimestamp():null),sentAt:resent.checked?serverTimestamp():old?.sentAt||null,updatedAt:serverTimestamp()});return hide});if(hidden)forgetHidden(hidden);dialog.close();if(!admin||version!==epoch)return;status('참여 안내 연락 기록을 저장했습니다. 실제 발송 여부는 관리자 확인 기준입니다.');await saved()})));const close=btn('닫기',()=>dialog.close());const bottom=el('div');bottom.className='studio-actions';bottom.append(save,close);form.append(field('메일 제목',subject),field('제작자 지원 및 참여 안내문 (수정 가능)',body),field('받는 이메일 (저장하지 않음)',email),top,el('h3','참여 안내 연락 기록'),last,field('진행 상태',state),field('연락 방법',method),field('동의·거부 증빙 (댓글 주소 또는 실제 회신 내용, 개인정보 입력 금지)',note),resentLabel,promoLabel,bottom);dialog.append(title,hint,msg,form);document.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal()}
