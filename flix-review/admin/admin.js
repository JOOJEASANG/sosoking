import {combinedForm,classifications,classificationOptions,editClassifications,hasClassification,newClassification,renameClassification,genreSettingsRows,setGenreSettings,managedGenreOptions,formSettingsRows,workFormType,secondaryGenreOptions,releaseFilmType} from './classification.js';
import {installClassificationPicker,savedLabels,forgetLabel} from './classification-picker.js';
import {quickReviewPlan} from './quick-review.js';
import {linkSeasons,seriesMembers,seasonTitle} from './season-core.js';
import {episodeUpdateEligible,cleanCuration,groupCandidates,batchEligible,candidateEpisodes,sourceEpisode,followupMatch,episodeScanCoverage,mergeEpisodeScan,isNumberedEpisodeCandidate,aliasTitles,playlistId,reorganizeWorks,sameCreator,workSeriesKeys,originalIds,compilationItems,addCompilation,compilationIdentity,looksLikeBinge,looksLikeSingleFilm,singleFilmWork,suggestCompilationWork,quickEpisodePlan,quickCompilationPlan,quickEpisodeIds,manualVideoBlock,manualVideoWarnings,manualSeriesWarning,episodeReplacementId,episodeReplacement,insertMiddleVideo,verifiedPlaybackMode,displayedEpisodeNumber,episodeEnd,episodeLabel,numberFromTitles,episodeGapNumbers,creatorEpisodeNumbers,creatorNumberedEpisodes,suggestedWorkType,UNCLASSIFIED,resetWorkClassification,rememberClassificationOption,clearRememberedClassificationOptions} from './curation-core.js';
import {validateCatalog,appendApproved,durationSeconds} from './validation.js';
const $=id=>document.getElementById(id),form=$('editor');const online=document.documentElement.dataset.adminMode==='online';let onlineLookup=null,directPublish=null,quickPublish=null,quickBusy=false,workDelete=null,moderationBusy=false;const chosenGroups=new Set(),excludedGroups=new Set();let catalog=[],candidates=[],health=[],episodeUpdates=[],episodeUpdateInfo={},manualScans=new Map(),scanBusy=false,selected=null,candidatePage=0;let curation=cleanCuration({}),curationWrite=null;let editorBaseline='',publishedBaseline='[]',editorExtras=null,quickEpisodeBusy=false;const replacementEvidence=new Map();
for(const input of form.querySelectorAll('[required]')){const mark=document.createElement('span');mark.textContent=' *';mark.className='required-mark';mark.setAttribute('aria-hidden','true');input.before(mark)}
const existingSuggestedType=c=>{
 const guess=suggestedWorkType(c);
 return managedGenreOptions(catalog,{extra:savedLabels()}).some(t=>t.label===guess)?guess:UNCLASSIFIED;
};
const editorClasses=installClassificationPicker($('editorClassification'),()=>catalog);
const creatorClasses=installClassificationPicker($('creatorClassification'),()=>catalog);
let batchClasses,creatorStarted=false,genreWriter=null,genreRows=null,genreBusy=false;
const genreManage=document.createElement('details');
genreManage.className='studio-note genre-manage';
genreManage.innerHTML=`<summary>작품 분류 관리</summary>
 <p>이름을 바꾸면 숨김 작품을 포함해 같은 분류를 모두 변경합니다. 기존 이름과 같으면 하나로 합칩니다.</p>
 <div class="class-manage-fields">
  <label>분류 단계<select id="classLevel"><option value="genre">2차 · 장르</option><option value="format">1차 · 작품 유형</option></select></label><label>변경할 분류<select id="classSource"></select></label>
  <label>새 이름<input id="classDestination" maxlength="24" placeholder="변경하거나 합칠 이름"></label>
  <button type="button" id="renameClass">이름 변경</button>
  <button type="button" id="forgetClass">미사용 분류 삭제</button>
 </div>
 <p id="classManageStatus" role="status"></p><div id="sharedGenreControls" hidden><p>삭제·이름 변경은 기존 작품의 분류에도 즉시 적용합니다. 비활성화는 선택 목록에서만 숨깁니다.</p><div class="class-manage-fields"><label>추가할 장르<input id="newSharedGenre" maxlength="24"></label><button type="button" id="addSharedGenre">장르 추가</button><button type="button" id="disableSharedGenre">비활성화</button><button type="button" id="restoreSharedGenre">다시 사용</button><button type="button" id="moveGenreUp">위로</button><button type="button" id="moveGenreDown">아래로</button></div></div>
 <div class="class-reset"><p>전체 초기화는 모든 작품을 미분류로 돌립니다. 먼저 카탈로그를 백업하세요.</p>
 <button id="resetClassifications" type="button">전체 분류 초기화</button>
 <p id="classificationResetStatus" role="status"></p></div>`;
form.before(genreManage);
// Move existing nodes, never duplicate inputs or alter the publication model.
let lastPublishedWork='',workInfo=null,workTools=null,updateCounts=new Map(),targetByMatch=false,matchedVideo='';
if(online){
 const section=form.closest('section'),heading=form.querySelector('.editor-section-title');
 workInfo=document.createElement('details');workInfo.id='workInfoPanel';workInfo.className='work-editor-fold';workInfo.open=true;
 const infoSummary=document.createElement('summary');infoSummary.textContent='작품 정보';const fields=document.createElement('div');fields.className='work-info-fields';
 workInfo.append(infoSummary,fields);heading.before(workInfo);
 let next=heading.nextElementSibling;
 heading.remove();
 while(next&&next.id!=='advancedWorkSettings'){const after=next.nextElementSibling;fields.append(next);next=after}
 // Everyday fields stay in view; the rest opens on demand (also when a hidden field is invalid).
 const infoMore=document.createElement('details'),moreSummary=document.createElement('summary');infoMore.id='workInfoMore';infoMore.className='studio-note';
 moreSummary.textContent='소개 · 그 밖의 정보';infoMore.append(moreSummary);
 for(const name of ['id','language','description'])infoMore.append(form.elements.namedItem(name).closest('label'));
 const seasonEditor=fields.querySelector('.season-editor');
 infoMore.append(...[...fields.querySelectorAll(':scope > fieldset')].filter(x=>x!==seasonEditor));fields.append(seasonEditor,infoMore);
 const advanced=$('advancedWorkSettings');advanced.classList.add('work-editor-fold');$('compilationEditor').classList.add('work-editor-fold');
 const toolbar=form.querySelector('.episode-toolbar');toolbar.before(workInfo);
 // Put the seldom-used editable settings below the episode list.
 $('compilationEditor').after(advanced);
 // Only tools for the opened work stay in the editor; catalogue-wide tools have their own tab.
 workTools=document.createElement('details');workTools.id='workToolsPanel';workTools.className='work-editor-fold work-tools-panel';
 const toolSummary=document.createElement('summary');toolSummary.textContent='작품 나누기 · 합치기 · 삭제';
 const toolBody=document.createElement('div');toolBody.className='work-tools-body';
 workTools.append(toolSummary,toolBody);form.after(workTools);
 toolBody.append($('reclassPanel'));
 const creatorVideos=$('loadWorkCreator');creatorVideos.textContent='이 제작자 영상 전체 보기';$('scanWorkUpdates').after(creatorVideos);
 section.querySelector('.work-secondary-tools > details').remove();
 const draftSave=form.querySelector(':scope > button[type=submit]');draftSave.id='saveDraft';draftSave.textContent='공개하지 않고 임시 저장';advanced.append(draftSave);
 const description=form.querySelector('.editor-required');description.remove();form.querySelector('.editor-help:last-child')?.remove();
}
function showWorkUpdates(){const panel=$('episodeUpdatesPanel');panel.hidden=false;panel.open=true;panel.scrollIntoView({block:'start'})}
function refreshClassChoices(){
 editorClasses.refresh();creatorClasses.refresh();batchClasses?.refresh();
 renderClassManagement();
}
function renderClassManagement(){
 const source=$('classSource'),previous=source.value;
 const isForm=$('classLevel').value==='format';
 const choices=genreWriter?(isForm?formSettingsRows(catalog,genreRows).map(r=>({...r,count:catalog.filter(w=>workFormType(w)===r.label).length})):genreSettingsRows(catalog,[],genreRows).filter(r=>!['단편','시리즈','기타','영화'].includes(r.label)).map(r=>({...r,count:catalog.filter(w=>hasClassification(w,r.label)).length}))):classificationOptions(catalog,savedLabels());
 source.replaceChildren(new Option('분류 선택',''),...choices.map(({label,name,count,state})=>new Option((isForm&&name||label)+' · '+(count?count+'개':'미사용')+(state==='disabled'?' · 비활성':state==='deleted'?' · 삭제됨':''),label)));
 if(choices.some(x=>x.label===previous))source.value=previous;
 $('resetClassifications').disabled=!catalog.some(w=>classifications(w).length);
 syncClassActions();
}
function syncClassActions(){
 const label=$('classSource').value;
 const row=genreWriter?($('classLevel').value==='format'?formSettingsRows(catalog,genreRows):genreSettingsRows(catalog,[],genreRows)).find(r=>r.label===label):null;
 $('renameClass').disabled=genreBusy||!label||!$('classDestination').value.trim()||row?.state==='deleted';
 $('forgetClass').disabled=genreBusy||!label||(genreWriter?row?.state==='deleted':catalog.some(w=>hasClassification(w,label)));
 if(genreWriter){$('addSharedGenre').disabled=genreBusy||!$('newSharedGenre').value.trim();$('disableSharedGenre').disabled=genreBusy||row?.state!=='active';$('restoreSharedGenre').disabled=genreBusy||!row||row.state==='active';$('moveGenreUp').disabled=$('moveGenreDown').disabled=genreBusy||!row;}
}
$('classSource').onchange=syncClassActions;
$('classLevel').onchange=()=>{$('classSource').value='';renderClassManagement()};
$('classDestination').oninput=syncClassActions;
genreManage.addEventListener('toggle',()=>{if(genreManage.open)renderClassManagement()});
export function connectGenreManagement(writer,rows=null){
 genreWriter=writer;genreRows=rows;setGenreSettings(rows);
 $('sharedGenreControls').hidden=!writer;$('classLevel').disabled=!writer;$('classLevel').value='genre';
 $('forgetClass').textContent=writer?'장르 삭제':'미사용 분류 삭제';
 refreshClassChoices();
}
export function updateGenreManagement(rows){genreRows=rows;setGenreSettings(rows);refreshClassChoices()}
async function sharedGenreAction(kind,name){
 if(!genreWriter||genreBusy)return;
 const label=$('classSource').value,group=$('classLevel').value,count=catalog.filter(w=>group==='format'?workFormType(w)===label:hasClassification(w,label)).length;
 if(kind==='delete'&&!confirm('“'+label+'” 장르를 삭제할까요? 기존 작품 '+count+'개의 해당 분류만 제거합니다. 영상과 회차는 삭제되지 않습니다.'))return;
 if(kind==='rename'&&!confirm('“'+label+'” → “'+name+'” · '+count+'개 기존 작품의 분류를 즉시 변경할까요?'))return;
 genreBusy=true;syncClassActions();
 try{const result=await genreWriter({kind,label,name,group});if(!result)return;updateGenreManagement(result.rows);$('classDestination').value='';$('newSharedGenre').value='';$('classManageStatus').textContent='장르 설정 저장 완료 · 기존 작품 '+result.count+'개 변경';}
 catch(e){$('classManageStatus').textContent='장르 설정 저장 실패: '+e.message;}
 finally{genreBusy=false;syncClassActions()}
}
$('newSharedGenre').oninput=syncClassActions;
$('addSharedGenre').onclick=()=>void sharedGenreAction('add',$('newSharedGenre').value);
$('disableSharedGenre').onclick=()=>void sharedGenreAction('disable');
$('restoreSharedGenre').onclick=()=>void sharedGenreAction('restore');
$('moveGenreUp').onclick=()=>void sharedGenreAction('up');
$('moveGenreDown').onclick=()=>void sharedGenreAction('down');
$('forgetClass').onclick=()=>{
 if(genreWriter){void sharedGenreAction('delete');return;}
 const label=$('classSource').value;
 if(!label||catalog.some(w=>hasClassification(w,label)))return;
 if(!confirm('이 브라우저에 저장된 미사용 분류 “'+label+'”을 삭제할까요?'))return;
 forgetLabel(label);refreshClassChoices();
 $('classManageStatus').textContent=label+' 삭제 완료';
};
$('renameClass').onclick=()=>{
 const from=$('classSource').value,to=$('classDestination').value;
 if(genreWriter){void sharedGenreAction('rename',to);return;}
 try{
  if(hasEditorChanges()||hasCatalogChanges())throw Error('기존 변경을 먼저 공개하거나 취소하세요.');
  const plan=renameClassification(catalog,from,to);
  if(!confirm('“'+from+'” → “'+to.trim()+'” · '+plan.count+'개 작품의 분류를 변경할까요?'+(plan.count?' 공개 전까지는 초안입니다.':' 이 브라우저의 목록만 변경합니다.')))return;
  if(plan.count)operatorDraft(plan.items,selected);
  else rememberClassificationOption('type',newClassification(to));
  forgetLabel(from);
  $('classDestination').value='';refreshClassChoices();
  $('classManageStatus').textContent=plan.count?plan.count+'개 작품의 분류 변경 · 아직 공개 전입니다':'미사용 분류 이름 변경 완료';
 }catch(e){$('classManageStatus').textContent=e.message}
};
$('resetClassifications').onclick=()=>{const status=$('classificationResetStatus');try{
 if(hasEditorChanges()||hasCatalogChanges())throw Error('기존 변경사항을 먼저 저장하고 공개하세요.');
 const count=catalog.filter(w=>w.type!==UNCLASSIFIED||w.genre!==UNCLASSIFIED).length;if(!count)return;
 if(!confirm('전체 '+count+'개 작품의 분류를 미분류로 초기화할까요?\n기존 분류만 변경하고 작품 및 영상은 유지합니다. 백업을 확인하세요.'))return;
 const next=validateCatalog(resetWorkClassification(catalog));catalog=next;
 clearRememberedClassificationOptions();
 if(online)$('workStatusFilter').value='unclassified';else $('unclassifiedOnly').checked=true;load(selected);if(workInfo)workInfo.open=true;
 status.textContent='분류 초기화 초안 '+count+'개 · 아직 공개 전입니다';msg(status.textContent);
 }catch(e){status.textContent=e.message||'분류 초기화 실패'}};
function editorSnapshot(){return JSON.stringify([editorExtras,editorClasses.values(),editorClasses.form(),[...form.querySelectorAll('input,select,textarea')].map(x=>[x.name||x.id||x.dataset.field||'',x.type==='checkbox'?x.checked:x.value])])}
export function hasEditorChanges(){return !!editorBaseline&&editorSnapshot()!==editorBaseline}
export function hasCatalogChanges(){return JSON.stringify(catalog)!==publishedBaseline}
export function getPublishedCatalog(){return JSON.parse(publishedBaseline)}
export function markCatalogPublished(json=JSON.stringify(catalog)){publishedBaseline=json;updateEditState()}
function updateEditState(){const cancel=$('cancelWorkEdit');if(cancel)cancel.disabled=!hasEditorChanges()&&!hasCatalogChanges();const e=$('editState');if(e)e.textContent=hasEditorChanges()?'저장하지 않은 편집 내용이 있습니다.':online&&hasCatalogChanges()?'편집 저장 완료 · 아직 공개 전입니다':selected?'저장된 작품 · 변경사항 없음':'작품 선택 또는 새 작품 작성';document.dispatchEvent(new CustomEvent('studio-draft-state',{detail:{editing:hasEditorChanges(),draft:hasCatalogChanges()}}))}
function allowDiscard(){return !hasEditorChanges()||confirm('편집창에 저장하지 않은 변경사항이 있습니다. 변경 내용을 버리고 이동할까요?')}
export function cancelCurrentEdit(){if(online&&$('publish')?.disabled)return false;if(!hasEditorChanges()&&!hasCatalogChanges())return false;if(!confirm(hasCatalogChanges()?'현재 미공개 초안과 편집을 모두 취소하고 마지막 공개 목록으로 돌아갈까요?':'현재 편집 내용을 취소할까요?'))return false;if(hasCatalogChanges()){catalog=JSON.parse(publishedBaseline);replacementEvidence.clear()}load(selected);msg('편집 취소 완료 · 공개 작품은 그대로 유지됩니다.');return true}
document.addEventListener('studio-cancel-edit',cancelCurrentEdit);
export function selectWorkForEditing(id){if(!allowDiscard()){$('works').value=selected||'';return false}load(id);return true}
// Size the entire two-pane workspace using its document position, never scroll position.
let sizedWorkList=null,observedWorkDock=null,workDockObserver=null,workListFrame=0;
function fitWorkList(list){
 sizedWorkList=list;
 const dock=$('studioMobileDock');
 if(dock&&dock!==observedWorkDock&&typeof ResizeObserver==='function'){
  if(workDockObserver)workDockObserver.disconnect();
  observedWorkDock=dock;
  workDockObserver=new ResizeObserver(scheduleWorkListFit);
  workDockObserver.observe(dock);
 }
 scheduleWorkListFit();
}
function scheduleWorkListFit(){
 if(workListFrame||!sizedWorkList)return;
 workListFrame=requestAnimationFrame(()=>{
  workListFrame=0;
  const grid=sizedWorkList.closest('.work-master-detail');
  if(!grid?.isConnected||!window.matchMedia('(min-width:1120px)').matches||!grid.getClientRects().length)return;
  const dock=$('studioMobileDock'),dockRect=dock&&!dock.hidden&&dock.getClientRects().length?dock.getBoundingClientRect():null;
  const bottom=Math.min(window.innerHeight,dockRect&&dockRect.height>0?dockRect.top:window.innerHeight);
  const documentTop=grid.getBoundingClientRect().top+window.scrollY;
  const height=Math.max(200,Math.floor(bottom-Math.max(12,documentTop)-12))+'px';
  if(grid.style.getPropertyValue('--work-pane-height')!==height)grid.style.setProperty('--work-pane-height',height);
 });
}
if(online){
 window.addEventListener('resize',scheduleWorkListFit,{passive:true});
 document.addEventListener('studio-draft-state',scheduleWorkListFit);
 document.addEventListener('studio-panel',scheduleWorkListFit);
 document.addEventListener('toggle',e=>{if(e.target.id==='workGenrePanel')scheduleWorkListFit()},true);
}
const isUnclassified=w=>classifications(w).length===0;
// Display labels are independent of the original YouTube metadata used for matching and registration.
const preferredTitle=(item,fallback='')=>item?.displayTitle?.trim()||item?.title?.trim()||fallback;
const matchesWorkSearch=(w,q)=>{const mode=$('workStatusFilter').value;return (!mode||mode==='hidden'&&w.hidden||mode==='unclassified'&&isUnclassified(w)||mode==='serial'&&!w.hidden&&w.status==='연재 중'||mode==='complete'&&!w.hidden&&w.status==='완결'||mode==='updates'&&updateCounts.has(w.id)||mode==='pending'&&!w.hidden&&!w.adminReviewed||mode==='flagged'&&reviewReasons(w).length>0)&&(!$('unclassifiedOnly').checked||isUnclassified(w))&&(workMatches(w,q))};
// Newest registrations first, so the operator sees a work right after registering it.
const listedWorks=()=>[...catalog].sort((a,b)=>String(b.addedAt||'').localeCompare(String(a.addedAt||'')));
function renderWorkList(q){
 const list=$('workMasterList');if(!list)return;
 fitWorkList(list);
 const before=list.scrollTop,focused=list.contains(document.activeElement);
 list.replaceChildren();
 for(const w of listedWorks()){
  if(w.id!==selected&&!matchesWorkSearch(w,q))continue;
  const b=document.createElement('button');b.type='button';b.className='work-master-item';b.dataset.workId=w.id;b.setAttribute('aria-pressed',String(w.id===selected));
  b.append(el('strong',preferredTitle(w)),el('small',w.creator+' · '+w.episodes.length+'회 · '+(w.hidden?'숨김':w.status)+(isUnclassified(w)?' · 미분류':'')+($('workStatusFilter').value==='flagged'?reviewReasons(w).map(x=>' · '+x).join(''):'')));
  const fresh=updateCounts.get(w.id);if(fresh){const badge=el('span','새 회차 '+fresh);badge.className='candidate-count';b.append(badge)}
  b.onclick=()=>{if(selectWorkForEditing(w.id)){document.dispatchEvent(new Event('studio-open-work'));const current=[...list.children].find(x=>x.dataset.workId===w.id);current?.focus({preventScroll:true})}};
  list.append(b);
 }
 if(!list.children.length)list.append(el('p','검색 결과가 없습니다.'));
 list.scrollTop=before;
 if(focused)[...list.children].find(x=>x.dataset.workId===selected)?.focus({preventScroll:true});
 const w=catalog.find(x=>x.id===selected),title=$('workDetailTitle');if(title)title.textContent=w?(preferredTitle(w)):'새 작품';
 const facts=$('workDetailFacts');if(facts)facts.textContent=w?[w.creator,classifications(w).join('·')||UNCLASSIFIED,w.episodes.length+'화',w.hidden?'숨김':w.status].join(' · '):'';
}
function renderWorkOptions(){const s=$('works'),q=$('workSearch').value.trim().toLowerCase();s.replaceChildren(new Option('작품 선택',''));for(const w of listedWorks())if(w.id===selected||matchesWorkSearch(w,q))s.append(new Option(preferredTitle(w)+(w.hidden?' (숨김)':''),w.id));s.value=selected||'';const matches=catalog.filter(w=>matchesWorkSearch(w,q)).length;$('workSearchStatus').textContent=q||$('unclassifiedOnly').checked||$('workStatusFilter').value?'검색 결과 '+matches+'개'+(selected&&!catalog.some(w=>w.id===selected&&workMatches(w,q))?' · 편집 중인 작품은 선택 목록에 유지됩니다.':''):'등록 작품 '+catalog.length+'개';$('removeWork').disabled=!selected||(online&&(!workDelete||moderationBusy));renderWorkList(q);renderDeleteList();renderCompilationTargets()}
const msg=s=>$('message').textContent=s;const el=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n};const button=(t,f)=>{const b=el('button',t);b.type='button';b.onclick=f;return b};
const adminIcons={trash:'M3 6h18 M8 6V3h8v3 M5 6l1 15h12l1-15 M10 10v7 M14 10v7',up:'M12 19V5 M6 11l6-6 6 6',down:'M12 5v14 M6 13l6 6 6-6',plus:'M12 5v14 M5 12h14',expand:'m6 10 6-6 6 6 M6 14l6 6 6-6',collapse:'m6 4 6 6 6-6 M6 20l6-6 6 6',refresh:'M20 7v5h-5 M20 12a8 8 0 1 0-2 5',play:'M8 5v14l12-7z',close:'M6 6l12 12 M18 6 6 18',external:'M13 4h7v7 M20 4l-9 9 M20 13v7H4V4h7',edit:'M4 20h4L20 8l-4-4L4 16z M14 6l4 4',check:'M5 12l5 5L20 7',eye:'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7 M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6',eyeOff:'M3 3l18 18 M2 12s3-6 8-7 M14 5c5 1 8 7 8 7s-4 7-10 7c-5 0-10-7-10-7',unlink:'M8 16l-2 2a4 4 0 0 1-6-6l4-4 M16 8l2-2a4 4 0 0 1 6 6l-4 4 M9 9l6 6',sort:'M5 5v14 M2 8l3-3 3 3 M2 16l3 3 3-3 M11 6h10 M11 12h7 M11 18h4'};
function iconize(b,key,label){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('width','18');svg.setAttribute('height','18');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',adminIcons[key]);svg.append(path);b.replaceChildren(svg);b.classList.add('admin-icon-action');b.setAttribute('aria-label',label);b.title=label;return b}
function iconButton(key,label,fn){return iconize(button(label,fn),key,label)}
function renderKnownCreators(){
 const s=$('knownCreators');if(!s)return;
 const rows=new Map();
 for(const w of catalog)if(/^UC[A-Za-z0-9_-]{22}$/.test(w.sourceChannelId||'')){const row=rows.get(w.sourceChannelId)||{name:w.creator,count:0};row.count++;rows.set(w.sourceChannelId,row)}
 s.replaceChildren(new Option('등록한 제작자에서 고르기',''),...[...rows].sort((a,b)=>a[1].name.localeCompare(b[1].name,'ko')).map(([id,x])=>new Option(x.name+' · 작품 '+x.count+'개',id)));
}
function refresh(){renderWorkOptions();renderKnownCreators();renderEpisodeUpdates();$('summary').textContent='작품 '+catalog.length+'개 · 회차 '+catalog.reduce((n,w)=>n+w.episodes.length,0)+'개 · 공개 '+catalog.filter(w=>!w.hidden).length+'개 · 연재 중 '+catalog.filter(w=>!w.hidden&&w.status==='연재 중').length+'개'+(online?'':' · 재생 제한 '+health.filter(x=>x.available===false).length+'개');renderCandidates()}
function episode(e={}){const row=el('article');row.className='episode-edit-row';let fields=row;if(online){const details=el('details'),summary=el('summary',preferredTitle(e,'새 회차')),body=el('div');summary.className='episode-edit-summary';body.className='episode-edit-fields';details.open=!e.videoId;details.append(summary,body);row.append(details);fields=body;}for(const [key,label] of [['title','원본 회차 제목'],['sourceNumber','실제 회차 번호 (빈 회차 유지)'],['displayTitle','소소킹 표시용 회차명 (선택)'],['videoId','YouTube ID'],['start','시작 초'],['end','종료 초 (선택)'],['duration','길이 초 (선택)'],['publishedAt','공개일 (선택)']]){const l=el('label',label),i=el('input');l.dataset.episodeField=key;i.dataset.field=key;i.value=e[key]??'';if(key==='displayTitle')i.maxLength=120;if(key==='sourceNumber'){i.type='number';i.min=1;i.max=999;i.step=1;i.placeholder=String(e.number||$('episodes').children.length+1)}if(['start','end','duration'].includes(key)){i.type='number';i.min=0;i.step='any'}if(key==='title'||key==='videoId')i.required=true;if(online&&key==='videoId'&&e.videoId)i.readOnly=true;l.append(i);fields.append(l)}const external=el('input');external.type='hidden';external.dataset.field='externalOnly';external.value=e.externalOnly===true?'true':'';fields.append(external);const modeLabel=el('p');modeLabel.className='episode-mode-label';modeLabel.textContent=e.externalOnly===true?'재생 방식: YouTube 전용':'재생 방식: 소소킹 플레이어';fields.append(modeLabel);if(online&&e.videoId)installEpisodeReplacement(row,fields,e);const h=health.find(x=>x.videoId===e.videoId);if(h?.available===false){const notice=el('p','재생 제한: '+h.reason);notice.className='episode-health-notice';fields.append(notice)}const tools=el('div');tools.className='episode-row-actions';const up=iconButton('up','위로 이동',()=>{if(row.previousElementSibling)row.parentNode.insertBefore(row,row.previousElementSibling);updateEpisodeSummaries()}),down=iconButton('down','아래로 이동',()=>{if(row.nextElementSibling)row.parentNode.insertBefore(row.nextElementSibling,row);updateEpisodeSummaries()}),remove=iconButton('trash','회차 삭제',()=>{if(!online||confirm('이 회차를 편집 목록에서 삭제할까요? 공개 전까지 홈페이지는 변경되지 않습니다.')){row.remove();updateEpisodeSummaries()}});up.dataset.episodeMove='up';down.dataset.episodeMove='down';remove.classList.add('episode-delete');tools.append(up,down,remove);row.append(tools);$('episodes').append(row);if(online)updateEpisodeSummaries();return row}
function installEpisodeReplacement(row,fields,sourceEpisode){
 const panel=el('div');panel.className='episode-link-replacement';const original=el('a','현재 유튜브 원본 열기');original.target='_blank';original.rel='noopener noreferrer';
 const field=k=>row.querySelector('[data-field='+k+']'),url=()=>{const id=field('videoId').value;original.href='https://www.youtube.com/watch?v='+id;original.textContent='YouTube 원본 열기 ↗';original.title='현재 유튜브 원본 열기 · '+id;original.setAttribute('aria-label','현재 유튜브 원본 열기 · '+id)};url();
 const label=el('label','회차 링크 변경 (YouTube 주소 또는 영상 ID)'),input=el('input');input.type='text';input.placeholder='https://youtu.be/…';input.dataset.replacementLink='true';label.append(input);
 const keep=el('input');keep.type='checkbox';const keepLabel=el('label','기존 표시명 유지');keepLabel.className='episode-keep-label';keep.setAttribute('aria-label','기존 표시용 회차명 유지 (선택)');keepLabel.prepend(keep);const preview=el('img');preview.alt='확인된 영상 썸네일';preview.loading='lazy';preview.hidden=true;preview.style.maxWidth='180px';const status=el('p');status.setAttribute('role','status');const apply=button('새 링크 확인 및 교체',async()=>{
  const work=catalog.find(w=>w.id===selected),oldId=field('videoId').value,lookup=onlineLookup;
  try{
   if(!lookup||!work||!row.isConnected)throw Error('관리자 로그인 후 저장된 작품을 선택하세요.');
   const id=episodeReplacementId(input.value||oldId),old=work.episodes.find(e=>e.number===sourceEpisode.number&&e.videoId===sourceEpisode.videoId);
   if(!old)throw Error('먼저 현재 회차 편집을 저장하세요.');
   if(id!==oldId&&[...$('episodes').querySelectorAll('[data-field=videoId]')].some(x=>x.value===id))throw Error('이미 편집 목록에 있는 영상입니다.');
   const seed=work.sourceChannelId?null:(work.episodes.find(e=>e.videoId!==old.videoId)||old).videoId;
   const before=editorSnapshot(),catalogBefore=JSON.stringify(catalog),workId=work.id;
   apply.disabled=true;mode.disabled=true;status.textContent='새 영상의 공개 상태와 제작자 채널 확인 중…';
   const result=await lookup([...new Set([id,...(seed?[seed]:[])])].join(' '),{force:true,directOnly:true});
   if(lookup!==onlineLookup||!row.isConnected||selected!==workId||editorSnapshot()!==before||JSON.stringify(catalog)!==catalogBefore)throw Error('편집 내용이 변경되었습니다. 다시 시도하세요.');
   if(!result?.verified)throw Error('공식 영상 정보를 확인하지 못했습니다.');
   const rejected=result.rejected?.find(x=>x.videoId===id);if(rejected)throw Error('영상 확인 실패: '+rejected.reason);
   const plan=episodeReplacement(work,{...old,displayTitle:field('displayTitle').value},id,result.items,catalog,curation,seed,{keepDisplayTitle:keep.checked}),e=plan.episode;
   if(!confirm('회차 영상 정보를 아래 내용으로 갱신할까요?\n'+e.title+'\n영상 ID: '+e.videoId+'\n재생시간: '+e.duration+'초 · 공개일: '+e.publishedAt+'\n'+(id===old.videoId?'동일 영상의 기존 재생 구간을 유지합니다.':'새 영상으로 변경하며 기존 재생 구간은 초기화됩니다.')+' 원본 권리와 회차가 맞는지 확인하세요.'+(plan.warnings.length?'\n'+plan.warnings.join('\n'):''))){status.textContent='교체 취소';return;}
   for(const k of ['title','displayTitle','videoId','start','end','duration','publishedAt','externalOnly'])field(k).value=e[k]??'';
   editorExtras={...editorExtras,channelId:plan.channel};$('adminReviewed').checked=true;
   for(const c of result.items)replacementEvidence.set(c.videoId,c);
   url();input.value='';keep.checked=false;preview.src='https://i.ytimg.com/vi/'+e.videoId+'/hqdefault.jpg';preview.hidden=false;row.querySelector('.episode-health-notice')?.remove();status.textContent='교체 확인 완료 · '+e.title+' · '+e.videoId+' · '+e.duration+'초 · '+e.publishedAt+' · 저장하고 공개을 누르세요.';updateEditState();updateEpisodeSummaries();
  }catch(e){status.textContent=e.message||'영상 링크 교체 실패'}finally{apply.disabled=false;mode.disabled=false}
 });
 input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();apply.click()}});
 const mode=button('재생 상태 확인 · YouTube 전환',async()=>{
 const work=catalog.find(w=>w.id===selected),id=field('videoId').value,lookup=onlineLookup;
 try{
  if(!lookup||!work||!row.isConnected||!work.episodes.some(e=>e.videoId===id))throw Error('저장된 기존 회차를 선택하세요.');
  if(input.value.trim())throw Error('입력한 교체 링크를 먼저 확인하거나 지워주세요.');
  const before=editorSnapshot(),baseline=JSON.stringify(catalog);mode.disabled=true;apply.disabled=true;status.textContent='현재 원본의 공개 및 외부 재생 상태 확인 중…';
  const result=await lookup(id,{force:true,directOnly:true});
  if(lookup!==onlineLookup||selected!==work.id||!row.isConnected||editorSnapshot()!==before||JSON.stringify(catalog)!==baseline)throw Error('편집 상태가 변경되었습니다. 다시 시도하세요.');
  if(!result?.verified)throw Error('공식 영상 상태를 확인하지 못했습니다.');
  const rejected=result.rejected?.find(c=>c.videoId===id);if(rejected)throw Error('전환 불가: '+rejected.reason);
  const checked=verifiedPlaybackMode(work,id,result.items,curation),sameRows=[...$('episodes').children].filter(r=>r.querySelector('[data-field=videoId]')?.value===id),value=checked.externalOnly?'true':'';
  if(sameRows.every(r=>r.querySelector('[data-field=externalOnly]').value===value)){status.textContent=checked.externalOnly?'이미 YouTube 전용 회차입니다.':'현재 소소킹에서 외부 재생이 허용된 영상입니다.';return;}
  if(!confirm((checked.externalOnly?'외부 재생 제한이 확인되었습니다. YouTube에서 시청하도록 전환할까요?':'외부 재생 허용이 확인되었습니다. 소소킹 플레이어로 복원할까요?')+'\n영상 제목, 회차 번호 및 기존 재생 구간은 유지됩니다.')){status.textContent='전환 취소';return;}
  for(const r of sameRows){r.querySelector('[data-field=externalOnly]').value=value;r.querySelector('.episode-health-notice')?.remove();}
  editorExtras={...editorExtras,channelId:checked.channel};$('adminReviewed').checked=true;for(const c of result.items)replacementEvidence.set(c.videoId,c);
  status.textContent=(checked.externalOnly?'YouTube 전용 전환 완료':'소소킹 재생 복원 완료')+' · 저장하고 공개을 누르세요.';updateEditState();updateEpisodeSummaries();
 }catch(e){status.textContent=e.message||'재생 상태 전환 실패'}finally{mode.disabled=false;apply.disabled=false}
 });
 const head=el('div');head.className='episode-link-head';original.className='episode-original-link';const originalIcon=el('span','↗');originalIcon.setAttribute('aria-hidden','true');head.append(original,mode);iconize(mode,'refresh','재생 상태 확인 · YouTube 전환');const replacement=el('div');replacement.className='episode-replacement-form';label.className='episode-replacement-input';replacement.append(label,apply,keepLabel);const hint=el('p','새 링크는 원본 확인 후 교체됩니다.');hint.className='episode-link-hint';panel.append(head,replacement,hint,preview,status);fields.append(panel);
}
const episodeGapInfo=el('p');episodeGapInfo.id='episodeGapInfo';episodeGapInfo.className='editor-help';const repairNumbers=button('원본 회차 번호 적용',()=>{const rows=[...$('episodes').children],ids=rows.map(row=>sourceEpisode(row.querySelector('[data-field=title]').value));if(!ids.length||ids.some((x,i)=>!x||x.key!==ids[0].key||x.number<=(i?ids[i-1].to??ids[i-1].number:0)))return msg('같은 작품의 원본 회차 번호를 순서대로 확인할 수 없습니다. 직접 번호를 입력하세요.');if(!confirm('원본 제목 기준 실제 회차 번호를 적용할까요? 영상 링크와 내부 시청 기록은 유지됩니다.'))return;rows.forEach((row,i)=>{row.querySelector('[data-field=sourceNumber]').value=ids[i].number===i+1?'':String(ids[i].number)});updateEditState();updateEpisodeSummaries();});repairNumbers.id='repairEpisodeNumbers';$('episodes')[online?'after':'before'](repairNumbers,episodeGapInfo);
// The number shown for an edited row, such as 28~30 when the title says so.
const rowLabel=(row,i)=>episodeLabel({number:Number(row?.querySelector('[data-field=sourceNumber]')?.value)||i+1,title:row?.querySelector('[data-field=title]')?.value||''});
function updateEpisodeSummaries(){const gapInfo=$('episodeGapInfo');if(gapInfo){const rows=[...$('episodes').children].map((row,i)=>({number:i+1,title:row.querySelector('[data-field=title]')?.value||'',...(row.querySelector('[data-field=sourceNumber]')?.value?{sourceNumber:Number(row.querySelector('[data-field=sourceNumber]').value)}:{})}));const gaps=episodeGapNumbers(rows);gapInfo.textContent=gaps.length?'비워 둔 회차: '+gaps.join(', ')+'화 · 제한 또는 미등록 회차':'실제 회차 번호가 다르면 각 회차의 번호를 수정할 수 있습니다.';}const final=$('finalEpisodeInfo');if(final)final.textContent=$('finalConfirmed').checked?'최종 '+rowLabel($('episodes').lastElementChild,$('episodes').children.length-1)+'회차 확정 · 자동 회차 추가 중지':'미확정 · 현재 '+$('episodes').children.length+'회차';$('episodeCount').textContent='회차 '+$('episodes').children.length+'개';if(!online)return;const rows=[...$('episodes').children];rows.forEach((row,i)=>{const up=row.querySelector('[data-episode-move=up]'),down=row.querySelector('[data-episode-move=down]');if(up)up.disabled=i===0;if(down)down.disabled=i===rows.length-1;const summary=row.querySelector('.episode-edit-summary'),title=row.querySelector('[data-field=title]')?.value.trim();if(summary){const external=row.querySelector('[data-field=externalOnly]')?.value==='true',mode=row.querySelector('.episode-mode-label');if(mode)mode.textContent=external?'재생 방식: YouTube 전용':'재생 방식: 소소킹 플레이어';const text=rowLabel(row,i)+'화 · '+preferredTitle({displayTitle:row.querySelector('[data-field=displayTitle]')?.value,title},'새 회차')+(external?' · YouTube 전용':'');if(summary.textContent!==text)summary.textContent=text}})}

function renderCompilationTargets(){const target=$('compilationTarget');if(!target)return;const old=target.value;target.replaceChildren(new Option('연결할 기존 작품 선택',''));for(const w of catalog.filter(w=>!w.hidden&&w.type!=='영화'))target.append(new Option(preferredTitle(w)+' · '+w.creator,w.id));target.value=old&&Array.from(target.options).some(x=>x.value===old)?old:(selected||'');}
function renderCompilationEditor(w){$('compilationEditor').hidden=online&&!compilationItems(w).length;const root=$('workCompilations');root.replaceChildren();for(const c of compilationItems(w)){const row=el('div');row.className='compilation-edit-row';row.append(el('span',(c.hidden?'[숨김] ':'')+(c.from?c.from+'~'+c.to+'화 · ':'')+c.title),iconButton(c.hidden?'eye':'eyeOff',c.hidden?'다시 공개':'숨기기',()=>{if(hasEditorChanges())return msg('작품을 먼저 저장하세요.');if(c.hidden&&!confirm('원본 재생 가능 여부 및 연령 제한을 직접 확인했습니까?'))return;catalog=catalog.map(x=>x.id===w.id?{...x,compilations:compilationItems(x).map(y=>y.videoId===c.videoId?{...y,hidden:!y.hidden}:y)}:x);load(w.id);msg('몰아보기 공개 상태 변경 · 아직 공개 전입니다')}),iconButton('unlink','연결 해제',()=>{if(hasEditorChanges())return msg('작품을 먼저 저장하세요.');if(!confirm('이 몰아보기 연결만 해제할까요? 기존 회차는 유지됩니다.'))return;catalog=catalog.map(x=>x.id===w.id?{...x,compilations:compilationItems(x).filter(y=>y.videoId!==c.videoId)}:x);load(w.id);msg('몰아보기 연결 해제 · 아직 공개 전입니다')}));root.append(row)}if(!root.children.length)root.append(el('p','연결된 몰아보기 없음'));}
function syncEpisodePlace(){
 const w=catalog.find(x=>x.id===selected),place=$('episodePlace'),movie=!w||w.hidden===true||w.type==='영화';
 place.querySelector('[value=compilation]').disabled=movie;
 $('episodePositionLabel').hidden=$('episodeNumberOptions').hidden=place.value!=='middle';
 $('quickEpisodeAdd').disabled=quickEpisodeBusy||!w||(place.value==='compilation'?movie:place.value===''&&(w.hidden===true||w.finalEpisode!==undefined));
}
// Works with the same title link by themselves; the select is only for a season published under another title.
let seasonPick='';
function renderSeasonEditor(w){
 const select=$('seasonPartner'),status=$('seasonStatus'),movie=w?.type==='영화',rows=linkSeasons(catalog),self=rows.find(x=>x.id===w?.id),members=self?seriesMembers(self,rows):[];
 const others=w&&!w.hidden&&!movie?rows.filter(x=>x.id!==w.id&&!x.hidden&&x.type===w.type&&sameCreator(w,x)&&!members.some(m=>m.id===x.id)):[];
 seasonPick='';select.replaceChildren(new Option('선택 안 함',''),...others.map(x=>new Option(preferredTitle(x)+' ('+x.episodes.length+'화)',x.id)));
 $('seasonPartnerLabel').hidden=!others.length;$('seasonNameFold').open=false;
 status.textContent=!w?'저장한 뒤 같은 제목의 시즌이 있으면 자동으로 연결됩니다.':movie?'영화는 시즌으로 묶지 않습니다. 시리즈라면 작품 유형을 시리즈로 바꿔 저장하세요.':members.length>1?'연결됨 · '+self.seriesTitle+' · '+members.map(x=>'시즌 '+x.season+(x.id===w.id?'(이 작품)':'')).join(', '):'연결된 시즌이 없습니다. 제목이 같고 “시즌 2”처럼 번호만 다르면 자동으로 연결됩니다.';
}
$('seasonPartner').onchange=()=>{
 const id=$('seasonPartner').value,field=form.elements.seriesTitle,number=form.elements.season,w=catalog.find(x=>x.id===selected);
 if(!id){field.value=w?.seriesTitle||'';number.value=w?.season??'';renderSeasonEditor(w);return}
 const rows=linkSeasons(catalog),partner=rows.find(x=>x.id===id),members=seriesMembers(partner,rows),used=members.map(x=>x.season||seasonTitle(x).number||1);
 const own=seasonTitle({title:form.elements.title.value,displayTitle:form.elements.displayTitle.value}).number||Number(number.value)||0;
 seasonPick=id;field.value=members.length>1?partner.seriesTitle:partner.seriesTitle||seasonTitle(partner).name;
 number.value=own&&!used.includes(own)?own:Math.max(...used)+1;$('seasonNameFold').open=true;$('seasonStatus').textContent='저장하고 공개하면 “'+preferredTitle(partner)+'”와 시즌으로 연결됩니다.';
};
// Both ends carry the same name, so one save links them.
function linkSeasonPartner(next,w){
 if(!seasonPick||!w.seriesTitle)return next;
 const rows=linkSeasons(catalog),partner=rows.find(x=>x.id===seasonPick);if(!partner)throw Error('연결할 작품이 변경되었습니다. 다시 선택하세요.');
 const members=new Map(seriesMembers(partner,rows).map(x=>[x.id,x.season||seasonTitle(x).number||1]));
 return next.map(x=>members.has(x.id)&&x.id!==w.id?{...x,seriesTitle:w.seriesTitle,season:members.get(x.id)}:x);
}
function load(id){editorExtras=null;const previous=selected;selected=id||null;const w=catalog.find(x=>x.id===id),numbered=numberFromTitles(w);if(workInfo){if(!w||isUnclassified(w))workInfo.open=true;else if(previous!==selected)workInfo.open=false;}form.reset();editorClasses.set(w);$('editorMessage').hidden=true;for(const k of ['id','title','displayTitle','creator','language','status','description','seriesTitle','season'])if(w)form.elements[k].value=w[k]??'';$('seriesTitleSuggestions').replaceChildren(...[...new Set(catalog.filter(x=>!w||sameCreator(w,x)).map(x=>x.seriesTitle).filter(Boolean))].sort().map(name=>new Option(name,name)));form.elements.id.readOnly=!!w;$('workHidden').checked=w?.hidden===true;syncWorkQuick(w);$('adminReviewed').checked=w?.adminReviewed===true;$('finalConfirmed').checked=w?.finalEpisode!==undefined;$('loadWorkCreator').disabled=!w||!online;$('quickEpisodePanel').hidden=!w||!online;$('quickEpisodeLinks').value='';$('episodePlace').value='';$('externalEpisodeNumber').value='';$('externalEpisodeEnd').value='';$('externalEpisodeForce').checked=false;$('externalEpisodePosition').replaceChildren(...Array.from({length:(w?.episodes.length||0)+1},(_,i)=>new Option(i===(w?.episodes.length||0)?'맨 뒤':(episodeLabel(numbered.episodes[i]))+'화 앞',String(i+1))));$('externalEpisodePosition').value=String((w?.episodes.length||0)+1);if(w&&episodeGapNumbers(numbered.episodes).length){const first=episodeGapNumbers(numbered.episodes)[0],position=numbered.episodes.filter(e=>displayedEpisodeNumber(e)<first).length+1;$('externalEpisodePosition').value=String(position)}$('quickEpisodeStatus').textContent='';$('quickEpisodeContext').textContent=w?(preferredTitle(w))+' · '+w.creator+' · 다음 '+(episodeEnd(numbered.episodes.at(-1))+1)+'회':'';if(w?.hidden)$('quickEpisodeStatus').textContent='숨긴 작품입니다. 위의 다시 공개를 먼저 눌러주세요.';else if(w?.finalEpisode!==undefined)$('quickEpisodeStatus').textContent='최종회차 확정을 해제한 후 추가하세요.';$('featured').checked=w?.featured===true;$('featuredFixed').checked=w?.featuredFixed===true;$('trackTitle').value=w?.tracking?.matchTitle||w?.title||'';$('seriesAliases').value=(w?.seriesAliases||[]).join('\n');$('seriesPlaylist').value=w?.seriesPlaylist||'';$('episodes').replaceChildren();for(const e of numbered?.episodes||[])episode(e);renderSeasonEditor(w);renderClassManagement();batchClasses?.refresh();editorBaseline=editorSnapshot();renderWorkScan();renderReorganize(w);renderCompilationEditor(w);refresh();updateEditState();updateEpisodeSummaries();syncEpisodePlace();document.dispatchEvent(new Event('operator-selection'))}
function renderReorganize(w){const root=$('reclassEpisodes'),target=$('reclassTarget');root.replaceChildren();target.replaceChildren(new Option('새 작품으로 분리',''));$('reclassTitle').value='';$('reclassPanel').hidden=!w||w.hidden;if(!w)return;for(const e of numberFromTitles(w).episodes){const label=el('label'),input=el('input');input.type='checkbox';input.value=String(e.number);label.append(input,document.createTextNode(' '+episodeLabel(e)+'화 · '+preferredTitle(e)));root.append(label)}for(const other of catalog.filter(x=>x.id!==w.id&&!x.hidden&&sameCreator(w,x)))target.append(new Option((preferredTitle(other))+' · '+other.episodes.length+'회',other.id));}
$('reclassAll').onclick=()=>{$('reclassEpisodes').querySelectorAll('input').forEach(x=>x.checked=true)};
$('reclassApply').onclick=()=>{try{if(hasEditorChanges())throw Error('수정하던 내용을 먼저 저장하세요.');const source=catalog.find(w=>w.id===selected);if(!source)throw Error('작품을 먼저 선택하세요.');const numbers=[...$('reclassEpisodes').querySelectorAll('input:checked')].map(x=>Number(x.value)),targetId=$('reclassTarget').value,newTitle=$('reclassTitle').value.trim(),newId='split-'+crypto.randomUUID().toLowerCase();const plan=reorganizeWorks(catalog,{sourceId:source.id,targetId,numbers,newTitle,newId});plan.items=combinedForm(plan.items,plan.targetId);validateCatalog(plan.items);if(!confirm((plan.sourceRemoved?'선택한 작품 전체를 대상 작품에 통합합니다. 원래 작품 ID는 제거되어 해당 작품의 찜/평점은 이전되지 않습니다. ':'선택 회차를 이동합니다. 이동 회차의 기존 시청 기록은 새 작품으로 자동 이전되지 않을 수 있습니다. ')+(plan.locked?'회차가 불명확한 대상은 자동 관리 잠금 상태로 저장됩니다. ':'')+'공개 전까지 홈페이지는 그대로입니다. 진행할까요?'))return;catalog=plan.items;load(plan.targetId);msg('분류 수정 완료 · 원본 영상 유지 · 작품명 별칭과 회차 순서를 확인한 뒤 저장하고 공개를 누르세요.')}catch(e){msg(e.message)}};
function save(){const pending=[...$('episodes').querySelectorAll('[data-replacement-link]')].find(x=>x.value.trim());if(pending){const details=pending.closest('details');if(details)details.open=true;pending.focus();throw Error('확인하지 않은 회차 링크가 있습니다. 새 링크 확인 및 교체 버튼을 먼저 눌러주세요.');}const data=Object.fromEntries(new FormData(form));Object.assign(data,editorClasses.fields());const old=catalog.find(w=>w.id===selected);const seriesTitle=String(data.seriesTitle||'').normalize('NFKC').trim(),seasonText=String(data.season||'').trim(),season=seasonText?Number(seasonText):null;delete data.seriesTitle;delete data.season;if(seasonText&&(!Number.isInteger(season)||season<1||season>99)||seriesTitle&&!season)throw Error('시리즈 이름을 정했으면 시즌 번호(1~99)도 입력하세요.');const episodes=[...$('episodes').children].map((row,i)=>{const e={number:i+1};for(const input of row.querySelectorAll('[data-field]')){const k=input.dataset.field,v=input.value.trim();if(v)e[k]=k==='externalOnly'?v==='true':['start','end','duration','sourceNumber'].includes(k)?Number(v):v}e.start??=0;return e});const confirmed=$('finalConfirmed').checked;if(confirmed&&old?.finalEpisode!==undefined&&old.finalEpisode!==episodes.length&&!confirm('회차 수가 변경되었습니다. 현재 마지막 회차를 새로운 최종회차로 확정할까요?'))throw Error('최종회차 재확정을 취소했습니다.');const aliases=aliasTitles($('seriesAliases').value),playlist=playlistId($('seriesPlaylist').value);const w={...old,...data,...(editorExtras?.channelId?{sourceChannelId:editorExtras.channelId}:{}),status:confirmed?'완결':data.status,adminReviewed:$('adminReviewed').checked,seriesAliases:aliases,seriesPlaylist:playlist,automationLocked:old?old.automationLocked===true:true,hidden:$('workHidden').checked,featured:$('featured').checked||$('featuredFixed').checked,featuredFixed:$('featuredFixed').checked,tracking:{enabled:false,autoPublish:false,matchTitle:$('trackTitle').value.trim()||data.title},addedAt:old?.addedAt||new Date().toISOString().slice(0,10),episodes};if(w.workForm===null)delete w.workForm;if(seriesTitle)w.seriesTitle=seriesTitle;else delete w.seriesTitle;if(season)w.season=season;else delete w.season;if(confirmed)w.finalEpisode=episodes.length;else delete w.finalEpisode;let next=(old?catalog.map(x=>x.id===selected?w:x):[...catalog,w]).map(x=>w.featuredFixed&&x.id!==w.id&&x.featuredFixed?{...x,featuredFixed:false}:x);next=linkSeasonPartner(next,w);for(const c of editorExtras?.compilations||[]){if(curation.excluded.includes(c.videoId)||curation.held.includes(c.videoId))throw Error('제외·보류된 몰아보기 영상입니다.');next=addCompilation(next,w.id,c,{manual:true});}validateCatalog(next);if(new TextEncoder().encode(JSON.stringify(next)).length>700000)throw Error('목록 저장 한도를 초과합니다.');catalog=next;load(w.id);if(lookupData)renderCreatorBoard(true);msg(online?'편집 저장 완료 · 아직 공개 전입니다':'로컬 변경 저장 완료')}
$('finalConfirmed').onchange=()=>{if($('finalConfirmed').checked){form.elements.status.value='완결';}updateEditState();updateEpisodeSummaries()};
$('confirmFinal').onclick=()=>{if(!$('episodes').children.length)return msg('최종회차까지 영상을 먼저 추가하세요.');$('finalConfirmed').checked=true;$('finalConfirmed').onchange();msg('현재 마지막 회차를 최종회차로 지정했습니다. 저장하고 공개를 누르세요.')};
$('loadWorkCreator').onclick=async()=>{try{const w=catalog.find(x=>x.id===selected);if(!w||!onlineLookup)throw Error('관리자 로그인 후 기존 작품을 선택하세요.');if(hasEditorChanges())throw Error('수정하던 내용을 먼저 저장하세요.');let channel=w.sourceChannelId;if(!channel){$('loadWorkCreator').disabled=true;msg('등록 원본에서 제작자 채널 확인 중…');const result=await onlineLookup(w.episodes[0].videoId);channel=result?.items?.[0]?.channelId;if(!channel)throw Error('제작자 채널을 확인하지 못했습니다. 영상 등록에서 채널 주소를 직접 입력하세요.');}openCreatorVideos({channelId:channel,workId:w.id});}catch(e){msg(e.message)}finally{$('loadWorkCreator').disabled=!selected||!online}};
const addAtEnd=async()=>{if(quickEpisodeBusy)return;const w=catalog.find(x=>x.id===selected),before=JSON.stringify(catalog),input=$('quickEpisodeLinks').value,box=$('quickEpisodeStatus');try{if(!online||!w||!onlineLookup||!directPublish)throw Error('관리자 로그인 후 기존 작품을 선택하세요.');if(hasEditorChanges()||hasCatalogChanges())throw Error('기존 편집 내용을 먼저 공개하거나 취소하세요.');const ids=quickEpisodeIds(input);quickEpisodeBusy=true;$('quickEpisodeAdd').disabled=true;box.textContent='원본 영상과 제작자 채널을 확인 중…';const seed=w.sourceChannelId?null:w.episodes[0].videoId,result=await onlineLookup([...new Set([...ids,...(seed?[seed]:[])])].join(' '),{force:true,directOnly:true});if(!result?.verified)throw Error('영상 정보를 확인하지 못했습니다. 다시 조회하세요.');if(JSON.stringify(catalog)!==before||selected!==w.id||hasEditorChanges()||!onlineLookup)throw Error('선택 작품 또는 편집 상태가 변경되었습니다. 다시 시도하세요.');if(ids.length===1&&w.type!=='영화'&&result.items.some(c=>c.videoId===ids[0]&&isCompilation(c)&&looksLikeBinge(c))){$('episodePlace').value='compilation';box.textContent='몰아보기 영상이라 “넣을 곳”을 몰아보기로 바꿨습니다. 맞으면 버튼을 한 번 더 누르세요.';return;}const plan=quickEpisodePlan(catalog,w.id,ids,result.items,curation,{allowTitleMismatch:true}),selectedRows=result.items.filter(c=>ids.includes(c.videoId)),warnings=selectedRows.flatMap(c=>manualVideoWarnings(c).map(note=>c.title+' · '+note)),titleWarning=manualSeriesWarning(selectedRows,w);if(titleWarning)warnings.unshift(titleWarning,...plan.find(x=>x.id===w.id).episodes.slice(w.episodes.length).map(e=>episodeLabel(e)+'회 · '+e.title));validateCatalog(plan);if(new TextEncoder().encode(JSON.stringify(plan)).length>700000)throw Error('목록 저장 한도를 초과합니다.');if(!confirm((preferredTitle(w))+'에 '+ids.length+'개 회차를 추가합니다. 원본 권리, AI 제작, 실제 재생 및 회차 순서를 확인했습니까?'+(warnings.length?'\n\n검토 참고:\n'+warnings.join('\n'):''))){box.textContent='추가를 취소했습니다.';return;}lookupData=result;catalog=plan;load(w.id);box.textContent='회차 추가 완료 · 공개 저장 중…';const ok=await directPublish({stayOnWork:true});box.textContent=ok===false?'공개를 취소했습니다. 추가 회차는 편집 목록에 유지됩니다.':'회차 추가 및 공개 완료';}catch(e){box.textContent=e.message||'회차 추가 실패';msg(box.textContent)}finally{quickEpisodeBusy=false;syncEpisodePlace()}};
form.onsubmit=e=>{e.preventDefault();$('editorMessage').hidden=true;try{save()}catch(err){msg(err.message);$('editorMessage').hidden=false;$('editorMessage').textContent=err.message;$('editorMessage').focus()}};$('works').onchange=e=>selectWorkForEditing(e.target.value);$('workSearch').oninput=renderWorkOptions;$('unclassifiedOnly').onchange=renderWorkOptions;$('workStatusFilter').onchange=renderWorkOptions;$('newWork').onclick=()=>{if(selectWorkForEditing(null))document.dispatchEvent(new Event('studio-open-work'))};form.addEventListener('input',()=>{$('editorMessage').hidden=true;updateEditState();updateEpisodeSummaries()});if(online)form.addEventListener('invalid',e=>{for(let parent=e.target.parentElement;parent&&parent!==form;parent=parent.parentElement)if(parent.tagName==='DETAILS')parent.open=true},true);form.addEventListener('change',updateEditState);new MutationObserver(()=>{updateEditState();updateEpisodeSummaries()}).observe($('episodes'),{childList:true});$('addEpisode').onclick=()=>{const row=episode();if(online){row.scrollIntoView({block:'center'});row.querySelector('[data-field=title]')?.focus({preventScroll:true})}};$('removeWork').onclick=()=>{if(online){if(selected)deleteSelectedWorks([selected]);return}if(selected&&allowDiscard()&&confirm('선택 작품을 편집 목록에서 삭제할까요? 공개 전까지 홈페이지는 변경되지 않습니다.')){catalog=catalog.filter(w=>w.id!==selected);load(null)}};
const deleteSelection=new Set();
let reviewFlags=new Map();
export function setCatalogReviewFlags(rows){reviewFlags=new Map((Array.isArray(rows)?rows:[]).map(r=>[r.id,[...new Set((r.rows||[]).map(x=>x.reason))]]));renderWorkOptions()}
function reviewReasons(w){
 if(w.hidden)return [];
 const keys=workSeriesKeys(w),twin=catalog.some(x=>x.id!==w.id&&!x.hidden&&sameCreator(w,x)&&[...workSeriesKeys(x)].some(k=>keys.has(k)));
 return [...(reviewFlags.get(w.id)||[]),...(twin?['같은 제작자·작품명 중복 의심']:[])];
}
// Hiding and showing publish at once: one question, no draft left to save.
function syncWorkQuick(w){
 const visit=$('workVisit'),toggle=$('workToggleHidden');if(!visit||!toggle)return;
 toggle.hidden=!w;visit.hidden=!w||w.hidden===true;if(!w)return;
 visit.href='/?work='+encodeURIComponent(w.id);toggle.textContent=w.hidden?'다시 공개':'숨기기';
}
document.addEventListener('studio-toggle-hidden',()=>{const w=catalog.find(x=>x.id===selected);if(w)void setWorksHidden([w.id],w.hidden!==true)});
export async function setWorksHidden(ids,hidden=true){
 if(!directPublish||moderationBusy||quickBusy)return false;
 if(hasEditorChanges()||hasCatalogChanges()){msg('수정하던 내용을 먼저 저장하고 공개하세요.');return false}
 const works=catalog.filter(w=>ids.includes(w.id)&&(w.hidden===true)!==hidden);if(!works.length)return false;
 const names=works.length===1?preferredTitle(works[0]):works.length+'개 작품';
 if(!confirm(hidden?names+'을(를) 사이트에서 숨길까요?\n삭제하지 않으며 언제든 다시 공개할 수 있습니다.':names+'을(를) 사이트에 다시 공개할까요?'))return false;
 const before=catalog,chosen=new Set(works.map(w=>w.id));moderationBusy=true;
 try{
  catalog=validateCatalog(catalog.map(w=>chosen.has(w.id)?{...w,hidden}:w));
  if(await directPublish({stayOnWork:true,confirmed:true})!==true)throw Error('다른 저장 작업이 끝난 뒤 다시 시도하세요.');
  msg(names+(hidden?' 숨김 완료':' 다시 공개 완료'));return true;
 }catch(e){catalog=before;msg((hidden?'숨기기 실패: ':'다시 공개 실패: ')+e.message);return false}
 finally{moderationBusy=false;load(selected)}
}
// Confirms the newest episode as the last one and publishes at once, with one question.
export async function finishWork(id,videoId){
 if(!directPublish||moderationBusy||quickBusy)return false;
 if(hasEditorChanges()||hasCatalogChanges()){msg('수정하던 내용을 먼저 저장하고 공개하세요.');return false}
 const w=catalog.find(x=>x.id===id),last=w?.episodes.at(-1);
 if(!last||last.videoId!==videoId||w.hidden||w.status!=='연재 중'||w.finalEpisode!==undefined){msg('작품이 바뀌었습니다. 목록을 새로고침하세요.');return false}
 const name=preferredTitle(w);
 if(!confirm(name+'을(를) 완결로 바꾸고 회차를 마감할까요?\n\n마지막 회차: '+(last.title||episodeLabel(last)+'화')+'\n\n바로 공개되며, 작품 관리에서 다시 연재 중으로 바꿀 수 있습니다.'))return false;
 const before=catalog;moderationBusy=true;
 try{
  catalog=validateCatalog(catalog.map(x=>x.id===id?{...x,status:'완결',finalEpisode:x.episodes.length,...(x.tracking?{tracking:{...x.tracking,enabled:false,autoPublish:false}}:{})}:x));
  if(await directPublish({stayOnWork:true,confirmed:true})!==true)throw Error('다른 저장 작업이 끝난 뒤 다시 시도하세요.');
  msg(name+' 완결 공개 완료');return true;
 }catch(e){catalog=before;msg('완결 처리 실패: '+e.message);return false}
 finally{moderationBusy=false;load(selected)}
}
$('hideSelectedWorks').onclick=async()=>{const ids=[...deleteSelection];if(!ids.length)return msg('숨길 작품을 선택하세요.');if(online){if(await setWorksHidden(ids)){deleteSelection.clear();renderDeleteList()}return}if(hasEditorChanges())return msg('작품 편집 내용을 먼저 저장하세요.');if(!confirm(ids.length+'개 작품을 숨길까요? 삭제하지 않으며 언제든 복원할 수 있습니다.'))return;catalog=validateCatalog(catalog.map(w=>ids.includes(w.id)?{...w,hidden:true}:w));deleteSelection.clear();load(selected);msg('선택 작품 숨김 초안 저장 · 아직 공개 전입니다')};
function renderDeleteList(){
 const box=$('bulkDeleteWorks');if(!box)return;
 box.hidden=!online||!workDelete;
 const root=$('deleteWorkList'),q=$('workSearch').value.trim().toLowerCase();
 for(const id of [...deleteSelection])if(!catalog.some(w=>w.id===id))deleteSelection.delete(id);
 root.replaceChildren();
 const filtered=catalog.filter(w=>matchesWorkSearch(w,q));
 for(const w of filtered){const row=el('label'),check=el('input');check.type='checkbox';check.checked=deleteSelection.has(w.id);check.disabled=moderationBusy;check.onchange=()=>{check.checked?deleteSelection.add(w.id):deleteSelection.delete(w.id);syncDeleteSelection()};row.append(check,document.createTextNode(preferredTitle(w)+' · '+w.creator+' · '+w.episodes.length+'회'+(w.hidden?' (숨김)':'')));root.append(row)}
 if(!filtered.length)root.append(el('p','검색 결과 없음'));
 syncDeleteSelection();
}
function syncDeleteSelection(){$('deleteWorkCount').textContent=deleteSelection.size+'개 작품 선택';$('deleteWorkSelected').disabled=moderationBusy||!deleteSelection.size;const some=hidden=>catalog.some(w=>deleteSelection.has(w.id)&&(w.hidden===true)===hidden);$('hideSelectedWorks').disabled=moderationBusy||!some(false);if($('showSelectedWorks'))$('showSelectedWorks').disabled=moderationBusy||!some(true);$('deleteWorkClear').disabled=!deleteSelection.size;}
$('deleteWorkClear').onclick=()=>{deleteSelection.clear();renderDeleteList()};
$('deleteWorkSelected').onclick=()=>deleteSelectedWorks([...deleteSelection]);
export function connectWorkDelete(fn){workDelete=fn;deleteSelection.clear();renderWorkOptions()}
async function deleteSelectedWorks(ids){
 if(!workDelete||moderationBusy||quickBusy||!ids.length)return;
 if(hasEditorChanges()||hasCatalogChanges()){msg('미저장 또는 미공개 변경사항을 먼저 저장·공개하거나 정리하세요.');return}
 const works=catalog.filter(w=>ids.includes(w.id));
 if(works.length!==ids.length)return;
 if(!confirm(works.length+'개 작품을 홈페이지에서 삭제하고 원본 영상을 자동 수집 제외 목록에 추가할까요? 유튜브 원본은 삭제되지 않습니다.\n'+works.map(w=>w.title).join('\n')))return;
 if(works.length===catalog.length&&!confirm('등록된 작품 전체를 삭제합니다. 정말 삭제할까요?'))return;
 try{localStorage.setItem('sosoking.flix.admin.preDeleteBackup',JSON.stringify({at:new Date().toISOString(),items:catalog}));}catch{if(!confirm('이 브라우저에 삭제 전 백업을 저장하지 못했습니다. 백업 없이 삭제를 계속할까요?'))return;}
 moderationBusy=true;lockQuickPublication(true,'작품을 삭제하고 재등록을 차단하는 중입니다.');renderWorkOptions();
 try{const result=await workDelete(ids);deleteSelection.clear();msg('작품 '+result.count+'개 삭제 완료 · 원본 영상 '+result.removed+'개 자동 수집 제외 · 삭제 전 백업은 더보기 › 백업에서 확인하세요.');}
 catch(e){msg('삭제 실패: '+e.message)}
 finally{moderationBusy=false;lockQuickPublication(false);renderWorkOptions()}
}

for(const [id,set] of [['catalogFile',x=>{validateCatalog(x);catalog=x;load(null)}],['candidateFile',x=>{candidates=x}],['healthFile',x=>{health=x;load(selected)}]])$(id).onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>5000000)throw Error('파일이 너무 큽니다.');const x=JSON.parse(await f.text());if(!Array.isArray(x))throw Error('JSON 배열 필요');if(id==='catalogFile'){validateCatalog(x);if((hasEditorChanges()||hasCatalogChanges())&&!confirm('현재 편집 내용과 공개하지 않은 초안을 파일 내용으로 바꿀까요? 필요하면 먼저 카탈로그를 백업하세요.'))return}else if(id==='healthFile'&&!allowDiscard())return;set(x);refresh();msg('불러오기 완료')}catch(err){msg(err.message)}finally{e.target.value=''}};
async function changeCuration(kind,ids,add){if(!curationWrite||moderationBusy||quickBusy)return;const status=$('curationStatus');moderationBusy=true;status.textContent='설정 저장 중…';try{const saved=await curationWrite(kind,ids,add);if(saved)setCuration(saved);if(kind==='excluded'&&add)excludedGroups.clear();status.textContent=kind==='excluded'&&add?'수집 제외 완료 · '+ids.length+'개 영상 · 자동 등록 차단':online&&kind==='held'&&add?'다시 추천하지 않습니다.':'설정 저장 완료';return true}catch(e){status.textContent='저장 실패: '+e.message;return false}finally{moderationBusy=false;renderCandidates()}}
function renderCuration(){const root=$('curationSettings');root.hidden=!online||!curationWrite;for(const [key,id,label] of [['trusted','trustedList','채널'],['excluded','excludedList','영상'],['held','heldList','보류 영상']]){const list=$(id);list.replaceChildren();if(!curation[key].length)list.append(el('p','등록된 '+label+' 없음'));for(const x of curation[key]){const row=el('div');row.className='curation-row';const a=el('a',x);a.href=key==='trusted'?'https://www.youtube.com/channel/'+x:'https://www.youtube.com/watch?v='+x;a.target='_blank';a.rel='noopener noreferrer';row.append(a,button('해제',()=>{if(key==='excluded'&&!confirm('권리 보호 또는 공개 거절에 따른 제외가 아닌지 확인했습니까? 해제하면 자동 수집 대상에도 다시 포함될 수 있습니다.'))return;return changeCuration(key,[x],false)}));list.append(row)}}}
function candidateBatch(g,newWork=false){try{const w=catalog.find(x=>x.id===(g.workId||selected));if(!newWork&&!allowDiscard())return;if(!newWork&&!w)throw Error('먼저 기존 작품을 선택하세요.');if(!newWork&&g.creator!==w.creator)throw Error('제작자가 다릅니다.');if(!newWork&&g.workId&&g.workId!==w.id)throw Error('대상 작품 불일치');if(!newWork&&!g.workId)throw Error('기존 작품과 정확히 연결된 후보만 일괄 추가할 수 있습니다. 영상 등록 메뉴에서 직접 검토하세요.');const n=newWork?1:w.episodes.length+1;if(!batchEligible(g,n))throw Error('1화 또는 다음 회차부터 중복·누락 없이 연속되어야 합니다.');const used=new Set(catalog.flatMap(x=>x.episodes.map(e=>e.videoId)));if(g.items.some(c=>used.has(c.videoId)||!c.checkedAt||!Number.isFinite(Date.parse(c.checkedAt))||Date.now()-Date.parse(c.checkedAt)>7*86400000||Date.parse(c.checkedAt)>Date.now()+60000||durationSeconds(c.duration)<300))throw Error('중복 또는 오래된 후보가 있습니다. 재수집해주세요.');if(!confirm('원본의 AI 제작·한국어·권리·외부 재생 가능 여부와 전체 회차 순서를 직접 확인했습니까?'))return;if(newWork){if(!confirm('현재 편집 중인 미저장 내용은 사라집니다. 새 작품 초안을 만들까요?'))return;load(null);document.dispatchEvent(new Event('studio-open-work'));form.elements.id.value='yt-'+g.items[0].videoId.toLowerCase().replace(/_/g,'-');form.elements.title.value=g.title;form.elements.creator.value=g.creator;form.elements.status.value='연재 중';$('trackTitle').value=g.title;for(const c of g.items)episode({title:c.title,videoId:c.videoId,start:0,duration:durationSeconds(c.duration),publishedAt:c.publishedAt?.slice(0,10)});msg('새 작품 초안 '+g.items.length+'회 작성 완료. 분류와 소개를 확인 후 저장하고 공개를 누르세요.');if(online)document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}))}else{catalog=appendApproved(catalog,g.items,g.items.map((c,i)=>({approved:true,videoId:c.videoId,workId:w.id,episodeTitle:c.title,number:n+i,reviewedBy:'admin'})));load(w.id);msg(g.items.length+'회 일괄 추가 완료 · 아직 공개 전입니다')}}catch(e){msg(e.message)}}
function eligibleQuick(g){try{quickReviewPlan(catalog,[g],curation);return true}catch{return false}}
function lockQuickPublication(locked,message='작품을 등록하는 중입니다. 잠시만 기다려주세요.'){
 const workspace=$('workspace');if(!workspace)return;
 workspace.inert=locked;workspace.setAttribute('aria-busy',String(locked));
 let progress=$('publishProgress');if(!progress){progress=el('p','작품을 등록하는 중입니다. 잠시만 기다려주세요.');progress.id='publishProgress';progress.className='publish-progress';progress.setAttribute('role','status');workspace.before(progress)}
 progress.textContent=message;progress.hidden=!locked;
}
async function quickRegister(groups){if(!quickPublish||quickBusy||moderationBusy||!groups.length)return;const status=$('curationStatus');if(hasEditorChanges()||hasCatalogChanges()){status.textContent='편집 중인 변경사항을 저장·공개하거나 정리한 뒤 즉시 등록하세요.';return}if(!confirm(groups.length+'개 작품 후보의 원본 AI 제작·한국어·권리·재생 가능 여부를 확인했으며 지금 공개할까요?'))return;quickBusy=true;lockQuickPublication(true);status.textContent='즉시 공개 처리 중…';renderCandidates();try{const result=await quickPublish(groups.map(g=>({key:g.key,ids:g.items.map(c=>c.videoId)})));chosenGroups.clear();status.textContent='공개 완료 · '+result.length+'개 작품 · '+result.reduce((n,x)=>n+x.count,0)+'개 영상';}catch(e){status.textContent='공개 실패: '+e.message}finally{quickBusy=false;lockQuickPublication(false);renderCandidates()}}
// At most three picks a day, shown with today's tasks.
function renderPicks(){
 const root=$('candidates'),known=new Set(catalog.flatMap(originalIds)),skip=new Set([...curation.excluded,...curation.held]);root.replaceChildren();
 for(const c of candidates.filter(c=>c.recommendationReason&&!known.has(c.videoId)&&!skip.has(c.videoId))){
  const card=el('article'),image=el('img'),text=el('div'),actions=el('div'),watch=el('a','영상 보기'),add=button('등록하기',()=>openPick(c)),skipIt=button('추천 안 함',async()=>{skipIt.disabled=true;if(!await changeCuration('held',[c.videoId],true))skipIt.disabled=false});
  card.className='pick-card';card.dataset.videoId=c.videoId;image.src='https://i.ytimg.com/vi/'+c.videoId+'/mqdefault.jpg';image.alt='';image.loading='lazy';
  text.append(el('strong',c.title),el('p',[c.creator,durationSeconds(c.duration)?Math.round(durationSeconds(c.duration)/60)+'분':'',c.recommendationReason].filter(Boolean).join(' · ')));
  watch.href='https://www.youtube.com/watch?v='+c.videoId;watch.target='_blank';watch.rel='noopener noreferrer';add.className='primary-action';skipIt.disabled=!curationWrite;
  actions.className='pick-actions';actions.append(watch,add,skipIt);card.append(image,text,actions);root.append(card);
 }
 renderCuration();
}
// A single suggested video: look it up and put it in the registration list.
export async function openVideoForRegistration(id){
 if(!onlineLookup||(creatorStage.length||creatorCompilations.length)&&!confirm('정리 중인 회차를 비우고 이 영상을 조회할까요?'))return;
 $('links').value='https://www.youtube.com/watch?v='+id;document.dispatchEvent(new CustomEvent('studio-panel',{detail:'links'}));
 await runLookup(false,true);stagePick(id);
}
function stagePick(id){
 const c=lookupData?.items.find(x=>x.videoId===id);if(!c)return;
 if(looksLikeBinge(c))stageCompilation(id);else stageCreatorVideo(id);
}
// Opens the creator's uploads with the pick already chosen; an older upload is looked up by itself.
export async function openPick(c){
 if(await openCreatorVideos(c)===false)return;
 if(lookupData?.verified&&!lookupData.items.some(x=>x.videoId===c.videoId)){$('links').value='https://www.youtube.com/watch?v='+c.videoId;await runLookup(false,true)}
 stagePick(c.videoId);
}
function renderCandidates(){if(online)return renderPicks();const root=$('candidates');root.replaceChildren();const q=$('query').value.toLowerCase(),known=new Set(catalog.flatMap(originalIds)),kind=$('candidateKind').value,sort=$('candidateSort').value;const list=candidates.filter(c=>!known.has(c.videoId));const groups=groupCandidates(list,curation).filter(g=>g.items.some(c=>[c.title,c.creator].join(' ').toLowerCase().includes(q)&&(!kind||(c.workId?'tracked':c.discoveryKind)===kind))),max=(g,fn)=>Math.max(0,...g.items.map(fn));if(sort==='views')groups.sort((a,b)=>max(b,c=>c.viewCount||0)-max(a,c=>c.viewCount||0));if(sort==='latest')groups.sort((a,b)=>max(b,c=>Date.parse(c.publishedAt)||0)-max(a,c=>Date.parse(c.publishedAt)||0));if(sort==='duration')groups.sort((a,b)=>max(b,c=>durationSeconds(c.duration)||0)-max(a,c=>durationSeconds(c.duration)||0));const size=10,pages=Math.max(1,Math.ceil(groups.length/size));candidatePage=Math.min(candidatePage,pages-1);$('candidateCount').textContent='작품 후보 '+groups.length+'그룹 · 영상 '+groups.reduce((n,g)=>n+g.items.length,0)+'개 · 그룹 10개씩 표시';$('candidatePage').textContent=(candidatePage+1)+' / '+pages;$('candidatePrev').disabled=candidatePage===0;$('candidateNext').disabled=candidatePage>=pages-1;const bulk=$('quickBulk');if(bulk){bulk.hidden=!quickPublish;const valid=groups.filter(g=>eligibleQuick(g));for(const k of [...chosenGroups])if(!valid.some(g=>g.key===k))chosenGroups.delete(k);$('quickCount').textContent=chosenGroups.size+'개 작품 선택';$('quickAll').disabled=quickBusy||!valid.length;$('quickAll').onclick=()=>{for(const g of valid)chosenGroups.add(g.key);renderCandidates()};$('quickClear').onclick=()=>{chosenGroups.clear();renderCandidates()};$('quickRegister').disabled=quickBusy||!chosenGroups.size;$('quickRegister').onclick=()=>quickRegister(valid.filter(g=>chosenGroups.has(g.key)))}const exclusion=$('excludeBulk');exclusion.hidden=!curationWrite;for(const k of [...excludedGroups])if(!groups.some(g=>g.key===k))excludedGroups.delete(k);const excludeSelected=groups.filter(g=>excludedGroups.has(g.key));$('excludeCount').textContent=excludeSelected.length+'개 후보 선택';$('excludeAll').disabled=moderationBusy||!groups.length;$('excludeAll').onclick=()=>{for(const g of groups)excludedGroups.add(g.key);renderCandidates()};$('excludeClear').onclick=()=>{excludedGroups.clear();renderCandidates()};$('excludeSelected').disabled=moderationBusy||quickBusy||!excludeSelected.length;$('excludeSelected').onclick=()=>{const ids=[...new Set(excludeSelected.flatMap(g=>g.items.map(c=>c.videoId)))];if(confirm(excludeSelected.length+'개 후보 그룹의 영상 '+ids.length+'개를 자동 수집에서 제외할까요?'))changeCuration('excluded',ids,true)};if(!groups.length)root.append(el('p','조건에 맞는 후보가 없습니다.'));for(const g of groups.slice(candidatePage*size,(candidatePage+1)*size)){const a=el('article');a.className='candidate-group';const heading=el('div');heading.className='candidate-heading';heading.append(el('strong',g.title),el('p',[g.creator,g.items.length+'개 영상',g.trusted?'신뢰 채널':'',g.workId?'기존 작품 추적':'',g.contiguous?'연속 회차 확인':'개별 확인 필요'].filter(Boolean).join(' · ')));const held=g.items.some(c=>curation.held.includes(c.videoId));if(quickPublish){const top=el('div');top.className='candidate-top';const image=el('img');image.src='https://i.ytimg.com/vi/'+g.items[0].videoId+'/hqdefault.jpg';image.alt='';image.loading='lazy';const check=el('input');check.type='checkbox';check.checked=chosenGroups.has(g.key);check.disabled=quickBusy||!eligibleQuick(g);check.setAttribute('aria-label',g.title+' 선택');check.onchange=()=>{check.checked?chosenGroups.add(g.key):chosenGroups.delete(g.key);renderCandidates()};heading.append(el('p',held?'보류 중 · 자동 등록 중지':eligibleQuick(g)?'원본 재생 자격 확인 · 즉시 등록 가능':'시스템 재검증 또는 상세 검토 필요'));top.append(check,image,heading);a.append(top)}else {if(g.items[0].recommendationReason){const image=el('img');image.src='https://i.ytimg.com/vi/'+g.items[0].videoId+'/hqdefault.jpg';image.alt=g.title+' 썸네일';image.loading='lazy';heading.prepend(image);heading.append(el('p','추천 이유: '+g.items[0].recommendationReason));}a.append(heading);}const actions=el('div');actions.className='candidate-actions';if(online&&/^UC[A-Za-z0-9_-]{22}$/.test(g.channelId||''))actions.append(button(g.creator+' · 영상 보기',()=>openCreatorVideos(g)));const target=catalog.find(w=>w.id===g.workId);if(quickPublish){const b=button('즉시 등록',()=>quickRegister([g]));b.className='candidate-primary';b.disabled=quickBusy||!eligibleQuick(g);actions.append(b);if(curationWrite)actions.append(button(held?'보류 해제':'보류',()=>changeCuration('held',g.items.map(c=>c.videoId),!held)))}if(g.workId&&target&&batchEligible(g,target.episodes.length+1))actions.append(button('기존 작품에 일괄 추가',()=>candidateBatch(g)));if(!g.items[0].recommendationReason&&!g.workId&&batchEligible(g,1))actions.append(button('새 작품 초안 만들기',()=>candidateBatch(g,true)));if(curationWrite&&/^UC[A-Za-z0-9_-]{22}$/.test(g.channelId||''))actions.append(button(g.trusted?'신뢰 채널 해제':'신뢰 채널 등록',()=>changeCuration('trusted',[g.channelId],!g.trusted)));if(curationWrite){const label=el('label'),check=el('input');check.type='checkbox';check.checked=excludedGroups.has(g.key);check.disabled=moderationBusy||quickBusy;check.setAttribute('aria-label',g.title+' 제외 선택');check.onchange=()=>{check.checked?excludedGroups.add(g.key):excludedGroups.delete(g.key);renderCandidates()};label.append(check,document.createTextNode('제외 선택'));actions.append(label,button('수집 제외',()=>{if(confirm('이 그룹의 영상 '+g.items.length+'개를 앞으로 수집에서 제외할까요?'))changeCuration('excluded',g.items.map(c=>c.videoId),true)}))}a.append(actions);const details=el('details');details.append(el('summary','영상 '+g.items.length+'개 원본 및 상세 보기'));details.open=!quickPublish&&g.items.length===1;for(const c of g.items){const row=el('div');row.className='candidate-detail';row.append(el('strong',c.title),el('p',[c.sourceNumber?'원본 '+c.sourceNumber+'화':'',durationSeconds(c.duration)?Math.floor(durationSeconds(c.duration)/60)+'분 '+durationSeconds(c.duration)%60+'초':'',Number.isFinite(c.viewCount)?'조회 '+c.viewCount.toLocaleString('ko-KR')+'회':''].filter(Boolean).join(' · ')));const link=el('a','유튜브 원본 검토');link.href='https://www.youtube.com/watch?v='+c.videoId;link.target='_blank';link.rel='noopener noreferrer';row.append(link);if(quickPublish){const preview=button('영상 미리보기',()=>{const old=row.querySelector('iframe');if(old){old.remove();return}const frame=el('iframe');frame.src='https://www.youtube-nocookie.com/embed/'+c.videoId;frame.title=c.title;frame.allow='encrypted-media; picture-in-picture; fullscreen';frame.allowFullscreen=true;frame.referrerPolicy='strict-origin-when-cross-origin';frame.className='candidate-preview';row.append(frame)});row.append(preview)}if(!c.recommendationReason)row.append(button('개별 승인 추가',()=>{try{const w=catalog.find(w=>w.id===(c.workId||selected));if(!w)throw Error('먼저 작품을 선택하세요.');if(c.workId&&c.workId!==w.id)throw Error('대상 작품 불일치');if(c.episodeHint&&Number(c.episodeHint)!==w.episodes.length+1)throw Error('회차가 연속되지 않습니다.');if(!confirm('원본의 AI 제작·한국어·권리·재생 가능 여부를 확인했습니까?'))return;if(!allowDiscard())return;catalog=appendApproved(catalog,[c],[{approved:true,videoId:c.videoId,workId:w.id,episodeTitle:c.title,number:w.episodes.length+1,reviewedBy:'admin'}]);load(w.id);msg('후보 승인 완료 · 아직 공개 전입니다')}catch(e){msg(e.message)}}));if(curationWrite)row.append(button('영상 제외',()=>{if(confirm('이 영상을 앞으로 자동 수집에서 제외할까요?'))changeCuration('excluded',[c.videoId],true)}));details.append(row)}a.append(details);root.append(a)}renderCuration()}
export function connectQuickPublish(fn){quickPublish=fn;chosenGroups.clear();renderCandidates()}
export function acceptQuickCatalog(items){validateCatalog(items);catalog=structuredClone(items);publishedBaseline=JSON.stringify(catalog);chosenGroups.clear();load(selected&&catalog.some(w=>w.id===selected)?selected:null);if(lookupData){if(!$('standardLookupResults').hidden)renderLinks(true);else renderCreatorBoard(true)}}
export function connectCuration(fn){curationWrite=fn;excludedGroups.clear();renderCandidates()}
export function setCuration(value){curation=cleanCuration(value);candidatePage=0;renderCandidates();renderEpisodeUpdates();if(lookupData){if(!$('standardLookupResults').hidden)renderLinks(true);else renderCreatorBoard()}}
$('query').oninput=$('candidateKind').onchange=$('candidateSort').onchange=()=>{candidatePage=0;renderCandidates()};$('candidatePrev').onclick=()=>{candidatePage=Math.max(0,candidatePage-1);renderCandidates()};$('candidateNext').onclick=()=>{candidatePage++;renderCandidates()};$('download').onclick=()=>{try{validateCatalog(catalog);if(!catalog.length)throw Error('빈 카탈로그는 내보낼 수 없습니다.');const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(catalog,null,2)+'\n'],{type:'application/json'}));a.download='catalog.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);msg(online?'카탈로그 백업 완료.':'검증 완료. GitHub PR로 반영하세요.')}catch(err){msg(err.message)}};refresh();
let lookupData=null,registeredLookupIds=new Set();
export function setRegisteredLookupIds(ids){registeredLookupIds=new Set(ids)}
function channelRegistered(id){return registeredLookupIds.has(id)||catalog.some(w=>originalIds(w).includes(id))}
function lookupNote(x){return (x.skippedRegistered?' · 등록·승인 대기 제외 '+x.skippedRegistered+'개':'')+(x.cached?' · 최근 조회 결과':'')+(x.lookupWarning?' · '+x.lookupWarning:'')}
let creatorStage=[],creatorCompilations=[],creatorLookup=false,creatorDrag=null,preferredCreatorTarget='',creatorPublishBusy=false;
const seriesLookup=$('seriesLookup');if(seriesLookup)seriesLookup.onclick=()=>runLookup(true);

function openCreatorVideos(group){
 if(!onlineLookup||!/^UC[A-Za-z0-9_-]{22}$/.test(group.channelId||''))return false;
 if((creatorStage.length||creatorCompilations.length)&&!confirm('정리 중인 회차를 비우고 다른 제작자를 조회할까요?'))return false;
 preferredCreatorTarget=group.workId||'';creatorStage=[];creatorLookup=true;$('creatorVideoManager').open=true;$('standardLookupResults').open=false;$('links').value='https://www.youtube.com/channel/'+group.channelId;document.dispatchEvent(new CustomEvent('studio-panel',{detail:'links'}));return runLookup(false,true);
}
const creatorVideoEligible=c=>!manualVideoBlock(c,curation);
function canReleaseLookup(c){return online&&!!curationWrite&&lookupData?.verified===true&&!!c&&curation.excluded.includes(c.videoId)&&!channelRegistered(c.videoId)&&!manualVideoBlock(c,{...curation,excluded:[]})}
function releaseLookupButton(c){if(!canReleaseLookup(c))return null;const b=button('재등록 허용 (제외 해제)',async()=>{
 if(!canReleaseLookup(c)||moderationBusy)return;
 if(!confirm('이 영상의 등록 제외 설정을 해제할까요?\n'+c.title+'\n일반 삭제한 영상은 다시 등록할 수 있습니다. 제작자 공개 거절·권리 신고 등으로 제외한 영상은 권리 확인 및 공개 허락 없이는 해제하지 마세요.\n해제하면 자동 수집 대상에도 다시 포함될 수 있습니다. 영상이 즉시 공개되지는 않습니다.'))return;
 b.disabled=true;const status=$('creatorVideoManager').hidden?$('lookupStatus'):$('creatorBoardStatus');status.textContent='등록 제외 설정 해제 중…';
 const ok=await changeCuration('excluded',[c.videoId],false);
 status.textContent=ok?'제외 해제 완료 · 이제 회차 선택 후 작품을 등록하세요.':'제외 해제 실패 · 관리자 권한과 제외 설정을 확인하세요.';
 if(b.isConnected)b.disabled=false;
 });b.className='creator-select';return b}

const isCompilation=c=>c?.typeHint==='compilation'||!!compilationIdentity(c?.title);function creatorUnused(c){return creatorVideoEligible(c)&&!channelRegistered(c.videoId)&&!creatorStage.includes(c.videoId)&&!creatorCompilations.includes(c.videoId)}function creatorAvailable(c){return creatorUnused(c)}function compilationAvailable(c){return creatorUnused(c)&&!c.externalOnly&&durationSeconds(c.duration)>0}
const lengthText=d=>{const s=durationSeconds(d);return s>=60?Math.round(s/60)+'분':s>0?s+'초':d};
// Both uses are one press away on every upload; the title only decides which one is suggested.
function chooseCreatorVideo(id,kind){
 const now=creatorStage.includes(id)?'episode':creatorCompilations.includes(id)?'compilation':'';
 creatorStage=creatorStage.filter(x=>x!==id);creatorCompilations=creatorCompilations.filter(x=>x!==id);
 if(now&&now!==kind){matchedVideo='';if(targetByMatch){$('creatorTarget').value='';targetByMatch=false}}
 // The name offered for a new work belongs to the selection, so it leaves with the last video.
 if(!creatorStage.length&&!creatorCompilations.length)$('creatorWorkTitle').value='';
 if(now!==kind)(kind==='compilation'?stageCompilation:stageCreatorVideo)(id);
 renderCreatorBoard();
}
function creatorReset({keepLookup=false}={}){creatorStage=[];creatorCompilations=[];creatorDrag=null;$('creatorWorkTitle').value='';creatorStarted=false;creatorClasses.set();$('creatorConfirm').checked=false;$('creatorFinal').checked=false;if(!keepLookup){$('creatorVideoSearch').value='';$('creatorOnlyEpisodes').checked=true;$('creatorOnlyAI').checked=false;$('creatorFilterOptions').open=false;}$('creatorSelectionOptions').open=false;$('creatorBoardStatus').textContent='';}
// Capture an original video ID and relative offset instead of a raw scrollTop.
 // When publication removes rows, prefer the next unregistered visible row.
 function captureCreatorPosition(removing=[]){
 const root=$('creatorVideoList');if(!root?.getClientRects().length)return null;
 const rows=[...root.querySelectorAll(':scope > [data-video-id]')],top=root.getBoundingClientRect().top+root.clientTop,excluded=new Set(removing);
 const i=rows.findIndex(row=>row.getBoundingClientRect().bottom>top+1);
 const eligible=row=>!excluded.has(row.dataset.videoId);
 const anchor=rows.slice(Math.max(0,i)).find(eligible)||rows.slice(0,Math.max(0,i)).reverse().find(eligible);
 return {channel:lookupData?.channels?.[0]||lookupData?.items[0]?.channelId,anchor:anchor?.dataset.videoId||'',offset:anchor?Math.min(0,anchor.getBoundingClientRect().top-top):0,scrollTop:root.scrollTop,pageY:window.scrollY};
 }
 let lastPublishedPosition=null;
 function restoreCreatorPosition(position,{returnToList=false}={}){
 const root=$('creatorVideoList');if(!position||!root?.getClientRects().length||position.channel!==(lookupData?.channels?.[0]||lookupData?.items[0]?.channelId))return;
 const anchor=[...root.querySelectorAll(':scope > [data-video-id]')].find(row=>row.dataset.videoId===position.anchor);
 if(anchor){const top=root.getBoundingClientRect().top+root.clientTop;root.scrollTop+=anchor.getBoundingClientRect().top-top-position.offset}else root.scrollTop=position.scrollTop;
 if(returnToList){const bounds=root.getBoundingClientRect();const dock=$('studioMobileDock'),sidebar=$('workspace')?.querySelector('.studio-sidebar');const bottom=Math.min(window.innerHeight,dock&&!dock.hidden?dock.getBoundingClientRect().top:window.innerHeight,sidebar&&getComputedStyle(sidebar).position==='fixed'?sidebar.getBoundingClientRect().top:window.innerHeight);
 // Return from the publish controls to the same section of the upload list, never to the page header.
 if(bounds.top<0||bounds.top>bottom-100){const heading=$('creatorListHeading');heading?.scrollIntoView({block:'start',behavior:'instant'});heading?.focus({preventScroll:true})}
 }else if(window.scrollY!==position.pageY)window.scrollTo({top:position.pageY,behavior:'instant'});
 }
 // A numbered follow-up of a registered work belongs to that work unless the operator decides otherwise.
 function matchCreatorTarget(){
 const target=$('creatorTarget'),id=creatorStage[0]||creatorCompilations[0];
 if(targetByMatch&&!id){target.value='';targetByMatch=false}
 if(!id){matchedVideo='';return}
 if(target.value||(creatorStage.length||creatorCompilations.length)!==1||matchedVideo===id)return;
 matchedVideo=id;
 const c=lookupData?.items.find(x=>x.videoId===id);
 if(!creatorStage.length){
 const work=suggestCompilationWork(catalog,c);if(!work||![...target.options].some(o=>o.value===work.id))return;
 target.value=work.id;targetByMatch=true;
 $('creatorBoardStatus').textContent='“'+preferredTitle(work)+'”의 몰아보기로 보여 그 작품을 골랐습니다. 다른 작품이면 위에서 바꾸세요.';return;
 }
 const identity=sourceEpisode(c?.title);if(!identity)return;
 const found=catalog.filter(w=>!w.hidden&&w.finalEpisode===undefined&&sameCreator(w,{creator:c.creator,sourceChannelId:c.channelId})&&followupMatch(w,identity,catalog)==='exact');
 if(found.length!==1||![...target.options].some(o=>o.value===found[0].id))return;
 target.value=found[0].id;targetByMatch=true;
 $('creatorBoardStatus').textContent='이미 등록한 “'+preferredTitle(found[0])+'”의 회차로 보여 기존 작품에 추가하도록 골랐습니다. 새 작품이면 위에서 바꾸세요.';
}
 function renderCreatorBoard(resetTarget=false){
 matchCreatorTarget();
 const root=$('creatorVideoList'),drop=$('creatorEpisodeDrop'),target=$('creatorTarget');if(!root||!drop)return;
 // Do not empty a scrolled container before replacing its rows. Browsers clamp its scroll offset to zero immediately.
 const visible=!!root.getClientRects().length,preserve=visible,scrollTop=root.scrollTop,dropTop=drop.scrollTop,pageY=window.scrollY,focused=document.activeElement,focusRow=root.contains(focused)?focused.closest('[data-video-id]'):null,focusId=focusRow?.dataset.videoId,restoreFocus=focusId&&focused.classList.contains('creator-select');const listFragment=document.createDocumentFragment(),dropFragment=document.createDocumentFragment();
 const items=lookupData?.items||[],byId=new Map(items.map(c=>[c.videoId,c])),q=$('creatorVideoSearch').value.trim().toLowerCase(),channel=lookupData?.channels?.[0]||items.find(c=>c.channelId)?.channelId,creator=items.find(c=>c.creator)?.creator;$('creatorChannelContext').hidden=!/^UC[A-Za-z0-9_-]{22}$/.test(channel||'');$('creatorChannelName').textContent=creator||channel||'';$('creatorChannelManage').href='/admin/creators/?tab=channels&channel='+encodeURIComponent(channel||'');
 if(resetTarget){targetByMatch=false;target.replaceChildren(new Option('새 작품으로 등록',''));for(const w of catalog.filter(w=>!w.hidden&&sameCreator(w,{creator,sourceChannelId:channel})))target.append(new Option('기존 작품에 넣기 · '+preferredTitle(w)+' ('+w.episodes.length+'화)',w.id));if(preferredCreatorTarget&&[...target.options].some(x=>x.value===preferredCreatorTarget))target.value=preferredCreatorTarget;}
 let stageNumbers=[],stageError='';const stageTarget=catalog.find(w=>w.id===target.value);try{stageNumbers=creatorEpisodeNumbers(creatorStage.map(id=>byId.get(id)),stageTarget)}catch(e){stageError=e.message;stageNumbers=creatorStage.map((_,i)=>(stageTarget?.episodes.length||0)+i+1)}const unused=items.filter(c=>!channelRegistered(c.videoId)),matched=unused.filter(c=>!q||String(c.title).toLowerCase().includes(q)).filter(c=>!$('creatorOnlyAI').checked||(creatorVideoEligible(c)||canReleaseLookup(c))&&(c.aiEvidence===true||c.aiHint===true));const onlyEpisodes=$('creatorOnlyEpisodes').checked;const filtered=matched.filter(c=>!onlyEpisodes||isNumberedEpisodeCandidate(c)||looksLikeBinge(c)||looksLikeSingleFilm(c));const omitted=matched.length-filtered.length;
 $('creatorVideoCount').textContent='미등록 '+unused.length+'개 · 표시 '+filtered.length+'개'+(omitted?' · 그 밖의 영상 '+omitted+'개 숨김':'')+(lookupData?.nextPageToken?' · 이전 영상 더 불러오기 가능':'')+' · 회차 '+creatorStage.length+'개 · 몰아보기 '+creatorCompilations.length+'개';
 function card(c,staged,index){const row=el('article');row.className='creator-video';row.dataset.videoId=c.videoId;if(staged)row.classList.add('creator-video-staged');const image=el('img');image.draggable=false;image.src='https://i.ytimg.com/vi/'+c.videoId+'/hqdefault.jpg';image.alt='';image.loading='lazy';const info=el('div'),identity=sourceEpisode(c.title),registered=catalog.some(w=>originalIds(w).includes(c.videoId));info.append(el('strong',(staged?episodeLabel({number:stageNumbers[index]||index+1,title:c.title})+'회 · ':'')+c.title),el('p',[identity?'원본 '+(identity.to?identity.number+'~'+identity.to:identity.number)+'회':looksLikeSingleFilm(c)?'단편영화로 보임':looksLikeBinge(c)?'몰아보기 영상':'회차 미확인',c.externalOnly?'YouTube 전용':'사이트 재생 가능',lengthText(c.duration),c.publishedAt?.slice(0,10),registered?'이미 등록됨':c.aiEvidence===true?'AI 제작 표기 확인':'AI 제작 확인 필요'].filter(Boolean).join(' · ')));const link=el('a','원본 보기');link.href='https://www.youtube.com/watch?v='+c.videoId;link.target='_blank';link.rel='noopener noreferrer';info.append(link);row.append(image,info);
 if(staged){const move=(delta)=>{const n=index+delta;if(n<0||n>=creatorStage.length)return;[creatorStage[index],creatorStage[n]]=[creatorStage[n],creatorStage[index]];renderCreatorBoard()};const up=iconButton('up','위로 이동',()=>move(-1)),down=iconButton('down','아래로 이동',()=>move(1));up.classList.add('creator-order-control');down.classList.add('creator-order-control');const actions=el('div');actions.className='creator-staged-actions';actions.append(up,down,iconButton('close','제거',()=>{creatorStage=creatorStage.filter(id=>id!==c.videoId);renderCreatorBoard()}));info.append(actions);row.draggable=true;row.ondragover=e=>e.preventDefault();row.ondrop=e=>{e.preventDefault();e.stopPropagation();receiveCreatorDrop(index,e.dataTransfer?.getData('text/plain'))}}
 else{const kind=looksLikeSingleFilm(c)?'film':looksLikeBinge(c)?'compilation':'episode',picked=creatorStage.includes(c.videoId)?'episode':creatorCompilations.includes(c.videoId)?'compilation':'',free=creatorVideoEligible(c)&&!channelRegistered(c.videoId),playable=free&&!c.externalOnly&&durationSeconds(c.duration)>0;
 const choose=el('div');choose.className='creator-kind';choose.setAttribute('role','group');choose.setAttribute('aria-label','등록 방식');
 const [asEpisode,asBinge]=[['episode','회차',free],['compilation','몰아보기',playable]].map(([value,label,open])=>{const b=button((picked===value?'✓ ':'')+label,()=>chooseCreatorVideo(c.videoId,value));b.className='creator-select';b.dataset.kind=value;b.setAttribute('aria-label',label+' 선택');b.setAttribute('aria-pressed',String(picked===value));b.classList.toggle('suggested',!picked&&kind===value);b.disabled=picked!==value&&!open;choose.append(b);return b});
 const add=kind==='compilation'&&!asBinge.disabled?asBinge:asEpisode;if(free&&!playable)asBinge.title=c.externalOnly?'사이트에서 재생할 수 없는 영상은 몰아보기로 쓸 수 없습니다.':'재생시간 확인 필요';
 const warnings=manualVideoWarnings(c);if(warnings.length){const note=el('p','검토 참고: '+warnings.join(' · '));note.className='manual-warning';info.append(note)}if(add.disabled){const reason=manualVideoBlock(c,curation)||(channelRegistered(c.videoId)?'이미 등록 또는 기존 승인 기록에 포함된 영상':'선택 상태를 확인하세요.');const note=el('p','등록 제한: '+reason);note.className='manual-block';add.title=reason;info.append(note);const release=releaseLookupButton(c);if(release)info.append(release)}const film=singleFilmButton(c);if(film)choose.append(film);info.append(choose);row.draggable=!picked&&!add.disabled&&kind!=='compilation'}
 if(row.draggable){row.ondragstart=e=>{creatorDrag=c.videoId;e.dataTransfer.setData('text/plain',c.videoId);e.dataTransfer.effectAllowed='move'};row.ondragend=()=>{creatorDrag=null;drop.classList.remove('drag-over')}}return row}
 for(const c of filtered)listFragment.append(card(c,false,0));let previous=stageTarget?.episodes.length?episodeEnd(numberFromTitles(stageTarget).episodes.at(-1)):0;for(const [i,id] of creatorStage.entries()){const c=byId.get(id),n=stageNumbers[i];if(!c)continue;if(!stageError){for(let gap=previous+1;gap<n&&gap<=999;gap++){const match=(lookupData?.rejected||[]).find(r=>r.reason==='연령 제한'&&r.channelId===c.channelId&&sourceEpisode(r.title)?.key===sourceEpisode(c.title)?.key&&sourceEpisode(r.title)?.number===gap);const blank=el('div',gap+'회 · '+(match?'연령 제한':'미등록 / 확인 필요')+' (비워 두기)');blank.className='creator-video creator-video-staged manual-warning';blank.dataset.episodeGap=String(gap);blank.setAttribute('aria-disabled','true');dropFragment.append(blank)}}dropFragment.append(card(c,true,i));previous=episodeEnd({number:n,title:c.title});}if(stageError)dropFragment.prepend(el('p',stageError));
 if(!listFragment.children.length){const empty=el('p',onlyEpisodes&&omitted?'회차·몰아보기·단편영화로 확인된 영상이 없습니다. 전체 영상을 확인하거나 이전 영상을 더 불러오세요.':lookupData?.nextPageToken?'새로 등록할 영상이 없습니다. 이전 영상을 더 불러올 수 있습니다.':'조건에 맞는 미등록 영상이 없습니다. 필터를 해제해 확인하세요.');listFragment.append(empty);if(onlyEpisodes&&omitted)listFragment.append(button('전체 영상 보기',()=>{$('creatorOnlyEpisodes').checked=false;renderCreatorBoard()}));}
 if(!dropFragment.children.length)dropFragment.append(el('p','회차를 선택하면 여기에 표시됩니다.'));
 root.replaceChildren(listFragment);drop.replaceChildren(dropFragment);
 const rejected=$('creatorRejectedList');rejected.replaceChildren();for(const c of lookupData?.rejected||[])rejected.append(el('p',(c.title||c.videoId)+' · '+c.reason));$('creatorRejected').hidden=!rejected.children.length;$('creatorRejectedCount').textContent='조회 제한 영상 '+rejected.children.length+'개 (사유 보기)';const compList=$('creatorCompilationList');compList.replaceChildren();for(const id of creatorCompilations){const c=byId.get(id);if(c){const row=el('div');row.className='compilation-edit-row';row.append(el('span',c.title),iconButton('close','제거',()=>{creatorCompilations=creatorCompilations.filter(x=>x!==id);renderCreatorBoard()}));compList.append(row)}}$('creatorCompilationBox').hidden=!compList.children.length;const bingeOnly=creatorCompilations.length>0&&!creatorStage.length;$('creatorTargetLabel').textContent=bingeOnly?'어느 작품의 몰아보기인가요?':'어디에 등록할까요?';target.options[0].textContent=bingeOnly?'없음 · 따로 된 작품으로 등록':'새 작품으로 등록';drop.hidden=bingeOnly;$('creatorSelectionSummary').textContent='회차 '+creatorStage.length+'개 · 몰아보기 '+creatorCompilations.length+'개';$('creatorTitleLabel').hidden=Boolean(target.value);$('creatorClassification').hidden=Boolean(target.value);
 const firstSelected=byId.get(creatorStage[0]||creatorCompilations[0]);
 if(firstSelected&&!creatorStarted){
  if(!creatorClasses.values().length)creatorClasses.set({type:existingSuggestedType(firstSelected),genre:UNCLASSIFIED});
  creatorStarted=true;
 }else if(!firstSelected&&creatorStarted){creatorStarted=false;creatorClasses.set()}
 else creatorClasses.refresh();
 const canApply=creatorStage.length>0||Boolean(target.value&&creatorCompilations.length),standalone=!target.value&&!creatorStage.length&&creatorCompilations.length===1,canPublish=canApply||standalone;$('creatorApply').disabled=creatorPublishBusy||!canApply;$('creatorRegister').hidden=!online;$('creatorRegister').disabled=creatorPublishBusy||!canPublish;$('creatorRegister').textContent=creatorPublishBusy?'공개 처리 중…':target.value?(bingeOnly?'기존 작품에 몰아보기 추가하고 공개':'기존 작품에 회차 추가하고 공개'):'새 작품으로 등록하고 공개';$('creatorPublishHint').textContent=creatorPublishBusy?'공개 처리 중입니다. 중복 클릭하지 마세요.':!creatorStage.length&&!creatorCompilations.length?'공개할 영상을 먼저 선택하세요.':!canPublish?'어느 작품의 몰아보기인지 위에서 골라 주세요.':standalone?'작품을 고르면 그 작품의 몰아보기로 들어가고, 고르지 않으면 따로 된 작품으로 공개합니다.':!$('creatorConfirm').checked?'아래 원본 검토 확인을 체크한 후 공개하세요.':'선택한 작품을 공개할 수 있습니다.';$('creatorGroupEpisodes').disabled=!creatorStage.length;$('creatorMore').hidden=!lookupData?.nextPageToken;const titleWarning=manualSeriesWarning(creatorStage.map(id=>byId.get(id)).filter(Boolean),catalog.find(w=>w.id===target.value));$('creatorTitleWarning').hidden=!titleWarning;$('creatorTitleWarning').textContent=titleWarning;
 const jump=$('creatorJumpSelection');if(jump){jump.textContent='선택 '+(creatorStage.length+creatorCompilations.length)+'개 보기';jump.disabled=!creatorStage.length&&!creatorCompilations.length;}
 if(preserve){root.scrollTop=scrollTop;drop.scrollTop=dropTop;if(restoreFocus){const next=[...root.querySelectorAll('[data-video-id]')].find(r=>r.dataset.videoId===focusId)?.querySelector('button.creator-select[data-kind="'+(focused.dataset.kind||'episode')+'"]');if(next&&!next.disabled)next.focus({preventScroll:true})}if(window.scrollY!==pageY)window.scrollTo({top:pageY,behavior:'instant'});}
}
// One video, one registration: a single question publishes it as a finished short film.
function singleFilmButton(c){
 if(!online||sourceEpisode(c.title)||!creatorVideoEligible(c)||channelRegistered(c.videoId))return null;
 const b=button('단편영화 바로 등록',()=>registerSingleFilm(c));
 b.className='creator-select';b.dataset.kind='film';b.classList.toggle('suggested',looksLikeSingleFilm(c));b.disabled=creatorPublishBusy;
 return b;
}
async function registerSingleFilm(c){
 if(creatorPublishBusy)return;
 const report=text=>{for(const id of ['creatorBoardStatus','lookupStatus'])$(id).textContent=text};
 const before=catalog,previous=selected,target=$('creatorTarget').value;let started=false,changed=false;
 try{
  if(!directPublish)throw Error('관리자 연결을 확인하세요.');
  if(hasEditorChanges()||hasCatalogChanges())throw Error('수정하던 내용을 먼저 공개하거나 되돌리세요.');
  if(!creatorVideoEligible(c)||channelRegistered(c.videoId))throw Error(manualVideoBlock(c,curation)||'이미 등록된 영상입니다.');
  const work=singleFilmWork(c,{genre:existingSuggestedType(c)});
  if(catalog.some(w=>w.id===work.id))throw Error('작품 ID가 이미 사용 중입니다. 상세 편집에서 등록하세요.');
  const next=validateCatalog([...catalog,work]);
  if(new TextEncoder().encode(JSON.stringify(next)).length>700000)throw Error('목록 저장 한도를 초과합니다.');
  const same=catalog.some(w=>sameCreator(w,work)&&[w.title,w.displayTitle].includes(work.title)),notes=manualVideoWarnings(c);
  if(!confirm('이 영상을 단편영화로 등록하고 바로 공개할까요?\n\n'+work.title+'\n'+c.creator+' · '+lengthText(c.duration)+(same?'\n\n주의: 같은 제목의 작품이 이미 있습니다.':'')+(notes.length?'\n\n검토 참고: '+notes.join(' · '):'')+'\n\n원본·권리·AI 제작 여부와 재생을 확인했다면 확인을 누르세요.'))return;
  const position=captureCreatorPosition([c.videoId]);
  creatorPublishBusy=true;catalog=next;started=changed=true;load(work.id);renderCreatorBoard();report('단편영화 공개 저장 중…');
  if(await directPublish({confirmed:true})!==true)throw Error('다른 저장 작업이 끝난 뒤 다시 시도하세요.');
  changed=false;lastPublishedWork=work.id;lastPublishedPosition=position;
  creatorStage=creatorStage.filter(id=>id!==c.videoId);creatorCompilations=creatorCompilations.filter(id=>id!==c.videoId);
  report('단편영화 공개 완료 · '+work.title);
 }catch(e){
  if(changed&&catalog!==before&&hasCatalogChanges()){catalog=before;load(previous)}
  report('단편영화 등록 실패: '+e.message);
 }finally{
  if(started){
   creatorPublishBusy=false;
   if(lookupData){
    if(!$('standardLookupResults').hidden)renderLinks(true);
    // Videos still being arranged keep the work they were meant for.
    else{renderCreatorBoard(true);if((creatorStage.length||creatorCompilations.length)&&[...$('creatorTarget').options].some(o=>o.value===target)){$('creatorTarget').value=target;renderCreatorBoard()}}
   }
  }
 }
}
function stageCreatorVideo(id,index=creatorStage.length){const c=lookupData?.items.find(x=>x.videoId===id);if(!creatorAvailable(c))return;if(creatorStage.length>=40){$('creatorBoardStatus').textContent='한 번에 최대 40회까지 정리하세요.';return}const first=lookupData.items.find(x=>x.videoId===(creatorStage[0]||creatorCompilations[0]));if(first&&(first.channelId!==c.channelId||first.creator!==c.creator)){ $('creatorBoardStatus').textContent='같은 채널의 영상만 선택하세요.';return}creatorStage.splice(index,0,id);const order=creatorStage.map(id=>sourceEpisode(lookupData.items.find(c=>c.videoId===id)?.title));if(order.every(x=>x&&x.key===order[0]?.key)&&new Set(order.map(x=>x.number)).size===order.length)creatorStage.sort((a,b)=>sourceEpisode(lookupData.items.find(c=>c.videoId===a)?.title).number-sourceEpisode(lookupData.items.find(c=>c.videoId===b)?.title).number);if(creatorStage.length===1&&(!$('creatorWorkTitle').value||creatorCompilations.some(x=>lookupData.items.find(v=>v.videoId===x)?.title===$('creatorWorkTitle').value)))$('creatorWorkTitle').value=sourceEpisode(c.title)?.title||c.title;renderCreatorBoard();}
function stageCompilation(id){const c=lookupData?.items.find(x=>x.videoId===id),first=lookupData?.items.find(x=>x.videoId===(creatorStage[0]||creatorCompilations[0]));if(!compilationAvailable(c))return;if(first&&first.channelId!==c.channelId)return $('creatorBoardStatus').textContent='같은 채널의 영상만 선택하세요.';if(creatorCompilations.length>=20)return $('creatorBoardStatus').textContent='몰아보기는 최대 20개까지 선택하세요.';creatorCompilations.push(id);if(!creatorStage.length&&!$('creatorWorkTitle').value)$('creatorWorkTitle').value=c.title;renderCreatorBoard()}
function receiveCreatorDrop(index,transferredId=''){const id=creatorDrag||transferredId;creatorDrag=null;$('creatorEpisodeDrop').classList.remove('drag-over');if(!id)return;const old=creatorStage.indexOf(id);if(old>=0){creatorStage.splice(old,1);creatorStage.splice(Math.min(index,creatorStage.length),0,id);renderCreatorBoard()}else stageCreatorVideo(id,index)}
$('creatorEpisodeDrop').ondragover=e=>{e.preventDefault();$('creatorEpisodeDrop').classList.add('drag-over')};
$('creatorEpisodeDrop').ondragleave=()=>$('creatorEpisodeDrop').classList.remove('drag-over');
$('creatorEpisodeDrop').ondrop=e=>{e.preventDefault();receiveCreatorDrop(creatorStage.length,e.dataTransfer?.getData('text/plain'))};
if($('creatorJumpSelection'))$('creatorJumpSelection').onclick=()=>{$('creatorSelectionHeading').scrollIntoView({block:'start',behavior:'instant'});$('creatorSelectionHeading').focus({preventScroll:true})};if($('creatorBackToVideos'))$('creatorBackToVideos').onclick=()=>{$('creatorListHeading').scrollIntoView({block:'start',behavior:'instant'});$('creatorListHeading').focus({preventScroll:true})};
$('creatorTarget').onchange=()=>{targetByMatch=false;renderCreatorBoard()};$('creatorConfirm').onchange=()=>renderCreatorBoard();$('creatorOnlyEpisodes').onchange=()=>renderCreatorBoard();$('creatorVideoSearch').oninput=()=>renderCreatorBoard();$('creatorOnlyAI').onchange=()=>renderCreatorBoard();
$('creatorClearEpisodes').onclick=()=>{creatorReset({keepLookup:true});renderCreatorBoard()};
$('creatorGroupEpisodes').onclick=()=>{const first=lookupData?.items.find(c=>c.videoId===creatorStage[0]),key=sourceEpisode(first?.title)?.key;if(!key)return $('creatorBoardStatus').textContent='첫 영상에서 회차명을 인식하지 못했습니다. 직접 선택하세요.';const matched=lookupData.items.filter(c=>creatorAvailable(c)&&c.channelId===first.channelId&&sourceEpisode(c.title)?.key===key).sort((a,b)=>sourceEpisode(a.title).number-sourceEpisode(b.title).number);if(!matched.length)return $('creatorBoardStatus').textContent='추가할 동일 작품 회차가 없습니다.';if(!confirm('같은 작품으로 인식한 '+Math.min(matched.length,40-creatorStage.length)+'개 회차를 추가할까요? 원본과 순서를 확인하세요.'))return;for(const c of matched.slice(0,40-creatorStage.length))creatorStage.push(c.videoId);$('creatorSortEpisodes').click()};
$('creatorSortEpisodes').onclick=()=>{const byId=new Map((lookupData?.items||[]).map(c=>[c.videoId,c]));creatorStage.sort((a,b)=>(sourceEpisode(byId.get(a)?.title)?.number||999)-(sourceEpisode(byId.get(b)?.title)?.number||999));renderCreatorBoard()};
async function applyCreator(direct=false){if(creatorPublishBusy)return;let committed=false,resumePosition=null;try{if(direct&&online&&(hasCatalogChanges()||hasEditorChanges()))throw Error('수정하던 내용을 먼저 공개하거나 되돌리세요.');
 let rows=creatorStage.map(id=>lookupData?.items.find(c=>c.videoId===id)),compilations=creatorCompilations.map(id=>lookupData?.items.find(c=>c.videoId===id));const first=rows[0]||compilations[0];if(!first||[...rows,...compilations].some(c=>!creatorVideoEligible(c)||channelRegistered(c.videoId)||c.channelId!==first.channelId)||compilations.some(c=>!(durationSeconds(c.duration)>0)))throw Error('등록된 영상, 제외 영상 또는 다른 채널 영상이 포함되어 있습니다. 목록을 다시 확인하세요.');if(!$('creatorConfirm').checked)throw Error('원본 검토 확인을 체크하세요.');
 const id=$('creatorTarget').value,target=catalog.find(w=>w.id===id);let title=$('creatorWorkTitle').value.trim();const standalone=direct&&online&&!id&&!rows.length&&compilations.length===1;if(standalone){if(!confirm('이 몰아보기를 따로 된 작품으로 공개할까요?\n이미 등록한 작품의 몰아보기라면 취소하고 “어느 작품의 몰아보기인가요?”에서 작품을 고르세요.'))return;rows=[{...first,chapters:[]}];compilations=[];title=title||first.title;}if(id&&!target)throw Error('대상 작품이 변경되었습니다.');if(target&&!sameCreator(target,{creator:first.creator,sourceChannelId:first.channelId}))throw Error('다른 제작자 작품입니다.');if(!target&&!rows.length)throw Error('새 작품에는 본편 회차 또는 단독 몰아보기 한 개가 필요합니다.');const {type:selectedType,genre:selectedGenre,workForm:selectedForm}=target||creatorClasses.fields();if(compilations.length&&selectedType==='영화')throw Error('영화는 단일 본편으로 등록하세요.');if(!target&&(!title||title.length>200))throw Error('새 작품명을 입력하세요 (200자 이하).');
 const actualNumbers=creatorEpisodeNumbers(rows,target);const titleWarning=manualSeriesWarning(rows,target);if(titleWarning){const offset=target?.episodes.length||0,order=rows.map((c,i)=>episodeLabel({number:actualNumbers[i],title:c.title})+'회 · '+c.title).join('\n');if(!confirm(titleWarning+'\n\n같은 작품의 회차가 맞고 아래 순서를 확인했다면 확인을 누르세요.\n\n'+order)){$('creatorBoardStatus').textContent='공개를 취소했습니다. 선택 목록은 유지됩니다.';return;}}
 if(rows.length&&target?.finalEpisode!==undefined)throw Error('최종회차가 확정된 작품입니다. 작품 관리에서 확정을 해제한 후 추가하세요.');
 if(direct&&online){if(!directPublish)throw Error('관리자 연결을 확인하세요.');const workId=target?.id||'yt-'+first.videoId.toLowerCase().replace(/_/g,'-');if(!target&&catalog.some(w=>w.id===workId))throw Error('작품 ID가 이미 사용 중입니다. 상세 편집에서 별도의 ID를 지정하세요.');const episodes=creatorNumberedEpisodes(rows,target);const confirmed=$('creatorFinal').checked;const work=target?{...target,sourceChannelId:first.channelId,adminReviewed:true,episodes}:{id:workId,title,creator:first.creator,genre:selectedGenre,language:'한국어',type:selectedType,...(selectedForm?{workForm:selectedForm}:{}),status:standalone||rows.length===1&&!sourceEpisode(first.title)?'완결':'연재 중',description:'제작자가 공개한 AI 영상입니다. 원본 영상에서 작품 정보를 확인할 수 있습니다.',sourceChannelId:first.channelId,adminReviewed:true,automationLocked:true,tracking:{enabled:false,autoPublish:false,matchTitle:(sourceEpisode(first.title)?.title||title).slice(0,200)},addedAt:new Date().toISOString().slice(0,10),episodes};if(confirmed){work.finalEpisode=episodes.length;work.status='완결';work.automationLocked=true;work.tracking={...(work.tracking||{matchTitle:work.title.slice(0,200)}),enabled:false,autoPublish:false}}let next=target?catalog.map(w=>w.id===target.id?work:w):[...catalog,work];for(const c of compilations)next=addCompilation(next,workId,c,{manual:true});validateCatalog(next);if(new TextEncoder().encode(JSON.stringify(next)).length>700000)throw Error('목록 저장 한도를 초과합니다.');resumePosition=captureCreatorPosition([...rows,...compilations].map(c=>c.videoId));creatorPublishBusy=true;renderCreatorBoard();$('creatorBoardStatus').textContent='선택 영상 확인 완료 · 공개 저장 중…';catalog=next;committed=true;load(workId);const ok=await directPublish();if(ok===false){document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));msg('공개를 취소했습니다. 아래 저장하고 공개 또는 되돌리기를 눌러 주세요.');return}lastPublishedWork=workId;creatorReset({keepLookup:true});preferredCreatorTarget='';lastPublishedPosition=resumePosition;renderCreatorBoard(true);$('creatorBoardStatus').textContent='작품 공개 완료 · 남은 영상에서 계속 등록하세요.';return;}
 if(!allowDiscard())return;load(target?.id||null);
 if(!target){document.dispatchEvent(new Event('studio-open-work'));form.elements.id.value='yt-'+first.videoId.toLowerCase().replace(/_/g,'-');form.elements.title.value=title;form.elements.creator.value=first.creator;editorClasses.set({type:selectedType,genre:selectedGenre,...(selectedForm?{workForm:selectedForm}:{})});form.elements.status.value=rows.length===1&&!sourceEpisode(first.title)?'완결':'연재 중';form.elements.description.value='제작자가 공개한 AI 영상입니다. 원본 영상에서 작품 정보를 확인할 수 있습니다.';$('trackTitle').value=sourceEpisode(first.title)?.title||title;}
 const start=$('episodes').children.length;const planned=creatorNumberedEpisodes(rows,target);
 $('adminReviewed').checked=true;
 for(const e of planned.slice(start))episode(e);
 if($('creatorFinal').checked){$('finalConfirmed').checked=true;$('finalConfirmed').onchange();}editorExtras={channelId:first.channelId,compilations};if(compilations.length)$('compilationEditor').hidden=false;if(compilations.length)$('workCompilations').append(el('p','저장 시 몰아보기 '+compilations.length+'개 연결: '+compilations.map(c=>c.title).join(' / ')));creatorReset();$('creatorTarget').value='';renderCreatorBoard();updateEditState();document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));msg('작품 초안 완료. 상세 확인 후 저장하고 공개를 누르세요.');$('editor').scrollIntoView({block:'start'})
 }catch(e){const message=e.message||'공개 처리 실패';$('creatorBoardStatus').textContent=message;msg(message);if(committed)document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));else if(direct)$('creatorBoardStatus').scrollIntoView({block:'nearest'});}finally{if(creatorPublishBusy){creatorPublishBusy=false;renderCreatorBoard();if(resumePosition&&lastPublishedPosition===resumePosition){restoreCreatorPosition(resumePosition,{returnToList:true});}}}}
$('creatorApply').onclick=()=>applyCreator();$('creatorRegister').onclick=()=>applyCreator(true);$('creatorContinue').onclick=()=>{const position=lastPublishedPosition||captureCreatorPosition();$('creatorNextActions').hidden=true;restoreCreatorPosition(position,{returnToList:true})};

function selectedLinks(){if(!lookupData)return [];return [...$('linkResults').querySelectorAll('input[type=checkbox]:checked')].map(x=>lookupData.items[Number(x.dataset.index)]).filter(Boolean)}
function renderLinks(preserve=false){const previous=new Map([...$('linkResults').querySelectorAll('input[type=checkbox]')].map(x=>[x.dataset.index,{checked:x.checked,disabled:x.disabled}]));const channelMode=Boolean(creatorLookup||lookupData.channels?.length);$('creatorVideoManager').hidden=!channelMode;$('standardLookupResults').hidden=channelMode;$('standardRegistration').hidden=channelMode;if(!preserve&&online&&lookupData.channels?.length)$('creatorOnlyAI').checked=false;const root=$('linkResults');root.replaceChildren();const used=new Set(catalog.flatMap(originalIds));lookupData.items.forEach((c,i)=>{const row=el('article');row.className='link-row';const check=el('input');check.type='checkbox';check.dataset.index=i;check.disabled=used.has(c.videoId)||c.adultLabel===true||curation.excluded.includes(c.videoId)||curation.held.includes(c.videoId)||(online&&!!manualVideoBlock(c,curation));check.checked=!check.disabled&&(!preserve||previous.get(String(i))?.checked===true);check.setAttribute('aria-label','선택 '+(c.title||c.videoId));const img=el('img');img.src='https://i.ytimg.com/vi/'+c.videoId+'/hqdefault.jpg';img.alt='';img.loading='lazy';const info=el('div');info.append(el('strong',c.title||'제목 직접 입력 필요'),el('p',[c.creator,c.duration,c.publishedAt?.slice(0,10),used.has(c.videoId)?'이미 등록됨':lookupData.verified?(c.externalOnly?'YouTube 전용 · 외부 재생 제한':'사이트 재생 가능'):'API 미확인'].filter(Boolean).join(' · ')));const warnings=manualVideoWarnings(c);if(warnings.length){const note=el('p','검토 참고: '+warnings.join(' · '));note.className='manual-warning';info.append(note)}if(check.disabled){const note=el('p','등록 제한: '+(used.has(c.videoId)?'이미 등록됨':manualVideoBlock(c,curation)||'등록 제한'));note.className='manual-block';info.append(note);const release=releaseLookupButton(c);if(release)info.append(release)}const link=el('a','원본 영상 확인');link.href=c.source;link.target='_blank';link.rel='noopener noreferrer';info.append(link);const film=singleFilmButton(c);if(film){const box=el('div');box.className='creator-kind';box.append(film);info.append(box)}row.append(check,img,info);root.append(row)});if(lookupData.series){const note=el('p','1화부터 '+lookupData.series.count+'회 연속 확인 · '+(lookupData.series.warnings.length?lookupData.series.warnings.join(' '):'검색 범위 내 회차 확인 완료'));note.className='editor-help';root.prepend(note)}for(const c of lookupData.rejected)root.append(el('p',c.videoId+' · 제외: '+c.reason));$('downloadSources').hidden=online||(!lookupData.channels.length&&!lookupData.playlists.length);if(!preserve)creatorReset();renderCreatorBoard(!preserve);if(!preserve){if(creatorLookup||lookupData.channels?.length){$('creatorVideoManager').open=true;$('standardLookupResults').open=false}else $('standardLookupResults').open=true;}}
$('creatorMore').onclick=async()=>{const data=lookupData;if(!onlineLookup||!data?.nextPageToken||!data.channels?.[0])return;const b=$('creatorMore');b.disabled=true;try{const url=new URL('https://www.youtube.com/channel/'+data.channels[0]);url.searchParams.set('sosokingPage',data.nextPageToken);const x=await onlineLookup(url.href);if(x)setOnlineLookupResult(x);else $('lookupStatus').textContent='이전 영상 조회 요청 접수';}catch(e){$('lookupStatus').textContent=e.message}finally{b.disabled=false}};
function lookupChannelAddress(force=false){try{const raw=$('creatorHandle').value.trim(),handle=raw.replace(/^@/,'');if(!raw)throw Error('유튜브 채널 주소를 입력하세요.');let url;if(/^[\p{L}\p{N}_.-]{1,100}$/u.test(handle)){url='https://www.youtube.com/@'+encodeURIComponent(handle)}else{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||u.port||!['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname))throw Error('유튜브 공식 채널 주소만 입력하세요.');const p=u.pathname.split('/').filter(Boolean),h=decodeURIComponent(p[0]||'');if(/^@[\p{L}\p{N}_.-]{1,100}$/u.test(h))url='https://www.youtube.com/@'+encodeURIComponent(h.slice(1));else if(h==='channel'&&/^UC[A-Za-z0-9_-]{22}$/.test(p[1]||''))url='https://www.youtube.com/channel/'+p[1];else throw Error('유튜브 채널 주소를 확인하세요.')} $('creatorHandle').value=url;$('links').value=url;$('advancedLookup').open=false;void runLookup(false,false,force)}catch(e){$('lookupStatus').textContent=e.message||'유튜브 채널 주소를 확인하세요.'}}$('lookupHandle').onclick=()=>lookupChannelAddress();if($('knownCreators'))$('knownCreators').onchange=e=>{const id=e.target.value;if(!id)return;$('creatorHandle').value='https://www.youtube.com/channel/'+id;lookupChannelAddress()};$('lookupFresh').onclick=()=>lookupChannelAddress(true);$('creatorHandle').addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!$('lookupHandle').disabled)$('lookupHandle').click()}});$('lookup').onclick=()=>runLookup(false);async function runLookup(series=false,fromCreator=false,force=false){lastPublishedPosition=null;$('creatorNextActions').hidden=true;creatorLookup=fromCreator;if(!fromCreator)preferredCreatorTarget='';creatorReset();renderCreatorBoard(true);const b=$('lookup'),manual=$('manualLookup');b.disabled=true;$('lookupHandle').disabled=true;$('lookupFresh').disabled=true;if(seriesLookup)seriesLookup.disabled=true;if(manual)manual.disabled=true;lookupData=null;$('creatorVideoManager').hidden=true;$('standardLookupResults').hidden=true;$('standardRegistration').hidden=true;$('reviewed').checked=false;$('linkResults').replaceChildren();renderCreatorBoard(true);$('downloadSources').hidden=true;$('lookupStatus').textContent='영상 정보 조회 중…';try{let x;if(online){if(!onlineLookup)throw Error('관리자 로그인이 필요합니다.');x=await onlineLookup((series?'series:':'')+$('links').value.trim(),{force})}else{const res=await fetch('/lookup',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({links:$('links').value})});x=await res.json();if(!res.ok)throw Error(x.error||'조회 실패')}if(!x)return;lookupData=x;renderLinks();$('lookupStatus').textContent='조회 '+x.items.length+'개 · 제한 '+x.rejected.length+'개'+(x.verified?' · API 확인 완료':' · API 키 미설정: 제목, 제작자 및 재생 가능 여부를 수동 확인하세요.') +lookupNote(x)}catch(err){$('lookupStatus').textContent=err.message}finally{b.disabled=false;$('lookupHandle').disabled=false;$('lookupFresh').disabled=false;if(seriesLookup)seriesLookup.disabled=false;if(manual)manual.disabled=false}}
function addLinks(isNew){try{const links=selectedLinks();if(!links.length)throw Error('등록할 영상을 선택하세요.');if(!isNew&&$('finalConfirmed').checked)throw Error('최종회차 확정을 해제한 후 추가하세요.');if(!isNew&&links.some(c=>c.typeHint==='compilation'||compilationIdentity(c.title)))throw Error('몰아보기 영상은 기존 작품에 몰아보기 추가 버튼을 사용하세요.');if(isNew&&links.some(c=>{const k=compilationIdentity(c.title)?.key;return k&&catalog.some(w=>sameCreator(w,{creator:c.creator,sourceChannelId:c.channelId})&&workSeriesKeys(w).has(k))}))throw Error('같은 작품이 이미 있습니다. 기존 작품에 몰아보기 추가를 선택하세요.');if(links.some(c=>c.adultLabel||curation.excluded.includes(c.videoId)||curation.held.includes(c.videoId)||(online&&!!manualVideoBlock(c,curation))))throw Error('제외 또는 보류 영상은 등록할 수 없습니다.');if(!$('reviewed').checked)throw Error('원본 검토 확인을 체크하세요.');const used=new Set(catalog.flatMap(originalIds));for(const i of $('episodes').querySelectorAll('[data-field=videoId]'))used.add(i.value.trim());if(links.some(c=>used.has(c.videoId)))throw Error('이미 등록되었거나 편집 중인 영상이 있습니다.');const identities=new Set(links.map(c=>sourceEpisode(c.title)?.key).filter(Boolean));const channels=new Set(links.map(c=>c.channelId).filter(Boolean));if(channels.size>1||identities.size>1)throw Error('다른 작품 또는 채널의 회차가 섞였습니다. 작품별로 선택해 등록하세요.');const makers=[...new Set(links.map(c=>c.creator).filter(Boolean))];if(makers.length>1)throw Error('제작자가 다른 영상은 작품별로 나누세요.');if(!isNew&&makers.length&&form.elements.creator.value&&makers[0]!==form.elements.creator.value)throw Error('기존 작품의 제작자와 다릅니다. 새 작품으로 등록하세요.');if(isNew&&lookupData?.series&&!links.every((c,i)=>c.episodeHint===i+1))throw Error('새 연재 작품은 1화부터 연속된 회차를 선택하세요.');if(isNew){if(!confirm('현재 편집 중인 저장되지 않은 내용이 있다면 사라집니다. 새 작품을 작성할까요?'))return;load(null);document.dispatchEvent(new Event('studio-open-work'));const first=links[0];form.elements.id.value='yt-'+first.videoId.toLowerCase().replace(/_/g,'-');form.elements.title.value=sourceEpisode(first.title)?.title||first.title||'';form.elements.creator.value=first.creator||'';editorClasses.set({type:existingSuggestedType(first),genre:UNCLASSIFIED});form.elements.status.value=links.length>1||sourceEpisode(first.title)?'연재 중':'완결';$('trackTitle').value=sourceEpisode(first.title)?.title||first.title||'';if(lookupData?.playlists?.length===1&&identities.size===1)$('seriesPlaylist').value=lookupData.playlists[0];if(lookupData?.series){form.elements.title.value=lookupData.series.matchTitle;$('trackTitle').value=lookupData.series.matchTitle;editorClasses.set({type:existingSuggestedType(first),genre:UNCLASSIFIED});form.elements.description.value='제작자가 공개한 AI 연재 영상입니다. 원본 영상에서 작품 정보를 확인할 수 있습니다.';}}else if(!selected&&!form.elements.id.value)throw Error('기존 작품을 선택하거나 새 작품 작성 버튼을 누르세요.');if(lookupData?.series&&!isNew){const count=$('episodes').children.length;if(!links.every((c,i)=>c.episodeHint===count+i+1)||lookupData.series.matchTitle.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')!==($('trackTitle').value||form.elements.title.value).toLowerCase().replace(/[^\p{L}\p{N}]/gu,''))throw Error('기존 작품의 공통 제목과 다음 회차가 일치해야 합니다.')}if(online&&channels.size===1&&links.every(c=>c.verifiedPublic===true&&c.channelId===[...channels][0])){editorExtras={...editorExtras,channelId:[...channels][0]};$('adminReviewed').checked=true;}const currentEpisodes=[...$('episodes').children].map((row,i)=>({number:i+1,title:row.querySelector('[data-field=title]').value,...(row.querySelector('[data-field=sourceNumber]').value?{sourceNumber:Number(row.querySelector('[data-field=sourceNumber]').value)}:{})}));const context=currentEpisodes.length?{title:form.elements.title.value,episodes:currentEpisodes,tracking:{matchTitle:$('trackTitle').value}}:null;for(const e of creatorNumberedEpisodes(links.map(c=>({...c,title:c.title||''})),context).slice(currentEpisodes.length))episode(e);msg('회차 '+links.length+'개를 편집창에 추가했습니다. 작품명, 분류, 소개, 순서를 확인한 뒤 저장하고 공개를 누르세요. 아직 공개되지 않았습니다.');$('reviewed').checked=false;if(online)document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));document.getElementById('editor').scrollIntoView({block:'start'})}catch(err){msg(err.message);$('lookupStatus').textContent=err.message}}
$('attachCompilation').onclick=()=>{try{if(hasEditorChanges())throw Error('작품 편집을 먼저 저장하세요.');if(!$('reviewed').checked)throw Error('원본 영상 검토를 먼저 확인하세요.');const rows=selectedLinks(),id=$('compilationTarget').value;if(!id||rows.length!==1)throw Error('연결할 작품과 영상 1개를 선택하세요.');const c=rows[0];if(curation.excluded.includes(c.videoId)||curation.held.includes(c.videoId))throw Error('제외·보류 영상은 등록할 수 없습니다.');if(!confirm('선택한 영상이 이 작품의 전체 또는 일부 몰아보기 원본임을 확인했습니까?'))return;const next=validateCatalog(addCompilation(catalog,id,c,{manual:true}));if(new TextEncoder().encode(JSON.stringify(next)).length>700000)throw Error('목록 저장 한도를 초과합니다.');catalog=next;load(id);$('reviewed').checked=false;msg('몰아보기 연결 완료 · 아직 공개 전입니다');if(online)document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));}catch(e){msg(e.message);$('lookupStatus').textContent=e.message}};
$('appendLinks').onclick=()=>{const id=$('compilationTarget').value;if(id&&id!==selected&&!selectWorkForEditing(id))return;addLinks(false)};$('newFromLinks').onclick=()=>addLinks(true);
$('downloadSources').onclick=async()=>{try{if(!lookupData)throw Error('먼저 조회하세요.');const r=await fetch('/sources.json');if(!r.ok)throw Error('현재 설정 조회 실패');const x=await r.json();x.channels=[...new Set([...x.channels,...lookupData.channels])];x.playlists=[...new Set([...x.playlists,...lookupData.playlists])];const a=el('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(x,null,2)+'\n'],{type:'application/json'}));a.download='sources.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);msg('설정 초안 생성. GitHub의 flix-review/sources.json에 반영하면 정기 수집합니다.')}catch(err){msg(err.message)}};
if(!online)fetch('/catalog.json').then(r=>{if(!r.ok)throw Error('현재 카탈로그 조회 실패');return r.json()}).then(x=>{validateCatalog(x);if(!catalog.length){catalog=x;publishedBaseline=JSON.stringify(catalog);load(null)}}).catch(e=>msg(e.message));

export function connectOnlineLookup(fn){onlineLookup=fn;renderWorkScan()}
export function connectDirectPublish(fn){directPublish=fn}
export function publicationEvidence(){return structuredClone([...new Map([...(lookupData?.verified?lookupData.items:[]).map(c=>[c.videoId,c]),...replacementEvidence]).values()])}
export function setOnlineCatalog(items){manualScans.clear();lastPublishedPosition=null;replacementEvidence.clear();validateCatalog(items);catalog=structuredClone(items);publishedBaseline=JSON.stringify(catalog);$('workSearch').value='';$('workStatusFilter').value='';$('unclassifiedOnly').checked=false;candidates=[];health=[];lookupData=null;registeredLookupIds.clear();creatorLookup=false;creatorReset();renderCreatorBoard(true);$('creatorVideoManager').hidden=true;$('standardLookupResults').hidden=true;$('standardRegistration').hidden=true;$('creatorHandle').value='';$('creatorNextActions').hidden=true;$('advancedLookup').open=!online;$('links').value='';$('lookupStatus').textContent='';$('linkResults').replaceChildren();$('reviewed').checked=false;$('downloadSources').hidden=true;load(null)}
export function getOnlineCatalog(){return structuredClone(validateCatalog(catalog))}

export function setOnlineLookupResult(x){if(x.channelPage&&lookupData?.nextPageToken===x.channelPage&&x.channels?.[0]===lookupData.channels?.[0]){lookupData={...x,channelUrl:lookupData.channelUrl||x.channelUrl,skippedRegistered:(lookupData.skippedRegistered||0)+(x.skippedRegistered||0),items:[...new Map([...lookupData.items,...x.items].map(c=>[c.videoId,c])).values()],rejected:[...lookupData.rejected,...x.rejected]};renderCreatorBoard();$('lookupStatus').textContent='누적 조회 '+lookupData.items.length+'개 · 이전 영상 추가 완료'+lookupNote(lookupData);return;}if(x.channelPage)return;lookupData=x;$('reviewed').checked=false;renderLinks();$('lookupStatus').textContent='조회 '+x.items.length+'개 · 제한 '+x.rejected.length+'개'+(x.verified?' · API 확인 완료':' · 수동 검토 필요') +lookupNote(x)}
// Read-only list, populated by the existing operator report. The current catalog and
// exclusion policy take precedence over a previously discovered candidate.
export function setEpisodeUpdates(rows,info={}){
 episodeUpdates=Array.isArray(rows)?rows:[];
 episodeUpdateInfo=info||{};
 for(const [workId,scan] of manualScans){
  const audit=episodeUpdateInfo.state?.audit?.[scan.channelId],last=scan.reportAt??scan.checkedAt;
  if(!scan.rows||audit?.status!=='ok'||!(audit.at>last))continue;
  if(audit.truncated){
   const fresh=episodeUpdates.filter(row=>row?.workId===workId&&row.channelId===scan.channelId&&row.checkedAt>last);
   // Older reports list the matches but do not identify other videos on the page.
   scan.rows=mergeEpisodeScan(scan.rows,fresh,Array.isArray(audit.inspected)?audit.inspected:[]);
  }else{
   scan.rows=null;
  }
  scan.reportAt=audit.at;
 }
 renderWorkScan();
 renderEpisodeUpdates();
}
function currentEpisodeUpdates(){
 const overrides=new Map();
 for(const [workId,scan] of manualScans)if(scan.rows)overrides.set(workId,scan.rows);
 return [...episodeUpdates.filter(row=>!overrides.has(row?.workId)),...[...overrides.values()].flat()];
}
function renderWorkScan(){
 const w=catalog.find(x=>x.id===selected),b=$('scanWorkUpdates'),status=$('workScanStatus');if(!b||!status)return;
 const eligible=!!w&&!w.hidden&&w.status==='연재 중'&&w.finalEpisode===undefined&&/^UC[A-Za-z0-9_-]{22}$/.test(w.sourceChannelId||'');
 b.disabled=!eligible||!onlineLookup||scanBusy;
 const audit=w&&episodeUpdateInfo.state?.audit?.[w.sourceChannelId],manual=w&&manualScans.get(w.id);
 const row=manual&&(!audit||manual.at>=audit.at)?manual:audit;
 status.textContent=!w?'작품을 선택하세요.':!eligible?'연재 중·공개 상태 및 공식 제작자 채널이 필요합니다.':row?'최근 검색 '+new Date(row.at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})+' · '+(row.status==='error'?'검색 실패':row.status==='pending'?'검색 대기':row.count!==undefined?'후보 '+row.count+'개'+(row.truncated?' · 최근 영상 일부 확인':''):row.truncated?'채널 검색 완료 · 일부 범위':'채널 검색 완료'):'아직 채널 검색 기록이 없습니다.';
}
$('scanWorkUpdates').onclick=async()=>{
 const w=catalog.find(x=>x.id===selected),lookup=onlineLookup;if(!w||!lookup||scanBusy)return;
 const last=manualScans.get(w.id);if(last&&Date.now()-last.at<60000){$('workScanStatus').textContent='최근 검색 결과가 있습니다. 1분 후 다시 검색하세요.';return}
 if(hasEditorChanges()||hasCatalogChanges())return msg('수정하던 내용을 먼저 공개하거나 되돌리세요.');
 scanBusy=true;renderWorkScan();$('workScanStatus').textContent='공식 제작자 채널 검색 중…';
 try{const result=await lookup('https://www.youtube.com/channel/'+w.sourceChannelId,{force:true,directOnly:true});
 if(lookup!==onlineLookup||w!==catalog.find(item=>item.id===selected)||hasEditorChanges()||hasCatalogChanges())return;
 if(!result?.verified||!result.channels?.includes(w.sourceChannelId))throw Error('채널을 확인하지 못했습니다.');
 const used=new Set(catalog.flatMap(originalIds)),at=Date.now(),rows=[];
 for(const c of result.items||[]){const x=sourceEpisode(c.title),match=followupMatch(w,x,catalog);if(!match||!isNumberedEpisodeCandidate(c)||c.typeHint!=='review'||c.channelId!==w.sourceChannelId||c.verifiedPublic!==true||manualVideoBlock(c,curation)||used.has(c.videoId)||!durationSeconds(c.duration)||!Number.isFinite(Date.parse(c.publishedAt)))continue;rows.push({workId:w.id,videoId:c.videoId,channelId:c.channelId,title:c.title,episode:x.number,duration:durationSeconds(c.duration),publishedAt:c.publishedAt.slice(0,10),externalOnly:c.externalOnly===true,match,checkedAt:at});}
 const previous=currentEpisodeUpdates().filter(row=>row?.workId===w.id&&at-row.checkedAt<=7*86400000&&!used.has(row.videoId)&&!registeredLookupIds.has(row.videoId)&&!curation.excluded.includes(row.videoId)&&!curation.held.includes(row.videoId));
 const merged=mergeEpisodeScan(previous,rows,episodeScanCoverage(result));
 manualScans.set(w.id,{at,checkedAt:at,channelId:w.sourceChannelId,status:'ok',count:merged.length,rows:merged,truncated:!!result.truncated});
 renderEpisodeUpdates();
 if(merged.length)$('workUpdateCandidates').scrollIntoView({block:'nearest'});else msg('신규 회차 후보가 없습니다. 최근 영상 범위와 작품명을 확인하세요.');
 }catch(e){
  if(lookup!==onlineLookup||w!==catalog.find(item=>item.id===selected))return;
  manualScans.set(w.id,{...manualScans.get(w.id),at:Date.now(),status:'error'});
  msg('신규 회차 검색 실패: '+e.message);
 }
 finally{scanBusy=false;renderWorkScan()}
};
// Opens the work with the originals filled in and starts the checked add. The operator still confirms before publication.
function prepareUpdates(w,rows){
 if(hasEditorChanges()||hasCatalogChanges())return msg('현재 변경사항을 먼저 공개하거나 되돌리세요.');
 if(selected!==w.id&&!selectWorkForEditing(w.id))return;
 document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));
 $('episodePlace').value='';syncEpisodePlace();
 $('quickEpisodeLinks').value=rows.map(c=>'https://www.youtube.com/watch?v='+c.videoId).join('\n');
 $('quickEpisodePanel').scrollIntoView({block:'start'});
 $('quickEpisodeAdd').click();
}
function renderEpisodeUpdates(){
 const root=$('episodeUpdatesList'),status=$('episodeUpdatesStatus');if(!root||!status)return;
 const active=catalog.filter(w=>!w.hidden&&w.status==='연재 중'&&w.finalEpisode===undefined),byId=new Map(active.map(w=>[w.id,w])),used=new Set([...catalog.flatMap(originalIds),...curation.excluded,...curation.held]),seen=new Set(),now=Date.now();
 const rows=currentEpisodeUpdates().filter(c=>{const w=byId.get(c?.workId),identity=sourceEpisode(c?.title),key=c?.workId+':'+c?.videoId;if(!w||!identity||identity.number!==c.episode||!followupMatch(w,identity,catalog)||(c.episode<=episodeEnd(numberFromTitles(w).episodes.at(-1))&&!episodeGapNumbers(numberFromTitles(w).episodes).includes(c.episode))||w.sourceChannelId!==c.channelId||!/^[A-Za-z0-9_-]{11}$/.test(c.videoId||'')||used.has(c.videoId)||seen.has(key)||!Number.isFinite(c.checkedAt)||c.checkedAt>now||now-c.checkedAt>7*86400000)return false;seen.add(key);return true});
 const state=episodeUpdateInfo.state||{},errors=Object.values(state.audit||{}).filter(x=>x.status==='error').length;
 status.textContent='연재 중 '+active.length+'작품 · 조회 가능 '+(episodeUpdateInfo.eligible??'—')+'작품 · 후보 '+rows.length+'개'+(Number.isInteger(state.used)?' · 일일 채널 '+state.used+' / 10개':'')+(errors?' · 조회 실패 채널 '+errors+'개':'');
 root.replaceChildren();
 for(const badge of document.querySelectorAll('#studioMenu [data-panel="updates"]')){
  let count=badge.querySelector('.candidate-count');
  if(!count){count=el('span');count.className='candidate-count';badge.append(count)}
  count.textContent=String(rows.length);count.hidden=!rows.length;
 }
 const gaps=catalog.filter(w=>!w.hidden).map(w=>({w,missing:episodeGapNumbers(numberFromTitles(w).episodes)})).filter(x=>x.missing.length);
 if(gaps.length){
  const panel=el('details'),summary=el('summary','등록 번호가 비어 있는 작품 '+gaps.length+'개');
  panel.append(summary);
  for(const {w,missing} of gaps){
   panel.append(button((preferredTitle(w))+' · '+missing.slice(0,10).join(', ')+'화'+(missing.length>10?' 외 '+(missing.length-10)+'편':''),()=>{
    if(selectWorkForEditing(w.id))document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));
   }));
  }
  root.append(panel);
 }
 if(online)renderTracking(rows,gaps,state);
 const ops=$('opsAdmin');
 if(ops){
  let usage=$('channelUsage');
  if(!usage){usage=el('p');usage.id='channelUsage';ops.querySelector('h2').after(usage)}
  usage.textContent='자동 회차 검색 · 최근 보고 기준 '+(Number.isInteger(state.used)?'하루 '+state.used+' / 100채널':'집계 대기')+' · 조회 실패 '+errors+'채널';
 }
 const grouped=new Map();for(const c of rows){const group=grouped.get(c.workId)||[];group.push(c);grouped.set(c.workId,group)}
 const updateGroup=(id,list)=>{const w=byId.get(id),section=el('article');section.className='episode-update-group';const heading=el('h3',preferredTitle(w));section.append(heading,el('p',w.creator+' · 등록 '+w.episodes.length+'화 · 신규 후보 '+list.length+'개'));
 const sorted=list.sort((a,b)=>a.episode-b.episode||a.videoId.localeCompare(b.videoId));
 const batch=[];
 const known=numberFromTitles(w).episodes,labelOf=c=>episodeLabel({number:c.episode,title:c.title});let expected=episodeEnd(known.at(-1))+1;
 for(const c of sorted){
  if(c.episode<expected)continue;
  if(c.episode!==expected||batch.length===20||sorted.filter(x=>x.episode===expected).length!==1||
     followupMatch(w,sourceEpisode(c.title),catalog)!=='exact'||c.externalOnly)break;
  batch.push(c);expected=episodeEnd({number:c.episode,title:c.title})+1;
 }
 if(online&&batch.length>1){
  const prepare=button(batch[0].episode+'~'+episodeEnd({number:batch.at(-1).episode,title:batch.at(-1).title})+'화 한꺼번에 추가',()=>prepareUpdates(w,batch));
  prepare.className='batch-prepare';
  section.append(prepare);
 }
 for(const c of sorted){const row=el('div');row.className='episode-update-row';const img=el('img');img.src='https://i.ytimg.com/vi/'+c.videoId+'/hqdefault.jpg';img.alt='';img.loading='lazy';const info=el('div');const review=followupMatch(w,sourceEpisode(c.title),catalog)==='review',unique=sorted.filter(x=>x.episode===c.episode).length===1,next=c.episode===episodeEnd(known.at(-1))+1&&unique,fill=episodeGapNumbers(known).includes(c.episode)&&unique;info.append(el('strong',labelOf(c)+'화 · '+c.title),el('p',[review?'제목·회차 확인 필요':'',c.publishedAt,c.externalOnly?'YouTube 전용':'사이트 재생 가능',fill?'빈 회차 재등록 후보':next?'다음 회차':unique?'앞 회차 확인 필요':'같은 회차 후보 복수'].filter(Boolean).join(' · ')));const actions=el('div');actions.className='episode-update-actions';const link=el('a','원본 보기');link.href='https://www.youtube.com/watch?v='+c.videoId;link.target='_blank';link.rel='noopener noreferrer';const b=button(fill?'빈 회차 채우기':next?'회차 추가':'작품 확인',()=>{if(next)return prepareUpdates(w,[c]);if(hasEditorChanges()||hasCatalogChanges())return msg('현재 변경사항을 먼저 저장하고 공개를 누르세요.');if(!selectWorkForEditing(w.id))return;document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));if(fill){$('episodePlace').value='middle';syncEpisodePlace();$('externalEpisodeNumber').value=String(c.episode);$('quickEpisodeLinks').value='https://www.youtube.com/watch?v='+c.videoId;$('externalEpisodePosition').value=String(known.filter(e=>displayedEpisodeNumber(e)<c.episode).length+1);$('quickEpisodeLinks').scrollIntoView({block:'center'});}else $('editor').scrollIntoView({block:'start'})});actions.append(link,b);info.append(actions);row.append(img,info);section.append(row)}return section};
 for(const [id,list] of grouped)root.append(updateGroup(id,[...list]));
 const inline=$('workUpdateCandidates');
 if(inline){inline.replaceChildren();const mine=grouped.get(selected);if(mine)inline.append(updateGroup(selected,[...mine]));inline.hidden=!mine}
 const counts=new Map([...grouped].map(([id,list])=>[id,list.length]));
 if(JSON.stringify([...counts])!==JSON.stringify([...updateCounts])){updateCounts=counts;renderWorkOptions()}
 if(!rows.length)root.append(el('p','새 회차가 없습니다. 연재 중인 작품은 자동으로 확인합니다.'));
}
export function setOnlineCandidates(items){if(!Array.isArray(items))return;candidates=items;candidatePage=0;refresh()}
export function setOnlineHealth(items){if(!Array.isArray(items))return;health=items;refresh()}

$('expandEpisodes').onclick=()=>{$('episodes').querySelectorAll('details').forEach(d=>d.open=true)};
$('collapseEpisodes').onclick=()=>{$('episodes').querySelectorAll('details').forEach(d=>d.open=false)};
for(const [id,key,label] of [['expandEpisodes','expand','모두 펼치기'],['collapseEpisodes','collapse','모두 접기'],['addEpisode','plus','회차 추가'],['removeWork','trash','작품 삭제']])if($(id))iconize($(id),key,label);

// Saved private approval draft: preserve other local changes and the loaded channel list.
export function approvalDraftChannel(work){return work.sourceChannelId||lookupData?.items.find(c=>originalIds(work).includes(c.videoId))?.channelId||''}
export function approvalDraftUrl(work){const channel=approvalDraftChannel(work);return lookupData?.channels?.length===1&&lookupData.channels[0]===channel&&lookupData.channelUrl?lookupData.channelUrl:channel?'https://www.youtube.com/channel/'+channel:''}
export function refreshCreatorLookupBoard(){if(lookupData)renderCreatorBoard(true)}

const addCompilationVideo=async()=>{
 const b=$('quickEpisodeAdd'),status=$('quickEpisodeStatus'),w=catalog.find(x=>x.id===selected),lookup=onlineLookup;
 if(b.disabled||quickEpisodeBusy)return;
 try{
  if(!online||!lookup||!directPublish||!w||hasEditorChanges()||hasCatalogChanges())throw Error('기존 편집 내용을 먼저 저장하고 공개하세요.');
  const id=episodeReplacementId($('quickEpisodeLinks').value),before=JSON.stringify(catalog),seed=w.sourceChannelId?null:w.episodes[0].videoId;
  b.disabled=true;quickEpisodeBusy=true;status.textContent='공식 영상 확인 중…';
  const result=await lookup([...new Set([id,...(seed?[seed]:[])])].join(' '),{force:true,directOnly:true});
  if(lookup!==onlineLookup||selected!==w.id||JSON.stringify(catalog)!==before||hasEditorChanges())throw Error('편집 상태가 바뀌었습니다. 다시 시도하세요.');
  if(!result?.verified)throw Error('공식 영상 정보를 확인하지 못했습니다.');
  const rejected=result.rejected?.find(c=>c.videoId===id);if(rejected)throw Error(rejected.reason);
  const next=validateCatalog(quickCompilationPlan(catalog,w.id,id,result.items,curation));
  if(new TextEncoder().encode(JSON.stringify(next)).length>700000)throw Error('목록 저장 한도 초과');
  const c=result.items.find(x=>x.videoId===id);
  if(!confirm((preferredTitle(w))+'에 몰아보기를 연결할까요?\n'+c.title+'\n기존 회차는 유지됩니다. 같은 작품의 공식 본편과 권리·재생 여부를 확인하세요.')){status.textContent='연결을 취소했습니다.';return;}
  for(const row of result.items)replacementEvidence.set(row.videoId,row);
  catalog=next;load(w.id);status.textContent='연결 완료 · 공개 저장 중…';
  const ok=await directPublish({stayOnWork:true});status.textContent=ok===false?'공개 취소 · 연결 초안은 유지됩니다.':'몰아보기 연결 및 공개 완료';
 }catch(e){status.textContent=e.message||'몰아보기 연결 실패';msg(status.textContent)}finally{quickEpisodeBusy=false;syncEpisodePlace()}
};
const addInMiddle=async()=>{
 const b=$('quickEpisodeAdd'),status=$('quickEpisodeStatus'),w=catalog.find(x=>x.id===selected),lookup=onlineLookup;
 if(b.disabled||quickEpisodeBusy)return;
 try{
  if(!online||!lookup||!directPublish||!w||hasEditorChanges()||hasCatalogChanges())throw Error('기존 편집 내용을 먼저 저장하고 공개하세요.');
  const id=episodeReplacementId($('quickEpisodeLinks').value),position=Number($('externalEpisodePosition').value),before=JSON.stringify(catalog);
  const seed=w.sourceChannelId?null:w.episodes[0].videoId;
  b.disabled=true;quickEpisodeBusy=true;status.textContent='공식 영상 정보 확인 중…';
  const result=await lookup([...new Set([id,...(seed?[seed]:[])])].join(' '),{force:true,directOnly:true});
  if(lookup!==onlineLookup||selected!==w.id||JSON.stringify(catalog)!==before||hasEditorChanges())throw Error('편집 상태가 바뀌었습니다. 다시 시도하세요.');
  if(!result?.verified)throw Error('공식 영상 정보를 확인하지 못했습니다.');
  const rejected=result.rejected?.find(c=>c.videoId===id);if(rejected)throw Error(rejected.reason);
  const rawNumber=$('externalEpisodeNumber').value.trim(),rawEnd=$('externalEpisodeEnd').value.trim();
  const plan=insertMiddleVideo(catalog,w.id,position,id,result.items,curation,{sourceNumber:rawNumber?Number(rawNumber):null,endNumber:rawEnd?Number(rawEnd):null,force:$('externalEpisodeForce').checked}),next=validateCatalog(plan.items);
  if(new TextEncoder().encode(JSON.stringify(next)).length>700000)throw Error('목록 저장 한도 초과');
  const candidate=result.items.find(x=>x.videoId===id),after=next.find(x=>x.id===w.id).episodes;
  const changes=numberFromTitles(w).episodes.map((old,i)=>{const now=after[plan.compilation?i:i<position-1?i:i+1];return displayedEpisodeNumber(old)===displayedEpisodeNumber(now)?'':displayedEpisodeNumber(old)+'→'+displayedEpisodeNumber(now)+'화'}).filter(Boolean);
  const label=plan.compilation?plan.from+'~'+plan.to+'화 몰아보기':episodeLabel(after[position-1])+'화';
  if(!confirm(($('externalEpisodeForce').checked?'강제 삽입: ':'')+label+'를 추가할까요?\n'+candidate.title+'\n'+(changes.length?'기존 표시 번호 변경: '+changes.slice(0,12).join(', ')+'\n':'기존 표시 번호 유지\n')+(plan.compilation?'몰아보기는 범위 시작 번호에 맞춰 회차 목록에 표시됩니다. 개별 영상으로 자동 분할하지 않습니다.\n':'')+'기존 영상은 유지됩니다. 같은 작품의 공식 원본 및 권리를 직접 확인하세요.')){status.textContent='취소했습니다.';return;}
  for(const c of result.items)replacementEvidence.set(c.videoId,c);
  catalog=next;load(w.id);status.textContent='삽입 완료 · 공개 저장 중…';const ok=await directPublish({stayOnWork:true});status.textContent=ok===false?'공개 취소 · 삽입 초안은 유지됩니다.':'회차 삽입 및 공개 완료';msg(status.textContent);
 }catch(e){status.textContent=e.message||'회차 추가 실패'}finally{quickEpisodeBusy=false;syncEpisodePlace()}
};
// One address box; only the place differs.
$('quickEpisodeAdd').onclick=()=>({middle:addInMiddle,compilation:addCompilationVideo}[$('episodePlace').value]||addAtEnd)();
$('episodePlace').onchange=syncEpisodePlace;

// Operations use the existing editor, validation and publish flow.
function workMatches(w,q){
 if(!q)return true;
 const key=q.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([a-z0-9_-]{11})/)?.[1]||q;
 return hasClassification(w,q)||[w.id,w.title,w.displayTitle,w.creator,w.sourceChannelId,...classifications(w),...originalIds(w)].join(' ').toLowerCase().includes(key);
}
function openOperatorWork(id){
 if(!selectWorkForEditing(id))return false;
 document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));
 return true;
}
export function operatorDraft(next,id){
 if(hasEditorChanges()||hasCatalogChanges())throw Error('기존 변경을 먼저 공개하거나 취소하세요.');
 validateCatalog(next);
 if(new TextEncoder().encode(JSON.stringify(next)).length>700000)throw Error('목록 저장 한도를 초과합니다.');
 catalog=structuredClone(next);load(id);refresh();
 document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));
 msg('초안에 반영했습니다. 확인 후 공개하거나 편집을 취소하세요.');
}
export async function restoreOperatorWork(w,valid){
 const before=JSON.stringify(catalog);
 if(catalog.some(x=>x.id===w.id))throw Error('현재 등록된 작품입니다. 기존 작품을 덮어쓸 수 없습니다.');
 const ids=[...new Set(originalIds(w))];
 if(ids.some(id=>curation.excluded.includes(id)||curation.held.includes(id)))throw Error('제외·보류된 원본이 있습니다. 권리 확인 후 더보기 → 여러 작품 정리의 제외 목록에서 검토하세요.');
 const evidence=[];
 for(let i=0;i<ids.length;i+=20){
  if(!valid()||!onlineLookup)throw Error('다시 로그인하세요.');
  const result=await onlineLookup(ids.slice(i,i+20).join(' '),{force:true,directOnly:true});
  if(!result?.verified)throw Error('원본 재검증 실패');
  evidence.push(...result.items);
 }
 if(!valid()||before!==JSON.stringify(catalog)||ids.some(id=>!evidence.some(e=>e.videoId===id&&e.verifiedPublic&&!e.adultLabel&&e.channelId===w.sourceChannelId)))throw Error('목록 또는 원본 상태가 바뀌었습니다.');
 operatorDraft([...catalog,{...w,featuredFixed:false}],w.id);
 for(const e of evidence)replacementEvidence.set(e.videoId,e);
}
function trackingReason(w){
 if(w.hidden)return '숨김';
 if(w.finalEpisode!==undefined)return '마지막 회차 확정';
 if(w.status!=='연재 중')return '완결';
 if(!/^UC[A-Za-z0-9_-]{22}$/.test(w.sourceChannelId||''))return '제작자 채널 누락';
 return episodeUpdateEligible(w)?'':'분할 영상 또는 원본 중복';
}
function renderTracking(rows,gaps,state){
 const root=$('episodeUpdatesList');
 let panel=$('trackingBoard');
 if(!panel){
  panel=el('details');panel.id='trackingBoard';panel.className='studio-note';
  panel.innerHTML='<summary>작품별 회차 추적</summary><input type="search" placeholder="작품 · 제작자 · 영상 주소" aria-label="추적 작품 검색"><select aria-label="추적 상태"><option value="">전체</option><option>후보 있음</option><option>검색 실패</option><option>자동 검색 제외</option><option>30일 이상 새 회차 없음</option></select><p></p><div></div>';
  root.before(panel);
 }
 const search=panel.querySelector('input'),filter=panel.querySelector('select'),list=panel.lastElementChild;
 const queue=[...new Set(catalog.filter(episodeUpdateEligible).map(w=>w.sourceChannelId))].sort((a,b)=>(state.audit?.[a]?.at||0)-(state.audit?.[b]?.at||0)||a.localeCompare(b));
 const counts=new Map();
 for(const c of rows)counts.set(c.workId,(counts.get(c.workId)||0)+1);
 let failures=0;
 const records=catalog.map(w=>{
  const reason=trackingReason(w),audit=state.audit?.[w.sourceChannelId],manual=manualScans.get(w.id);
  const last=manual&&(!audit||manual.at>audit.at)?manual:audit;
  const failed=!reason&&last?.status==='error',count=counts.get(w.id)||0;
  if(failed)failures++;
  const latest=w.episodes.map(e=>Date.parse(e.publishedAt)).filter(Number.isFinite);
  const stale=!w.hidden&&w.status==='연재 중'&&latest.length>0&&latest.length===w.episodes.length&&
   Math.floor((Date.now()+32400000)/86400000)-Math.floor(Math.max(...latest)/86400000)>=30;
  return {w,reason,last,failed,count,stale,latest:latest.length?Math.max(...latest):0};
 });
 function paint(){
  const q=search.value.trim().toLowerCase();list.replaceChildren();
  const visible=records.filter(r=>workMatches(r.w,q)&&[true,r.count,r.failed,r.reason,r.stale][filter.selectedIndex]);
  panel.querySelector('p').textContent=visible.length+'작품 · 순서는 최근 자동 검색이 오래된 채널 기준이며 매일 최대 100채널을 확인합니다.';
  const delayed=records.filter(r=>r.stale).length;
  panel.querySelector('summary').textContent='작품별 회차 추적 · 연재 확인 '+delayed+'편';
  if(filter.selectedIndex===4){
   visible.sort((a,b)=>a.latest-b.latest);
   panel.querySelector('p').textContent=visible.length+'편 · 원본의 최신 공개일 기준입니다. 휴재·완결 여부와 누락된 회차를 채널에서 확인해 주세요.';
  }
  for(const {w,reason,last,failed,count,stale,latest} of visible){
   const line=el('article'),label=preferredTitle(w);
   const pos=queue.indexOf(w.sourceChannelId)+1;
   line.append(el('strong',label+' · 등록 '+w.episodes.length+'편'),el('p',[
    reason?'자동 검색 제외 · '+reason:failed?'검색 실패':last?.status==='pending'?'검색 중':'추적 대상',
    reason?'':'예상 순서 '+pos+'번',last?.at&&!reason?'최근 검색 '+new Date(last.at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'',
    stale?'연재 확인 · 최근 공개 '+new Date(latest).toISOString().slice(0,10):'',count?'후보 '+count+'개':''
   ].filter(Boolean).join(' · ')));
   if(stale&&/^UC[\w-]{22}$/.test(w.sourceChannelId)){
    const channel=el('a','원본 채널 확인');channel.href='https://www.youtube.com/channel/'+w.sourceChannelId+'/videos';
    channel.target='_blank';channel.rel='noopener noreferrer';line.append(channel);
   }
   line.append(button('작품 수정',()=>openOperatorWork(w.id)));
   if(!reason)line.append(button(failed?'다시 검색':'지금 검색',()=>{
    if(hasCatalogChanges()||hasEditorChanges())return msg('변경사항을 먼저 정리하세요.');
    if(openOperatorWork(w.id)){$('scanWorkUpdates').click();$('workScanPanel').scrollIntoView({block:'center'})}
   }));
   list.append(line);
  }
 }
 search.oninput=filter.onchange=paint;
 panel.ontoggle=()=>{if(panel.open)paint()};
 panel.querySelector('summary').textContent='작품별 회차 추적 · 연재 확인 '+records.filter(r=>r.stale).length+'편';
 if(panel.open)paint();
 document.dispatchEvent(new CustomEvent('operator-counts',{detail:{updates:rows.length,gaps:gaps.length,failed:failures}}));
}
if(online){
 const tools=el('details');tools.className='batch-tools studio-note';
 tools.innerHTML=`<summary>선택 작품 분류·상태 한꺼번에 바꾸기</summary>
  <select aria-label="일괄 분류 처리"><option value="add">분류 추가</option><option value="remove">분류 제거</option><option value="replace">분류 전체 교체</option></select>
  <select aria-label="일괄 상태"><option value="">상태 유지</option><option>연재 중</option><option>완결</option></select>
  <div id="batchClassification"></div>`;
 const [mode,state]=tools.querySelectorAll('select');
 batchClasses=installClassificationPicker(tools.querySelector('#batchClassification'),()=>catalog,{bulk:true});
 tools.append(button('선택 작품에 적용',()=>{
  try{
   const works=catalog.filter(w=>deleteSelection.has(w.id));
   if(!works.length)throw Error('수정할 작품을 선택하세요.');
   const labels=batchClasses.values(),formType=batchClasses.form();
   if(!labels.length&&!state.value&&!formType)throw Error('변경할 값을 입력하세요.');
   if(state.value==='연재 중'&&works.some(w=>w.finalEpisode!==undefined))throw Error('마지막 회차 확정은 작품별로 해제하세요.');
   const next=catalog.map(w=>{
    if(!deleteSelection.has(w.id))return w;
    const updated=labels.length?editClassifications(w,labels,mode.value):w;
    const moved={...updated,...(formType?{workForm:formType}:{}),...(state.value?{status:state.value}:{})};
    return formType?releaseFilmType(moved):moved;
   });
   validateCatalog(next);
   const preview=next.flatMap((w,i)=>{
    const before=catalog[i];
    if(w.type===before.type&&w.genre===before.genre&&w.status===before.status&&w.workForm===before.workForm)return [];
    return [(preferredTitle(w))+' · '+(classifications(w).join(' · ')||UNCLASSIFIED)+' / '+w.status];
   });
   if(!preview.length)throw Error('선택한 작품에 변경할 내용이 없습니다.');
   if(!confirm(preview.length+'개 작품 · '+(labels.length?mode.selectedOptions[0].textContent:'상태 변경')+' 후 초안으로 저장할까요?\n'+preview.slice(0,12).join('\n')+(preview.length>12?'\n외 '+(preview.length-12)+'개':'')))return;
   operatorDraft(next,works[0].id);
   batchClasses.set();mode.value='add';state.value='';deleteSelection.clear();renderDeleteList();
  }catch(e){msg(e.message)}
 }));
 const bulk=el('div'),show=button('다시 공개',async()=>{if(await setWorksHidden([...deleteSelection],false)){deleteSelection.clear();renderDeleteList()}});
 show.id='showSelectedWorks';show.disabled=true;bulk.className='bulk-actions';
 $('hideSelectedWorks').textContent='숨기기';$('deleteWorkSelected').textContent='삭제';
 bulk.append($('hideSelectedWorks'),show,$('deleteWorkSelected'),$('deleteWorkClear'));$('deleteWorkCount').after(bulk,tools);
 $('workSearch').placeholder='작품 · 제작자 · 분류 · 유튜브 주소';
}

if(online){
 document.addEventListener('studio-open-published',()=>{const id=lastPublishedWork;if(id&&catalog.some(w=>w.id===id))openOperatorWork(id)});
}
