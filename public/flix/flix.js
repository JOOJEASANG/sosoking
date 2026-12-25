import {genreDisplayText,distinctLabels,hasClassification,matchesAnyClassification,secondaryGenreOptions,setGenreSettings,effectivePreferredGenres,limitedClassifications,MAX_SELECTED_CLASSES} from './classification.js';
import {advancedMatch,sortWorks} from './advanced-discovery.js?v=format20261201';
import {verticalVideoIds,youtubeStatsIndex,youtubeCountLabel,youtubeCountDisplay,sortYoutubeWorks,YOUTUBE_STATS_MAX_AGE} from './youtube-counts.js?v=vertical1';
import {installMemberExperience,showWorkRating} from './member-experience-ui.js?v=personal20261203';
import {cleanLibrary,mergeLibrary,relatedWorks,creatorWorks,episodeCardTitle} from './experience-core.js';
import {viewerTabPath,viewerEpisodePath,createPageViewTracker} from './viewer-route.js?v=personal20261203';
import {cachedRecord,CATALOG_CACHE,RECOMMENDATIONS_CACHE,RECOMMENDATIONS_TTL} from './data-cache.js';
import {firstCatalog,firstRecommendations,firstGenreSettings} from './first-data.js';
import {dayKey,timePicks,calendarEntries,episodeCoverage,newSavedEpisodes,episodeFingerprint,monthReport,preferencePicks,reconcileHistory} from './binge-core.js?v=essential37';
import {submissionVideoId} from './intake-core.js?v=service17';
import {shareUrl,sharedEpisodeIndex} from './discovery-core.js';
import {installQuickEditor} from './quick-admin.js?v=reviewadmin20261211';
import {visibleCompilations,genreTags,displayedEpisodeNumber,episodeGapNumbers,episodeTimeline} from './curation-core.js';
import {coverflowPositions} from './budget-coverflow.js?v=cinematic20261202';
import {seasonGroupKey,seriesMembers,distinctSeries,seriesResume,nextSeriesSeason,expandSeriesFavorites,toggleSeriesFavorite} from './season-core.js?v=seasons20261203';
const displayName=x=>x?.displayTitle?.trim()||x?.title||'';
import {showStory,studioLink,reactionPanel} from './creator-display.js';
import {getStory,picks} from './creator-stories.js';
import {workDescription,workOverview,workTags} from './work-information.js';
import {setVideo as setSocialVideo} from './youtube-social.js?v=streamlined20261205';
const $=id=>document.getElementById(id);
function actionLabel(id,text){const b=$(id),label=b.querySelector('.nav-action-label');if(label)label.textContent=text;else b.textContent=text;b.title=text;}
const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem('sosoking.flix.'+key))??fallback}catch{return fallback}};
const write=(key,value)=>{try{localStorage.setItem('sosoking.flix.'+key,JSON.stringify(value))}catch{$('notice').textContent='이 브라우저에서는 시청 기록을 저장할 수 없습니다.'}};
let viewerStats=null,statsEpoch=0;let viewerAnalytics=null,analyticsConsent=read('analyticsConsent',false)===true;
let watchOrigin=null,heroPaused=read('heroPaused',false)===true;
let recommendations=null,heroIndex=0,creatorFilter=window.history.state?.sosoList&&window.history.state.tab==='creator'?String(window.history.state.creator||''):'',followedCreators=read('followedCreators',[]);if(!Array.isArray(followedCreators))followedCreators=[];let selectedClasses=[],classOptions=[],showAllClasses=false,catalog=[],saved=read('saved',[]),history=read('history',{}),tab=(['browse','latest','search','my','complete','creator','hall','submit'].includes(new URLSearchParams(location.search).get('tab'))?new URLSearchParams(location.search).get('tab'):'home'),current=null,index=0,player=null,scroll=0,ticker=null,version=0,finished=false;
if(!Array.isArray(saved))saved=[];saved=[...new Set(saved.filter(x=>typeof x==='string'))];if(!history||typeof history!=='object'||Array.isArray(history))history={};history=Object.fromEntries(Object.entries(history).filter(([k,v])=>v&&Number.isFinite(v.time)&&v.time>=0&&Number.isFinite(v.updated)&&typeof v.done==='boolean'));
const node=(tag,txt,cls)=>{const e=document.createElement(tag);if(txt!==undefined)e.textContent=txt;if(cls)e.className=cls;return e};
const btn=(txt,fn)=>{const e=node('button',txt);e.type='button';e.onclick=fn;return e};
const epKey=(w,e)=>w.id+':'+e.number;
let currentCompilation=null;
const activeEntry=()=>currentCompilation||current?.episodes[index];
const compilationLabel=c=>c.from&&c.to?c.from+'~'+c.to+'화 몰아보기':'몰아보기';
let verticalOriginals=new Set(verticalVideoIds(cachedRecord(RECOMMENDATIONS_CACHE,YOUTUBE_STATS_MAX_AGE)?.value?.verticalVideos));
let youtubeIndex=youtubeStatsIndex(cachedRecord(RECOMMENDATIONS_CACHE,YOUTUBE_STATS_MAX_AGE)?.value?.youtubeStats);
function fillYoutubeCount(el){const id=el.dataset.youtubeVideo,raw=youtubeCountLabel(youtubeIndex,id),txt=youtubeCountDisplay(youtubeIndex,id),date=raw?new Date(youtubeIndex.at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'';el.hidden=false;el.classList.toggle('counts-pending',!raw);el.textContent=(el.dataset.youtubeRepresentative?txt.replace('YouTube ','YouTube 대표 영상 · '):txt)+(raw&&el.dataset.youtubeDetail?' · '+date+' 기준':'');el.title=raw?'YouTube 원본 영상 전체 통계 · '+date+' 기준':'원본 영상의 공식 통계가 아직 수집되지 않았거나 제공되지 않습니다.';}
function youtubeCountNode(e,detail=false,representative=false){const el=node('span',undefined,'youtube-counts meta');el.dataset.youtubeVideo=e.videoId;if(detail)el.dataset.youtubeDetail='true';if(representative)el.dataset.youtubeRepresentative='true';fillYoutubeCount(el);return el;}
function refreshYoutubeCounts(){document.querySelectorAll('[data-youtube-video]').forEach(fillYoutubeCount);}
function acceptRecommendations(data){recommendations=data;const next=youtubeStatsIndex(data?.youtubeStats);if(next.at>=youtubeIndex.at||!youtubeIndex.at||Date.now()-youtubeIndex.at>=YOUTUBE_STATS_MAX_AGE)youtubeIndex=next;refreshYoutubeCounts();if(data)verticalOriginals=new Set(verticalVideoIds(data.verticalVideos));if(current&&!hasPlayed)fitPlayer();}
let recommendationToken=0,recommendationBusy=false,lastRecommendationCheck=0;
function refreshRecommendations(force=false,first=null){if(recommendationBusy&&!force)return;const token=++recommendationToken;recommendationBusy=true;lastRecommendationCheck=Date.now();return (first||cloudClient().then(m=>m.readRecommendations({force}))).then(data=>{if(token!==recommendationToken||!data)return;acceptRecommendations(data);if(catalogReady&&!current)renderList()}).catch(()=>{}).finally(()=>{if(token===recommendationToken)recommendationBusy=false})}
function visibleSort(items,sort){return sort==='ytViews'||sort==='ytLikes'?sortYoutubeWorks(items,sort==='ytViews'?'views':'likes',youtubeIndex):sortWorks(items,sort);}
let favoriteSeen=read('favoriteSeen',{}),watchDays=read('watchDays',{}),preferredGenres=read('preferredGenres',[]),calendarMonth=dayKey().slice(0,7),calendarSaved=false,timeBudget=30;if(!favoriteSeen||typeof favoriteSeen!=='object'||Array.isArray(favoriteSeen))favoriteSeen={};if(!watchDays||typeof watchDays!=='object'||Array.isArray(watchDays))watchDays={};preferredGenres=limitedClassifications(preferredGenres);for(const key of Object.keys(watchDays))if(key<dayKey(Date.now()-92*86400000)||!/^\d{4}-\d{2}-\d{2}$/.test(key)||!watchDays[key]||typeof watchDays[key]!=='object'||Array.isArray(watchDays[key]))delete watchDays[key];
function saveFavorites(){const old=new Set(saved);saved=expandSeriesFavorites(catalog,saved);for(const id of saved)if(!old.has(id)&&!Array.isArray(favoriteSeen[id]))favoriteSeen[id]=[];for(const id of Object.keys(favoriteSeen))if(!saved.includes(id))delete favoriteSeen[id];for(const w of catalog)if(saved.includes(w.id)&&!Array.isArray(favoriteSeen[w.id]))favoriteSeen[w.id]=w.episodes.map(episodeFingerprint);write('saved',saved);write('favoriteSeen',favoriteSeen)}
function acknowledgeFavorites(){for(const w of catalog)if(saved.includes(w.id))favoriteSeen[w.id]=w.episodes.map(episodeFingerprint);write('favoriteSeen',favoriteSeen);render()}
let watchSampleAt=0,watchLastFlush=0;function sampleLocalWatch(playing){const now=performance.now(),elapsed=watchSampleAt?Math.min(2.5,Math.max(0,(now-watchSampleAt)/1000)):0;watchSampleAt=now;if(!playing||document.hidden||!current||!elapsed)return;const day=dayKey(),row=watchDays[day]&&typeof watchDays[day]==='object'?watchDays[day]:{};row[current.id]=Math.min(86400,(Number(row[current.id])||0)+elapsed);watchDays[day]=row;if(now-watchLastFlush>=15000){write('watchDays',watchDays);watchLastFlush=now}}
function flushLocalWatch(){write('watchDays',watchDays);watchSampleAt=0}
// A centered, manually controlled coverflow; changing selection never reloads data or starts playback.
let budgetCards=[],budgetIndex=0,budgetSignature='',budgetSwipe=null,budgetSuppressClick=false;
function syncBudgetCards(){
 const count=budgetCards.length;if(!count)return;
 budgetIndex=(budgetIndex+count)%count;
 const positions=coverflowPositions(count,budgetIndex);
 budgetCards.forEach((b,i)=>{const place=positions[i];b.dataset.position=place;b.hidden=place==='off';b.setAttribute('aria-current',i===budgetIndex?'true':'false');b.tabIndex=i===budgetIndex?0:-1});
 $('budgetPosition').textContent=(budgetIndex+1)+' / '+count;
 $('budgetProgress').style.setProperty('--budget-progress',((budgetIndex+1)/count*100)+'%');
}
function moveBudget(delta){if(budgetCards.length>1){budgetIndex+=delta;syncBudgetCards()}}
function renderBudget(picks){
 const root=$('budgetResults'),items=picks.slice(0,6),signature=items.map(x=>x.w.id+':'+x.i+':'+x.w.episodes[x.i].videoId).join('|');
 const previous=budgetCards[budgetIndex],key=previous?.dataset.work+':'+previous?.dataset.episode;
 if(signature!==budgetSignature){budgetSignature=signature;const same=items.findIndex(x=>x.w.id+':'+x.i===key);budgetIndex=same>=0?same:0;}
 budgetCards=items.map((x,i)=>{const b=card(x.w,x.i);b.onclick=()=>{if(budgetSuppressClick)return;if(i!==budgetIndex){budgetIndex=i;syncBudgetCards();b.focus({preventScroll:true});return}openWork(x.w,x.i)};return b});
 root.replaceChildren(...budgetCards);$('budgetControls').hidden=budgetCards.length<=1;
 if(!budgetCards.length)root.append(node('p','시간이 확인된 미시청 회차 중 해당하는 작품이 없습니다.','meta budget-empty'));else syncBudgetCards();
}
$('budgetPrev').onclick=()=>moveBudget(-1);$('budgetNext').onclick=()=>moveBudget(1);
$('budgetCarousel').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight'].includes(e.key)||budgetCards.length<2)return;e.preventDefault();moveBudget(e.key==='ArrowLeft'?-1:1);if(e.target.closest('.work'))budgetCards[budgetIndex].focus({preventScroll:true})});
$('budgetResults').addEventListener('touchstart',e=>{const p=e.changedTouches[0];budgetSwipe={x:p.clientX,y:p.clientY};budgetSuppressClick=false},{passive:true});
$('budgetResults').addEventListener('touchend',e=>{if(!budgetSwipe)return;const p=e.changedTouches[0],dx=p.clientX-budgetSwipe.x,dy=p.clientY-budgetSwipe.y;budgetSwipe=null;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy)*1.3){budgetSuppressClick=true;moveBudget(dx<0?1:-1);setTimeout(()=>budgetSuppressClick=false,350)}},{passive:true});
$('budgetResults').addEventListener('touchcancel',()=>{budgetSwipe=null;budgetSuppressClick=false},{passive:true});
function renderBinge(home){const hub=$('bingeHub');hub.hidden=!home;const alert=$('favoriteAlerts'),fresh=newSavedEpisodes(catalog,saved,favoriteSeen);alert.replaceChildren();if(fresh.length){const top=node('div',undefined,'binge-heading');top.append(node('h2','기다리던 신규 회차'),btn('확인 완료',acknowledgeFavorites));alert.append(top);const grid=node('div',undefined,'rail');fresh.slice(0,8).forEach(x=>grid.append(card(x.w,x.i)));alert.append(grid)}$('favoriteAlerts').hidden=!home||!fresh.length;if(home){renderBudget(timePicks(catalog,history,timeBudget));document.querySelectorAll('[data-budget]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.budget)===timeBudget)))}$('calendarPanel').hidden=tab!=='latest';if(tab==='latest'){const entries=calendarEntries(catalog,calendarMonth,saved,calendarSaved),list=$('calendarEntries');list.replaceChildren();$('calendarMonth').textContent=calendarMonth.replace('-','년 ')+'월';const rows=node('div');list.append(rows);const rest=revealInSteps('calendar|'+calendarMonth+'|'+calendarSaved,entries,10,part=>part.map(x=>{const row=node('div',undefined,'calendar-row'),open=btn(x.w.title+' · '+x.w.episodes[x.i].title,()=>openWork(x.w,x.i));row.append(node('time',x.date.slice(5)),open);rows.append(row);return open})[0]);if(rest)list.append(rest);if(!entries.length)list.append(node('p','공개일이 확인된 회차가 없습니다.','meta'))}$('personalPanel').hidden=tab!=='my';if(tab==='my'){const month=dayKey().slice(0,7),report=monthReport(catalog,history,watchDays,month);$('myWatchTime').textContent=report.seconds>=60?timeLabel(Math.floor(report.seconds)):Math.floor(report.seconds)+'초';$('myWatched').textContent=report.watched+'편';$('myCompleted').textContent=report.completed+'편';const root=$('genrePrefs');root.replaceChildren();const prefOptions=secondaryGenreOptions(catalog,{includePresets:true,extra:preferredGenres});preferredGenres=limitedClassifications(effectivePreferredGenres(preferredGenres.flatMap(g=>prefOptions.some(t=>t.label===g)?[g]:genreTags(g))).filter(g=>prefOptions.some(t=>t.label===g)));$('genrePrefHint').textContent=preferredGenres.length+' / '+MAX_SELECTED_CLASSES+'개 선택 · 선택한 장르를 추천에 반영합니다.';for(const {label:g,name} of prefOptions){const b=btn(name||g,()=>{if(!preferredGenres.includes(g)&&preferredGenres.length>=MAX_SELECTED_CLASSES)return;preferredGenres=preferredGenres.includes(g)?preferredGenres.filter(x=>x!==g):[...preferredGenres,g];write('preferredGenres',preferredGenres);render()});const active=preferredGenres.includes(g);b.setAttribute('aria-pressed',String(active));b.disabled=!active&&preferredGenres.length>=MAX_SELECTED_CLASSES;root.append(b)}}}
function moveMonth(delta){const [y,m]=calendarMonth.split('-').map(Number);const d=new Date(Date.UTC(y,m-1+delta,1));calendarMonth=d.toISOString().slice(0,7);render()}
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id);

const thumb=e=>'https://i.ytimg.com/vi/'+e.videoId+'/hqdefault.jpg';
const duration=e=>Number.isFinite(e.end)?e.end-(e.start||0):Number.isFinite(e.duration)?e.duration:null;
const workDuration=w=>w.episodes.every(e=>duration(e)!==null)?w.episodes.reduce((n,e)=>n+duration(e),0):null;
const timeLabel=s=>{if(s===null||!Number.isFinite(s))return '';const m=Math.max(1,Math.round(s/60));return m>=60?Math.floor(m/60)+'시간 '+m%60+'분':m+'분'};
const progress=w=>{const latest=w.episodes.map((e,i)=>({i,h:history[epKey(w,e)]})).filter(x=>x.h).sort((a,b)=>b.h.updated-a.h.updated)[0];if(!latest)return null;if(!latest.h.done)return latest;const i=w.episodes.findIndex((e,k)=>k>latest.i&&!history[epKey(w,e)]?.done);if(i>=0)return {i,h:{time:w.episodes[i].start||0,updated:latest.h.updated,done:false}};return w.episodes.map((e,i)=>({i,h:history[epKey(w,e)]})).filter(x=>x.h&&!x.h.done).sort((a,b)=>b.h.updated-a.h.updated)[0]||null};
function groupMembers(w){return seriesMembers(w,catalog)}
function grouped(items){return distinctSeries(items,catalog)}
function groupTitle(w){return groupMembers(w).length>1?w.seriesTitle:displayName(w)}
function openSeries(w){openWork(seriesResume(w,catalog,history))}
function seriesProgress(w){const members=groupMembers(w),target=seriesResume(w,catalog,history),p=progress(target);if(p)return {w:target,...p};if(members.length<2)return null;const last=members.flatMap(x=>x.episodes.map(e=>history[epKey(x,e)])).filter(Boolean).sort((a,b)=>b.updated-a.updated)[0],i=target.episodes.findIndex(e=>!history[epKey(target,e)]?.done);return last&&i>=0?{w:target,i,h:{time:target.episodes[i].start||0,updated:last.updated,done:false}}:null}
function groupStatus(w){return groupMembers(w).some(x=>x.status==='연재 중')?'연재 중':w.status}
function groupFavorite(w){return groupMembers(w).some(x=>saved.includes(x.id))}
function toggleFavorite(w){saved=toggleSeriesFavorite(w,catalog,saved);saveFavorites()}
function groupCompleted(w){return groupMembers(w).every(x=>x.episodes.every(e=>history[epKey(x,e)]?.done))}
function matches(w){if(!matchesAnyClassification(w,selectedClasses))return false;const q=$('search').value.trim().toLowerCase(),s=$('statusFilter').value,t=$('timeFilter').value;return advancedMatch(w,{episodes:$('episodeFilter').value,runtime:$('runtimeFilter').value,year:$('yearFilter').value})&&(!q||hasClassification(w,q)||[w.title,w.displayTitle,w.seriesTitle,w.titleEn,w.descriptionEn,w.creator,w.type,w.genre,w.language,w.description,w.sourceSynopsis,...workTags(w),...w.episodes.flatMap(e=>[e.title,e.displayTitle])].join(' ').toLowerCase().includes(q))&&(!s||w.status===s)&&(!t||w.episodes.some(e=>{const n=duration(e);return n!==null&&(t==='long'?n>3600:n<=Number(t)*60)}))}
function imageFor(e,eager=false){const img=node('img');img.loading=eager?'eager':'lazy';img.decoding='async';img.width=480;img.height=360;if(eager)img.fetchPriority='high';img.alt='';img.src=thumb(e);img.onerror=()=>{img.onerror=null;img.removeAttribute('src');img.classList.add('unavailable-thumb')};return img}
function recentDate(value){
 const age=Date.now()-Date.parse(value);
 return age>=0&&age<7*86400000;
}
function cardNote(members,episode,done){
 if(done)return '시청 완료';
 if(episode)return recentDate(episode.publishedAt)?'신규 회차':'';
 if(members.some(x=>recentDate(x.addedAt)))return 'NEW';
 return members.some(x=>x.episodes.some(e=>recentDate(e.publishedAt)))?'신규 회차':'';
}
function card(w,i=null){const members=groupMembers(w),groupedWork=i===null&&members.length>1;const e=w.episodes[i??0],b=btn('',()=>i===null?openSeries(w):openWork(w,i));b.className='work';b.dataset.work=w.id;b.dataset.episode=String(i??'');b.setAttribute('aria-label',(groupedWork?w.seriesTitle:w.title)+(i!==null?' '+displayedEpisodeNumber(e)+'화':' 시청'));const art=node('span',undefined,'art');art.append(imageFor(e),node('span',i!==null?(members.length>1?'S'+w.season+' · ':'')+displayedEpisodeNumber(e)+'화':groupStatus(w),'work-tag'),node('span','▶','card-play'));const d=node('span',undefined,'details');if(i!==null){const labels=episodeCardTitle(w,e);d.append(node('strong',labels.title));const meta=[members.length>1?'시즌 '+w.season:'',labels.series,timeLabel(duration(e))].filter(Boolean).join(' · ');if(meta)d.append(node('span',meta,'meta episode-card-meta'));}else d.append(node('strong',groupTitle(w)),node('span',genreDisplayText(w)+' · '+(groupedWork?members.length+'개 시즌 · '+members.reduce((n,x)=>n+x.episodes.length,0)+'회':(w.season?'시즌 '+w.season+' · ':'')+w.episodes.length+'회'),'meta'));if(i===null&&visibleCompilations(w).length)d.append(node('span','몰아보기 제공','compilation-badge'));if(e.externalOnly===true)d.append(node('span','YouTube에서 시청','external-video-badge'));d.append(youtubeCountNode(e,false,i===null&&w.episodes.length>1));const resume=i===null?seriesProgress(w):null;
const playing=resume?resume.w.episodes[resume.i]:e;
const h=resume?.h||history[epKey(w,playing)],dur=duration(playing);
const note=(i===null&&picks[getStory(w)?.pick])||cardNote(members,i===null?null:e,i===null?groupCompleted(w):h?.done);
if(note){
 art.append(node('span',note,'card-note'));
 b.setAttribute('aria-label',b.getAttribute('aria-label')+' · '+note);
}
if(i===null){
 const times=members.map(workDuration);
 if(times.every(Number.isFinite))d.querySelector('.meta').append(' · '+timeLabel(times.reduce((a,b)=>a+b,0)));
}
if(h&&!h.done&&dur){const line=node('span',undefined,'progress-track'),fill=node('span',undefined,'progress-fill');fill.style.width=Math.max(0,Math.min(100,(h.time-(playing.start||0))/dur*100))+'%';line.append(fill);art.append(line)}b.append(art,d);return b}
// Long lists open in steps. The count survives rerenders so Back restores the same scroll position.
const shownCounts=new Map();
function revealInSteps(key,items,step,append){
 const count=()=>Math.min(items.length,shownCounts.get(key)||step);
 append(items.slice(0,count()));
 if(count()>=items.length)return null;
 const label=()=>'더보기 · '+(items.length-count())+'개 남음';
 const more=btn(label(),()=>{
  const from=count();shownCounts.set(key,from+step);
  const first=append(items.slice(from,count()));
  if(count()>=items.length)more.remove();else more.textContent=label();
  first?.focus({preventScroll:true});
 });
 more.className='list-more';
 return more;
}
function section(title,items,mode='rail',more=null,step=0){if(items.length&&!items[0].w)items=grouped(items);else if(title==='이어서 보기'){const ids=new Set(grouped(items.map(x=>x.w)).map(x=>x.id));items=items.filter(x=>ids.has(x.w.id))}if(!items.length)return;const s=node('section',undefined,'section'),head=node('div',undefined,'section-head');head.append(node('h2',title));if(more){const b=btn('전체 보기',more);b.className='text-button';head.append(b)}s.append(head);const g=node('div',undefined,mode==='rail'?'rail':'grid');const add=rows=>{const cards=rows.map(x=>x.w?card(x.w,x.i):card(x));g.append(...cards);return cards[0]};s.append(g);const rest=revealInSteps([tab,title].join('|'),items,step||items.length,add);if(rest)s.append(rest);$('listing').append(s)}
const viewStates=new Map(),filterIds=['search','statusFilter','timeFilter','episodeFilter','runtimeFilter','yearFilter','sortFilter'];
const viewKey=(t,c='')=>t==='creator'?'creator:'+c:t;
function listState(){
 return {sosoList:true,tab,creator:creatorFilter,classes:[...selectedClasses],expanded:showAllClasses,query:creatorQuery,filters:filterIds.map(id=>$(id).value),scroll:window.scrollY};
}
// index.html shows one placeholder shaped like the coming screen until the works arrive.
function endLoading(){delete document.documentElement.dataset.loading}
// Every screen has its own browser entry, so Back returns to the previous screen instead of
// leaving the site. A screen chosen while watching takes over the player's entry.
function go(t,options={}){
 const nextCreator=options.creator||'',watching=!!current;
 endLoading();
 if(watching)closeWatch(true);
 viewStates.set(viewKey(tab,creatorFilter),listState());
 if(!watching&&!options.restore&&viewKey(t,nextCreator)!==viewKey(tab,creatorFilter)){
  window.history.replaceState(listState(),'');
  window.history.pushState(null,'',viewerTabPath(t));
 }
 const preset=options.reset===true||Object.hasOwn(options,'classes')||Object.hasOwn(options,'status'),old=preset?null:options.restore||viewStates.get(viewKey(t,nextCreator));creatorFilter=nextCreator;creatorQuery=old?.query||'';tab=t;selectedClasses=limitedClassifications(distinctLabels(options.classes||old?.classes||[old?.type,old?.genre]).filter(t=>classOptions.some(x=>x.label===t))).slice(0,1);showAllClasses=!!old?.expanded;filterIds.forEach((id,i)=>$(id).value=old?.filters[i]||'');if(Object.hasOwn(options,'status'))$('statusFilter').value=options.status;render();updateViewerPage(viewerTabPath(tab),({my:'마이페이지',search:'작품 검색',browse:'작품 둘러보기',latest:'신규 회차'})[tab]||'소소킹',null);window.scrollTo(0,old?.scroll||0);
 window.history.replaceState(listState(),'');
 if(t==='search'&&!options.restore)$('search').focus({preventScroll:true});else ($('pageTitle').hidden?$('mainContent'):$('pageTitle')).focus({preventScroll:true})}
function recommendedWorks(){const byId=new Map(catalog.map(w=>[w.id,w])),ids=[...catalog.filter(w=>w.featuredFixed).map(w=>w.id),...catalog.filter(w=>w.featured).map(w=>w.id),...(recommendations?.ranked||[]),...catalog.map(w=>w.id)];return grouped([...new Set(ids)].map(id=>byId.get(id)).filter(Boolean)).slice(0,5)}
// Creator titles are shown in full; only the type size adapts to their length.
function heroTitle(text){const h=node('h2',text),n=[...text].length;if(n>18)h.dataset.length=n>36?'xlong':'long';return h}
// Without a written synopsis, the newest episode is more useful than repeating the metadata line.
function heroDescription(w){
 const text=workDescription(w);if(text!==workOverview(w))return text;
 const e=groupMembers(w).at(-1).episodes.at(-1);
 return '최근 회차 · '+displayedEpisodeNumber(e)+'화'+(e.publishedAt?' · '+e.publishedAt.replaceAll('-','.')+' 공개':'');
}
function hero(w){const root=$('hero');root.replaceChildren();const art=node('div',undefined,'hero-art');art.append(imageFor(w.episodes[0],true));root.append(art);const body=node('div',undefined,'hero-copy');body.append(node('span',w.featuredFixed||w.featured?'오늘의 추천 · 운영자 선정':'소소킹 추천','eyebrow'),heroTitle(groupTitle(w)),node('p',w.creator+' · '+genreDisplayText(w)+' · '+groupStatus(w)+' · '+(groupMembers(w).length>1?groupMembers(w).length+'개 시즌 · ':'')+groupMembers(w).reduce((n,x)=>n+x.episodes.length,0)+'회','hero-meta'),node('p',heroDescription(w),'hero-description'));const actions=node('div',undefined,'hero-actions'),play=btn('▶ '+(seriesProgress(w)?'이어보기':'바로 시청'),()=>openSeries(w));play.setAttribute('aria-label',w.title+' 바로 시청');play.className='primary';const save=btn(groupFavorite(w)?'✓ 찜 완료':'+ 찜하기',()=>{toggleFavorite(w);render()});actions.append(play,save);body.append(actions);const list=recommendedWorks();if(list.length>1&&!catalog.some(x=>x.featuredFixed)){const controls=node('div',undefined,'hero-controls');list.forEach((x,i)=>{const b=btn(String(i+1),()=>{heroIndex=i;hero(x)});b.setAttribute('aria-label',x.title+' 추천 보기');b.setAttribute('aria-pressed',String(x.id===w.id));controls.append(b)});const pause=btn(heroPaused?'자동 넘김 재개':'자동 넘김 멈춤',()=>{heroPaused=!heroPaused;write('heroPaused',heroPaused);pause.textContent=heroPaused?'자동 넘김 재개':'자동 넘김 멈춤';pause.setAttribute('aria-pressed',String(heroPaused))});pause.className='hero-pause';pause.setAttribute('aria-pressed',String(heroPaused));controls.append(pause);body.append(controls)}root.append(body)}
// Creator search runs entirely against the loaded catalogue.
let creatorQuery='';
const creatorMatch=(q,...values)=>values.flat().map(v=>String(v||'')).join(' ').normalize('NFKC').toLocaleLowerCase('ko').includes(q.normalize('NFKC').toLocaleLowerCase('ko').trim());
const creatorIcons={follow:'M12 21s-9-5.7-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.3-9 12-9 12z',list:'M3 4h7v7H3z M14 4h7v7h-7z M3 15h7v6H3z M14 15h7v6h-7z',works:'M4 4h16v16H4z M4 9h16 M9 4v16 M15 4v16',youtube:'M3 6h18v12H3z M10 9l5 3-5 3z',rights:'M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M8 12h8'};
function creatorAction(key,label,target){const a=typeof target==='function'?btn('',target):node('a');if(typeof target==='string')a.href=target;a.className='creator-icon-action';a.setAttribute('aria-label',label);a.title=label;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(svg.namespaceURI,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','1.7');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('stroke-linecap','round');p.setAttribute('d',creatorIcons[key]);svg.append(p);a.append(svg,node('span',label));return a}
function creatorConsentLink(works){const channels=[...new Set(works.map(w=>w.sourceChannelId).filter(x=>/^UC[A-Za-z0-9_-]{22}$/.test(x||'')))];return '/creator-studio/approval/?tab=consent'+(channels.length===1?'&channel='+encodeURIComponent(channels[0]):'')}
function creatorSearchBar(label,apply){const row=node('div',undefined,'creator-search-row'),input=node('input');input.type='search';input.placeholder=label;input.setAttribute('aria-label',label);input.value=creatorQuery;const count=node('p','','meta');count.setAttribute('aria-live','polite');row.append(input,count);input.oninput=()=>{creatorQuery=input.value;apply(input.value,count)};return {row,input,count}}
function renderCreatorDirectory(out){
 const panel=node('section',undefined,'binge-panel creator-directory-panel');out.append(panel);
 if(creatorFilter){
  const works=creatorWorks(catalog.filter(w=>w.creator===creatorFilter));panel.append(node('h2',creatorFilter),node('p','등록 작품 '+grouped(works).length+'개 · '+works.reduce((n,w)=>n+w.episodes.length,0)+'개 재생 항목','meta'));
  const actions=node('div',undefined,'creator-icon-actions'),following=followedCreators.includes(creatorFilter),follow=creatorAction('follow',following?'팔로우 해제':'제작자 팔로우',()=>{followedCreators=following?followedCreators.filter(x=>x!==creatorFilter):[...followedCreators,creatorFilter];write('followedCreators',followedCreators);render()});follow.setAttribute('aria-pressed',String(following));actions.append(follow,creatorAction('list','전체 제작자',()=>go('creator')));
  try{const route=JSON.parse($('seoRoutes')?.textContent||'{}').creators?.[creatorFilter];if(typeof route==='string'&&/^\/creators\/[a-f0-9]{24}\/$/.test(route))actions.append(creatorAction('works','작품 링크',route))}catch{}
  const official=works.map(w=>getStory(w)?.profile).find(Boolean);
  if(new Set(works.map(w=>w.sourceChannelId)).size===1){
   if(official)panel.append(studioLink(official));
   else if(/^UC[\w-]{22}$/.test(works[0]?.sourceChannelId||'')){
    const studio=node('a','공식 소개 등록 여부 확인');studio.href='/creator-studio/?channel='+works[0].sourceChannelId;panel.append(studio);
   }
  }
  const first=works[0]?.episodes[0],channel=works[0]?.sourceChannelId;if(first){const a=creatorAction('youtube','YouTube',/^UC[A-Za-z0-9_-]{22}$/.test(channel||'')?'https://www.youtube.com/channel/'+channel:'https://www.youtube.com/watch?v='+first.videoId);a.target='_blank';a.rel='noopener noreferrer';actions.append(a)}
  actions.append(creatorAction('rights','동의·거절',creatorConsentLink(works)));panel.append(actions);
  const results=node('div',undefined,'creator-work-results'),empty=node('p','검색 조건에 맞는 작품이 없습니다.','meta');
  const apply=(q,count)=>{const matching=works.filter(w=>creatorMatch(q,w.title,w.displayTitle,w.seriesTitle,genreDisplayText(w),w.genre,w.description,w.sourceSynopsis,w.episodes.flatMap(e=>[e.title,e.displayTitle])));results.replaceChildren();for(const [label,rows] of [['연재 중 작품',matching.filter(w=>w.status==='연재 중')],['완결 작품',matching.filter(w=>w.status==='완결')],['기타 작품',matching.filter(w=>!['연재 중','완결'].includes(w.status))]]){if(!rows.length)continue;const section=node('section',undefined,'section'),head=node('div',undefined,'section-head'),grid=node('div',undefined,'grid');head.append(node('h2',label));grid.append(...grouped(rows).map(w=>card(w)));section.append(head,grid);results.append(section)}count.textContent=grouped(matching).length+'개 작품';if(!matching.length)results.append(empty)};
  const search=creatorSearchBar('이 제작자의 작품 검색',apply);panel.append(search.row);out.append(results);apply(search.input.value,search.count);
 }else{
  panel.append(node('h2','제작자 둘러보기'));const directory=node('a','공개 제작자 소개 보기','creator-original');directory.href='/creator-studio/';panel.append(directory);
  const grid=node('div',undefined,'creator-grid creator-directory-grid'),rows=[];
  for(const name of [...new Set(catalog.map(w=>w.creator))].sort((a,b)=>Number(followedCreators.includes(b))-Number(followedCreators.includes(a))||a.localeCompare(b))){const works=catalog.filter(w=>w.creator===name),row=node('article',undefined,'creator-directory-row'),b=btn('',()=>go('creator',{creator:name}));b.className='creator-directory-name';b.append(node('strong',name),node('small',grouped(works).length+'개 작품'+(followedCreators.includes(name)?' · 팔로우 중':'')));const rights=creatorAction('rights','동의·거절',creatorConsentLink(works));rights.setAttribute('aria-label',name+' 작품 소개 동의·거절 (제작자 본인 인증 필요)');row.append(b,rights);grid.append(row);rows.push({row,name,works})}
  const empty=node('p','일치하는 제작자가 없습니다.','meta');const apply=(q,count)=>{let n=0;for(const {row,name,works} of rows){row.hidden=!creatorMatch(q,name,works.flatMap(w=>[w.title,w.displayTitle,w.seriesTitle]));if(!row.hidden)n++}count.textContent=n+'명';empty.hidden=n!==0};const search=creatorSearchBar('제작자명 또는 작품명 검색',apply);panel.append(search.row,grid,empty);apply(search.input.value,search.count);
 }
}
function renderResumeShortcut(home,personal){
 const root=$('resumeShortcut');root.replaceChildren();const item=home?grouped(catalog).map(seriesProgress).filter(Boolean).sort((a,b)=>b.h.updated-a.h.updated)[0]:null;root.hidden=!item;if(!item)return;
 const {w,i}=item,e=w.episodes[i];if(!e){root.hidden=true;return}
 const b=btn('',()=>openWork(w,i));b.className='resume-shortcut-button';b.setAttribute('aria-label','이어서 시청 · '+displayName(w)+' '+displayedEpisodeNumber(e)+'화');
 const image=imageFor(e);const text=node('span',undefined,'resume-shortcut-copy');text.append(node('small','이어서 시청'),node('strong',displayName(w)+' · '+displayedEpisodeNumber(e)+'화'));b.append(image,text,node('span','▶','resume-play'));root.append(b);
}
// The browser tab, bookmarks and history name the open work or screen.
const siteTitle=document.title;
function syncTitle(){
 const name=current?$('watchTitle').textContent:tab==='home'?'':tab==='search'?'작품 검색':$('pageTitle').textContent;
 document.title=name?name+' | 소소킹':siteTitle;
}
function latestDate(w){return w.episodes.map(e=>e.publishedAt||'').sort().at(-1)||''}
function render(){const out=$('listing');out.hidden=tab==='submit';out.replaceChildren();const items=visibleSort(catalog.filter(matches).filter(w=>!creatorFilter||w.creator===creatorFilter),$('sortFilter').value),personal=grouped(items).map(seriesProgress).filter(Boolean).sort((a,b)=>b.h.updated-a.h.updated);const home=tab==='home'&&!selectedClasses.length;$('brandIntro').hidden=!home;const pool=recommendedWorks(),fixed=catalog.find(w=>w.featuredFixed);const heroWork=fixed||pool[heroIndex%Math.max(1,pool.length)];$('hero').hidden=!home||!heroWork;$('myTools').hidden=tab!=='my';$('quickTools').hidden=false;$('randomPick').hidden=!['home','browse','latest','search'].includes(tab);if(home&&heroWork)hero(heroWork);renderResumeShortcut(home,personal);$('pageTitle').hidden=home;$('pageTitle').textContent=({browse:'작품 둘러보기',latest:'신규 회차 및 작품',search:'무엇을 볼까요?',my:'마이페이지',complete:'완결작 몰아보기',creator:creatorFilter||'제작자 둘러보기',hall:'소소킹 인기 작품',submit:'작품 추천'})[tab]||(tab==='home'?'작품 둘러보기':'');syncTitle();$('submitPanel').hidden=tab!=='submit';$('searchArea').hidden=tab!=='search';$('filters').hidden=!['browse','search'].includes(tab);$('classificationFilters').hidden=!['home','browse','search'].includes(tab);
document.querySelectorAll('[data-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tab===tab)));syncClassificationFilters();
if(tab==='submit'){out.hidden=true}else if(tab==='hall'){const byId=new Map(items.map(w=>[w.id,w]));section('최근 7일 인기 TOP 10',(recommendations?.popular||[]).map(id=>byId.get(id)).filter(Boolean),'grid');section('최근 30일 인기 TOP 10',(recommendations?.monthlyPopular||[]).map(id=>byId.get(id)).filter(Boolean),'grid');section('운영자 추천 작품',items.filter(w=>w.featured||w.featuredFixed),'grid');if(tab!=='submit'&&!out.children.length)out.append(node('p','아직 표시할 수 있는 시청 통계 또는 운영자 추천이 없습니다.','empty'));out.append(node('p','소소킹의 선택적 시청 통계 기준입니다. 유튜브 조회수 순위와는 다릅니다.','meta'))}else if(tab==='creator'){renderCreatorDirectory(out)}else if(tab==='my'){section('이어서 보기',personal);section('찜한 작품',items.filter(w=>saved.includes(w.id)));const recent=items.flatMap(w=>w.episodes.map((e,i)=>({w,i,h:history[epKey(w,e)]}))).filter(x=>x.h).sort((a,b)=>b.h.updated-a.h.updated).slice(0,24);section('최근 시청 기록',recent);section('시청 완료 작품',items.filter(groupCompleted));section('관심 제작자의 작품',items.filter(w=>followedCreators.includes(w.creator)));const creators=node('section',undefined,'personal-creators');creators.append(node('h2','관심 제작자'));for(const name of followedCreators){const row=node('div',undefined,'personal-creator-row');row.append(btn(name,()=>go('creator',{creator:name})),btn('팔로우 해제',()=>{followedCreators=followedCreators.filter(x=>x!==name);write('followedCreators',followedCreators);render()}));creators.append(row)}if(!followedCreators.length)creators.append(node('p','제작자별 작품에서 관심 제작자를 팔로우하세요.','meta'),btn('제작자 둘러보기',()=>go('creator')));out.append(creators);const fresh=newSavedEpisodes(catalog,saved,favoriteSeen);section('기다리던 신규 회차',fresh);section('내 취향 추천',preferencePicks(items,history,saved,effectivePreferredGenres(preferredGenres),followedCreators));$('mySavedCount').textContent=grouped(items.filter(w=>saved.includes(w.id))).length+'편';$('myFollowCount').textContent=followedCreators.length+'명';$('myResumeCount').textContent=personal.length+'편';}else if(tab==='latest'){section('최근 등록 작품',items.filter(w=>w.addedAt).sort((a,b)=>b.addedAt.localeCompare(a.addedAt)),'grid',null,12);const updates=items.flatMap(w=>w.episodes.map((e,i)=>({w,i,date:e.publishedAt||''}))).filter(x=>x.date).sort((a,b)=>b.date.localeCompare(a.date));section('공개일 확인된 회차',updates,'grid',null,20)}else if(home){
 const editorial=items.filter(w=>getStory(w)?.pick);
 section('소소킹 선정작',editorial);
 section('팔로우한 제작자의 작품',items.filter(w=>followedCreators.includes(w.creator)).slice(0,10));section('내 취향 추천',preferencePicks(items,history,saved,effectivePreferredGenres(preferredGenres),followedCreators));const byId=new Map(items.map(w=>[w.id,w]));const popular=(recommendations?.popular||[]).map(id=>byId.get(id)).filter(Boolean);section('소소킹 인기 TOP 10 · 시청시간',popular);section('신작 추천',(recommendations?.newWorks||[]).map(id=>byId.get(id)).filter(Boolean));section('관리자 추천',items.filter(w=>w.featured||w.featuredFixed));
section('10분 이내 단편',items.filter(w=>hasClassification(w,'단편')&&groupMembers(w).length===1&&workDuration(w)>0&&workDuration(w)<=600));
const freshRows=items.filter(w=>(hasClassification(w,'시리즈')||w.episodes.length>1)&&w.episodes.some(e=>recentDate(e.publishedAt))).sort((a,b)=>latestDate(b).localeCompare(latestDate(a))).slice(0,10),freshSeries=new Set(freshRows.map(w=>w.id));
section('최근 회차가 공개된 시리즈',freshRows,'rail',()=>go('latest'));
section('이어서 보기',personal.slice(1), 'rail',()=>go('my'));section('찜한 작품의 미시청 회차',items.filter(w=>saved.includes(w.id)&&w.episodes.some(e=>!history[epKey(w,e)]?.done)),'rail',()=>go('my'));if(!recommendations?.newWorks?.length)section('새로 등록된 작품',items.filter(w=>w.addedAt).sort((a,b)=>b.addedAt.localeCompare(a.addedAt)),'rail',()=>go('latest'));section('최근 공개 작품',items.filter(w=>w.episodes.some(e=>e.publishedAt)&&!freshSeries.has(w.id)).sort((a,b)=>(b.episodes.map(e=>e.publishedAt||'').sort().at(-1)||'').localeCompare(a.episodes.map(e=>e.publishedAt||'').sort().at(-1)||'')),'rail',()=>go('latest'));section('주말 정주행 · 완결작 몰아보기',items.filter(w=>groupStatus(w)==='완결'),'rail',()=>go('browse',{status:'완결'}));for(const {label,name} of classOptions.filter(x=>x.count>1).slice(0,8)){
 const matches=items.filter(w=>hasClassification(w,label));
 section((name||label)+' 추천',matches,'rail',()=>go('browse',{classes:[label]}));
}}else{section('전체 작품 · '+grouped(items).length+'개',items,'grid',null,24)}
renderBinge(home);
const filtered=Boolean(selectedClasses.length||$('search').value.trim()||$('statusFilter').value||$('timeFilter').value||['episodeFilter','runtimeFilter','yearFilter','sortFilter'].some(id=>$(id).value));
$('clearSearch').hidden=!$('search').value;$('resetFilters').hidden=!filtered;
$('resultToolbar').hidden=!['browse','search'].includes(tab)&&!((tab==='home')&&filtered);
const query=$('search').value.trim();$('resultSummary').textContent=catalogReady?(query?'“'+query+'” · ':'')+'작품 '+grouped(items).length+'개':'작품 목록을 준비하고 있어요';
if(catalogReady&&tab!=='submit'&&!out.children.length){const empty=node('div',undefined,'empty-state');empty.append(node('h2',tab==='my'?'마이페이지를 채워보세요':!catalog.length?'새로운 작품을 엄선하고 있습니다':'조건에 맞는 작품이 없어요'),node('p',tab==='my'?'작품을 찜하거나 시청하면 이곳에서 이어볼 수 있어요.':!catalog.length?'스토리와 완성도를 확인한 AI 영화·드라마를 순차적으로 소개합니다.':'검색어나 분류, 시청 시간 조건을 바꿔보세요.'));empty.append(btn(tab==='my'?'작품 둘러보기':filtered?'검색 조건 초기화':'전체 작품 보기',()=>{if(filtered)resetFilters();else go('browse')}));out.append(empty)}}
function resetFilters(){selectedClasses=[];showAllClasses=false;$('search').value='';$('statusFilter').value='';$('timeFilter').value='';for(const id of ['episodeFilter','runtimeFilter','yearFilter','sortFilter'])$(id).value='';render();if(tab==='search')$('search').focus({preventScroll:true})}
$('resetFilters').onclick=resetFilters;$('clearSearch').onclick=()=>{$('search').value='';render();$('search').focus({preventScroll:true})};
let lastPersistAt=0,hasPlayed=false,playbackFailed=false;function persist(done=false,force=true){if(currentCompilation||playbackFailed||!current||!player||typeof player.getCurrentTime!=='function'||(!done&&!hasPlayed))return;const e=current.episodes[index],k=epKey(current,e),previous=history[k];let t;try{t=player.getCurrentTime()}catch{return}if(!Number.isFinite(t))return;const start=e.start||0,end=e.end||Infinity;if(done)t=Math.max(start,Math.min(t,end));if(t<start||(!done&&t<start+2&&!previous))return;if(!force&&Date.now()-lastPersistAt<5000)return;lastPersistAt=Date.now();history[k]={time:Math.min(t,end),done:done||Boolean(previous?.done),updated:Date.now(),fingerprint:episodeFingerprint(e)};write('history',history)}
function dispose(){flushLocalWatch();playbackFailed=false;$('retryVideo').hidden=true;$('skipFailed').hidden=true;$('playbackFallback').hidden=true;youtubeButton('below');hasPlayed=false;lastPersistAt=0;cinemaPlaying=false;cinemaNearEnd=false;revealCinema(false);clearInterval(ticker);ticker=null;if(player){try{player.destroy()}catch{}player=null}$('playerWrap').replaceChildren(node('div'));$('playerWrap').firstChild.id='player';$('playerWrap').classList.remove('external-video');$('full').disabled=false}
let api;let cinemaRequest=0,autoLandscape=false,landscapeDismissed=false;const landscapeWatch=matchMedia('(orientation:landscape) and (pointer:coarse) and (max-height:600px)');
function getApi(){if(window.YT?.Player)return Promise.resolve(window.YT);if(!api)api=new Promise((resolve,reject)=>{const s=node('script');s.src='https://www.youtube.com/iframe_api';let timer;function fail(message){clearTimeout(timer);s.remove();reject(Error(message))}window.onYouTubeIframeAPIReady=()=>{clearTimeout(timer);resolve(window.YT)};s.onerror=()=>fail('플레이어 로딩 실패');timer=setTimeout(()=>fail('플레이어 연결 시간 초과'),15000);document.head.append(s)}).catch(e=>{api=null;throw e});return api}
// Keep one browser entry for the player, including season and episode changes.
let restoringWatch=false;
function openWork(w,selected=null,compilation=null){
 if(!current&&!restoringWatch){
  window.history.replaceState(listState(),'');
  window.history.pushState({sosoPlayer:true},'',location.href);
 }
trackViewer('work_open',w.id);if(current)closeWatch(true);scroll=window.scrollY;const origin=document.activeElement;watchOrigin={id:origin?.id,work:origin?.dataset.work,episode:origin?.dataset.episode,hero:$('hero').contains(origin)};current=w;currentCompilation=null;const last=progress(w);index=selected??last?.i??w.episodes.findIndex(e=>!history[epKey(w,e)]?.done);if(index<0)index=0;$('listing').hidden=true;document.querySelector('.intro').hidden=true;$('watch').hidden=false;$('myTools').hidden=true;$('personalPanel').hidden=true;$('calendarPanel').hidden=true;$('submitPanel').hidden=true;document.body.classList.add('watching');window.scrollTo(0,0);landscapeDismissed=false;syncLandscape();loadEpisode(index,compilation);$('watchTitle').focus({preventScroll:true})}
// Only one button to the YouTube original is shown at a time: in the player, beside the error, or below the video.
function youtubeButton(place){$('original').hidden=place!=='below';$('fallbackLink').hidden=place!=='fallback'}
function showExternalVideo(e){playbackFailed=true;clearInterval(ticker);ticker=null;leaveCinema();const wrap=$('playerWrap');wrap.classList.add('external-video');const panel=node('div',undefined,'external-video-panel'),poster=imageFor(e,true),a=node('a','유튜브에서 보기','external-video-link');poster.classList.add('external-video-poster');poster.setAttribute('aria-hidden','true');a.href='https://www.youtube.com/watch?v='+e.videoId+'&t='+(e.start||0)+'s';a.target='_blank';a.rel='noopener noreferrer';panel.append(poster,node('strong','제작자가 외부 재생을 제한한 영상입니다.'),node('p','유튜브 원본에서 시청한 뒤 다음 회차를 선택하세요.'),a);wrap.replaceChildren(panel);$('full').disabled=true;$('retryVideo').hidden=true;$('skipFailed').hidden=!!currentCompilation||index+1>=current.episodes.length;$('playbackFallback').hidden=false;youtubeButton('player');$('playerStatus').textContent='외부 재생 제한 · YouTube 전용 회차 · 시청 기록은 자동으로 완료되지 않습니다.';}
function playbackFailure(code){if(!current)return;if(code===101||code===150){persist();version++;dispose();showExternalVideo(activeEntry());return;}persist();playbackFailed=true;clearInterval(ticker);ticker=null;const reason=({2:'원본 영상 주소를 확인해주세요.',5:'플레이어에서 영상 재생을 지원하지 않습니다.',100:'원본이 삭제되었거나 비공개 상태입니다.',101:'제작자가 외부 재생을 제한했습니다.',150:'제작자가 외부 재생을 제한했습니다.',153:'플레이어 연결 정보가 올바르지 않습니다.'})[code]||'영상 재생에 실패했습니다. 연결 또는 원본 상태를 확인해주세요.';cinemaPlaying=false;cinemaNearEnd=false;$('nextPrompt').hidden=true;revealCinema(false);$('retryVideo').hidden=false;$('skipFailed').hidden=!!currentCompilation||!(current&&index+1<current.episodes.length);$('playbackFallback').hidden=false;$('fallbackOriginal').href=$('original').href;youtubeButton('fallback');$('playerStatus').textContent=reason;$('cinemaHint').textContent=reason+' 다시 재생하거나 다음 회차를 선택할 수 있습니다.'}
function refreshReaction(){
 const panel=$('watchReaction');
 if(!current||!analyticsConsent||(!hasPlayed&&!finished)){panel.replaceChildren();delete panel.dataset.work;return}
 if(panel.dataset.work===current.id)return;
 panel.dataset.work=current.id;
 reactionPanel(panel,current,async(id,answer)=>{
  const module=await viewerStats;
  if(!analyticsConsent||current?.id!==id)throw Error('시청 상태가 변경되었습니다.');
  await module.sendReaction(id,answer);
 });
}
// On one-column screens a tapped episode plays right below its own row.
// Moving a playing frame would reload it, so rows are arranged around the player, which stays put.
const playerHome=$('playerBox').parentElement,playerHomeNext=$('playerBox').nextSibling;
let inlineList=null;
function placePlayer(list){
 const box=$('playerBox');inlineList=list;
 if(list){if(box.parentElement!==list)list.append(box)}
 else if(box.parentElement!==playerHome)playerHome.insertBefore(box,playerHomeNext);
 document.querySelector('.watch-layout').classList.toggle('inline-player',!!list);
}
function fillEpisodeList(list,rows){
 const box=$('playerBox');
 if(box.parentElement!==list){list.replaceChildren(...rows);return}
 for(const child of [...list.children])if(child!==box)child.remove();
 const at=rows.findIndex(row=>row.getAttribute('aria-current')==='true');
 box.before(...rows.slice(0,at+1));box.after(...rows.slice(at+1));
}
function oneColumn(){const layout=document.querySelector('.watch-layout');layout.classList.remove('inline-player');const single=getComputedStyle(layout).gridTemplateColumns.trim().split(/\s+/).length===1;layout.classList.toggle('inline-player',!!inlineList);return single}
function playerInView(){const r=$('playerWrap').getBoundingClientRect();return r.bottom>0&&r.top<innerHeight}
function revealPlayer(){
 if(!current||isCinema())return;
 const box=$('playerBox'),row=inlineList&&box.previousElementSibling;
 if(!row){jumpTo('watchTitle');return}
 const top=document.querySelector('.topbar').getBoundingClientRect().bottom+8,nav=$('mainNav').getBoundingClientRect(),floor=nav.top>innerHeight/2?nav.top:innerHeight;
 const fits=$('cinema').getBoundingClientRect().bottom-row.getBoundingClientRect().top<=floor-top;
 window.scrollBy(0,(fits?row:box).getBoundingClientRect().top-top);
}
function chooseEpisode(list,i,compilation=null){
 leaveCinema();
 const place=oneColumn()?list:null;
 // Choosing the episode that is already playing only brings its player into view.
 if(hasPlayed&&!finished&&!playbackFailed&&place===inlineList&&i===index&&compilation?.videoId===currentCompilation?.videoId){revealPlayer();return}
 if(!finished)persist();
 placePlayer(place);
 loadEpisode(i,compilation);
 if(inlineList)$('playerBox').previousElementSibling?.focus({preventScroll:true});
 if(inlineList||!playerInView())revealPlayer();
}
function followEpisode(i){const follow=inlineList&&!isCinema()&&playerInView();loadEpisode(i);if(follow)revealPlayer()}
function stepEpisode(i){const moved=!!inlineList;placePlayer(null);loadEpisode(i);if(moved&&!playerInView())revealPlayer()}
function renderEpisodes(){const w=current,e=activeEntry(),label=currentCompilation?compilationLabel(e):displayedEpisodeNumber(e)+'화';$('jumpEpisodes').textContent=label+' · 전체 회차 보기 ('+w.episodes.length+'편)';$('cinemaTitle').textContent=displayName(w)+' · '+label;$('creator').replaceChildren(document.createTextNode('제작자: '),btn(w.creator,()=>go('creator',{creator:w.creator})),document.createTextNode(' · '+(workDescription(w)===workOverview(w)?[genreDisplayText(w),w.status,w.language].filter(Boolean).join(' · '):genreDisplayText(w)+' · '+workDescription(w))));showStory($('watchStory'),w);refreshReaction();if(!cinemaNearEnd)$('nextPrompt').hidden=true;$('watchTitle').textContent=displayName(w)+' · '+label+' '+displayName(e);syncTitle();$('originalVideoTitle').textContent='등록 원본 영상 제목: '+e.title;$('youtubeOriginalStats').replaceChildren(youtubeCountNode(e,true));$('sourceSynopsis').hidden=!w.sourceSynopsis;$('sourceSynopsisText').textContent=w.sourceSynopsis||'';showWorkRating(w.id);$('seasonLabel').textContent=w.season?'시즌 '+w.season:'';const members=groupMembers(w),seasonPanel=$('seasonPanel'),seasonButtons=$('seasonButtons');seasonPanel.hidden=members.length<2;seasonButtons.replaceChildren();if(members.length>1){$('seriesHeading').textContent=w.seriesTitle+' · '+members.length+'개 시즌';for(const x of members){const b=btn('시즌 '+x.season+' · '+x.episodes.length+'회',()=>{if(x.id!==current?.id)openWork(x)});b.setAttribute('aria-pressed',String(x.id===w.id));b.dataset.season=String(x.season);seasonButtons.append(b)}}$('relatedWorks').replaceChildren(...grouped(relatedWorks(w,catalog).filter(x=>!members.some(m=>m.id===x.id))).map(x=>card(x)));$('relatedPanel').hidden=!$('relatedWorks').children.length;$('prev').disabled=!!currentCompilation||index===0;const following=nextSeriesSeason(w,catalog);$('next').disabled=!!currentCompilation||(index===w.episodes.length-1&&!following);actionLabel('next',index===w.episodes.length-1&&following?'시즌 '+following.season+' 보기':'다음 회차');actionLabel('save',groupFavorite(w)?'찜 해제':'찜하기');$('save').setAttribute('aria-pressed',String(groupFavorite(w)));$('watchRights').href='/rights/?video='+encodeURIComponent(e.videoId);$('original').href='https://www.youtube.com/watch?v='+e.videoId+'&t='+(e.start||0)+'s';const coverage=episodeCoverage(w),done=w.episodes.filter(ep=>history[epKey(w,ep)]?.done).length;$('episodeCoverage').textContent='시청 완료 '+done+' / '+w.episodes.length+'회'+(coverage.known&&coverage.gaps.length?' · 아직 없는 회차 '+coverage.gaps.slice(0,12).join(', ')+'화'+(coverage.gaps.length>12?' 외':''):'');const compilationList=$('compilationList');const compilationRows=[];const alternatives=visibleCompilations(w);$('compilationPanel').hidden=!alternatives.length;for(const c of alternatives){const b=btn('',()=>chooseEpisode(compilationList,index,c));b.className='episode';b.dataset.compilation=c.videoId;b.setAttribute('aria-current',String(currentCompilation?.videoId===c.videoId));const info=node('span',undefined,'episode-copy');info.append(node('strong',compilationLabel(c)),node('span',c.title,'meta'),node('span',timeLabel(duration(c)),'meta'),youtubeCountNode(c));b.append(imageFor(c),info,node('span','▶','episode-play'));compilationRows.push(b)}fillEpisodeList(compilationList,compilationRows);const list=$('episodes'),rows=[];episodeTimeline(w,{reverse:$('reverse').checked}).forEach(row=>{if(row.kind==='gap'){const blank=node('div',undefined,'episode');blank.setAttribute('aria-disabled','true');blank.append(node('span','—','episode-placeholder'),node('span',row.number+'화 · 재생 불가 / 미등록','episode-copy'));rows.push(blank);return;}if(row.kind==='compilation'){const c=row.compilation,b=btn('',()=>chooseEpisode(list,index,c));b.className='episode';b.dataset.timelineCompilation=c.videoId;b.setAttribute('aria-current',String(currentCompilation?.videoId===c.videoId));const info=node('span',undefined,'episode-copy');info.append(node('strong',compilationLabel(c)),node('span',timeLabel(duration(c)),'meta'));b.append($('spoiler').checked?node('span','▶','episode-placeholder'):imageFor(c),info,node('span','▶','episode-play'));rows.push(b);return;}const i=row.index,ep=row.episode;const h=history[epKey(w,ep)];const b=btn('',()=>chooseEpisode(list,i));if(!$('spoiler').checked||i===index||h?.done)b.append(imageFor(ep));else b.append(node('span','▶','episode-placeholder'));const info=node('span',undefined,'episode-copy');info.append(node('strong',displayedEpisodeNumber(ep)+'화'+($('spoiler').checked&&i!==index&&!h?.done?'':' · '+displayName(ep))),node('span',[timeLabel(duration(ep)),h?.done?'시청 완료':h?'이어보기':''].filter(Boolean).join(' · '),'meta'));if(ep.externalOnly===true)info.append(node('span','YouTube에서 시청','external-video-badge'));info.append(youtubeCountNode(ep));b.append(info,node('span',ep.externalOnly===true?'↗':'▶','episode-play'));b.className='episode';b.setAttribute('aria-current',String(!currentCompilation&&i===index));rows.push(b)});fillEpisodeList(list,rows)}
async function loadEpisode(i,compilation=null){if(!current||!current.episodes[i]||compilation&&!visibleCompilations(current).some(c=>c.videoId===compilation.videoId))return;if(!finished)persist();version++;dispose();finished=false;index=i;currentCompilation=compilation;setSocialVideo(activeEntry().videoId);$('reportStatus').textContent='';$('reportConsent').checked=false;$('reportPanel').open=false;$('cinemaHint').textContent='';fitPlayer();renderEpisodes();const e=activeEntry();if(window.history.state?.sosoPlayer){
 window.history.replaceState({sosoPlayer:true,id:current.id,number:e.number,compilation:currentCompilation?.videoId},'');
}
updateViewerPage(viewerEpisodePath(current,e,currentCompilation),$('watchTitle').textContent,current.id,currentCompilation?null:e.number,currentCompilation?.videoId);const h=currentCompilation?null:history[epKey(current,e)],token=++version,start=h&&!h.done?Math.max(e.start||0,Math.min(h.time,(e.end||Infinity)-1)):e.start||0;if(e.externalOnly===true){showExternalVideo(e);return;}$('playerStatus').textContent='유튜브 플레이어 연결 중…';try{const YT=await getApi();if(token!==version||!current)return;player=new YT.Player('player',{videoId:e.videoId,playerVars:{playsinline:1,hl:'ko',autoplay:0,controls:1,start:Math.floor(start),origin:location.origin,...(e.end?{end:e.end}:{})},events:{onReady:()=>{if(token!==version||playbackFailed||hasPlayed)return;$('playerStatus').textContent='유튜브 플레이어의 ▶ 버튼을 눌러 시청하세요.';$('cinemaHint').textContent='제작자의 원본 영상 · 플레이어에서 직접 재생';},onError:ev=>{if(token!==version)return;playbackFailure(ev?.data)},onAutoplayBlocked:()=>{if(token!==version)return;cinemaPlaying=false;revealCinema(false);$('playerStatus').textContent='재생 버튼을 눌러 다음 회차를 시작하세요.';$('cinemaHint').textContent='영상의 재생 버튼을 눌러주세요.'},onStateChange:ev=>{if(token!==version||playbackFailed)return;updateCinemaPlayback(ev.data===YT.PlayerState.PLAYING);if(ev.data===YT.PlayerState.ENDED&&!finished){completeEpisode()}else if(ev.data===YT.PlayerState.PAUSED&&!finished)persist()}}});ticker=setInterval(()=>{if(token!==version||finished||playbackFailed)return;try{const playing=player?.getPlayerState?.()===YT.PlayerState.PLAYING;sampleLocalWatch(playing);updateCinemaPlayback(playing);if(playing){const duration=e.end||player.getDuration();const t=player.getCurrentTime();if(e.end&&t>=e.end){completeEpisode();return}showNext(duration>0?Math.max(0,duration-t):Infinity);persist(false,false)}}catch{}},1000)}catch{if(token!==version||!current)return;playbackFailure()}}
function completeEpisode(){if(!current||finished||playbackFailed||!hasPlayed)return;if(!currentCompilation)trackViewer('episode_complete',current.id);persist(true);finished=true;updateCinemaPlayback(false);renderEpisodes();showNext(0);if(!currentCompilation&&$('auto').checked&&index+1<current.episodes.length)followEpisode(index+1);else if(activeEntry().end){try{player?.pauseVideo?.()}catch{}}}
function closeWatch(skipPage=false){leaveCinema();if(!finished)persist();version++;dispose();placePlayer(null);setSocialVideo('');showWorkRating(null);current=null;currentCompilation=null;refreshReaction();$('ytSocial').open=false;$('watch').hidden=true;document.body.classList.remove('watching');$('listing').hidden=false;document.querySelector('.intro').hidden=false;render();if(skipPage!==true)updateViewerPage(viewerTabPath(tab),tab==='my'?'마이페이지':'소소킹',null);window.scrollTo(0,scroll);{const origin=watchOrigin?.id?$(watchOrigin.id):watchOrigin?.work?[...document.querySelectorAll('.work')].find(x=>x.dataset.work===watchOrigin.work&&x.dataset.episode===watchOrigin.episode):watchOrigin?.hero?$('hero').querySelector('.primary'):null;((origin?.getClientRects().length?origin:null)||$('mainContent')).focus({preventScroll:true})}}
$('reportPlayback').onclick=()=>{
 $('reportPanel').open=true;
 $('reportKind').value='report_playback';
 jumpTo('reportKind');
};
$('jumpEpisodes').onclick=()=>jumpTo('episodePanel');
$('jumpPlayer').onclick=revealPlayer;
function jumpTo(id){
 $(id).focus({preventScroll:true});
 $(id).scrollIntoView({block:'start'});
}
// The skip link only moves focus; a new browser entry here would close the player.
document.querySelector('.skip-link').onclick=e=>{e.preventDefault();$('mainContent').focus()};
window.addEventListener('popstate',({state})=>{
 if(!state?.sosoPlayer){
  if(state?.sosoList&&(!current||tab!==state.tab||creatorFilter!==state.creator)){
   go(state.tab,{creator:state.creator,restore:state});
   return;
  }
  if(current){
   closeWatch(true);
   if(location.search.includes('work='))showSharedWork();
   updateViewerPage(location.pathname+location.search,'소소킹',null);
  }
  return;
 }
 const work=catalog.find(w=>w.id===state.id);
 if(!work)return;
 const compilation=visibleCompilations(work).find(c=>c.videoId===state.compilation);
 const selected=work.episodes.findIndex(e=>e.number===state.number);
 if(state.compilation?!compilation:selected<0)return;
 restoringWatch=true;
 try{openWork(work,compilation?0:selected,compilation)}finally{restoringWatch=false}
});
$('back').onclick=()=>window.history.state?.sosoPlayer?window.history.back():closeWatch();
$('prev').onclick=()=>stepEpisode(index-1);$('next').onclick=()=>{if(!current||currentCompilation)return;if(index+1<current.episodes.length)stepEpisode(index+1);else{const next=nextSeriesSeason(current,catalog);if(next)openWork(next)}};$('reverse').onchange=()=>current&&renderEpisodes();$('save').onclick=()=>{if(!current)return;toggleFavorite(current);renderEpisodes()};$('auto').checked=read('auto',true);$('auto').onchange=()=>write('auto',$('auto').checked);$('search').oninput=render;$('statusFilter').onchange=render;$('timeFilter').onchange=render;for(const id of ['episodeFilter','runtimeFilter','yearFilter','sortFilter'])$(id).onchange=render;document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>go(b.dataset.tab));document.querySelectorAll('[data-budget]').forEach(b=>b.onclick=()=>{timeBudget=Number(b.dataset.budget);budgetIndex=0;budgetSignature='';budgetCards=[];renderBinge(true)});$('calendarPrev').onclick=()=>moveMonth(-1);$('calendarNext').onclick=()=>moveMonth(1);$('calendarSaved').onchange=()=>{calendarSaved=$('calendarSaved').checked;renderBinge(false)};$('resetLocalReport').onclick=()=>{if(confirm('이 기기의 측정 시청시간과 선호 분류를 초기화할까요? 찜과 이어보기는 유지됩니다.')){watchDays={};preferredGenres=[];write('watchDays',watchDays);write('preferredGenres',preferredGenres);render()}};$('topSearch').onclick=()=>go('search');window.addEventListener('pagehide',()=>{if(!finished)persist();flushLocalWatch()});document.addEventListener('visibilitychange',()=>{flushLocalWatch()});
$('spoiler').checked=read('spoiler',false);$('spoiler').onchange=()=>{write('spoiler',$('spoiler').checked);if(current)renderEpisodes()};
$('randomPick').onclick=()=>{const list=catalog.filter(matches);if(list.length)openWork(list[Math.floor(Math.random()*list.length)]);else $('notice').textContent='조건에 맞는 작품이 없습니다.'};
$('shareWork').onclick=async()=>{if(!current)return;let known=[];try{known=JSON.parse($('seoRoutes')?.textContent||'{}').works||[]}catch{}const url=currentCompilation?location.origin+'/?work='+encodeURIComponent(current.id)+'&compilation='+encodeURIComponent(currentCompilation.videoId):shareUrl(location.origin,current,current.episodes[index],known);try{if(navigator.share)await navigator.share({title:current.title+' · '+activeEntry().title,text:current.description?.slice(0,120)||'',url});else{await navigator.clipboard.writeText(url);$('playerStatus').textContent='공유 링크를 복사했습니다.'}}catch(e){if(e.name!=='AbortError')$('playerStatus').textContent='공유할 수 없습니다. 원본 링크를 이용하거나 다시 시도해주세요.'}};
function localLibrary(){return cleanLibrary({saved,history,followedCreators,preferredGenres,favoriteSeen,watchDays})}
function applyLibrary(data,{merge=false}={}){const next=merge?mergeLibrary(localLibrary(),data):cleanLibrary(data);saved=next.saved;history=reconcileHistory(catalog,next.history);if(next.followedCreators!==undefined)followedCreators=next.followedCreators;if(next.preferredGenres!==undefined)preferredGenres=limitedClassifications(next.preferredGenres);if(next.favoriteSeen!==undefined)favoriteSeen=next.favoriteSeen;if(next.watchDays!==undefined)watchDays=next.watchDays;for(const [k,v] of Object.entries({history,followedCreators,preferredGenres,watchDays}))write(k,v);saveFavorites();if(current)renderEpisodes();else render()}
$('exportHistory').onclick=()=>{const a=node('a');a.href=URL.createObjectURL(new Blob([JSON.stringify({version:2,...localLibrary()})],{type:'application/json'}));a.download='sosoking-viewing-backup.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);$('backupStatus').textContent='백업 파일을 안전한 곳에 보관하세요.'};
$('importHistory').onclick=()=>$('historyFile').click();$('historyFile').onchange=async()=>{const f=$('historyFile').files[0];if(!f)return;try{if(f.size>1000000)throw Error();const x=JSON.parse(await f.text());if(![1,2].includes(x.version)||!Array.isArray(x.saved)||!x.history||typeof x.history!=='object'||Array.isArray(x.history))throw Error();if(!confirm('백업 파일의 기록을 현재 기기 기록과 합칠까요?'))return;applyLibrary(x,{merge:true});$('backupStatus').textContent='개인 공간 기록을 복원했습니다.'}catch{$('backupStatus').textContent='올바른 소소킹 백업 파일인지 확인하세요.'}finally{$('historyFile').value=''}};

let installEvent;window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;$('installApp').hidden=false});$('installApp').onclick=async()=>{if(installEvent){await installEvent.prompt();installEvent=null;$('installApp').hidden=true}};
let catalogSignature='',catalogReady=false,catalogLoadToken=0,lastManualRefresh=0;
// A shared link starts its episode once. Back then shows the home screen, and a
// link whose episode is no longer public keeps the explanatory prompt below.
let sharedLinkPending=new URLSearchParams(location.search).has('work');
function openSharedWork(linked,i,compilation){
 const reload=window.history.state?.sosoPlayer===true;
 if(!reload)window.history.replaceState(null,'',viewerTabPath(tab));
 restoringWatch=reload;
 try{openWork(linked,i<0?null:i,compilation)}finally{restoringWatch=false}
}
function showSharedWork(){
 if(current)return;
 const params=new URLSearchParams(location.search),id=params.get('work');if(!id)return;
 const linked=catalog.find(w=>w.id===id);
 if(!linked){$('notice').textContent='공유된 작품이 현재 공개 목록에 없습니다.';return;}
 if($('notice').textContent.startsWith('공유된 작품'))$('notice').textContent='';
 const i=sharedEpisodeIndex(linked.episodes,params);const sharedCompilation=visibleCompilations(linked).find(c=>c.videoId===params.get('compilation'));
 const missing=params.has('compilation')?!sharedCompilation:(params.has('source')||params.has('ep'))&&i<0;
 if(sharedLinkPending){sharedLinkPending=false;if(!missing){openSharedWork(linked,i,sharedCompilation||null);return}}
 const prompt=node('section',undefined,'shared-link');prompt.append(node('h2','공유된 작품 · '+linked.title));
 if(params.has('compilation')&&!sharedCompilation){
  prompt.append(node('p','공유된 몰아보기 영상은 현재 공개 목록에 없습니다.','meta'));
 }else if(params.has('source')&&i<0){
  prompt.append(node('p','공유된 원본 회차는 현재 공개 목록에 없습니다.','meta'));
 }else{
  if(params.has('ep')&&i<0)prompt.append(node('p','요청한 회차는 현재 공개 목록에 없습니다. 작품에서 다른 회차를 선택할 수 있습니다.','meta'));
  prompt.append(btn(sharedCompilation?'▶ 공유 몰아보기':i>=0?'▶ 공유 회차 시청하기':'▶ 작품 보기',()=>openWork(linked,i<0?null:i,sharedCompilation||null)));
 }
 $('listing').prepend(prompt);
}
// Refreshing the list must not drop the notice about a shared link.
function renderList(){render();showSharedWork()}
function applyCatalog(data,{authoritative=true}={}){
 if(!Array.isArray(data))return false;
 const next=data.filter(w=>w&&w.hidden!==true&&typeof w.id==='string'&&typeof w.title==='string'&&typeof w.genre==='string'&&Array.isArray(w.episodes)&&w.episodes.length&&w.episodes.every(e=>e&&validId(e.videoId)&&Number.isInteger(e.number)&&typeof e.title==='string'));
 const signature=JSON.stringify(next);if(catalogReady&&signature===catalogSignature){if(authoritative){history=reconcileHistory(catalog,history);write('history',history);saveFavorites();}return true;}
 const playingWork=current?.id,playingEntry=current?episodeFingerprint(activeEntry()):null,playingCompilation=currentCompilation?.videoId,wasExternal=activeEntry()?.externalOnly===true;
 catalog=next;catalogSignature=signature;catalogReady=true;const yearSelect=$('yearFilter'),oldYear=yearSelect.value;const years=[...new Set(catalog.flatMap(w=>w.episodes.map(e=>e.publishedAt||'')).filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)).map(x=>x.slice(0,4)))].sort().reverse();yearSelect.replaceChildren(new Option('전체',''),...years.map(y=>new Option(y,y)));yearSelect.value=years.includes(oldYear)?oldYear:'';endLoading();$('catalogLoading').hidden=true;
 if($('notice').textContent.startsWith('작품 목록을 불러오지 못했습니다.'))$('notice').textContent='';
 if(authoritative){history=reconcileHistory(catalog,history);write('history',history);saveFavorites();}
 renderClassificationFilters();
 if(current){
  const updated=catalog.find(w=>w.id===playingWork),updatedCompilation=playingCompilation&&visibleCompilations(updated).find(c=>c.videoId===playingCompilation),updatedIndex=playingCompilation?(updatedCompilation?Math.min(index,updated.episodes.length-1):-1):(updated?.episodes.findIndex(e=>episodeFingerprint(e)===playingEntry)??-1);
  if(!updated||updatedIndex<0){closeWatch();$('notice').textContent='공개 목록이 변경되어 재생을 종료했습니다. 다른 작품이나 회차를 선택해주세요.';}
  else{current=updated;currentCompilation=updatedCompilation||null;index=updatedIndex;if(wasExternal!==(activeEntry()?.externalOnly===true))loadEpisode(index,currentCompilation);else renderEpisodes();}
 }else renderList();
 return true;
}
installMemberExperience(localLibrary,data=>applyLibrary(data));
installQuickEditor(()=>current,items=>{catalogLoadToken++;applyCatalog(items);$('notice').textContent='관리자 변경사항을 공개 반영했습니다.'},()=>catalog);
const narrowClasses=matchMedia('(max-width: 640px)');
function renderClassificationFilters(){
 classOptions=secondaryGenreOptions(catalog);
 selectedClasses=limitedClassifications(selectedClasses.filter(t=>classOptions.some(x=>x.label===t))).slice(0,1);
 const all=btn('전체',()=>{selectedClasses=[];render()});
 all.dataset.classification='';
 const choices=classOptions.map(({label,name})=>{
  const choice=btn(name||label,()=>{
   selectedClasses=selectedClasses.includes(label)?[]:[label];
   render();
  });
  choice.dataset.classification=label;
  return choice;
 });
 $('genres').replaceChildren(all,...choices);
 syncClassificationFilters();
}
function syncClassificationFilters(){
 const limit=narrowClasses.matches?6:10,more=$('classMore');
 more.hidden=classOptions.length<=limit;
 more.textContent=showAllClasses?'접기':'더보기';
 more.setAttribute('aria-expanded',String(showAllClasses));
 $('classHint').textContent=selectedClasses.length?'선택한 장르만 표시':'장르 1개 선택';
 for(const [i,b] of [...$('genres').children].entries()){
  const t=b.dataset.classification,active=t?selectedClasses.includes(t):!selectedClasses.length;
  b.setAttribute('aria-pressed',String(active));
  b.hidden=!showAllClasses&&i>limit&&!active;
 }
}
$('classMore').onclick=()=>{showAllClasses=!showAllClasses;syncClassificationFilters()};
narrowClasses.addEventListener('change',syncClassificationFilters);
renderClassificationFilters();

let publicCloud;const cloudClient=()=>publicCloud??=import('/cloud-catalog.js').catch(error=>{publicCloud=null;throw error});
// Local copies are provisional. A slow authoritative response still replaces them.
const productionCatalog=document.documentElement.dataset.liveCatalog==='required';
const cachedCatalog=productionCatalog?null:cachedRecord(CATALOG_CACHE,24*3600000)?.value;
if(Array.isArray(cachedCatalog))applyCatalog(cachedCatalog,{authoritative:false});
const bootToken=++catalogLoadToken;
let genreSettingsSignature,genreSettingsRequest=0,lastGenreSettingsCheck=0;
function refreshGenreSettings(force=false,first=null){
 const token=++genreSettingsRequest;lastGenreSettingsCheck=Date.now();
 return (first||cloudClient().then(m=>m.readGenreSettings?.({force}))).then(rows=>{
  if(token!==genreSettingsRequest||rows===undefined)return;
  const signature=JSON.stringify(rows);if(signature===genreSettingsSignature)return;
  setGenreSettings(rows);genreSettingsSignature=signature;renderClassificationFilters();
  if(catalogReady&&!current)renderList();
 }).catch(()=>{});
}
// Live genre changes need the full database client, so only visitors who stay download it.
let genreWatchStarted=false;
if(productionCatalog)setTimeout(()=>void cloudClient().then(m=>m.watchGenreSettings?.(rows=>{
 const signature=JSON.stringify(rows),changed=genreSettingsSignature!==signature;
 genreSettingsRequest++;
 if(changed){
  setGenreSettings(rows);genreSettingsSignature=signature;renderClassificationFilters();
  if(catalogReady&&!current)renderList();
  if(genreWatchStarted||rows!==null){
   const token=++catalogLoadToken;
   void m.readFreshGenreCatalog().then(data=>{if(token===catalogLoadToken&&Array.isArray(data))applyCatalog(data)}).catch(()=>{});
  }
 }
 genreWatchStarted=true;
})).catch(()=>{}),30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastGenreSettingsCheck>=300000)void refreshGenreSettings()});
// Draw the first screen once: statistics and genre names that arrive together with the list join it.
const firstExtras=Promise.all([refreshRecommendations(false,firstRecommendations),refreshGenreSettings(false,firstGenreSettings)]);
const onlineData=firstCatalog.then(async data=>{await Promise.race([firstExtras,new Promise(resolve=>setTimeout(resolve,400))]);return data});
// A shared episode also needs the YouTube player; fetch it while the list is on its way.
if(new URLSearchParams(location.search).has('work'))getApi().catch(()=>{});
let liveApplied=false;
onlineData.then(data=>{if(bootToken===catalogLoadToken&&Array.isArray(data)){liveApplied=true;applyCatalog(data)}});
void (async()=>{try{
 const staticData=productionCatalog?Promise.resolve(null):fetch('/catalog.json',{cache:'no-cache',signal:AbortSignal.timeout(10000)}).then(r=>{if(!r.ok)throw Error('catalog');return r.json()}).catch(()=>null);
 let timer;await Promise.race([onlineData,new Promise(resolve=>{timer=setTimeout(resolve,productionCatalog?15000:3500)})]);clearTimeout(timer);
 if(!liveApplied&&!catalogReady&&bootToken===catalogLoadToken){const fallback=await staticData;if(!liveApplied&&!catalogReady&&bootToken===catalogLoadToken)applyCatalog(fallback,{authoritative:false});}
 if(!catalogReady)throw Error('catalog');
}catch{if(!catalogReady){endLoading();$('catalogLoading').replaceChildren(node('strong','작품을 불러오지 못했어요'),node('p','연결 상태를 확인한 뒤 다시 시도해주세요.'),btn('다시 시도',()=>$('refreshCatalog').click()));$('notice').textContent='작품 목록을 불러오지 못했습니다. 연결 상태를 확인해 주세요.';}}})();
$('refreshCatalog').onclick=async()=>{
 const b=$('refreshCatalog'),status=$('catalogRefreshStatus');if(b.disabled)return;
 if(Date.now()-lastManualRefresh<60000){status.textContent='방금 확인한 목록입니다. 잠시 후 다시 확인해주세요.';return;}
 const token=++catalogLoadToken;lastManualRefresh=Date.now();b.disabled=true;status.textContent='최신 목록 확인 중…';
 try{
  const m=await cloudClient();const data=await m.readPublicCatalog({force:true});
  if(token!==catalogLoadToken)return;if(!Array.isArray(data))throw Error('catalog');
  applyCatalog(data);status.textContent='최신 목록을 확인했습니다.';
  void refreshRecommendations(true);void refreshGenreSettings(true);
 }catch{status.textContent='최신 목록을 확인하지 못했습니다. 연결 상태를 확인해주세요.';}finally{b.disabled=false;}
};
window.addEventListener('storage',e=>{if(e.key===RECOMMENDATIONS_CACHE){const row=cachedRecord(RECOMMENDATIONS_CACHE,RECOMMENDATIONS_TTL);if(row?.value){acceptRecommendations(row.value);if(catalogReady&&!current)renderList()}else if(Date.now()-lastRecommendationCheck>=5*60000)void refreshRecommendations();return;}if(e.key!==CATALOG_CACHE)return;const row=cachedRecord(CATALOG_CACHE,productionCatalog?5*60000:24*3600000);if(row&&Array.isArray(row.value)){catalogLoadToken++;applyCatalog(row.value);$('catalogRefreshStatus').textContent='다른 탭에서 갱신한 최신 목록을 반영했습니다.'}});
if(productionCatalog){let liveCheckBusy=false;setInterval(async()=>{if(document.hidden||!current||liveCheckBusy)return;liveCheckBusy=true;const token=catalogLoadToken;try{const data=await (await cloudClient()).readPublicCatalog({force:true});if(token!==catalogLoadToken)return;if(!Array.isArray(data))throw Error('catalog');applyCatalog(data)}catch{if(token===catalogLoadToken&&current){closeWatch();$('notice').textContent='공개 상태를 확인할 수 없어 재생을 중지했습니다. 최신 목록을 확인해주세요.'}}finally{liveCheckBusy=false}},5*60000)}
setInterval(()=>{if(!document.hidden){const missing=!!document.querySelector('.youtube-counts.counts-pending');if(Date.now()-lastRecommendationCheck>=(missing?10*60000:RECOMMENDATIONS_TTL))void refreshRecommendations(missing);}if(youtubeIndex.at&&Date.now()-youtubeIndex.at>=YOUTUBE_STATS_MAX_AGE){youtubeIndex=youtubeStatsIndex(null);refreshYoutubeCounts();if(!current&&['ytViews','ytLikes'].includes($('sortFilter').value))render()}const list=recommendedWorks();if(!heroPaused&&!current&&tab==='home'&&!selectedClasses.length&&!document.hidden&&!catalog.some(w=>w.featuredFixed)&&list.length>1&&!$('hero').matches(':hover')&&!$('hero').contains(document.activeElement)&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){heroIndex=(heroIndex+1)%list.length;hero(list[heroIndex])}},12000);

function showNext(remaining){const next=currentCompilation?null:current?.episodes[index+1],season=!currentCompilation&&current&&!next?nextSeriesSeason(current,catalog):null,b=$('nextPrompt');b.hidden=(!next&&!season)||!Number.isFinite(remaining)||remaining>20;const near=!b.hidden;if(near)b.textContent=(next?'다음 '+displayedEpisodeNumber(next)+'화 ▶':'시즌 '+season.season+' 보기 ▶')+(remaining>0?' · '+Math.ceil(remaining)+'초':'');if(near!==cinemaNearEnd){cinemaNearEnd=near;revealCinema(!near)}}
// The player frame follows the original: upright videos get an upright frame.
function isVertical(){return !!current&&verticalOriginals.has(activeEntry()?.videoId)}
function fitPlayer(){$('cinema').classList.toggle('vertical-video',isVertical())}
function isCinema(){return document.fullscreenElement===$('cinema')||$('cinema').classList.contains('cinema-fallback')}
async function enterCinema(){const el=$('cinema');if(isCinema()||!current)return;const request=++cinemaRequest;try{if(!el.requestFullscreen)throw Error('unsupported');await el.requestFullscreen();if(request!==cinemaRequest||!current){if(document.fullscreenElement===el)await document.exitFullscreen().catch(()=>{});return}try{if(matchMedia('(pointer:coarse)').matches)await screen.orientation?.lock?.(isVertical()?'portrait':'landscape');if(request!==cinemaRequest||!current)screen.orientation?.unlock?.()}catch{} }catch{if(!current||request!==cinemaRequest)return;el.classList.add('cinema-fallback');document.body.classList.add('cinema-open');$('cinemaHint').textContent=cinemaPlaying||isVertical()||matchMedia('(orientation:landscape)').matches?'':'가로로 돌리면 더 넓게 시청할 수 있습니다.'}syncCinema()}
function syncCinema(){actionLabel('full',isCinema()?'극장 모드 종료':'극장 모드');$('full').setAttribute('aria-pressed',String(isCinema()));if(!isCinema()){try{screen.orientation?.unlock?.()}catch{}revealCinema(false);if(inlineList)requestAnimationFrame(()=>{if(current&&inlineList&&!playerInView())revealPlayer()})}else revealCinema(true,800)}
function leaveCinema(){autoLandscape=false;cinemaRequest++;revealCinema(false);if(document.fullscreenElement===$('cinema'))document.exitFullscreen?.().catch(()=>{});$('cinema').classList.remove('cinema-fallback');document.body.classList.remove('cinema-open');syncCinema()}
$('retryVideo').onclick=()=>loadEpisode(index,currentCompilation);$('skipFailed').onclick=()=>{if(current&&index+1<current.episodes.length)followEpisode(index+1)};$('full').onclick=()=>{if(isCinema()){landscapeDismissed=true;leaveCinema()}else enterCinema()};$('nextPrompt').onclick=()=>{if(!current||currentCompilation)return;if(index+1<current.episodes.length)followEpisode(index+1);else{const next=nextSeriesSeason(current,catalog);if(next)openWork(next)}};
function syncLandscape(){if(!landscapeWatch.matches){landscapeDismissed=false;if(autoLandscape)leaveCinema();return}if(!current||landscapeDismissed||isCinema()||document.fullscreenElement||$('playerWrap').classList.contains('external-video'))return;autoLandscape=true;$('cinema').classList.add('cinema-fallback');document.body.classList.add('cinema-open');$('cinemaHint').textContent='';syncCinema()}
landscapeWatch.addEventListener('change',syncLandscape);
document.addEventListener('fullscreenchange',syncCinema);document.addEventListener('keydown',e=>{if(e.key==='Escape'&&isCinema()){landscapeDismissed=true;leaveCinema()}});

/* Only controls owned by this site are hidden. Never cover the YouTube iframe.
   Pointer events inside the cross-origin player are not observable; pausing
   through its native controls restores the site menu via the player API. */
var cinemaPlaying=false,cinemaNearEnd=false,cinemaHideTimer=null;
function revealCinema(arm=true,delay=3000){clearTimeout(cinemaHideTimer);cinemaHideTimer=null;$('cinema').classList.remove('controls-hidden');if(arm&&isCinema()&&cinemaPlaying&&!cinemaNearEnd&&!finished&&!$('cinemaHint').textContent){cinemaHideTimer=setTimeout(()=>{if(!isCinema()||!cinemaPlaying||cinemaNearEnd||finished||$('cinemaHint').textContent)return;if($('cinemaBar').contains(document.activeElement)){const focused=document.activeElement;if(focused?.matches(':focus-visible'))return;focused?.blur()}$('cinema').classList.add('controls-hidden');},delay)}}
function updateCinemaPlayback(playing){if(playing&&!hasPlayed){hasPlayed=true;refreshReaction()}if(playing===cinemaPlaying)return;cinemaPlaying=playing;if(playing){$('retryVideo').hidden=true;$('skipFailed').hidden=true;$('playbackFallback').hidden=true;$('cinemaHint').textContent='';$('playerStatus').textContent=''}revealCinema(playing,800)}
$('cinemaBar').addEventListener('pointerdown',()=>revealCinema());
$('cinema').addEventListener('pointermove',e=>{if(e.pointerType==='mouse'&&!$('playerWrap').contains(e.target))revealCinema()});
$('cinemaBar').addEventListener('focusout',()=>queueMicrotask(()=>{if(!$('cinemaBar').contains(document.activeElement))revealCinema()}));
document.addEventListener('keydown',e=>{if(isCinema()&&e.key!=='Escape')revealCinema()});

function analyticsLabel(){const b=$('analyticsToggle');b.textContent=analyticsConsent?'선택적 이용 통계 끄기':'선택적 이용 통계 허용';b.setAttribute('aria-pressed',String(analyticsConsent))}
const pageViews=createPageViewTracker();let activeView={path:viewerTabPath(tab),title:'소소킹',workId:null};
function updateViewerPage(path,title,workId,episode,compilation){if(!path)return;activeView={path,title,workId,episode,compilation};try{if(location.pathname+location.search!==path)window.history.replaceState(window.history.state,'',path)}catch{}if(analyticsConsent)recordCurrentPage()}
function recordCurrentPage(){if(!analyticsConsent||!pageViews.next(activeView.path))return;const view={...activeView};void trackViewer('page_view',view.workId,{page_location:location.origin+view.path,page_title:view.title,...(Number.isInteger(view.episode)?{episode_number:view.episode}:{}),...(view.compilation?{compilation_id:view.compilation}:{})});if(view.workId)void trackViewer('episode_view',view.workId,{... (Number.isInteger(view.episode)?{episode_number:view.episode}:{}),...(view.compilation?{compilation_id:view.compilation}:{})})}
async function trackViewer(event,workId,params){if(!analyticsConsent)return;try{viewerAnalytics??=import('/viewer-analytics.js');const m=await viewerAnalytics;if(analyticsConsent)await m.recordViewer(event,workId,()=>analyticsConsent,params)}catch{}}
async function syncViewerStats(){refreshReaction();const stamp=++statsEpoch;try{if(analyticsConsent){viewerStats??=import('/viewer-stats.js');const m=await viewerStats;if(stamp===statsEpoch&&analyticsConsent)await m.startViewerStats(()=>({playing:!!current&&!finished&&cinemaPlaying,workId:current?.id}),()=>analyticsConsent&&stamp===statsEpoch)}else if(viewerStats){const m=await viewerStats;if(stamp===statsEpoch&&!analyticsConsent)await m.stopViewerStats()}}catch{}}
$('analyticsToggle').onclick=async()=>{analyticsConsent=!analyticsConsent;pageViews.reset();write('analyticsConsent',analyticsConsent);analyticsLabel();syncViewerStats();if(analyticsConsent){trackViewer('viewer_opt_in');recordCurrentPage()}else if(viewerAnalytics){try{(await viewerAnalytics).disableViewer()}catch{}}};
window.addEventListener('storage',async e=>{if(e.key!=='sosoking.flix.analyticsConsent'&&e.key!==null)return;const allowed=read('analyticsConsent',false)===true;if(allowed===analyticsConsent)return;analyticsConsent=allowed;pageViews.reset();analyticsLabel();syncViewerStats();if(allowed)recordCurrentPage();if(!allowed&&viewerAnalytics){try{(await viewerAnalytics).disableViewer()}catch{}}});
analyticsLabel();if(analyticsConsent){syncViewerStats();trackViewer('viewer_open');recordCurrentPage();}

$('reportForm').onsubmit=async e=>{e.preventDefault();if(!current)return;const video=activeEntry().videoId,button=$('reportSend'),status=$('reportStatus');button.disabled=true;try{if(!$('reportConsent').checked)throw Error('개인정보 저장 동의가 필요합니다.');const m=await import('/intake-client.js');await m.submitWork(video,$('reportKind').value);status.textContent=$('reportKind').value==='report_rights'?'접수 완료. 대상 작품은 보통 하루 안에 임시로 숨기고 관리자가 확인합니다. 일부는 관리자 확인 후 처리합니다.':'접수 완료. 관리자가 확인합니다.';$('reportConsent').checked=false}catch(e){status.textContent=e.message?.includes('하루')||e.message?.includes('동의')?e.message:'신고를 접수하지 못했습니다. 다시 시도해주세요.'}finally{button.disabled=false}};
$('submitWorkForm').onsubmit=async e=>{e.preventDefault();const b=$('submitWorkButton'),status=$('submitWorkStatus');b.disabled=true;try{const id=submissionVideoId($('submitLink').value);if(catalog.some(w=>w.episodes.some(x=>x.videoId===id)))throw Error('이미 공개된 영상입니다.');if(!$('submitConsent').checked)throw Error('개인정보 저장 동의가 필요합니다.');status.textContent='검토 요청 전송 중…';const m=await import('/intake-client.js');await m.submitWork(id,$('submitKind').value);status.textContent=$('submitKind').value==='creator'?'접수 완료. 운영자가 이 영상에 확인 댓글을 남기면 영상을 올린 채널 계정으로 답글을 달아 주세요.':'접수 완료. 관리자 검토 후 등록될 수 있습니다.';$('submitLink').value='';$('submitConsent').checked=false}catch(e){status.textContent=e.message?.includes('하루')||e.message?.includes('이미')||e.message?.includes('주소')||e.message?.includes('동의')?e.message:'접수할 수 없습니다. 잠시 후 다시 시도해주세요.'}finally{b.disabled=false}};

let pushConfig=null;fetch('/push-config.json',{cache:'no-cache'}).then(r=>r.ok?r.json():null).then(x=>{if(x?.enabled&&x.vapidKey&&'Notification' in window&&'serviceWorker' in navigator){pushConfig=x;$('pushPanel').hidden=false}}).catch(()=>{});$('pushEnable').onclick=async()=>{if(!pushConfig)return;const b=$('pushEnable'),s=$('pushStatus');if(!saved.length){s.textContent='먼저 작품을 찜해주세요.';return}b.disabled=true;try{if(await Notification.requestPermission()!=='granted')throw Error('브라우저 알림 권한이 거부되었습니다.');s.textContent='알림 신청 중…';const m=await import('/push-client.js');await m.subscribePush(catalog,saved,pushConfig.vapidKey);s.textContent='알림 신청 완료. 찜 변경 시 다시 동기화해주세요.'}catch(e){s.textContent=e.message||'알림 신청 실패'}finally{b.disabled=false}};$('pushDisable').onclick=async()=>{const b=$('pushDisable');b.disabled=true;try{const m=await import('/push-client.js');const all=await m.unsubscribePush();$('pushStatus').textContent=all?'알림 해제 완료':'일부 해제 완료. 브라우저 알림 권한도 차단해주세요.'}catch(e){$('pushStatus').textContent=e.message||'알림 해제 실패'}finally{b.disabled=false}};
