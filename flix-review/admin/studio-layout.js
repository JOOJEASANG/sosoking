const $=id=>document.getElementById(id);
// Five destinations. Everyday work needs no second menu; the rest is one plain list under 더보기.
const groups=[
 {key:'todo',label:'할 일',icon:'overview',panels:{overview:'할 일',updates:'새 회차',intake:'신고·추천'}},
 {key:'links',label:'영상 등록',icon:'links',panels:{links:'영상 등록'}},
 {key:'works',label:'작품',icon:'works',panels:{works:'작품'}},
 {key:'creators',label:'제작자',icon:'review',href:'/admin/creators/'},
 {key:'more',label:'더보기',icon:'more',panels:{menu:'더보기',stats:'통계',genres:'여러 작품 정리',ops:'점검·알림',backup:'백업'}}
];
const menuItems=[
 ['updates','새 회차','연재 작품의 다음 회차와 검색 현황'],['intake','신고·추천','시청자가 보낸 신고와 작품 추천'],
 ['genres','여러 작품 정리','한꺼번에 수정·숨김·삭제, 장르와 제외한 영상'],
 ['stats','통계','방문과 시청 시간'],['ops','점검·알림','자동 점검 결과, 알림, 사용량'],['backup','백업','되돌리기와 파일 보관']
];
const groupOf=name=>groups.find(g=>g.panels&&Object.hasOwn(g.panels,name));
export const studioPanels=groups.flatMap(g=>Object.keys(g.panels||{}));
let ready=false,panels=new Map(),active='overview',draftState={editing:false,draft:false},openedWork='';
const icons={overview:'M9 5h11 M9 12h11 M9 19h11 M3 5l1 1 2-2 M3 12l1 1 2-2 M3 19l1 1 2-2',works:'M4 5h16v14H4z M4 9h16 M9 5v4 M15 5v4',links:'M12 5v14 M5 12h14',review:'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M4 21c0-4 4-6 8-6s8 2 8 6',more:'M4 12h1 M11 12h1 M18 12h1'};
function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width',name==='more'?'3':'1.8');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[name]);svg.append(path);return svg}
function el(tag,text='',id=''){const n=document.createElement(tag);if(text)n.textContent=text;if(id)n.id=id;return n}
function makeButton(id,label,action){const b=el('button',label,id);b.type='button';if(action)b.onclick=action;return b}

// The dock is the only place to save. It appears only while something is unpublished.
function syncDock(){
 const dock=$('studioMobileDock');if(!dock)return;
 const {editing,draft}=draftState,show=editing||draft,away=editing&&active!=='works';
 dock.hidden=!show;$('workspace').dataset.dock=String(show);
 dock.dataset.state=editing?'editing':draft?'draft':'clean';
 $('mobileDraftState').textContent=editing?'수정한 내용이 있습니다':draft?'아직 공개하지 않은 변경이 있습니다':'변경사항 없음';
 $('mobilePublish').textContent=away?'수정하던 작품으로 이동':'저장하고 공개';
 $('mobilePublish').disabled=!show||(!away&&$('publish').disabled);
}
function setWorkView(view){$('workspace').dataset.workView=view}
export function showStudio(name){
 if(!ready)return;
 const group=groupOf(name);if(!group)return;
 active=name;$('workspace').dataset.activePanel=name;
 for(const [section,panel] of panels)section.hidden=panel!==name;
 for(const b of $('studioNav').querySelectorAll('[data-group]'))b.setAttribute('aria-pressed',String(b.dataset.group===group.key));
 const first=Object.keys(group.panels)[0],sub=name!==first;
 $('studioBack').hidden=!sub;$('studioTitle').textContent=group.panels[name];
 $('studioSummary').hidden=name!=='overview';
 $('studioMessage').textContent=$('message').textContent||'';
 if(name==='updates'){$('episodeUpdatesPanel').hidden=false;$('episodeUpdatesPanel').open=true}
 if(name==='genres'){$('bulkDeleteWorks').open=true;$('bulkWorkSearch').value=$('workSearch').value}
 if(name==='intake'&&!$('intakeList').children.length&&$('intakeStatus').textContent==='조회 대기')$('intakeReload').click();
 if(name==='menu')$('studioAccount').textContent=$('accountInfo').textContent.split(' / UID')[0];
 if(name==='works')setWorkView($('works').value||draftState.editing?'detail':'list');
 syncDock();
}
// Back returns to the list the screen was opened from.
let cameFrom='overview';
function goPanel(name){if(['overview','menu'].includes(active))cameFrom=active;showStudio(name);window.scrollTo({top:0,behavior:'instant'});$('studioTitle').focus({preventScroll:true})}
function initNavigation(){
 const nav=$('studioNav');nav.replaceChildren();
 const back=makeButton('studioBack','‹ 뒤로',()=>goPanel(cameFrom));back.hidden=true;$('studioTitle').before(back);
 for(const g of groups){
  const item=g.href?el('a'):makeButton('','');
  item.append(icon(g.icon),el('span',g.label));
  if(g.href){item.href=g.href;item.id='studioCreatorsNav'}
  else{
   const names=Object.keys(g.panels);item.dataset.group=g.key;item.dataset.panel=names[0];
   item.onclick=()=>{goPanel(names[0]);if(g.key==='works'&&!draftState.editing)setWorkView('list')};
  }
  nav.append(item);
 }
 const sidebar=nav.closest('.studio-sidebar');new ResizeObserver(()=>{$('workspace').style.setProperty('--studio-nav-height',Math.ceil(sidebar.getBoundingClientRect().height)+'px')}).observe(sidebar);
 document.addEventListener('operator-total',e=>{
  const home=nav.querySelector('[data-group=todo]');home.querySelector('.nav-count')?.remove();
  if(e.detail>0){const n=el('b',e.detail>99?'99+':String(e.detail));n.className='nav-count';n.setAttribute('aria-label','남은 할 일 '+e.detail+'건');home.append(n)}
 });
}
function initDock(){
 const dock=el('div','','studioMobileDock');dock.hidden=true;dock.setAttribute('aria-label','작품 저장');dock.setAttribute('role','region');
 const state=el('span','','mobileDraftState');state.setAttribute('role','status');
 const cancel=makeButton('cancelWorkEdit','되돌리기',()=>document.dispatchEvent(new CustomEvent('studio-cancel-edit')));cancel.disabled=true;
 const publish=makeButton('mobilePublish','저장하고 공개',()=>{
  if(draftState.editing&&active!=='works'){goPanel('works');return}
  // A field that needs attention must be visible, also on narrow screens showing the list.
  if(draftState.editing){setWorkView('detail');$('editor').requestSubmit();if(draftState.editing)return}
  if(draftState.draft&&!$('publish').disabled)$('publish').click();
 });
 dock.append(state,cancel,publish);$('workspace').append(dock);
 document.addEventListener('studio-draft-state',e=>{draftState=e.detail;syncDock()});
 new MutationObserver(syncDock).observe($('publish'),{attributes:true,attributeFilter:['disabled']});
}
export function initStudio(){
 if(ready)return;
 const passwordToggle=$('passwordToggle');
 if(passwordToggle)passwordToggle.onclick=()=>{const visible=$('password').type==='password';$('password').type=visible?'text':'password';passwordToggle.textContent=visible?'비밀번호 숨기기':'비밀번호 표시';passwordToggle.setAttribute('aria-pressed',String(visible))};
 const content=$('workspace').querySelector('.studio-content');
 for(const section of content.querySelectorAll(':scope > section')){
  const heading=section.querySelector('h2'),name=heading?.textContent||'';
  const panel=section.id==='intakeAdmin'?'intake':section.id==='viewerDashboard'?'stats':section.id==='opsAdmin'||name==='운영 상태'?'ops':name==='작품 및 회차 관리'?'works':name==='유튜브 링크 직접 등록'?'links':name==='수집 후보 검토'?'review':'backup';
  panels.set(section,panel);section.dataset.studioPanel=panel;
  if(!name&&section.querySelector('#catalogFile'))section.prepend(el('h2','백업 불러오기'));
  if(panel==='links')heading.textContent='제작자 채널에서 영상 고르기';
 }
 $('studioActions').hidden=true;$('studioActions').append($('publish'));
 initToday();
 initSystem(content);initWorks(content);initMenu(content);initNavigation();initDock();
 new MutationObserver(()=>{$('studioMessage').textContent=$('message').textContent}).observe($('message'),{childList:true,subtree:true,characterData:true});
 document.addEventListener('studio-panel',e=>goPanel(e.detail));
 ready=true;showStudio('overview');
}
// Today's tasks, then today's picks. Everything that needs an answer is on this one screen.
function initToday(){
 const health=el('div','','healthBox'),picks=el('section','','dailyPicks');health.hidden=true;health.append($('healthList'));
 picks.append(el('h2','오늘의 추천 영상'),$('dailyDiscoveryStatus'),$('candidates'),$('curationStatus'));
 $('studioSummary').append(health,picks,$('summary'));
}
function addPanel(content,name,title,...nodes){
 const section=el('section');section.dataset.studioPanel=name;section.hidden=true;if(title)section.append(el('h2',title));section.append(...nodes);content.append(section);panels.set(section,name);return section;
}
function initMenu(content){
 const list=el('div','','studioMenu');
 for(const [name,label,note] of menuItems){const b=makeButton('','',()=>goPanel(name));b.dataset.panel=name;b.append(el('strong',label),el('small',note));list.append(b)}
 const foot=el('div'),site=el('a','시청 사이트 보기');foot.className='studio-menu-foot';site.href='/';
 foot.append(site,makeButton('menuLogout','로그아웃',()=>$('logout').click()),el('small','','studioAccount'));
 addPanel(content,'menu','',list,foot);
}
function initSystem(content){
 const alerts=addPanel(content,'ops','');alerts.id='alertSettings';
 addPanel(content,'stats','').id='youtubeStats';
 const backup=$('download').closest('section'),files=$('catalogFile').closest('section');
 backup.querySelector('h2').textContent='백업과 되돌리기';$('download').textContent='지금 목록 내려받기';
 files.before(backup);for(const id of ['candidateFile','healthFile'])$(id).closest('label').remove();
 $('reloadCloud').textContent='공개 목록 다시 불러오기';backup.append($('reloadCloud'));
 const status=el('p','','preDeleteBackupStatus');status.setAttribute('role','status');
 backup.append(makeButton('downloadPreDeleteBackup','삭제 전 백업 내려받기',()=>{
  try{
   const raw=localStorage.getItem('sosoking.flix.admin.preDeleteBackup'),data=raw&&JSON.parse(raw);if(!Array.isArray(data?.items))throw Error('이 브라우저에 삭제 전 백업이 없습니다.');
   const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(data.items,null,2)],{type:'application/json'}));a.download='catalog-pre-delete-'+String(data.at).slice(0,10)+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
   status.textContent='삭제 전 백업 · '+new Date(data.at).toLocaleString('ko-KR')+' · 제외된 원본은 권리 확인 후 재등록 허용이 필요합니다.';
  }catch(e){status.textContent=e.message}
 }),status);
 const fold=(title,id='')=>{const d=el('details','',id);d.className='studio-note';d.append(el('summary',title));return d};
 const viewer=$('viewerDashboard');
 if(viewer){const rest=el('details'),grid=el('div');rest.className='studio-note';grid.className='stats-grid';rest.append(el('summary','자세한 숫자'),grid);for(const id of ['statWatching','statNew','statReturning','statActive'])grid.append($(id).closest('article'));viewer.querySelector('.stats-grid').after(rest);const p=viewer.querySelector(':scope > p'),last=viewer.querySelector(':scope > p:last-of-type'),help=fold('통계 집계 기준');p.className='stats-explainer';help.append(p);if(last&&last!==p&&last!==$('statsStatus'))help.append(last);viewer.append(help)}
 // Playback problems first; run history and explanations stay folded.
 const system=[...panels].find(([s,p])=>p==='ops'&&s.querySelector('#healthReport'))?.[0];
 if(!system)return;
 system.querySelector('h2').textContent='자동 점검';
 const advanced=fold('검색 상세 현황 · 오류 및 복구','advancedOperations');
 const health=[$('healthReport'),$('candidateRefreshPanel'),$('autoHidden')],keep=new Set([system.querySelector('h2'),$('publish'),$('cloudStatus'),...health]);
 for(const child of [...system.children])if(!keep.has(child))advanced.append(child);
 system.append(...health,advanced);$('opsAdmin').before(system,$('alertSettings'));
}
function initWorks(content){
 const editor=$('editor'),works=editor.closest('section');
 const updates=$('episodeUpdatesPanel');addPanel(content,'updates','',updates);updates.open=true;updates.hidden=false;
 // Catalogue-wide tools.
 const genre=works.querySelector('.genre-manage'),bulk=$('bulkDeleteWorks');genre.id='workGenrePanel';genre.open=false;genre.hidden=false;
 const find=el('input','','bulkWorkSearch');find.type='search';find.placeholder='작품명 또는 제작자';find.autocomplete='off';
 find.oninput=()=>{$('workSearch').value=find.value;$('workSearch').dispatchEvent(new Event('input',{bubbles:true}))};
 const findLabel=el('label','작품 찾기');findLabel.append(find);
 bulk.querySelector('summary').after(findLabel);$('trustedChannels').hidden=true;addPanel(content,'genres','',bulk,genre,$('curationSettings'));
 // One list, one opened work. Narrow screens show them one at a time.
 const grid=el('div');grid.className='work-master-detail';
 const master=el('div'),detail=el('div');master.className='work-master';detail.className='work-detail';
 const list=el('div','','workMasterList');list.setAttribute('aria-label','등록 작품 목록');list.className='work-master-list';
 const remove=$('removeWork'),manual=$('newWork'),actions=works.querySelector('.work-action-row'),add=makeButton('addFromChannel','새 작품 등록',()=>goPanel('links'));add.className='primary-action';
 actions.replaceChildren(add);
 manual.textContent='직접 입력해서 작품 만들기';manual.className='quiet-action';
 master.append(works.querySelector('.work-picker'),$('workSearchStatus'),actions,list,manual);
 const back=makeButton('backToWorks','‹ 작품 목록',()=>{setWorkView('list');window.scrollTo({top:0,behavior:'instant'})});
 const head=el('div');head.className='work-edit-head';head.append(back,el('h3','작품을 선택하세요','workDetailTitle'));
 // Hiding a work is one press here, not a checkbox inside the settings.
 const quick=el('div'),visit=el('a','사이트에서 보기','workVisit'),toggle=makeButton('workToggleHidden','숨기기',()=>document.dispatchEvent(new CustomEvent('studio-toggle-hidden')));quick.className='work-quick';visit.target='_blank';visit.rel='noopener';quick.append(visit,toggle);$('workHidden').closest('label').hidden=true;$('advancedWorkSettings').querySelector('summary').textContent='추천, 검색 설정';
 const facts=el('p','','workDetailFacts'),empty=el('p','작품을 고르면 여기에서 회차를 추가하고 수정합니다.','workDetailEmpty');
 const tools=$('workToolsPanel');remove.append(' 이 작품 삭제');tools.querySelector('.work-tools-body').append(remove);
 detail.append(head,facts,quick,empty,$('editState'),$('quickEpisodePanel'),editor,tools);
 works.querySelector('h2').after(grid);grid.append(master,detail);
 $('addEpisode').append(' 회차 직접 입력');
 // Moving and deleting episodes is rare, so the row buttons appear only on request.
 for(const id of ['expandEpisodes','collapseEpisodes'])$(id).remove();
 const arrange=makeButton('arrangeEpisodes','순서 · 삭제',()=>{const on=editor.dataset.arrange!=='true';editor.dataset.arrange=String(on);arrange.setAttribute('aria-pressed',String(on));arrange.textContent=on?'정리 마치기':'순서 · 삭제'});
 arrange.setAttribute('aria-pressed','false');$('episodeCount').after(arrange);
 $('creatorOpenWork').onclick=()=>document.dispatchEvent(new Event('studio-open-published'));
 document.addEventListener('operator-selection',()=>{
  const id=$('works').value;detail.dataset.empty=String(!id);
  if(!id)setWorkView('list');else if(id!==openedWork)setWorkView('detail');
  openedWork=id;
 });
 // Explicit open, including the blank editor and a repeated click on the same work.
 document.addEventListener('studio-open-work',()=>{setWorkView('detail');detail.dataset.empty='false';if(innerWidth<1120)window.scrollTo({top:0,behavior:'instant'})});
 setWorkView('list');detail.dataset.empty='true';
 $('workSearch').dispatchEvent(new Event('input'));
}
