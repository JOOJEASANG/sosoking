import {entrySource} from './discovery-core.js?v=discovery20';
// Only with pre-existing analytics consent, carry a coarse external entry category across internal SEO links.
try{if(JSON.parse(localStorage.getItem('sosoking.flix.analyticsConsent')||'false')===true){const source=entrySource(document.referrer,location.href);if(source!=='internal')sessionStorage.setItem('sosoking.entrySource',JSON.stringify({source,at:Date.now()}))}else sessionStorage.removeItem('sosoking.entrySource')}catch{}
const p=new URLSearchParams(location.search),ep=p.get('ep'),play=document.getElementById('seoPlay');
if(play&&/^[1-9]\d{0,4}$/.test(ep||'')){const href=new URL(play.href,location.origin),work=href.searchParams.get('work');if(href.origin===location.origin&&href.pathname==='/'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(work||'')){href.searchParams.set('ep',ep);play.href=href.href;const row=[...document.querySelectorAll('[data-episode]')].find(x=>x.dataset.episode===ep);play.textContent=row?'공유된 '+ep+'회차 시청하기':'공유된 '+ep+'회차 최신 등록 상태 확인';if(row){row.classList.add('shared-episode');row.setAttribute('aria-current','true')}}}

// Search the already rendered, crawlable catalog without database reads.
import {workFormat} from './advanced-discovery.js?v=format20261201';
import {hasGenre} from './curation-core.js';
import {isCurrentDetail,isCurrentEpisode} from './publication-view.js';
let format='';const search=document.getElementById('discoverySearch');if(search){const cards=[...document.querySelectorAll('[data-discovery-card]')],count=document.getElementById('discoveryCount'),empty=document.getElementById('discoveryEmpty');const apply=()=>{const q=search.value.trim().normalize('NFKC').toLocaleLowerCase('ko');let n=0;for(const card of cards){card.hidden=card.dataset.unpublished==='true'||!!format&&card.dataset.workFormat!==format||!card.textContent.normalize('NFKC').toLocaleLowerCase('ko').includes(q);if(!card.hidden)n++}count.textContent=n+'개';empty.hidden=n!==0||(!q&&!format)};search.addEventListener('input',apply);document.querySelectorAll('[data-format]').forEach(b=>b.addEventListener('click',()=>{format=b.dataset.format;document.querySelectorAll('[data-format]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.format===format)));apply()}))}

// The static SEO document remains crawlable; visible genre metadata uses the
// same five-minute shared public catalog as the viewer, not a separate API.
import {cachedRecord,CATALOG_CACHE,CATALOG_TTL} from './data-cache.js';
const workNodes=[...document.querySelectorAll('[data-work-id]')],collectionGenre=document.querySelector('[data-seo-genre]')?.dataset.seoGenre,collectionType=document.querySelector('[data-seo-type]')?.dataset.seoType;
let refreshToken=0,lastCheck=0,detailChecked=false;
const gatedDetail=document.documentElement.dataset.liveCatalog==='required'&&!!document.getElementById('seoWorkContent');
function setOriginalLinks(valid){for(const a of document.querySelectorAll('#seoWorkContent a[data-verified-href]')){if(valid){a.href=a.dataset.verifiedHref;a.removeAttribute('aria-disabled')}else{a.removeAttribute('href');a.setAttribute('aria-disabled','true')}}}
function applyLiveGenres(items){
 if(!Array.isArray(items))return;
 const current=new Map(items.filter(w=>w&&!w.hidden).map(w=>[w.id,w]));
 const detail=document.getElementById('seoWorkContent'),unavailable=document.getElementById('seoWorkUnavailable');
 if(detail&&unavailable){const id=detail.querySelector('[data-work-id]')?.dataset.workId;const valid=detail.dataset.episodeNumber?isCurrentEpisode(current.get(id),Number(detail.dataset.episodeNumber),detail.dataset.sourceSignature):isCurrentDetail(current.get(id),detail.dataset.sourceSignature);detail.hidden=!valid;unavailable.hidden=valid;setOriginalLinks(valid&&(!gatedDetail||detailChecked));const robots=document.querySelector('meta[name="robots"]');if(robots)robots.content=valid?'index,follow':'noindex,follow';}
 for(const node of workNodes){const w=current.get(node.dataset.workId);
  if(!w||(collectionType&&w.type!==collectionType)||(collectionGenre&&!hasGenre(w.genre,collectionGenre))||(node.dataset.recentSignature&&!isCurrentDetail(w,node.dataset.recentSignature))){if(node.matches('[data-discovery-card]')){node.dataset.unpublished='true';node.hidden=true}continue}
  if(node.matches('[data-discovery-card]')&&!node.dataset.recentSignature){const image=node.querySelector('img');if(image&&w.episodes?.[0]?.videoId)image.src='https://i.ytimg.com/vi/'+w.episodes[0].videoId+'/hqdefault.jpg';}
  delete node.dataset.unpublished;
  const card=node.querySelector('[data-live-genre]'),detail=node.querySelector('[data-live-detail-genre]');
  if(card)card.textContent='AI '+w.type+' · '+w.genre;if(node.matches('[data-discovery-card]')){node.dataset.workFormat=workFormat(w);const meta=node.querySelector('[data-live-format]');if(meta)meta.textContent=workFormat(w)+' · '+w.creator+' · '+w.episodes.length+'개 영상';}
  if(detail)detail.textContent=w.genre;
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
