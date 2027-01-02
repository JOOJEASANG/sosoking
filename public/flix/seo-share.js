import {entrySource,matchesInitials} from './discovery-core.js?v=discovery20';
// Only with pre-existing analytics consent, carry a coarse external entry category across internal SEO links.
try{if(JSON.parse(localStorage.getItem('sosoking.flix.analyticsConsent')||'false')===true){const source=entrySource(document.referrer,location.href);if(source!=='internal')sessionStorage.setItem('sosoking.entrySource',JSON.stringify({source,at:Date.now()}))}else sessionStorage.removeItem('sosoking.entrySource')}catch{}
const p=new URLSearchParams(location.search),ep=p.get('ep'),play=document.getElementById('seoPlay');
if(play&&/^[1-9]\d{0,4}$/.test(ep||'')){
 const href=new URL(play.href,location.origin),work=href.searchParams.get('work');
 if(href.origin===location.origin&&href.pathname==='/'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(work||'')){
  const source=p.get('source');
  const row=[...document.querySelectorAll('[data-episode]')].find(el=>source===null?el.dataset.episode===ep:el.dataset.episodeSource===source);
  href.searchParams.set('ep',row?.dataset.episode||ep);
  if(source!==null)href.searchParams.set('source',source);
  const scene=/^[1-9]\d{0,4}$/.test(p.get('t')||'')?Number(p.get('t')):0;if(scene)href.searchParams.set('t',String(scene));
  play.href=href.href;
  play.textContent=row?(row.dataset.displayNumber===''?'':'공유된 '+(row.dataset.displayNumber||row.dataset.episode)+'회차 ')+(scene?'장면부터 ':'')+'시청하기':'공유 회차 최신 등록 상태 확인';
  if(row){row.classList.add('shared-episode');row.setAttribute('aria-current','true')}
  const latest=document.querySelector('#seoWorkUnavailable a');
  if(latest)latest.href=href.href;
 }
}

// Search the already rendered, crawlable catalog without database reads.
import {showStory} from './creator-display.js';
import {detailIntroduction,confirmedSynopsis} from './work-information.js';
import {genreDisplayText,isSingleFilm,classificationName,hasClassification} from './classification.js';
import {isCurrentDetail,isCurrentEpisode} from './publication-view.js';
import {numberFromTitles} from './curation-core.js';
const search=document.getElementById('discoverySearch');if(search){const cards=[...document.querySelectorAll('[data-discovery-card]')],count=document.getElementById('discoveryCount'),empty=document.getElementById('discoveryEmpty');const apply=()=>{const q=classificationName(search.value).toLocaleLowerCase('ko');let n=0;for(const card of cards){card.hidden=card.dataset.unpublished==='true'||!(card.textContent.normalize('NFKC').toLocaleLowerCase('ko').includes(q)||matchesInitials(search.value,[card.querySelector('strong')?.textContent]));if(!card.hidden)n++}count.textContent=n+'개';empty.hidden=n!==0||!q};search.addEventListener('input',apply);}

// The static SEO document remains crawlable; visible genre metadata uses the
// same five-minute shared public catalog as the viewer, not a separate API.
import {cachedRecord,CATALOG_CACHE,CATALOG_TTL} from './data-cache.js';
const workNodes=[...document.querySelectorAll('[data-work-id]')],collectionGenre=document.querySelector('[data-seo-genre]')?.dataset.seoGenre,collectionType=document.querySelector('[data-seo-type]')?.dataset.seoType;
let refreshToken=0,lastCheck=0,detailChecked=false;
const gatedDetail=document.documentElement.dataset.liveCatalog==='required'&&!!document.getElementById('seoWorkContent');
function setOriginalLinks(valid){for(const a of document.querySelectorAll('#seoWorkContent a[data-verified-href]')){if(valid){a.href=a.dataset.verifiedHref;a.removeAttribute('aria-disabled')}else{a.removeAttribute('href');a.setAttribute('aria-disabled','true')}}}
function applyLiveGenres(items){
 if(!Array.isArray(items))return;
 const current=new Map(items.filter(w=>w&&!w.hidden).map(w=>[w.id,numberFromTitles(w)]));
 const detail=document.getElementById('seoWorkContent'),unavailable=document.getElementById('seoWorkUnavailable');
 if(detail&&unavailable){const id=detail.querySelector('[data-work-id]')?.dataset.workId;const valid=detail.dataset.episodeNumber?isCurrentEpisode(current.get(id),Number(detail.dataset.episodeNumber),detail.dataset.sourceSignature):isCurrentDetail(current.get(id),detail.dataset.sourceSignature);detail.hidden=!valid;unavailable.hidden=valid;setOriginalLinks(valid&&(!gatedDetail||detailChecked));const robots=document.querySelector('meta[name="robots"]');if(robots)robots.content=valid?'index,follow':'noindex,follow';}
 for(const node of workNodes){const w=current.get(node.dataset.workId);
  if(!w||(collectionType&&!hasClassification(w,collectionType))||(collectionGenre&&!hasClassification(w,collectionGenre))||(node.dataset.recentSignature&&!isCurrentDetail(w,node.dataset.recentSignature))){if(node.matches('[data-discovery-card]')){node.dataset.unpublished='true';node.hidden=true}continue}
  if(node.matches('[data-discovery-card]')&&!node.dataset.recentSignature){const image=node.querySelector('img');if(image&&w.episodes?.[0]?.videoId)image.src='https://i.ytimg.com/vi/'+w.episodes[0].videoId+'/hqdefault.jpg';}
  delete node.dataset.unpublished;
  const card=node.querySelector('[data-live-genre]'),detail=node.querySelector('[data-live-detail-genre]');
  if(card)card.textContent='AI '+genreDisplayText(w);if(node.matches('[data-discovery-card]')){const meta=node.querySelector('[data-live-work-meta]');if(meta)meta.textContent=w.creator+(isSingleFilm(w)?'':' · '+w.episodes.length+'개 영상');}
  if(detail)detail.textContent=genreDisplayText(w);
  const hook=node.querySelector('[data-live-hook]');
  if(hook){
   const text=detailIntroduction(w),synopsis=confirmedSynopsis(w);
   hook.textContent=synopsis?.text===text?synopsis.label+' · '+text:text;
   const story=node.closest('#seoWorkContent')?.querySelector('[data-live-story]');
   if(story)showStory(story,w,id=>import('./cloud-catalog.js').then(m=>m.readCastPhotos(id)));
  }
 }
 search?.dispatchEvent(new Event('input'));
}
function hideUnverifiedDetail(){const detail=document.getElementById('seoWorkContent'),unavailable=document.getElementById('seoWorkUnavailable');if(!detail||!unavailable)return;detail.hidden=true;unavailable.hidden=false;setOriginalLinks(false);const robots=document.querySelector('meta[name="robots"]');if(robots)robots.content='noindex,follow'}
async function refreshGenres(force=false){const token=++refreshToken;lastCheck=Date.now();try{const {readPublicCatalog}=await import('./cloud-catalog.js');const items=await readPublicCatalog({force});if(token!==refreshToken)return;if(!Array.isArray(items))throw Error('catalog unavailable');detailChecked=true;applyLiveGenres(items)}catch{if(token===refreshToken&&document.documentElement.dataset.liveCatalog==='required')hideUnverifiedDetail()}}
if(workNodes.length){
 const cached=cachedRecord(CATALOG_CACHE,CATALOG_TTL);if(!gatedDetail&&cached&&Array.isArray(cached.value))applyLiveGenres(cached.value);
 void refreshGenres(gatedDetail);
 window.addEventListener('storage',e=>{if(e.key!==CATALOG_CACHE)return;const row=cachedRecord(CATALOG_CACHE,CATALOG_TTL);if(row&&Array.isArray(row.value)&&(!gatedDetail||detailChecked)){refreshToken++;applyLiveGenres(row.value)}});
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&Date.now()-lastCheck>=CATALOG_TTL)void refreshGenres()});
 setInterval(()=>{if(!document.hidden&&Date.now()-lastCheck>=CATALOG_TTL)void refreshGenres()},CATALOG_TTL);
}
