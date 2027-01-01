// The operator's one list of creators. Whatever side started, the coloured button is the only thing left to press.
import {doc,collection,query,where,limit,orderBy,documentId,startAfter,getDocFromServer,getDocsFromServer,runTransaction,setDoc,updateDoc,serverTimestamp} from 'firebase/firestore';
import {readPublicCatalog} from './flix-public-cloud.mjs';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {channelSuspension} from '../public/flix/creator-studio/channel-consent.js';
import {cachePublicValue,CATALOG_CACHE,RECOMMENDATIONS_CACHE} from '../public/flix/data-cache.js';
import {gmailDraft,mailDraft,officialChannelLink} from './flix-creator-outreach.mjs';
import {findOwnerNumber,findPublicEmails,resolveApplicationVideos,resolveClaimChannel,resolveCreatorLink,readReplyTexts,verificationNumber} from './flix-reply-verification.mjs';
import {replyUrl} from './flix-creator-replies-core.mjs';
import {WORKS,reviewNotes,checkVideos,orderVideos,submissionForms,submissionKinds,videoIds} from './flix-creator-works-core.mjs';
import {declineSubmission,lookupVideos,publishSubmission} from './flix-creator-works-store.mjs';
import {videoRow} from './flix-creator-works.mjs';
import {removeCreatorPlan} from './flix-moderation.mjs';
import {saveCatalog} from './flix-studio-requests.mjs';
import {inviteCode,inviteLine,inviteMail,joinNote,shownNote,APPLIED_NOTE,REMOVED_NOTE,claimAddress,removedFromList,boardGroups,boardGuides,boardTab,consentOf,creatorRows,matchesCreator,videoOwners} from './flix-creator-rows.mjs';

const el=(tag,text='',cls='')=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,run,cls='')=>{const b=el('button',text,cls);b.type='button';b.onclick=run;return b};
const paths={invite:'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21c0-4 4-6 8-6 M18 14v6 M15 17h6',ask:'M4 5h16v11H9l-5 4z M8 9h8 M8 12h5',answer:'M5 4h14v16H5z M8.5 12l2.5 2.5 4.5-5',verify:'M5 4h14v16H5z M8.5 12l2.5 2.5 4.5-5',review:'M5 4h14v16H5z M8.5 12l2.5 2.5 4.5-5',record:'M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h4',video:'M12 5v14 M5 12h14',work:'M4 5h16v14H4z M4 9h16',watch:'M8 5v14l11-7z',channel:'M3 6h18v12H3z M10 9.5l4.5 2.5-4.5 2.5z',drop:'M6 6l12 12 M18 6L6 18',remove:'M5 7h14 M10 4h4 M7 7l1 13h8l1-13 M10 11v5 M14 11v5',stop:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M6 6l12 12',open:'M9 5h10v10 M19 5L8 16 M5 9v10h10',reload:'M20 6v5h-5 M19 11a7.5 7.5 0 1 0 1 5'};
function icon(name){
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(svg.namespaceURI,'path');
 for(const [key,value] of Object.entries({viewBox:'0 0 24 24','aria-hidden':'true',fill:'none',stroke:'currentColor','stroke-width':'1.8','stroke-linecap':'round','stroke-linejoin':'round'}))svg.setAttribute(key,value);
 path.setAttribute('d',paths[name]);svg.append(path);return svg;
}
const millis=time=>time?.toMillis?.()||0;
const day=ms=>ms?new Date(ms).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric'}):'';
const when=ms=>new Date(ms).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric',hour:'numeric',minute:'2-digit'});
const reason=e=>e?.code==='permission-denied'?'저장 권한을 확인하지 못했습니다. 다시 로그인해 주세요.':e?.message||'처리하지 못했습니다. 다시 시도하세요.';

/** Hides every work of a channel. All reads happen here; call write() after the caller has finished its own reads. */
export async function channelHide(tx,db,channel){
 const ref=doc(db,'flixPublic','catalog'),snap=await tx.get(ref);
 if(!snap.exists())throw Error('운영 공개 목록을 확인할 수 없습니다.');
 const {json,revision}=snap.data(),items=validateCatalog(JSON.parse(json)),next=validateCatalog(channelSuspension(items,channel)),count=items.filter(w=>w.sourceChannelId===channel&&!w.hidden).length;
 return {count,items:next,write(){
  if(!count)return;
  const text=JSON.stringify(next);
  if(new TextEncoder().encode(text).length>700000)throw Error('카탈로그 저장 한도 초과');
  tx.set(ref,{json:text,revision:revision+1,updatedAt:serverTimestamp()});
  tx.set(doc(db,'flixAutomation','catalogSignal'),{revision:revision+1,updatedAt:serverTimestamp()});
 }};
}
/** The public pages of this browser must not keep showing what was just hidden. */
export function forgetHidden({count,items}){
 if(!count)return;
 cachePublicValue(CATALOG_CACHE,items);try{localStorage.removeItem(RECOMMENDATIONS_CACHE)}catch{}
}

export async function mountCreatorBoard(root,{db,uid='',active,status,tab='',scope='',onTab=()=>{},onWaiting=()=>{},onUnscope=()=>{},readNotice,openDetails,findClaim,approveClaim,withdraw}){
 const board=el('section','','roster');board.setAttribute('aria-label','제작자 목록');root.append(board);
 let data=null,group=boardTab(tab),part='todo',word='',shown=20,busy=false;

 // Rules allow at most 30 records per request.
 async function all(name,...filters){
  const docs=[];
  for(let last=null,page=0;page<40;page++){
   const s=await getDocsFromServer(query(collection(db,name),...filters,orderBy(documentId()),...(last?[startAfter(last)]:[]),limit(30)));
   docs.push(...s.docs);if(s.docs.length<30)break;last=s.docs.at(-1);
  }
  return docs;
 }
 async function load(){
  board.replaceChildren(el('p','제작자 목록을 불러오는 중…','roster-guide'));
  try{
   const [items,channels,manual,online,applications,claims,submissions,replies]=await Promise.all([readPublicCatalog({force:true}),all('flixCreatorChannels'),all('flixCreatorOutreach'),all('flixCreatorConsent'),all('flixSubmissions',where('kind','==','creator')),all('flixCreatorClaims',where('state','==','pending')),all(WORKS,where('state','==','pending')),
    // The list works without them; only the automatic answers are missing then.
    all('flixCreatorReplies').catch(()=>[])]);
   if(!active())return;
   // Without the public list every creator would look unregistered, so nothing is shown instead.
   if(!Array.isArray(items))throw Error('공개 작품 목록을 확인하지 못했습니다.');
   const pending=applications.map(d=>({id:d.id,videoId:d.data().videoId||'',status:d.data().status,at:millis(d.data().createdAt)})),known=videoOwners(items);
   const [videos,texts]=await Promise.all([resolveApplicationVideos(pending.filter(a=>a.status==='pending'&&!known.has(a.videoId)).map(a=>a.videoId)),readReplyTexts(replies.flatMap(d=>d.data().ids||[]))]);
   if(!active())return;
   data={items,videos,applications:pending,channels:channels.map(d=>({...d.data(),id:d.id,at:millis(d.data().updatedAt)})),manual:new Map(manual.map(d=>[d.id,d.data()])),online:new Map(online.map(d=>[d.id,d.data()])),withdrawals:new Map(online.map(d=>[d.id,d])),replies:new Map(replies.map(d=>[d.id,d.data()])),texts,
    submissions:submissions.map(d=>({...d.data(),id:d.id,at:millis(d.data().createdAt),count:videoIds(d.data()).length})),
    claims:claims.map(d=>({...d.data(),id:d.id,at:millis(d.data().updatedAt),snap:d})),proofs:new Map()};
   frame();render();void findNumbers(data);
  }catch(e){if(active())board.replaceChildren(el('p','제작자 목록을 불러오지 못했습니다. '+reason(e),'roster-guide'),button('다시 불러오기',load))}
 }

 // The number an applicant left on YouTube is looked up in the background, so the list never waits for it.
 async function findNumbers(from){
  await Promise.all(from.claims.filter(c=>claimAddress(c)&&!(c.code&&c.code===inviteCode(from.manual.get(c.key)))).slice(0,10).map(async c=>{
   try{const {channelId}=await resolveClaimChannel(c),proof=await findOwnerNumber(channelId,c.code,c.at);if(proof)from.proofs.set(c.id,proof)}catch{}
  }));
  if(active()&&data===from&&from.proofs.size)render();
 }

 const view={};
 function frame(){
  view.groups=el('nav','','roster-groups');view.groups.setAttribute('aria-label','제작자 구분');
  for(const [key,label] of Object.entries(boardGroups)){
   const b=button('',()=>{group=key;part='todo';word=view.word.value='';shown=20;onTab(key);render()});
   b.dataset.group=key;b.append(el('span',label),el('b'));view.groups.append(b);
  }
  view.guide=el('p','','roster-guide');view.word=el('input');view.word.type='search';view.word.placeholder='이름 찾기';view.word.setAttribute('aria-label','제작자·작품 이름 찾기');view.word.autocomplete='off';view.word.value=word;
  view.word.oninput=()=>{word=view.word.value;shown=20;render()};
  const again=button('',load);again.setAttribute('aria-label','목록 새로고침');again.title='목록 새로고침';again.append(icon('reload'));
  view.find=el('div','','roster-find');const invite=button('',()=>openInvite(),'roster-invite');invite.append(icon('video'),el('span','먼저 요청하기'));view.find.append(view.word,invite,again);
  view.rows=el('div','','roster-rows');
  view.parts=el('nav','','roster-parts');view.parts.setAttribute('aria-label','내가 먼저 등록 구분');
  for(const [key,label] of [['todo','할 일'],['them','답장 기다리는 중'],['none','연락 안 함']]){const b=button('',()=>{part=key;shown=20;render()});b.dataset.part=key;b.append(el('span',label),el('b'));view.parts.append(b)}
  board.replaceChildren(view.groups,view.guide,view.parts,view.find,view.rows);
 }
 function render(){
  const {rows,finished}=creatorRows(data);
  for(const id of finished)void settle(id);
  if(scope&&!rows.some(row=>row.channelId===scope)){scope='';onUnscope(true)}
  if(!group)group=rows.some(row=>row.step.group==='applied')?'applied':'mine';
  onWaiting(rows.filter(row=>row.application).length);
  for(const b of view.groups.children){b.lastChild.textContent=String(rows.filter(row=>row.step.group===b.dataset.group).length);b.setAttribute('aria-pressed',String(!scope&&!word&&b.dataset.group===group))}
  const checkedAt=millis(data.replies.get('status')?.checkedAt);
  view.guide.textContent=scope?'선택한 제작자입니다. 색칠된 버튼이 다음에 할 일입니다.':word?'모든 제작자에서 찾은 결과입니다.':boardGuides[group]+(group==='mine'&&checkedAt?' 마지막 확인: '+when(checkedAt):'');
  view.groups.hidden=view.find.hidden=!!scope;
  let found=rows.filter(row=>scope?row.channelId===scope:word?matchesCreator(row,word):row.step.group===group);
  // Creators who already got the notice would push the rest out of sight, so they have a list of their own.
  const split=!scope&&!word&&group==='mine',parts={todo:found.filter(row=>row.step.turn==='me'),them:found.filter(row=>row.step.turn==='them'),none:found.filter(row=>row.step.turn==='none')};
  view.parts.hidden=!split||!parts.them.length&&!parts.none.length;
  if(split){
   const shownPart=parts[part].length?part:Object.keys(parts).find(key=>parts[key].length)||'todo';
   for(const b of view.parts.children){b.lastChild.textContent=String(parts[b.dataset.part].length);b.setAttribute('aria-pressed',String(b.dataset.part===shownPart));b.hidden=b.dataset.part==='none'&&!parts.none.length}
   found=parts[shownPart];
  }
  // Redrawing must not drop the keyboard position.
  const focused=document.activeElement?.closest?.('.roster-row')?.dataset.creator;
  view.rows.replaceChildren(...found.slice(0,shown).map(card));
  if(!found.length)view.rows.append(el('p',word?'찾는 제작자가 없습니다.':{applied:'처리할 신청이 없습니다.',mine:'동의를 받을 제작자가 없습니다.',done:'아직 완료한 제작자가 없습니다.',stopped:'거절하거나 철회한 제작자가 없습니다.'}[group],'roster-guide'));
  if(found.length>shown)view.rows.append(button('더 보기 · '+(found.length-shown)+'명',()=>{shown+=20;render()}));
  if(scope){const back=button('전체 제작자 보기',()=>{scope='';onUnscope(false);render()});view.rows.append(back)}
  if(focused){const row=[...view.rows.querySelectorAll('.roster-row')].find(x=>x.dataset.creator===focused);(row?.querySelector('[data-next]')||row?.querySelector('.roster-tools>*'))?.focus({preventScroll:true})}
 }
 // Agreed and public, or refused: nobody has to close the application by hand.
 async function settle(id,status='reviewed'){
  data.applications.find(a=>a.id===id).status=status;
  try{await updateDoc(doc(db,'flixSubmissions',id),{status,reviewedAt:serverTimestamp()})}catch{}
 }
 async function act(control,run){
  if(busy||!active())return;
  busy=true;control.disabled=true;
  try{await run()}catch(e){status(reason(e))}finally{busy=false;control.disabled=false}
 }

 /** Written by someone else, so shown as plain text only. */
 function replyBox(reply){
  const quote=el('blockquote','','roster-reply');const text=reply.ids.map(id=>data.texts.get(id)).filter(Boolean).join('\n'),url=replyUrl(reply);
  quote.append(el('p',text||'답글 내용을 불러오지 못했습니다. 유튜브에서 확인하세요.'),el('small',day(reply.at)+' · 영상을 올린 채널의 답글'));
  if(url){const link=el('a','유튜브에서 보기');link.href=url;link.target='_blank';link.rel='noopener noreferrer';quote.append(link)}
  return quote;
 }
 function card(row){
  const a=row.application,box=el('article','','roster-row'),head=el('div','','roster-row-head'),state=el('span',row.step.label,'roster-step'),info=el('div','','roster-row-info');
  box.dataset.creator=row.key;state.dataset.turn=row.step.group==='done'?'done':row.step.turn;
  head.append(el('h3',row.name||'채널 확인 필요'),state);
  const sent=!a&&row.consent==='waiting'&&row.record?.sentAt,since=[a?.kind==='submit'?submissionKinds[a.work]||'등록 신청':a?.kind==='studio'?(a.videos?'작품 등록 · 제작자 공간 신청':'제작자 공간 신청'):a?'작품 등록 신청':row.applied?'제작자가 신청':'',a?day(row.at):sent?day(millis(sent))+(row.record.method==='email'?' 이메일 보냄':' 안내문 보냄'):''].filter(Boolean).join(' · ');
  if(since)info.append(el('span',since,'roster-since'));
  if(row.noticeMissing)info.append(el('span','예전에 댓글로 남긴 안내문이 유튜브에 없습니다. 답글을 기다리지 말고 이메일로 다시 알리세요.','roster-missing'));
  if(row.replyFailed)info.append(el('span','답글을 자동으로 확인할 수 없는 채널입니다. 직접 확인하세요.','roster-missing'));
  const works=row.works.length,title=a?.videoId?a.title||'영상 '+a.videoId:works?row.works[0].title+(works>1?' 외 '+(works-1)+'개':''):'',open=a?.kind==='submit'?'':a?.kind==='work'?a.live&&a.workId:works&&row.works[0].id;
  const text=a?.kind==='submit'?a.title+' · 영상 '+a.count+'개':a?.videoId?title+(a.videos?.length>1?' 외 '+(a.videos.length-1)+'개':'')+(a.live?' · 공개 중':''):works?'공개 중 '+works+'개 · '+title:a?a.url?decodeURI(a.url).replace('https://www.',''):'신청한 주소가 유튜브 채널과 맞지 않습니다':row.hidden.length?'숨긴 작품 '+row.hidden.length+'개':'공개 작품 없음';
  if(open){const link=el('a',text,'roster-public');link.href='/?work='+encodeURIComponent(open);link.target='_blank';link.rel='noopener';link.setAttribute('aria-label',text+' · 사이트에서 보기');link.append(icon('open'));info.append(link)}
  else info.append(el('span',text));
  const tools=el('div','','roster-tools');for(const key of [...toolKeys(row),...(!a&&row.step.group==='mine'?['remove']:[])])tools.append(tool(row,key));
  box.append(head,info,tools);
  if(row.reply)box.append(replyBox(row.reply));
  return box;
 }
 function toolKeys(row){
  const a=row.application;
  if(a?.kind==='submit')return ['review','channel'];
  if(a?.videos)return ['verify','watch','video','drop'];
  if(a?.kind==='studio')return a.url?['verify','channel','drop']:['drop'];
  if(a&&row.consent==='stopped')return ['watch','answer','drop'];
  if(a&&row.consent!=='withdrawing')return ['video','watch','answer','drop'];
  if(row.consent==='withdrawing')return ['stop','channel','record'];
  if(row.consent==='stopped')return ['channel','record'];
  if(row.consent==='agreed')return [row.step.next==='work'?'work':'video','channel',...(row.studio?[]:['invite']),'record'];
  return ['ask','answer','video','channel'];
 }
 /** The registration screen of this creator, with the applied video already picked. */
 const registerUrl=row=>'/admin/?channel='+encodeURIComponent(row.channelId)+(row.application?.videoId?'&pick='+row.application.videoId:'');
 function tool(row,key){
  const a=row.application,label={ask:'이메일',invite:'공간 초대',answer:'답변 기록',verify:a?.invited?'승인':'번호 확인',review:'신청 확인',record:'기록',video:a||!row.works.length?'영상 등록':'영상 추가',work:'작품 열기',watch:'영상 보기',channel:'채널',drop:'제외',remove:'제거',stop:'공개 중단'}[key];
  const address={video:row.registered&&registerUrl(row),work:'/admin/?work='+encodeURIComponent(row.hidden[0]?.id||''),watch:a?.videoId&&'https://www.youtube.com/watch?v='+a.videoId,channel:row.channelId?officialChannelLink(row.channelId):a?.url}[key];
  const item=address?el('a','','roster-tool'):button('',()=>run[key](row,item),'roster-tool');
  if(address){item.href=address;if(['watch','channel'].includes(key)){item.target='_blank';item.rel='noopener noreferrer'}}
  item.append(icon(key),el('span',label));item.dataset.tool=key;item.setAttribute('aria-label',label+' · '+(row.name||'신청'));
  if(row.step.next===key){item.dataset.next='';item.title='다음에 할 일'}
  if(!address&&!run[key])item.disabled=true;
  return item;
 }
 const run={
  ask:(row,b)=>act(b,()=>openNotice(row)),
  invite:(row,b)=>act(b,()=>openSpace(row)),
  remove:(row,b)=>act(b,()=>removeCreator(row)),
  answer:row=>openAnswer(row),record:row=>openAnswer(row),
  verify:(row,b)=>act(b,()=>openNumber(row)),
  review:(row,b)=>act(b,()=>openSubmission(row)),
  video:(row,b)=>act(b,async()=>{if(!row.channelId)throw Error('유튜브에서 영상을 찾지 못했습니다. 비공개이거나 삭제된 영상이면 신청을 제외하세요.');await register(row);location.href=registerUrl(row)}),
  drop:(row,b)=>act(b,async()=>{
   const a=row.application;
   // The videos may come from someone else, such as the real creator of a falsely claimed channel: they stay for their own decision.
   if(!confirm((a.videos?'제작자 공간 신청을 목록에서 뺄까요? 함께 표시된 작품 신청은 따로 남습니다.':'이 신청을 목록에서 뺄까요?')+' 제작자에게 자동으로 알리지 않습니다.'+(row.works.length?' 공개 중인 작품은 그대로 둡니다.':'')))return;
   if(a.kind==='studio'){await setDoc(doc(db,'flixCreatorClaims',a.id),{state:'declined',updatedAt:serverTimestamp()},{merge:true});data.claims=data.claims.filter(c=>c.id!==a.id)}
   else{await updateDoc(doc(db,'flixSubmissions',a.id),{status:'declined',reviewedAt:serverTimestamp()});data.applications.find(x=>x.id===a.id).status='declined'}
   if(!active())return;render();status(a.videos?'제작자 공간 신청을 뺐습니다. 작품 신청은 목록에 남아 있으니 따로 확인하세요.':'신청을 목록에서 뺐습니다.');
  }),
  stop:(row,b)=>act(b,()=>withdraw(data.withdrawals.get(row.channelId)))
 };

 async function register(row){
  if(row.registered)return;
  const ref=doc(db,'flixCreatorChannels',row.channelId),key=doc(db,'flixCreatorChannelKeys',row.channelId),url=officialChannelLink(row.channelId);
  await runTransaction(db,async tx=>{
   const [old,mapping]=await Promise.all([tx.get(ref),tx.get(key)]);
   if(!active())throw Error('로그인이 변경되었습니다.');
   if(mapping.exists()&&mapping.data().channelId!==row.channelId)throw Error('다른 채널에 이미 등록된 주소입니다.');
   if(!old.exists())tx.set(ref,{name:row.name.slice(0,120),url,ownerUid:'',updatedAt:serverTimestamp()});
   if(!mapping.exists())tx.set(key,{channelId:row.channelId});
  });
  data.channels.push({id:row.channelId,name:row.name,url,ownerUid:'',at:Date.now()});row.registered=true;
 }
 /** Saves what the creator answered. The evidence says how it was confirmed, and a refusal hides the works at once. */
 async function decide(row,state,memo=''){
  if(!active())throw Error('로그인이 변경되었습니다.');
  if(!row.channelId)throw Error('유튜브에서 채널을 확인하지 못했습니다. 목록을 새로고침한 뒤 다시 시도하세요.');
  const stop=['declined','withdrawn'].includes(state),old=row.record,a=row.application,video=a?.kind==='work'?' · https://www.youtube.com/watch?v='+a.videoId:'';
  await register(row);
  const via=row.reply||old?.method==='channel'?'채널 이름으로 달린 답글에서 ':'제작자의 답변에서 ';
  const proof=state==='sent'?old?.state==='closed'?'다시 요청':'':(row.applied?APPLIED_NOTE+' · ':'')+(memo.trim()||via+(state==='waiting'?'내용 확인, 더 기다림':(stop?'거절':'동의')+' 확인'))+(row.reply?' · '+replyUrl(row.reply):'')+video,ref=doc(db,'flixCreatorOutreach',row.channelId);
  const hidden=await runTransaction(db,async tx=>{
   const fresh=await tx.get(ref);
   if(!active())throw Error('로그인이 변경되었습니다.');
   if(fresh.exists()!==!!old||old&&!fresh.data().updatedAt.isEqual(old.updatedAt))throw Error('다른 화면에서 기록이 바뀌었습니다. 목록을 새로고침하세요.');
   const hide=stop?await channelHide(tx,db,row.channelId):null;hide?.write();
   tx.set(ref,{name:row.name.slice(0,120),state,method:state==='sent'?'email':old?.method&&old.method!=='none'?old.method:'other',note:joinNote(old?.note,proof),promoPostedAt:old?.promoPostedAt||null,sentAt:state==='sent'?serverTimestamp():old?.sentAt||serverTimestamp(),updatedAt:serverTimestamp()});
   return hide;
  });
  if(hidden){
   forgetHidden(hidden);data.items=hidden.items;
   const owners=videoOwners(data.items);
   for(const x of data.applications)if(x.status==='pending'&&(owners.get(x.videoId)||data.videos.get(x.videoId))?.channelId===row.channelId)void settle(x.id,'declined');
  }
  data.manual.set(row.channelId,(await getDocFromServer(ref)).data());
 }

 /** Deletes the works, keeps their originals from coming back and takes the creator off the list, all or nothing. */
 async function removeCreator(row){
  const all=[...row.works,...row.hidden],titles=all.slice(0,5).map(w=>w.title).join(', ')+(all.length>5?' 외 '+(all.length-5)+'개':'');
  if(!confirm('‘'+row.name+'’ 제작자를 제거할까요?\n\n'+(all.length?'작품 '+all.length+'개를 홈페이지에서 삭제합니다: '+titles+'\n이 영상들은 자동으로 다시 등록되지 않습니다. 유튜브 원본은 그대로이고, 30일 안에는 관리자 기록에서 복구할 수 있습니다.':'등록된 작품이 없어 목록에서만 뺍니다.')))return;
  await register(row);
  const at=(name,id)=>doc(db,name,id),cat=at('flixPublic','catalog'),curationRef=at('flixAutomation','curation'),ref=at('flixCreatorOutreach',row.channelId),old=row.record;
  const plan=await runTransaction(db,async tx=>{
   const [snap,curation,fresh]=await Promise.all([cat,curationRef,ref].map(r=>tx.get(r)));
   if(!active())throw Error('로그인이 변경되었습니다.');
   if(!snap.exists())throw Error('운영 공개 목록을 확인할 수 없습니다.');
   const catalog=snap.data(),next=removeCreatorPlan(validateCatalog(JSON.parse(catalog.json)),row.channelId,curation.data());
   // Only what the confirmation named may be deleted.
   if(fresh.exists()!==!!old||old&&!fresh.data().updatedAt.isEqual(old.updatedAt)||next.works.map(w=>w.id).sort().join()!==all.map(w=>w.id).sort().join())throw Error('다른 화면에서 작품이나 기록이 바뀌었습니다. 목록을 새로고침하세요.');
   if(next.works.length)saveCatalog(tx,db,uid,cat,catalog,next.items,'delete');
   if(next.settingsChanged)tx.set(curationRef,{...next.settings,updatedAt:serverTimestamp()});
   tx.set(ref,{name:row.name.slice(0,120),state:'closed',method:old?.method&&old.method!=='none'?old.method:'other',note:[String(old?.note||'').trim(),REMOVED_NOTE+' · 작품 '+next.works.length+'개 삭제'].filter(Boolean).join('\n').slice(-500),promoPostedAt:old?.promoPostedAt||null,sentAt:old?.sentAt||serverTimestamp(),updatedAt:serverTimestamp()});
   return next;
  });
  if(plan.works.length){data.items=plan.items;forgetHidden({count:1,items:plan.items})}
  data.manual.set(row.channelId,(await getDocFromServer(ref)).data());
  if(!active())return;
  render();status(row.name+' · '+(plan.works.length?'작품 '+plan.works.length+'개를 삭제하고 ':'')+'목록에서 제거했습니다.');
 }

 function openDialog(title,...content){
  const dialog=el('dialog','','outreach-dialog roster-answer'),heading=el('h2',title),message=el('p','','roster-answer-message');
  heading.id='creatorAnswerTitle';heading.tabIndex=-1;dialog.setAttribute('aria-labelledby',heading.id);message.setAttribute('role','alert');
  dialog.append(heading,...content,message);dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);
  // The page behind the dialog is out of reach, so a failure has to be told inside.
  const save=async work=>{
   if(busy)return;
   busy=true;for(const b of dialog.querySelectorAll('button'))b.disabled=true;message.textContent='';
   try{const done=await work();if(done===false)return;dialog.close();if(!active())return;render();if(done)status(done)}
   catch(e){message.textContent=reason(e)}finally{busy=false;for(const b of dialog.querySelectorAll('button'))b.disabled=false}
  };
  // Shown once complete, on its title: no text field may open the phone keyboard and Enter must not record anything.
  return {dialog,save,show(){dialog.showModal();heading.focus()}};
 }
 function openAnswer(row){
  const agreed=row.consent==='agreed',stopped=['stopped','withdrawing'].includes(row.consent),memo=el('input'),label=el('label','답장 내용이나 메모 (선택)'),actions=el('div','','roster-answer-actions'),more=el('div','','studio-actions');
  memo.maxLength=350;memo.placeholder='나중에 증거가 됩니다';memo.autocomplete='off';label.append(memo);
  const guide=el('p',agreed?'동의 완료로 기록되어 있습니다.':stopped?(row.works.length?'거절·철회로 기록되어 있지만 공개 중인 작품이 '+row.works.length+'개 남아 있습니다.':'거절·철회로 기록되어 있습니다. 작품은 공개하지 않습니다.')+(row.onlineStop?' 제작자가 온라인으로 철회했으므로, 다시 소개하려면 제작자가 온라인에서 다시 동의해야 합니다.':''):row.reply?'영상을 올린 채널이 직접 쓴 답글입니다. 내용을 읽고 누르세요. 답글 주소는 증거로 함께 저장됩니다.':'제작자가 보낸 이메일 답장이나 채널 이름으로 쓴 글을 직접 확인한 뒤 누르세요. 다른 사람이 보낸 답변은 동의가 아닙니다.');
  const past=row.record?.note?el('p',day(millis(row.record.updatedAt))+' 기록\n'+shownNote(row.record.note),'roster-answer-past'):'';
  const {dialog,save,show}=openDialog(row.name+' · '+(agreed||stopped?'기록':'답변 기록'),guide,...(row.reply?[replyBox(row.reply)]:[]),...(past?[past]:[]),actions,label,more);
  const add=(text,state,done,{ask='',primary=false}={})=>{const b=button(text,async()=>{let saved=false;await save(async()=>{if(ask&&!confirm(ask))return false;await decide(row,state,memo.value);saved=true;return row.name+' · '+done});if(saved&&state==='agreed')await offerSpace(row.channelId)});if(primary)b.dataset.tone='primary';actions.append(b)};
  if(!agreed&&!row.onlineStop)add(stopped?'다시 동의했어요':'동의했어요','agreed',row.application&&!row.application.live?'동의를 기록했습니다. 이제 영상을 등록하세요.':stopped&&row.hidden.length?'동의를 기록했습니다. 숨긴 작품은 작품 화면에서 다시 공개하세요.':'동의를 기록했습니다.',{primary:!stopped});
  if(!stopped||row.works.length)add(stopped?'공개 작품 숨기기':agreed?'동의를 철회했어요':'거절했어요',agreed||stopped?'withdrawn':'declined','기록하고 공개 작품을 숨겼습니다.',{ask:'공개 중인 작품 '+row.works.length+'개를 모두 숨기고 '+(agreed||stopped?'철회':'거절')+'로 기록할까요? 작품 정보는 지우지 않습니다.',primary:stopped});
  if(row.reply)add('아직 정해지지 않았어요 · 더 기다리기','waiting','답글을 확인했습니다. 새 답글이 오면 다시 보여드립니다.');
  if(row.consent==='none'&&!row.application)add('이메일을 보냈고 기다려요','sent','보낸 것으로 기록했습니다.');
  if(row.registered)more.append(button('자세한 기록',()=>{dialog.close();void openDetails(row,load).catch(e=>status(reason(e)))}));
  more.append(button('닫기',()=>dialog.close()));show();
 }
 /** The records may have changed since they were shown. Whoever refused gets no notice. */
 async function readConsent(id){
  const [manual,online]=await Promise.all(['flixCreatorOutreach','flixCreatorConsent'].map(name=>getDocFromServer(doc(db,name,id))));
  if(!active())throw Error('로그인이 변경되었습니다.');
  if(manual.exists())data.manual.set(id,manual.data());else data.manual.delete(id);
  if(online.exists()){data.online.set(id,online.data());data.withdrawals.set(id,online)}
  return consentOf(data.manual.get(id),data.online.get(id));
 }
 const refusal=consent=>['stopped','withdrawing'].includes(consent),REFUSED='소개를 원하지 않는다고 답한 제작자입니다. 다시 요청하지 마세요.';
 async function askable(id){if(refusal(await readConsent(id)))throw Error(REFUSED)}
 /** Shows one creator alone, whichever group the creator is in. */
 function reveal(row){word=view.word.value=row.name;shown=100;render();[...view.rows.children].find(x=>x.dataset.creator===row.key)?.scrollIntoView({block:'nearest'})}
 /** One email to one creator, from the address to the record. Nothing is saved before the operator says what happened. */
 /** Opens the finished letter in Gmail or the mail app. The text can be edited until the very moment it is opened. */
 function mailLinks(emails,subject,body){
  const outside=(text,cls='roster-open')=>{const a=el('a',text,cls);a.href='#';a.rel='noopener noreferrer';return a};
  return emails.flatMap(email=>{
   const write=outside(email+' · Gmail로 쓰기'),app=outside('다른 메일 앱으로 쓰기');write.target='_blank';write.dataset.tone='primary';
   write.onclick=()=>{write.href=gmailDraft(email,subject,body.value)};app.onclick=()=>{app.href=mailDraft(email,subject,body.value)};return [write,app];
  });
 }
 /** Saved before the letter is shown: a link that was sent must always be recognised. The same creator keeps the same link. */
 async function readInvite(row){
  const ref=doc(db,'flixCreatorOutreach',row.channelId);await register(row);
  const code=await runTransaction(db,async tx=>{
   const fresh=await tx.get(ref),old=fresh.exists()?fresh.data():null;
   if(!active())throw Error('로그인이 변경되었습니다.');
   if(consentOf(old,data.online.get(row.channelId))!=='agreed')throw Error('소개에 동의한 제작자에게만 보낼 수 있습니다. 목록을 새로고침하세요.');
   const known=inviteCode(old);if(known)return known;
   const made=crypto.randomUUID();
   tx.set(ref,{name:row.name.slice(0,120),state:['agreed','agreedPromo'].includes(old?.state)?old.state:'agreed',method:old?.method&&old.method!=='none'?old.method:'other',note:joinNote(old?.note,inviteLine(made)),promoPostedAt:old?.promoPostedAt||null,sentAt:old?.sentAt||serverTimestamp(),updatedAt:serverTimestamp()});
   return made;
  });
  data.manual.set(row.channelId,(await getDocFromServer(ref)).data());return code;
 }
 /** Whoever agreed gets the creator space, too: a letter with a private link instead of the number on YouTube. */
 async function openSpace(row){
  const [code,emails]=await Promise.all([readInvite(row),findPublicEmails(row.channelId)]);if(!active())return;
  const draft=inviteMail(row.name,row.channelId,code),body=el('textarea'),actions=el('div','','roster-answer-actions'),note=el('p','','roster-guide');
  body.rows=8;body.maxLength=6000;body.value=draft.body;body.setAttribute('aria-label','보낼 내용');note.setAttribute('role','status');
  const copy=button('내용 복사 · 받은 메일에 답장하기',async()=>{try{await navigator.clipboard.writeText(body.value);note.textContent='복사했습니다. 제작자가 보낸 메일에 답장으로 붙여넣으세요.'}catch{body.focus();body.select();note.textContent='선택된 내용을 직접 복사하세요.'}});
  const {dialog,show}=openDialog(row.name+' · 제작자 공간 초대',el('p','이 메일을 보내면 제작자가 전용 링크로 로그인해 신청합니다. 번호 댓글은 필요 없고, 신청이 오면 승인만 누르면 됩니다.'),actions,el('p','전용 링크이니 그 제작자에게만 보내세요. 유튜브 댓글이나 공개된 곳에는 올리지 마세요.','roster-missing'),body,note);
  actions.append(...mailLinks(emails,draft.subject,body),copy,button('닫기',()=>dialog.close()));show();
 }
 async function offerSpace(channelId){
  const rows=creatorRows(data).rows.filter(row=>row.channelId===channelId),row=rows.find(r=>!r.application)||rows[0];
  if(!active()||!row||row.consent!=='agreed'||row.studio||rows.some(r=>r.application?.kind==='studio'))return;
  try{await openSpace(row)}catch(e){status('동의는 기록했습니다. 제작자 공간 초대는 목록의 공간 초대 버튼으로 다시 열 수 있습니다. '+reason(e))}
 }
 async function openNotice(row,{found=false}={}){
  await askable(row.channelId);
  const [draft,emails]=await Promise.all([readNotice(row),findPublicEmails(row.channelId)]);
  if(!active())return;
  const body=el('textarea'),actions=el('div','','roster-answer-actions'),result=el('div','','roster-answer-actions'),note=el('p','','roster-guide'),outside=(text,href)=>{const a=el('a',text,'roster-open');a.href=href;a.target='_blank';a.rel='noopener noreferrer';return a};
  body.rows=8;body.maxLength=6000;body.value=draft.body;body.setAttribute('aria-label','보낼 내용');note.setAttribute('role','status');
  const copy=button('내용 복사',async()=>{try{await navigator.clipboard.writeText(body.value);note.textContent='복사했습니다. 메일에 붙여넣으세요.'}catch{body.focus();body.select();note.textContent='선택된 내용을 직접 복사하세요.'}});
  const {dialog,save,show}=openDialog(row.name+' · 이메일로 알리기',...(emails.length?[]:[el('p','공개된 이메일을 찾지 못했습니다. 채널 정보의 ‘이메일 주소 보기’에도 없으면 ‘이메일이 없어요’를 누르세요.')]),...(draft.early?[el('p','저장해 둔 안내문에 ‘소개하고 있습니다’가 있습니다. 아직 공개하지 않은 제작자이니 고쳐서 보내세요.','roster-missing')]:[]),actions,el('p','같은 내용을 유튜브 댓글로 올리지 마세요. 스팸으로 처리되어 채널이 삭제될 수 있습니다.','roster-missing'),body,note,result);
  actions.append(...mailLinks(emails,draft.subject,body));
  if(!emails.length)actions.append(outside('채널 정보에서 이메일 찾기',officialChannelLink(row.channelId)+'/about'));
  actions.append(copy);
  const sent=button('메일을 보냈어요',()=>save(async()=>{await decide(row,'sent');if(found)reveal(row);return row.name+' · 보낸 것으로 기록했습니다. 답장이 오면 ‘답변 기록’을 누르세요.'}));
  result.append(sent);
  if(!row.application&&row.consent!=='closed')result.append(button('이메일이 없어요 · 연락 안 함',()=>save(async()=>{await decide(row,'closed','공개 이메일 없음');return row.name+' · 연락하지 않는 제작자로 옮겼습니다. 작품은 그대로 공개됩니다.'})));
  result.append(button('닫기',()=>dialog.close()));show();
 }
 /** Asks a creator before anything is public: one pasted address leads to the prepared email. */
 function openInvite(){
  const form=el('form'),label=el('label','유튜브 영상이나 채널 주소'),input=el('input'),find=el('button','제작자 찾기'),result=el('div','','roster-invite-result'),more=el('div','','roster-answer-actions');
  input.type='text';input.inputMode='url';input.maxLength=500;input.autocomplete='off';input.placeholder='https://www.youtube.com/…';find.type='submit';find.dataset.tone='primary';label.append(input);result.setAttribute('role','status');
  form.append(label,find);more.append(button('닫기',()=>dialog.close()));
  const {dialog,save,show}=openDialog('먼저 요청하기',el('p','아직 등록하지 않은 제작자에게 소개해도 되는지 먼저 물어봅니다. 작품은 공개되지 않습니다.'),form,result,more);
  input.oninput=()=>{result.replaceChildren();find.dataset.tone='primary'};
  form.onsubmit=event=>{event.preventDefault();void save(async()=>{result.replaceChildren();const found=await resolveCreatorLink(input.value);await showFound(found);return false})};
  async function showFound(found){
   const id=found.channelId,consent=await readConsent(id);
   const rows=creatorRows(data).rows.filter(row=>row.channelId===id),known=rows.find(row=>row.application)||rows[0];
   const visit=el('a',found.name);visit.href=officialChannelLink(id);visit.target='_blank';visit.rel='noopener noreferrer';
   const name=el('p','','roster-invite-name');name.append(visit);result.append(name);delete find.dataset.tone;if(found.title)result.append(el('p','영상: '+found.title));
   const refused=refusal(consent),fresh=!refused&&(!known||!known.application&&!known.applied&&!known.works.length&&!known.hidden.length&&['none','closed'].includes(consent));
   if(!fresh){
    result.append(el('p',refused?REFUSED:known?'이미 목록에 있는 제작자입니다. 지금 상태: '+known.step.label:'이미 소개에 동의한 제작자입니다. 관리자의 영상 등록에서 영상을 등록하세요.'));
    if(known)result.append(button('목록에서 보기',()=>{dialog.close();reveal(known)}));
    return;
   }
   if(removedFromList(data.manual.get(id)))result.append(el('p','전에 목록에서 제거한 제작자입니다. 메일을 보내면 목록에 다시 나타납니다.'));
   const row=known||{key:id,channelId:id,name:found.name,consent,record:data.manual.get(id)||null,works:[],hidden:[],registered:data.channels.some(c=>c.id===id)};
   const go=button('이메일 준비하기',()=>{dialog.close();void openNotice(row,{found:true}).catch(e=>status(reason(e)))});
   go.dataset.tone='primary';result.append(go);
  }
  show();
 }
 /** The videos are read from YouTube again, so the operator decides on what is public right now. */
 async function openSubmission(row){
  const s=data.submissions.find(x=>x.id===row.application.id),ids=videoIds(s),fresh=s.kind==='new',found=await lookupVideos(ids);
  if(!active())return;
  const target=fresh?null:data.items.find(w=>w.id===s.workId),{ready,problems,already}=checkVideos(ids,found,{channelId:s.channelId,items:data.items,workId:s.workId}),notes=reviewNotes(s,ready,data.items);
  if(['stopped','withdrawing'].includes(row.consent))problems.push({videoId:'',title:'소개를 거절하거나 철회한 채널',reason:'공개할 수 없습니다. 반려하세요.'});
  const list=el('ol','','register-videos'),actions=el('div','','roster-answer-actions'),text=(label,value,max,rows)=>{const box=el('label',label),input=el(rows?'textarea':'input');if(rows)input.rows=rows;input.maxLength=max;input.value=value;box.append(input);return {box,input}};
  list.append(...ready.map(c=>videoRow(c)));
  const alerts=[...problems.map(p=>(p.title||'영상 '+p.videoId)+' · '+p.reason),...(already.length?['이미 추가된 영상 '+already.length+'개는 건너뜁니다.']:[]),...notes],warn=el('ul','','register-notes');warn.append(...alerts.map(x=>el('li',x)));
  const title=text('작품 이름',s.title,100),description=text('작품 소개',s.description,500,5),reply=text('반려할 때 제작자에게 보일 이유','',300,2);
  const facts=fresh?[submissionForms[s.form],s.genre.split('·').join(', ')]:[target?(target.displayTitle||target.title)+'에 추가 · 현재 '+target.episodes.length+'회':'작품을 찾지 못했습니다',s.form==='finished'?'이번 회차로 완결':''];
  const {dialog,save,show}=openDialog(row.name+' · '+submissionKinds[s.kind],el('p',facts.filter(Boolean).join(' · ')),...(alerts.length?[warn]:[]),list,...(fresh?[title.box,description.box]:[]),actions,reply.box);
  dialog.classList.add('register-review');
  const drop=()=>{data.submissions=data.submissions.filter(x=>x!==s)};
  if(!problems.length){
   const yes=button('확인했어요 · 공개',()=>save(async()=>{
    const plan=await publishSubmission({db,uid,active},s,fresh?{title:title.input.value,description:description.input.value}:{},found.items);
    forgetHidden({count:1,items:plan.items});data.items=plan.items;drop();
    return s.title+' · '+(plan.added?'영상 '+plan.added+'개를 공개했습니다. 제작자에게는 제작자 공간에서 알려드립니다.':(plan.items.find(w=>w.id===plan.workId)?.status==='완결'?'이미 모두 등록된 영상입니다. 작품은 완결로 표시됩니다.':'이미 모두 등록된 영상이라 신청만 마쳤습니다.'));
   }));yes.dataset.tone='primary';actions.append(el('p','영상을 열어 AI 작품인지, 권리와 내용에 문제가 없는지 확인한 뒤 누르세요.'),yes);
  }
  const back=button('반려',()=>save(async()=>{await declineSubmission({db,active},s,reply.input.value);drop();return s.title+' · 신청을 반려했습니다.'}));
  dialog.lastElementChild.before(back,button('닫기',()=>dialog.close()));show();
 }
 async function openNumber(row){
  const claim=data.claims.find(c=>c.id===row.application.id),videos=row.application.videos,found=await findClaim(claim.snap),invited=row.application.invited&&inviteCode(data.manual.get(found.channelId))===claim.code,proof=invited?null:await findOwnerNumber(found.channelId,claim.code,claim.at);
  if(!active())return;
  if(proof)data.proofs.set(claim.id,proof);else data.proofs.delete(claim.id);
  const number=el('strong',verificationNumber(claim.code),'roster-number'),check=el('input'),label=el('label','','outreach-check'),actions=el('div','','roster-answer-actions'),content=[];
  check.type='checkbox';check.checked=!!proof?.agreed;label.append(check,el('span','작품 소개 동의도 함께 적혀 있어요'));
  if(invited)content.push(el('p','"'+found.name+'" 제작자에게 보낸 초대 메일의 전용 링크로 신청했습니다. 소개 동의도 기록되어 있습니다. '+(videos?'승인하면 신청한 영상의 등록 화면으로 넘어갑니다.':'승인하면 끝납니다.')));
  else if(proof){
   const quote=el('blockquote','','roster-reply');quote.append(el('p',proof.text));if(proof.url){const link=el('a','유튜브에서 보기');link.href=proof.url;link.target='_blank';link.rel='noopener noreferrer';quote.append(link)}
   content.push(el('p','"'+found.name+'" 채널이 자기 영상에 남긴 확인번호를 찾았습니다. '+(videos?'승인하면 제작자 공간이 열리고, 신청한 영상이 골라진 등록 화면으로 넘어갑니다.':'승인하면 끝납니다.')),quote,label);
  }else content.push(el('p','아직 번호를 찾지 못했습니다. 제작자가 자기 영상에 아래 번호를 댓글로 남기면 자동으로 찾습니다. 방금 남겼다면 조금 뒤에 다시 확인하세요.'),number,label);
  const {dialog,save,show}=openDialog(found.name+(invited?' · 제작자 공간 승인':' · 번호 확인'),...content,actions);
  const yes=button(proof||invited?(videos?'승인하고 영상 등록하기':'승인'):'이메일 등으로 본인을 확인했어요 · 승인',()=>save(async()=>{
   if(!proof&&!invited&&!confirm('신청한 사람이 이 채널의 주인이라는 것을 직접 확인했나요?\n\n유튜브에서 번호만 보고 승인하지 마세요. 다른 사람이 남의 번호를 베껴 신청할 수 있습니다.'))return false;
   await approveClaim(claim.snap,found);
   data.claims=data.claims.filter(c=>c!==claim);
   const known=data.channels.find(c=>c.id===found.channelId);
   if(known)known.ownerUid=claim.id;else data.channels.push({id:found.channelId,name:found.name,url:claim.url,ownerUid:claim.id,at:Date.now()});
   const next=text=>{if(videos)location.href=registerUrl({channelId:found.channelId,application:row.application});return text};
   if(invited)return next(found.name+' · 제작자 공간을 승인했습니다.');
   if(!check.checked)return next(found.name+' · 제작자 공간을 승인했습니다. 작품 소개 동의는 제작자가 제작자 공간에서 할 수 있습니다.');
   // The approval is already saved, so a failure here leaves only the consent to record.
   try{await decide({channelId:found.channelId,name:found.name,registered:true,applied:true,record:data.manual.get(found.channelId)||null},'agreed',proof?.url?'채널 이름으로 남긴 댓글에서 동의 확인 · '+proof.url:'');return next(found.name+' · 승인과 작품 소개 동의를 함께 기록했습니다.')}
   catch(e){return found.name+' · 승인했지만 동의는 기록하지 못했습니다. 답변 기록을 다시 눌러 주세요. '+reason(e)}
  }));
  if(proof||invited)yes.dataset.tone='primary';actions.append(yes,button('닫기',()=>dialog.close()));show();
 }

 await load();
}
