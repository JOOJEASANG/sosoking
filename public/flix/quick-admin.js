import {installWorkTypePicker,installGenrePicker,workTypeValue} from './curation-core.js?v=customoptions20261210';
const $=id=>document.getElementById(id);
let connection=null,permitted=false,busy=false,epoch=0,baseline=null,workId=null;
export function setQuickAdmin(conn,profile){
 connection=conn;permitted=profile?.admin===true&&typeof conn?.readWork==='function'&&typeof conn?.editWork==='function';
 const button=$('quickEditWork');if(button){if(permitted)button.dataset.adminVerified='true';else delete button.dataset.adminVerified;button.hidden=!permitted;}
 if(!permitted){epoch++;baseline=null;busy=false;const dialog=$('quickEditor');if(dialog?.open)dialog.close()}
}
export function installQuickEditor(getCurrent,onSaved,getWorks=()=>[]){
 const dialog=$('quickEditor'),form=$('quickEditorForm'),root=$('quickEpisodes'),status=$('quickEditStatus');
 if(!dialog)return;
 const typePicker=installWorkTypePicker(form.elements.type,getWorks);
 const genrePicker=installGenrePicker(form.elements.genre,getWorks);
 const input=(name,value,type='text')=>{const e=document.createElement('input');e.type=type;e.name=name;e.value=value??'';return e};
 const label=(text,child)=>{const e=document.createElement('label');e.textContent=text;e.append(child);return e};
 function set(name,value){const e=form.elements[name];if(e.type==='checkbox')e.checked=!!value;else e.value=value??''}
 function episodeRow(e,i){
  const row=document.createElement('fieldset');row.dataset.source=String(i);
  const legend=document.createElement('legend');legend.textContent='등록 원본 '+(e.sourceNumber??e.number)+'화 · '+e.title;row.append(legend);
  const name=input('epDisplay',e.displayTitle||'');name.maxLength=120;
  const start=input('epStart',e.start??0,'number'),end=input('epEnd',e.end??'','number');for(const n of [start,end]){n.min=0;n.step='any'}
  row.append(label('소소킹 표시용 회차명 (선택)',name),label('시작 초',start),label('종료 초 (선택)',end));
  for(const [title,action] of [['위로 이동',()=>{if(row.previousElementSibling)root.insertBefore(row,row.previousElementSibling)}],['아래로 이동',()=>{if(row.nextElementSibling)root.insertBefore(row.nextElementSibling,row)}],['회차 삭제',()=>{if(confirm('이 회차를 목록에서 제거할까요? 저장 전까지 반영되지 않습니다.'))row.remove()}]]){const b=document.createElement('button');b.type='button';b.textContent=title;b.onclick=action;row.append(b)}
  return row;
 }
 function lock(value){busy=value;form.querySelectorAll('button,input,select,textarea').forEach(e=>e.disabled=value);$('quickEditorClose').disabled=value}
 function paint(w){baseline=w;set('displayTitle',w.displayTitle||'');set('genre',w.genre);genrePicker.refresh();set('description',w.description);set('status',w.status);typePicker.clear();typePicker.refresh(w.type);set('hidden',w.hidden);set('automationLocked',w.automationLocked);set('featured',w.featured);set('featuredFixed',w.featuredFixed);set('trackingEnabled',w.tracking?.enabled);set('trackingAuto',w.tracking?.autoPublish);set('matchTitle',w.tracking?.matchTitle||w.title);$('quickOriginalTitle').textContent='등록 원본 작품명: '+w.title+' · 제작자: '+w.creator;root.replaceChildren(...w.episodes.map(episodeRow));$('quickFullAdmin').href='/admin/?work='+encodeURIComponent(w.id)}
 $('quickEditWork').onclick=async()=>{const w=getCurrent();if(!permitted||busy||!w)return;const version=++epoch;workId=w.id;baseline=null;status.textContent='최신 작품 정보 조회 중…';root.replaceChildren();dialog.showModal();lock(true);try{const result=await connection.readWork(workId);if(version!==epoch||!permitted)return;paint(result);status.textContent='표시용 이름은 원본 유튜브 제목을 바꾸지 않습니다. 회차 링크 변경은 전체 관리자에서 가능합니다.'}catch(e){if(version===epoch)status.textContent=e.message||'조회 실패'}finally{if(version===epoch){lock(false);$('quickEditorSave').disabled=!baseline;$('quickDelete').disabled=!baseline}}};
 async function save(action){if(!baseline||!permitted||busy)return;if(!confirm(action==='delete'?'작품을 삭제하고 원본 영상의 자동 재등록을 차단할까요?':'변경 사항을 실제 홈페이지에 공개 반영할까요?'))return;
 const data=new FormData(form),changes=Object.fromEntries(data);for(const n of ['hidden','featured','featuredFixed','trackingEnabled','trackingAuto','automationLocked'])changes[n]=form.elements[n].checked;
 if(action==='edit'){try{changes.type=workTypeValue(changes.type)}catch(e){status.textContent=e.message;return;}}
 changes.action=action;changes.episodes=[...root.children].map(row=>({sourceIndex:Number(row.dataset.source),displayTitle:row.querySelector('[name=epDisplay]').value,start:row.querySelector('[name=epStart]').value,end:row.querySelector('[name=epEnd]').value}));
 const version=epoch;lock(true);status.textContent='저장 중…';try{const items=await connection.editWork(workId,baseline,changes);if(version!==epoch||!permitted)return;onSaved(items);baseline=null;dialog.close();status.textContent='저장 완료'}catch(e){if(version===epoch)status.textContent=e.message||'저장 실패'}finally{if(version===epoch)lock(false)}}
 form.onsubmit=e=>{e.preventDefault();save('edit')};$('quickDelete').onclick=()=>save('delete');$('quickEditorClose').onclick=()=>{if(!busy)dialog.close()};dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault()});dialog.addEventListener('close',()=>{if(!dialog.open&&!busy){epoch++;baseline=null}});
}
