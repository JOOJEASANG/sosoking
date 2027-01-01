import {collection,doc,getDocFromServer,getDocsFromServer,where,query,limit,orderBy,documentId,startAfter,writeBatch,serverTimestamp,runTransaction} from 'firebase/firestore';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {cachePublicValue,CATALOG_CACHE} from '../public/flix/data-cache.js';
import {castList} from '../public/flix/creator-display.js';
import {newsText,requestKinds,requestStates,questions,picks,socialUrl,reviewedStory,storyText,getStory,monthOf} from '../public/flix/creator-stories.js';
import {node,button,field,select,announce,saveAction} from '../public/flix/creator-studio/promotion.js';
const tickets='flixStudioRequests',castPhotos='flixStudioPhotos';
const display=w=>w?.displayTitle||w?.title||'';
const isArticle=d=>['story','interview','pick'].includes(d.kind);
export async function sendTicket({db,user,role,active},data){
 if(!active())throw Error('로그인 계정을 확인해 주세요.');
 // Inverted time keeps single-field equality queries newest-first with the default ID index.
 const photos=data.photos?.some(Boolean)?data.photos:[];
 const list=collection(db,tickets),id=String(9999999999999-Date.now())+'-'+doc(list).id;
 const tx=writeBatch(db);
 tx.set(doc(db,'flixStudioReceipts',user.uid),{id,at:serverTimestamp()});
 if(photos.length)tx.set(doc(db,castPhotos,id),{uid:user.uid,photos,public:false,createdAt:serverTimestamp()});
 tx.set(doc(db,tickets,id),{...storyText(data),photos:photos.length,kind:data.kind,workId:data.workId||'',profile:data.profile||'',
  uid:user.uid,channelId:role.channelId,body:data.body||'',inbox:'',state:'pending',reply:'',
  createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
 await tx.commit();
}
export function profileInputs(form,existing,works){
 const x=existing?.extra||{};
 const lead=select(form,'대표작',{'':'최근 작품 먼저 표시',...Object.fromEntries(works.map(w=>[w.id,display(w)]))});
 lead.value=x.lead||'';
 if(x.lead&&lead.value!==x.lead){lead.add(new Option('기존 대표작 · 목록 확인 필요',x.lead));lead.value=x.lead}
 const social=field(form,'공식 SNS 주소',200,x.social,'https://www.instagram.com/계정');
 form.append(node('small','인스타그램, 스레드, X, 페이스북, 틱톡, 네이버 블로그, YouTube 프로필 중 한 곳을 등록하세요.'));
 const milestones=field(form,'작품 활동과 수상 이력',500,x.milestones,'주요 공개작과 활동을 소개하세요.',4);
 const premiere=field(form,'신작 예고와 공개 일정',180,x.premiere,'새 작품이나 차기 시즌 소식',2);
 const openFor=field(form,'받고 싶은 협업 제안',120,x.openFor,'예) 상영·인터뷰·제휴 / 비워 두면 문의 닫힘',2);
 form.append(node('p','협업 분야를 입력하면 승인된 페이지에 제안 버튼이 열립니다. 전화번호와 개인 이메일은 적지 마세요.'));
 return ()=>{
  const url=socialUrl(social.value.trim());
  if(social.value.trim()&&!url){social.focus();throw Error('지원하는 SNS의 HTTPS 프로필 주소를 확인하세요.')}
  return {lead:lead.value,social:url,milestones:milestones.value.trim(),premiere:premiere.value.trim(),openFor:openFor.value.trim()};
 };
}
function describe(root,d,w,ctx,id){
 const stamp=d.createdAt?.toDate?.().toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'})||'';
 root.append(node('h3',[requestKinds[d.kind],display(w)||d.workId,stamp].filter(Boolean).join(' · ')));
 if(isArticle(d))for(const [key,label] of [['hook','한 줄 소개'],['point','관전 포인트'],['entry','시청 순서'],['news','연재 소식'],['answer1',questions[0]],['answer2',questions[1]]]){
  if(d[key])root.append(node('strong',label),node('p',key==='news'?newsText(d[key]):d[key]));
 }
 const cast=isArticle(d)&&castList(d.cast,d.photos>0?getDocFromServer(doc(ctx.db,castPhotos,id)).then(s=>s.data()?.photos):[]);if(cast)root.append(node('strong','등장인물'),cast);
 if(d.body)root.append(node('p',(isArticle(d)?'비공개 메모 · ':'')+d.body));
 if(d.reply)root.append(node('p','답변 · '+d.reply,'studio-message'));
}
export async function reviewTicket(ctx,snap,values){
 const {db,active,user}=ctx;
 const result=await runTransaction(db,async tx=>{
  const fresh=await tx.get(snap.ref),d=fresh.data();
  if(!active()||!d||!d.updatedAt.isEqual(snap.data().updatedAt))throw Error('로그인 또는 요청이 변경됐습니다. 새로고침해 주세요.');
  const {state}=values,reply=values.reply.trim();
  if(!reply&&state!=='reviewing')throw Error('답변을 입력하세요.');
  const remove=d.kind==='remove'&&state==='completed';
  let items;
  if(state==='published'||remove){
   const cat=doc(db,'flixPublic','catalog');
   const [source,role,review,consent]=await Promise.all([tx.get(cat),tx.get(doc(db,'flixCreatorRoles',d.uid)),tx.get(doc(db,'flixCreatorReviews',d.uid)),tx.get(doc(db,'flixCreatorConsent',d.channelId))]);
   const data=source.data();
   items=validateCatalog(JSON.parse(data.json));
   const work=items.find(w=>w.id===d.workId);
   if(!work||d.channelId!==work.sourceChannelId||!role.data()?.enabled||role.data().channelId!==d.channelId)throw Error('신청자 채널과 작품의 소유 관계를 확인해 주세요.');
   if(JSON.stringify(work.creatorStory)!==values.before)throw Error('소개가 이미 변경되었습니다. 목록을 다시 열어 주세요.');
   if(remove)delete work.creatorStory;
   else{
    if(consent.data()?.state==='withdrawn'||consent.data()?.state==='declined')throw Error('소개 동의 상태를 다시 확인해 주세요.');
    const profile=review.data()?.approved?review.data().publicId:'';
    const approved=profile&&(await tx.get(doc(db,'flixCreatorPublic',profile))).data()?.sourceChannelId===d.channelId?profile:'';
    const photos=d.photos>0?await tx.get(doc(db,castPhotos,snap.id)):null;
    if(photos&&!photos.exists())throw Error('인물 사진을 찾지 못했습니다. 반려한 뒤 다시 요청받아 주세요.');
    work.creatorStory=reviewedStory(work,d,{...values,photos:photos?snap.id:''},approved);
    if(photos)tx.update(photos.ref,{public:true});
   }
   saveCatalog(tx,db,user.uid,cat,data,items);
  }
  if(!active())throw Error('로그인이 변경되었습니다.');
  tx.update(snap.ref,{state,reply,updatedAt:serverTimestamp(),...(state==='forwarded'?{inbox:d.channelId}:{})});
  return items;
 });
 if(result)cachePublicValue(CATALOG_CACHE,result);
}
export function saveCatalog(tx,db,owner,cat,data,items,kind='edit'){
 const json=JSON.stringify(validateCatalog(items)),revision=data.revision+1;
 if(new TextEncoder().encode(json).length>700000)throw Error('공개 목록 저장 한도를 확인하세요.');
 tx.set(doc(db,'flixOperations','v'+revision),{json:data.json,revision,owner,kind,createdAt:serverTimestamp()});
 tx.set(cat,{json,revision,updatedAt:serverTimestamp()});
 tx.set(doc(db,'flixAutomation','catalogSignal'),{revision,updatedAt:serverTimestamp()});
}
export function adminRequest(card,snap,ctx,works){
 const d=snap.data(),w=works.find(w=>w.id===d.workId&&w.sourceChannelId===d.channelId);
 card.replaceChildren(node('span',requestStates[d.state],'state-label'));
 describe(card,d,w,ctx,snap.id);
 const a=node('a',w?w.creator+' · 원본 채널 확인':'원본 채널 확인');
 a.href='https://www.youtube.com/channel/'+d.channelId;a.target='_blank';a.rel='noopener noreferrer';card.append(a);
 if(w){const open=node('a','공개 작품 확인');open.href='/?work='+encodeURIComponent(w.id);open.target='_blank';open.rel='noopener';card.append(open)}
 if(!['pending','reviewing'].includes(d.state))return;
 const primary=isArticle(d)&&w?{published:'소개 승인 및 공개'}:d.kind==='partner'?{forwarded:'제작자에게 전달'}:{completed:d.kind==='remove'?'소개 내리기 완료':'처리 완료'};
 const state=select(card,'처리 상태',{reviewing:'검토 중',...primary,declined:'반려'});
 let picksUI;
 if(isArticle(d)&&w){
  const current=getStory(w),area=node('div');
  if(current)area.append(node('p','현재 소개 · '+current.hook),node('p','새로 승인한 내용이 기존 소개 전체를 대체합니다.'));
  picksUI=pickInputs(area,current);
  card.append(area);
  area.hidden=true;state.onchange=()=>area.hidden=state.value!=='published';
 }else if(d.kind==='partner'){
  card.append(node('p','제안 본문과 답변은 전달 시 해당 제작자와 신청자가 함께 봅니다. 불필요한 개인정보나 광고가 있으면 반려하세요.'));
 }else if(!isArticle(d)&&d.kind!=='remove'){
  const manage=node('a','작품 관리에서 정보 수정');manage.href='/admin/?panel=works';manage.target='_blank';manage.rel='noopener';
  card.append(manage,node('p','작품 관리에서 수정 후 처리 결과를 남겨 주세요.'));
 }
 const reply=field(card,'신청자에게 보낼 답변',1000,d.reply,'처리 결과 또는 보완할 내용',3),save=button('검토 결과 저장');
 card.append(save);const msg=announce(card);
 save.onclick=saveAction(save,msg,async()=>{
  if(!confirm(state.selectedOptions[0].textContent+' 상태로 저장할까요?'))return '취소했습니다.';
  await reviewTicket(ctx,snap,{state:state.value,reply:reply.value,...picksUI?.(),before:JSON.stringify(w?.creatorStory)});
  await ctx.reload();
 });
}
function pickInputs(parent,old){
 const pick=select(parent,'소소킹 선정 표시',{'':'선정 표시 없음',...picks});pick.value=old?.pick||'';
 const reason=field(parent,'선정 이유',180,old?.reason,'시청자에게 추천하는 이유',2);
 return ()=>({pick:pick.value,reason:reason.value.trim()});
}
export function editorialPanel(parent,works,ctx){
 const panel=node('details',undefined,'studio-promo');panel.append(node('summary','추천작 선정 · 마크 변경 · 소개 내리기'));
 const titles=Object.fromEntries(works.filter(w=>!w.hidden&&w.sourceChannelId).map(w=>[w.id,display(w)+' · '+w.creator]));
 const choice=select(panel,'공개 작품',{'':'작품 선택',...titles}),setup=node('div');panel.append(setup);
 choice.onchange=()=>{
  setup.replaceChildren();
  const w=works.find(x=>x.id===choice.value);
  if(!w)return;
  const old=getStory(w),selection=pickInputs(setup,old);
  const clear=button('제작자 소개와 선정 표시 모두 내리기'),save=button('선정 표시 저장');
  setup.append(node('p','이달의 제작자 표시는 한국 시간 기준 해당 월에만 노출됩니다. 작품성·독창성·완성도를 보고 이유와 함께 선정하세요.'),save);
  if(w.creatorStory)setup.append(clear);
  const msg=announce(setup);
  for(const b of [clear,save])b.onclick=saveAction(b,msg,async()=>{
   const {pick,reason}=selection();
   if(b===save&&pick&&!reason)throw Error('시청자에게 추천하는 이유를 입력하세요.');
   if(!confirm(display(w)+' · '+b.textContent+'을 진행할까요?'))return '취소했습니다.';
   const items=await runTransaction(ctx.db,async tx=>{
    const ref=doc(ctx.db,'flixPublic','catalog'),data=(await tx.get(ref)).data(),items=validateCatalog(JSON.parse(data.json)),fresh=items.find(x=>x.id===w.id);
    if(!ctx.active()||!fresh||fresh.hidden||fresh?.sourceChannelId!==w.sourceChannelId||JSON.stringify(fresh.creatorStory)!==JSON.stringify(w.creatorStory))throw Error('작품 상태가 변경되었습니다. 다시 확인하세요.');
    if(b===clear||(!pick&&!old?.hook))delete fresh.creatorStory;
    else fresh.creatorStory={...old,channelId:w.sourceChannelId,pick,reason:pick?reason:'',month:pick==='month'?monthOf():''};
    saveCatalog(tx,ctx.db,ctx.user.uid,ref,data,items);return items;
   });
   cachePublicValue(CATALOG_CACHE,items);await ctx.reload();
  });
 };
 parent.append(panel);
}
export function requestHistory(parent,ctx,{inbox=false,profile='',works=[]}={}){
 const area=node('section',undefined,'studio-history'),list=node('div');
 const more=button('이전 내역 더 보기'),msg=announce(area);let cursor=null;
 area.prepend(node('h3',inbox?'받은 협업 제안':profile?'내가 보낸 제안':'내 요청 내역'));
 area.append(list,more);parent.append(area);
 async function load(){
  if(more.disabled||!ctx.active())return;
  more.disabled=true;msg.textContent='내역 확인 중…';
  try{
   const filter=inbox?where('inbox','==',ctx.role.channelId):where('uid','==',ctx.user.uid);
   const page=await getDocsFromServer(query(collection(ctx.db,tickets),filter,orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(20)));
   if(!ctx.active())return;
   for(const snap of page.docs){
    const d=snap.data();
    if(profile&&(d.profile!==profile||d.kind!=='partner'))continue;
    const card=node('article');card.append(node('span',requestStates[d.state],'state-label'));
    describe(card,d,works.find(x=>x.id===d.workId),ctx,snap.id);
    if(inbox&&d.state==='forwarded'){
     const reply=field(card,'제안자에게 전할 답변',1000,'','제안자에게만 전달할 회신 내용을 적어 주세요.',3);
     const result=announce(card);
     for(const [state,title] of [['accepted','수락 및 답변'],['passed','정중히 거절']]){
      const b=button(title);
      b.onclick=saveAction(b,result,async()=>{
       if(!confirm('신청자와 운영자가 답변을 확인합니다. '+title+'하시겠어요?'))return '취소했습니다.';
       await reviewTicket(ctx,snap,{state,reply:reply.value});
       if(ctx.active())await ctx.reload();
      });
      card.append(b);
     }
    }
    list.append(card);
   }
   cursor=page.docs.at(-1)||cursor;more.hidden=page.size<20;msg.textContent=list.childElementCount?'':'이 페이지에 표시할 내역이 없습니다.';
  }catch{msg.textContent='내역을 불러오지 못했습니다.';more.textContent='다시 시도'}
  finally{more.disabled=false}
 }
 more.onclick=load;void load();
}
export function requestPanel(parent,ctx,works,record,preview){
 const section=node('section',undefined,'creator-feedback');
 section.append(node('h2','작품별 요청'),node('p','작품별로 여러 건을 접수하고 답변을 확인하세요. 소개와 인터뷰는 내 작품에서 신청할 수 있습니다.'));
 const work=select(section,'대상 작품',{'':'작품 선택',...Object.fromEntries(works.map(w=>[w.id,display(w)]))});
 const general={feature:'기능 제안',design:'디자인·사용 편의',bug:'오류 신고',other:'기타 문의'};
 const kind=select(section,'요청 유형',{...Object.fromEntries(['episode','update','fix','remove'].map(k=>[k,requestKinds[k]])),...general});
 const body=field(section,'운영자에게 보낼 내용',1000,'회차 번호, 공개 일정 또는 수정할 내용을 알려주세요.',4);
 const b=button('요청 접수');section.append(b);b.disabled=preview;
 const msg=announce(section);
 b.onclick=saveAction(b,msg,async()=>{
  if(!work.value&&!general[kind.value])throw Error('작품을 선택하세요.');
  if(!body.value.trim())throw Error('요청 내용을 입력하세요.');
  const prefix=general[kind.value]?'['+general[kind.value]+'] ':'';
  if((prefix+body.value.trim()).length>1000)throw Error('요청 내용을 조금 줄여 주세요.');
  await sendTicket(ctx,{workId:work.value,kind:prefix?'other':kind.value,body:prefix+body.value.trim()});
  if(ctx.active())await ctx.reload();
 });
 parent.append(section);
 if(!preview){requestHistory(parent,ctx,{works});requestHistory(parent,ctx,{inbox:true})}
 if(record){
  const history=node('article');history.append(node('h3',preview?'검토 중 · 예시':'이전 요청 · '+requestStates[record.state]),node('strong',record.title),node('p',record.body),node('p',record.reply||'답변 대기 중'));
  parent.append(history);
 }
}
export function mountPartnership(root,profile,data,connect){
 const panel=node('details',undefined,'studio-promo');
 panel.append(node('summary','협업·제휴 문의'),node('p',data.extra.openFor));
 const login=button('Google 계정으로 제안 및 내역 확인');
 const privacy=node('a','개인정보처리 안내');privacy.href='/privacy/';
 panel.append(privacy);
 panel.append(login);const msg=announce(panel);root.append(panel);
 login.onclick=saveAction(login,msg,async()=>{
  const session=await connect(),{db,user,auth}=session;
  const ctx={db,user,role:{channelId:data.sourceChannelId},active:()=>auth.currentUser?.uid===user.uid};
  if(!user.emailVerified||user.isAnonymous)throw Error('인증된 Google 계정으로 로그인해 주세요.');
  login.remove();
  const body=field(panel,'협업 내용',1000,'제안 목적과 일정, 회신에 필요한 내용을 적어 주세요. 민감한 정보는 제외하세요.',5);
  const agree=node('input');agree.type='checkbox';
  const label=node('label');label.append(agree,' 운영자가 검토한 후 이 제작자에게 제안 내용이 전달되는 것에 동의합니다.');
  const go=button('비공개 제안 보내기'),history=node('div');panel.append(label,go,history);
  const response=announce(panel);
  go.onclick=saveAction(go,response,async()=>{
   if(!agree.checked||!body.value.trim())throw Error('제안과 전달 동의를 확인하세요.');
   await sendTicket(ctx,{kind:'partner',profile,body:body.value.trim()});
   body.value='';agree.checked=false;history.replaceChildren();requestHistory(history,ctx,{profile});return '운영자 검토를 요청했습니다.';
  });
  auth.onAuthStateChanged(()=>{if(!ctx.active())panel.replaceChildren(node('p','계정이 변경되었습니다. 새로고침해 주세요.'))});
  requestHistory(history,ctx,{profile});return '제안과 답변을 여기에서 확인할 수 있습니다.';
 });
}
