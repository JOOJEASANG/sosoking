import {collection,doc,getDocFromServer,getDocsFromServer,getCountFromServer,query,where,orderBy,limit,startAfter,setDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
import {getPublishedCatalog,hasCatalogChanges,hasEditorChanges,selectWorkForEditing,restoreOperatorWork,operatorDraft} from './admin.js';
import {idleWorks} from '../../scripts/flix-idle-works.mjs';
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
 const title=node('h2','오늘의 할 일'),grid=node('div'),stamp=node('small'),refresh=button('접수 건수 갱신',counts);
 grid.className='daily-grid';
 board.append(title,grid,stamp,refresh);
 const tasks=[
  ['rights','공개 해제 신고','intake'],['health','재생 제한','overview','healthReport'],
  ['failed','검색 실패','updates','trackingBoard'],['updates','신규 회차 후보','updates'],
  ['gaps','누락 의심 작품','updates','episodeUpdatesList'],['requests','신고·추천·등록 신청','intake'],
  ['budget','자동 검색 한도 주의','ops'],['creators','제작자 알림','overview'],['deferred','검토 보류','works'],['idle','휴재 확인 필요','works']
 ];
 const values={budget:0},cards={};
 for(const [key,label,panel,anchor] of tasks){
  const b=button(label,()=>{
   if(key==='deferred'){showDeferred();return}
   if(key==='idle'){showIdle();return}
   go(panel);
   if(panel==='intake'&&!$('intakeReload').disabled)$('intakeReload').click();
   const target=key==='creators'?document.querySelector('.admin-alert-panel'):$(anchor);
   if(target){
    if(target.tagName==='DETAILS')target.open=true;
    if(key==='failed'){const filter=target.querySelector('select');filter.selectedIndex=2;target.querySelector('input').value='';filter.dispatchEvent(new Event('change'))}
    if(key==='gaps'&&target.firstElementChild?.tagName==='DETAILS')target.firstElementChild.open=true;
    target.scrollIntoView({block:'center'});
   }
  });
  const count=node('strong','…');b.append(count);grid.append(b);cards[key]=count;
 }
 const empty=node('p','현재 확인할 항목이 없습니다.'),toggle=button('완료 항목 보기',()=>{expanded=!expanded;paint({})});
 let expanded=false;
 board.append(empty,toggle);
 function paint(data){
  Object.assign(values,data,{idle:idleWorks(getPublishedCatalog()).length});
  for(const [k,c] of Object.entries(cards)){
   const n=values[k];c.textContent=n===undefined?'…':n===null?'조회 필요':String(n);
   c.parentElement.hidden=!expanded&&n===0;
   c.parentElement.dataset.urgent=String(['rights','health'].includes(k)&&n>0);
  }
  empty.hidden=Object.keys(cards).some(k=>values[k]!==0);
  toggle.textContent=expanded?'완료 항목 접기':'완료 항목 보기';
 }
 const shortcuts=node('details');shortcuts.append(node('summary','관리 메뉴 바로가기'));
 const nav=node('div');nav.className='daily-grid';
 for(const [name,target] of [['운영 홈','overview'],['작품 관리','works'],['회차 관리','updates'],['제작자 관리','creators'],['신고·신청','intake'],['통계','stats'],['설정·백업','backup']]){
  nav.append(button(name,()=>target==='creators'?$('studioCreatorsNav').click():go(target)));
 }
 shortcuts.append(nav);board.append(shortcuts);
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
 // Read only: status changes stay an administrator decision in the work editor.
 function showIdle(){
  const rows=idleWorks(getPublishedCatalog());deferred.dataset.list='idle';
  deferred.replaceChildren(node('p',rows.length?'연재 중이지만 30일 이상 새 회차가 없는 작품입니다. 선택하면 편집 화면에서 상태를 바꿀 수 있습니다.':'30일 이상 멈춘 연재 작품이 없습니다.'));
  for(const x of rows)deferred.append(button(x.title+' · '+x.days+'일째 ('+x.last+')',()=>{if(selectWorkForEditing(x.id))go('works')}));
 }
 let seq=0;
 async function counts(){
  const token=++seq;refresh.disabled=true;
  const col=collection(db,'flixSubmissions'),waiting=where('status','==','pending');
  const [all,rights,notes]=await Promise.all([
   getCountFromServer(query(col,waiting)),getCountFromServer(query(col,waiting,where('kind','==','report_rights'))),
   getDocsFromServer(query(collection(db,'flixOperatorNotes'),where('deferred','==',true),limit(50)))
  ].map(p=>p.catch(()=>null)));
  if(!live()||token!==seq)return;
  pending=notes?.docs||[];
  paint({rights:rights?.data().count??null,requests:all&&rights?Math.max(0,all.data().count-rights.data().count):null,deferred:notes?(notes.size===50?'50+':notes.size):null});
  stamp.textContent='접수·보류 현황 '+date(Date.now());refresh.disabled=false;
  if(deferred.dataset.list==='deferred')showDeferred();
 }
 document.addEventListener('operator-counts',e=>paint(e.detail),options);
 document.addEventListener('operator-intake',counts,options);
 $('studioSummary').prepend(board);paint({});counts();

 const note=node('details');note.className='studio-note';note.id='operatorNote';
 const summary=node('summary','운영 메모 · 검토 보류'),text=node('textarea'),hold=node('input'),label=node('label'),info=node('p');
 text.maxLength=500;text.placeholder='관리자 전용 메모 · 개인정보 입력 금지';text.setAttribute('aria-label','운영 메모');
 hold.type='checkbox';label.append(hold,' 검토 보류 · 공개 상태 유지');
 const save=button('메모 저장',async()=>{
  const id=selected();if(!live()||!id||loaded!==id)return;
  const ref=doc(db,'flixOperatorNotes',id);save.disabled=true;
  try{
   const value={text:text.value.trim(),deferred:hold.checked,updatedAt:serverTimestamp()};
   if(!value.text&&!value.deferred)await deleteDoc(ref);else await setDoc(ref,value);
   if(live()){counts();if(selected()===id)info.textContent='저장 완료'}
  }catch{if(selected()===id)info.textContent='메모 저장 실패'}finally{if(selected()===id)save.disabled=false}
 });
 note.append(summary,text,label,save,info);$('workDetailTitle').parentElement.after(note);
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
 archive.append(node('summary','휴지통 · 변경 이력 · 일일 백업 (30일)'),node('p','변경 전 목록을 보관합니다. 삭제된 작품 또는 변경 전 기본 정보를 초안에 불러올 수 있습니다. 재등록 차단과 권리 제한은 유지합니다.'),reload,message,list,more);
 more.hidden=true;$('download').closest('section').prepend(archive);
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
 return ()=>{controller.abort();for(const el of [board,note,archive])el.remove()};
}
