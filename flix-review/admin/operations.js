import {collection,doc,getDocFromServer,getDocsFromServer,getCountFromServer,query,where,orderBy,limit,startAfter,setDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
import {getPublishedCatalog,hasCatalogChanges,hasEditorChanges,selectWorkForEditing,restoreOperatorWork,operatorDraft,finishWork} from './admin.js';
import {idleWorks,finaleWorks,finaleKey,catalogUse} from '../../scripts/flix-idle-works.mjs';
import {DAILY_NEW_WORK_LIMIT} from '../../scripts/flix-approval-plan.mjs';
const $=id=>document.getElementById(id);
function node(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
function button(text,action){const b=node('button',text);b.type='button';b.onclick=action;return b}
function go(detail){document.dispatchEvent(new CustomEvent('studio-panel',{detail}))}
const date=ms=>new Date(ms).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'});
export function journal(tx,db,snap,uid,kind){
 if(!snap.exists())return;
 const {revision,json}=snap.data();
 tx.set(doc(db,'flixOperations','v'+(revision+1)),{revision:revision+1,json,createdAt:serverTimestamp(),owner:uid,kind});
}
export function mountOperations(db,uid,valid,version){
 const controller=new AbortController(),options={signal:controller.signal};
 const live=()=>valid()&&!controller.signal.aborted;
 const board=node('section');board.className='daily-board';board.id='dailyBoard';
 const title=node('h2','처리할 것'),grid=node('div'),stamp=node('small'),state=node('p'),refresh=button('새로고침',()=>{counts();document.querySelector('#alertSettings .admin-alert-head button')?.click()});
 grid.className='daily-grid';
 const later=node('details'),laterTitle=node('summary'),laterGrid=node('div');later.id='dailyLater';later.className='studio-note';laterGrid.className='daily-grid';later.append(laterTitle,laterGrid);
 const head=node('div');head.className='daily-head';head.append(title,refresh);
 const empty=node('p');empty.className='daily-empty';
 // Unplayable works open right under their card; the list itself outlives this board.
 const health=$('healthBox');health.hidden=true;
 state.className='daily-state';
 board.append(head,state,empty,grid,later,stamp);
 // Work that someone is waiting for comes first; the rest never counts as unfinished.
 const tasks=[
  ['rights','공개 해제 신고','intake'],['consent','동의 철회 처리','creators'],['health','재생 안 되는 작품'],
  ['applied','제작자 신청','creators'],['questions','신고된 질문','talk'],['requests','이용자 추천·오류 신고','intake'],['services','작품 요청·협업','creators'],
  ['feedback','제작자 요청사항','creators'],['profiles','제작자 소개 신청','creators'],['updates','새 회차','updates'],['finale','완결로 보이는 작품']
 ],spare=[
  ['gaps','빠진 회차가 있는 작품','updates','episodeUpdatesList'],['idle','오래 멈춘 연재 작품','works'],['deferred','나중에 보기로 한 작품','works'],
  ['failed','회차 검색 실패','updates','trackingBoard'],['autohidden','자동으로 숨긴 작품','ops','autoHidden'],['budget','자동 검색 한도 주의','ops'],['space','작품 저장 공간 주의 (%)']
 ];
 const values={budget:0},cards={};
 for(const [list,root] of [[tasks,grid],[spare,laterGrid]])for(const [key,label,panel,anchor] of list){
  const b=button(label,()=>{
   if(panel==='talk'){location.href='/talk/?review=1';return}
   if(panel==='creators'){location.href='/admin/creators/?tab='+key;return}
   if(key==='deferred'){showDeferred();return}
   if(key==='idle'){showIdle();return}
   if(key==='finale'){showFinale();return}
   if(key==='space'){showSpace();return}
   if(key==='health'){health.hidden=!health.hidden;b.setAttribute('aria-expanded',String(!health.hidden));return}
   go(panel);
   if(panel==='intake'&&!$('intakeReload').disabled)$('intakeReload').click();
   const target=$(anchor);
   if(target){
    if(target.tagName==='DETAILS')target.open=true;
    if(key==='failed'){const filter=target.querySelector('select');filter.selectedIndex=2;target.querySelector('input').value='';filter.dispatchEvent(new Event('change'))}
    if(key==='gaps'&&target.firstElementChild?.tagName==='DETAILS')target.firstElementChild.open=true;
    target.scrollIntoView({block:'center'});
   }
  });
  const count=node('strong');b.append(count);root.append(b);cards[key]=count;
 }
 cards.health.parentElement.after(health);
 let used=null;
 function paint(data){
  const items=getPublishedCatalog(),space=catalogUse(items);
  Object.assign(values,data,{idle:idleWorks(items,Date.now(),30,ongoing()).length,space:space>=70?space:0,finale:finaleWorks(items,ongoing()).length});
  state.textContent=(used===null?'':used<DAILY_NEW_WORK_LIMIT?'오늘 새 작품 '+(DAILY_NEW_WORK_LIMIT-used)+'편 더 등록할 수 있습니다 · ':'오늘 새 작품 '+DAILY_NEW_WORK_LIMIT+'편을 모두 등록했습니다. 내일 다시 등록할 수 있습니다 · ')+'작품 저장 공간 '+space+'% 사용';
  // Applications for a work and for the creator studio are handled in the same list.
  const applied=[values.applications,values.claims];values.applied=applied.includes(undefined)?undefined:applied.includes(null)?null:applied[0]+applied[1];
  for(const [k,c] of Object.entries(cards)){
   const n=values[k];c.textContent=n===null?'조회 필요':String(n??'');
   c.parentElement.hidden=n===undefined||n===0;
   c.parentElement.dataset.urgent=String(['rights','consent','health'].includes(k)&&n>0);
  }
  if(!values.health)health.hidden=true;cards.health.parentElement.setAttribute('aria-expanded',String(!health.hidden));
  const rows=tasks.map(([k])=>values[k]),waiting=rows.some(n=>n===undefined),left=rows.some(n=>n!==undefined&&n!==0);
  empty.hidden=left;empty.textContent=waiting?'할 일을 확인하고 있습니다…':'오늘 할 일이 없습니다.';
  const extra=spare.filter(([k])=>values[k]!==undefined&&values[k]!==0).length;
  later.hidden=!extra;laterTitle.textContent='여유 있을 때 볼 것 '+extra+'가지';
  document.dispatchEvent(new CustomEvent('operator-total',{detail:rows.reduce((sum,n)=>sum+(Number.isInteger(n)?n:0),0)}));
 }
 const deferred=node('div');board.append(deferred);
 let pending=[];
 function showDeferred(){
  deferred.dataset.list='deferred';deferred.replaceChildren();
  for(const item of pending){
   const w=getPublishedCatalog().find(x=>x.id===item.id);
   if(w)deferred.append(button(w.displayTitle||w.title,()=>{if(selectWorkForEditing(w.id))go('works')}));
   else deferred.append(button('삭제된 작품 보류 해제 · '+item.id,async()=>{
    if(!live()||!confirm('이 작품의 검토 보류 표시를 해제할까요?'))return;
    try{await setDoc(item.ref,{deferred:false,updatedAt:serverTimestamp()},{merge:true});if(live())counts()}catch{stamp.textContent='보류 해제 실패'}
   }));
  }
  if(!pending.length)deferred.append('보류한 작품이 없습니다.');
 }
 // A new episode ends the "still ongoing" answer, because it was about that video.
 const ONGOING='sosoking-admin-still-ongoing';
 function ongoing(){try{const rows=JSON.parse(localStorage.getItem(ONGOING)||'[]');return Array.isArray(rows)?rows:[]}catch{return []}}
 // One card per work: the operator watches the newest episode and decides without opening the editor.
 function decisions(kind,rows,intro,line,again,note){
  deferred.dataset.list=kind;deferred.replaceChildren(node('p',(note?note+' ':'')+(rows.length?intro:'확인할 작품이 없습니다.')));
  let shown=0;const more=button('더 보기',()=>add());
  const add=()=>{more.remove();for(const x of rows.slice(shown,shown+=10))deferred.append(card(x));if(rows.length>shown){more.textContent='더 보기 · '+(rows.length-shown)+'편';deferred.append(more)}};
  const card=x=>{
   const card=node('div'),actions=node('div'),watch=node('a','영상 확인');card.className='finale-work';actions.className='finale-actions';
   watch.href='https://www.youtube.com/watch?v='+encodeURIComponent(x.videoId);watch.target='_blank';watch.rel='noopener';
   const finish=button('완결로 공개',async()=>{
    if(!live())return;finish.disabled=true;
    const done=await finishWork(x.id,x.videoId);if(!live())return;
    if(done){paint({});again(x.title+' 완결 처리했습니다.')}else finish.disabled=false;
   });
   finish.className='finale-finish';
   actions.append(finish,watch,button('아직 연재 중',()=>{
    try{localStorage.setItem(ONGOING,JSON.stringify([...ongoing(),finaleKey(x)].slice(-200)))}catch{}
    paint({});again();
   }));
   card.append(node('strong',x.title),node('p',line(x)),actions);return card;
  };
  add();
 }
 const newest=x=>'마지막 회차 · '+(x.episode||x.number+'화');
 function showFinale(note){decisions('finale',finaleWorks(getPublishedCatalog(),ongoing()),'마지막 회차 제목에 완결 표시가 있는 연재 중 작품입니다. 이야기가 끝났는지 확인하고 누르세요.',newest,showFinale,note)}
 function showIdle(note){decisions('idle',idleWorks(getPublishedCatalog(),Date.now(),30,ongoing()),'연재 중이지만 30일 이상 새 회차가 없는 작품입니다. ‘아직 연재 중’을 누르면 새 회차가 나올 때까지 보이지 않습니다.',x=>x.days+'일째 새 회차 없음 ('+x.last+') · '+newest(x),showIdle,note)}
 function showSpace(){deferred.dataset.list='space';deferred.replaceChildren(node('p','작품 목록 저장 공간을 '+values.space+'% 사용했습니다. 가득 차면 새 작품을 등록할 수 없습니다. 다 차기 전에 저장 방식을 나누는 작업을 요청하세요.'))}
 let seq=0;
 async function counts(){
  const token=++seq;refresh.disabled=true;
  const col=collection(db,'flixSubmissions'),waiting=where('status','==','pending');
  const [all,rights,applications,questions,notes,budget]=await Promise.all([
   getCountFromServer(query(col,waiting)),getCountFromServer(query(col,waiting,where('kind','==','report_rights'))),getCountFromServer(query(col,waiting,where('kind','==','creator'))),
   getCountFromServer(query(collection(db,'flixQuestions'),where('review','==',true),limit(50))),
   getDocsFromServer(query(collection(db,'flixOperatorNotes'),where('deferred','==',true),limit(50))),
   getDocFromServer(doc(db,'flixAutomation','newWorkBudget'))
  ].map(p=>p.catch(()=>null)));
  if(!live()||token!==seq)return;
  // The counter starts again at midnight in Korea.
  const day=Math.floor((Date.now()+32400000)/86400000);used=budget?budget.data()?.day===day?budget.data().used:0:null;
  pending=notes?.docs||[];
  paint({rights:rights?.data().count??null,questions:questions?.data().count??null,applications:applications?.data().count??null,requests:all&&rights&&applications?Math.max(0,all.data().count-rights.data().count-applications.data().count):null,deferred:notes?(notes.size===50?'50+':notes.size):null});
  stamp.textContent='마지막 확인 '+date(Date.now());refresh.disabled=false;
  if(deferred.dataset.list==='deferred')showDeferred();
  if(deferred.dataset.list==='finale')showFinale();
 }
 document.addEventListener('operator-counts',e=>paint(e.detail),options);
 document.addEventListener('operator-intake',counts,options);document.addEventListener('operator-published',counts,options);
 $('studioSummary').prepend(board);paint({});counts();

 const note=node('details');note.className='studio-note';note.id='operatorNote';
 const summary=node('summary','메모 · 나중에 보기'),text=node('textarea'),hold=node('input'),label=node('label'),info=node('p');
 text.maxLength=500;text.placeholder='관리자 전용 메모 · 개인정보 입력 금지';text.setAttribute('aria-label','운영 메모');
 hold.type='checkbox';label.append(hold,' 할 일에 나중에 보기로 표시 (공개 상태 유지)');
 const save=button('메모 저장',async()=>{
  const id=selected();if(!live()||!id||loaded!==id)return;
  const ref=doc(db,'flixOperatorNotes',id);save.disabled=true;
  try{
   const value={text:text.value.trim(),deferred:hold.checked,updatedAt:serverTimestamp()};
   if(!value.text&&!value.deferred)await deleteDoc(ref);else await setDoc(ref,value);
   if(live()){counts();if(selected()===id)info.textContent='저장 완료'}
  }catch{if(selected()===id)info.textContent='메모 저장 실패'}finally{if(selected()===id)save.disabled=false}
 });
 note.append(summary,text,label,save,info);$('workToolsPanel').before(note);
 const selected=()=>$('works').value;
 let loaded='',read=0;
 async function loadNote(){
  const id=selected(),token=++read;note.hidden=!id;
  if(id===loaded)return;
  text.value='';hold.checked=false;loaded='';save.disabled=text.disabled=hold.disabled=true;info.textContent='';
  if(!note.open||!id)return;
  try{
   const snap=await getDocFromServer(doc(db,'flixOperatorNotes',id));
   if(!live()||token!==read||id!==selected())return;
   text.value=snap.data()?.text||'';hold.checked=!!snap.data()?.deferred;loaded=id;
   save.disabled=text.disabled=hold.disabled=false;
  }catch{if(token===read)info.textContent='메모 조회 실패 · 다시 열어주세요.'}
 }
 note.ontoggle=loadNote;document.addEventListener('operator-selection',loadNote,options);loadNote();

 const archive=node('details');archive.id='operatorArchive';archive.className='studio-note';
 const list=node('div'),message=node('p'),more=button('이전 기록',()=>history(false));
 let cursor=null;
 const reload=button('최근 기록 조회',()=>history(true));
 archive.append(node('summary','최근 30일 기록에서 되돌리기 · 삭제한 작품 복구'),node('p','변경 전 목록을 보관합니다. 삭제된 작품 또는 변경 전 기본 정보를 초안에 불러올 수 있습니다. 재등록 차단과 권리 제한은 유지합니다.'),reload,message,list,more);
 more.hidden=true;$('download').closest('section').querySelector('h2').after(archive);
 async function history(reset){
  reload.disabled=more.disabled=true;
  if(reset){cursor=null;list.replaceChildren()}
  try{
   const base=query(collection(db,'flixOperations'),orderBy('createdAt','desc'),limit(4));
   const page=await getDocsFromServer(cursor?query(base,startAfter(cursor)):base);
   if(!live())return;
   for(const item of page.docs){
    const data=item.data(),at=data.createdAt.toMillis();
    if(Date.now()-at>=30*86400000)continue;
    const line=node('details'),items=JSON.parse(data.json),current=new Set(getPublishedCatalog().map(w=>w.id));
    line.append(node('summary',date(at)+' · '+({delete:'삭제 전',rights:'신고 처리 전',edit:'공개 전',daily:'일일 백업'}[data.kind]||'기록')+' · 버전 '+(data.kind==='daily'?data.revision:data.revision-1)));
    line.append(button('목록 다운로드',()=>{
     const a=node('a');a.href=URL.createObjectURL(new Blob([data.json],{type:'application/json'}));a.download='sosoking-'+item.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
    }));
    if(data.kind!=='rights'){
     const prior=new Map(items.map(w=>[w.id,w]));
     const keys=['displayTitle','type','genre','description'];
     const changed=getPublishedCatalog().filter(w=>prior.has(w.id)&&keys.some(k=>prior.get(w.id)[k]!==w[k]));
     for(const w of changed){
      line.append(button((w.displayTitle||w.title)+' · 이전 기본 정보',()=>{
       if(!live()||Date.now()-at>=30*86400000)return;
       const old=prior.get(w.id);
       if(!confirm(w.title+' 표시명·유형·장르·설명을 이전 값으로 불러올까요? 회차와 공개 상태는 유지합니다.'))return;
       try{
        const next=getPublishedCatalog();
        const target=next.find(x=>x.id===w.id);
        if(!target||target.sourceChannelId!==old.sourceChannelId||target.episodes[0].videoId!==old.episodes[0].videoId)throw Error('기존 원본과 일치하지 않습니다.');
        for(const key of keys){if(old[key]===undefined)delete target[key];else target[key]=old[key]}
        operatorDraft(next,w.id);
       }catch(e){message.textContent=e.message}
      }));
     }
    }
    if(data.kind!=='rights')for(const w of items.filter(w=>!current.has(w.id))){
     const b=button((w.displayTitle||w.title)+' · 복구 준비',async()=>{
      if(!live()||!confirm(w.title+' 원본을 다시 확인하고 편집 초안에 추가할까요?'))return;
      b.disabled=true;
      try{
       if(Date.now()-at>=30*86400000||hasCatalogChanges()||hasEditorChanges())throw Error('보관 기한 또는 미공개 변경사항을 확인하세요.');
       await restoreOperatorWork(w,live);
      }catch(e){message.textContent=e.message;message.scrollIntoView({block:'center'})}finally{b.disabled=false}
     });line.append(b);
    }
    list.append(line);
   }
   cursor=page.docs.at(-1);more.hidden=page.size<4;message.textContent=list.children.length?'복구할 시점을 선택하세요.':'보관된 기록이 없습니다.';
  }catch{message.textContent='이력 조회 실패 · 연결과 권한을 확인하세요.'}finally{reload.disabled=more.disabled=false}
 }
 const form=$('editor'),draftKey='soso.ops.draft.'+uid;
 const restore=button('작품 기본 정보 임시저장 불러오기',()=>{
  try{
   const draft=JSON.parse(sessionStorage.getItem(draftKey));
   if(!draft||draft.version!==version()||hasCatalogChanges()||hasEditorChanges())throw Error('공개 버전이 바뀌었거나 편집 중입니다.');
   if(!getPublishedCatalog().some(w=>w.id===draft.id)||!selectWorkForEditing(draft.id))return;
   for(const [name,value] of Object.entries(draft.fields)){
    const field=form.elements.namedItem(name);
    if(field&&['title','displayTitle','description','seriesTitle','season','genre','type','status'].includes(name))field.value=value;
   }
   form.elements.namedItem('genre')?.dispatchEvent(new Event('change',{bubbles:true}));form.dispatchEvent(new Event('input',{bubbles:true}));go('works');
  }catch(e){alert(e.message)}
 });
 const discard=button('임시저장 지우기',()=>{try{sessionStorage.removeItem(draftKey);restore.hidden=discard.hidden=true}catch{}});
 try{restore.hidden=discard.hidden=!sessionStorage.getItem(draftKey)}catch{restore.hidden=discard.hidden=true}
 board.append(restore,discard);
 form.addEventListener('input',()=>{
  if(!live()||!hasEditorChanges()||!selected())return;
  const fields={};
  for(const name of ['title','displayTitle','description','seriesTitle','season','genre','type','status']){
   const field=form.elements.namedItem(name);if(field)fields[name]=field.value;
  }
  try{sessionStorage.setItem(draftKey,JSON.stringify({version:version(),id:selected(),fields}));restore.hidden=discard.hidden=false}catch{}
 },options);
 document.addEventListener('operator-published',()=>discard.click(),options);
 return ()=>{controller.abort();document.dispatchEvent(new CustomEvent('operator-total',{detail:0}));board.after(health);for(const el of [board,note,archive])el.remove()};
}
