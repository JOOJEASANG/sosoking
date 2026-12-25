import {chromium} from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const items=JSON.parse(fs.readFileSync('dist-public/catalog.json','utf8'));
const first=items.find(w=>!w.hidden),added={...first,id:'regression-new-work',title:'비용 개선 회귀 검증 작품'};
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),p=path.join('dist-public',u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);
 try{res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.json')?'application/json':p.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(p))}catch{res.statusCode=404;res.end()}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
const cloud=`let calls=0;export function readPublicCatalog(){calls++;return calls===1?new Promise(r=>window.resolveCatalog=r):Promise.resolve(window.manualCatalog)}export async function readRecommendations(){return null}`;
async function viewer(options={}){
 const page=await browser.newPage({viewport:{width:900,height:500},...options});await page.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));
 await page.route('https://**',r=>r.abort());
 await page.route('**/cloud-catalog.js',r=>r.fulfill({contentType:'text/javascript',body:cloud}));
 await page.route('https://www.youtube.com/iframe_api',r=>r.fulfill({contentType:'text/javascript',body:`window.YT={PlayerState:{PLAYING:1,PAUSED:2,ENDED:0},Player:class{constructor(id,o){this.o=o;window.mockPlayer=this;window.playerStarts=(window.playerStarts||0)+1;this.t=o.playerVars.start||0;setTimeout(()=>o.events.onReady(),0)}getCurrentTime(){return this.t}getDuration(){return 802}getPlayerState(){return 1}destroy(){}}};window.onYouTubeIframeAPIReady();`}));
 return page;
}
try{
 browser=await chromium.launch();const base='http://127.0.0.1:'+server.address().port;
 const page=await viewer(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.addInitScript(id=>localStorage.setItem('sosoking.flix.saved',JSON.stringify([id])),added.id);
 await page.goto(base+'/?work='+first.id+'&ep='+first.episodes[0].number);
 await page.waitForFunction(()=>window.mockPlayer);
 assert.ok(await page.locator('#watch').isVisible(),'a shared link must open its episode directly');
 assert.equal(new URL(page.url()).searchParams.get('work'),first.id,'the opened episode keeps its shareable address');
 assert.ok(await page.evaluate(id=>JSON.parse(localStorage.getItem('sosoking.flix.saved')).includes(id),added.id),'provisional catalog must preserve favorites missing from the static snapshot');
 await page.reload();await page.waitForFunction(()=>window.mockPlayer);
 await page.locator('#back').click();await page.locator('#hero').waitFor({state:'visible'});
 assert.equal(new URL(page.url()).searchParams.get('work'),null,'Back from a shared link shows home without reopening it');
 assert.equal(await page.locator('.shared-link').count(),0);assert.ok(await page.locator('#watch').isHidden());
 await page.setViewportSize({width:1280,height:800});assert.equal(await page.locator('#mainNav').evaluate(e=>getComputedStyle(e).position),'static');
 const header=await page.evaluate(()=>['.brand','#mainNav','#topSearch','#memberAccount'].map(selector=>{const r=document.querySelector(selector).getBoundingClientRect();return{top:r.top,bottom:r.bottom,left:r.left,right:r.right}}));
 assert.ok(Math.max(...header.map(r=>r.top))<Math.min(...header.map(r=>r.bottom)),'desktop account must stay on the primary header row');
 assert.ok(header.every(r=>r.left>=0&&r.right<=1280),'desktop header must fit the viewport');
 const pause=page.locator('.hero-pause');await pause.click();assert.equal(await pause.getAttribute('aria-pressed'),'true');
 await page.getByRole('button',{name:'작품',exact:true}).click();await page.getByRole('button',{name:'홈',exact:true}).click();
 assert.equal(await page.locator('.hero-pause').getAttribute('aria-pressed'),'true','carousel preference must survive rerender');
 // Open the shared link again for the playback regression below.
 await page.setViewportSize({width:900,height:500});
 await page.goto(base+'/?work='+first.id+'&ep='+first.episodes[0].number);
 await page.waitForFunction(()=>window.mockPlayer);
 assert.equal(await page.locator('#cinema').evaluate(e=>e.classList.contains('cinema-fallback')),false,'small desktop must not enter cinema automatically');
 await page.evaluate(data=>window.resolveCatalog(data),[...items,added]);
 await page.waitForFunction(()=>document.querySelector('#genres button'));
 assert.equal(await page.evaluate(()=>window.playerStarts),1,'late catalog must not restart unchanged video');
 await page.locator('#back').click();
 await page.getByRole('button',{name:'검색',exact:true}).click();await page.locator('#search').fill(added.title);
 await page.locator('#listing .work').filter({hasText:added.title}).waitFor();
 // A catalog published in another tab removes a hidden currently playing work.
 await page.goto(base+'/?work='+first.id+'&ep='+first.episodes[0].number);
 await page.waitForFunction(()=>window.mockPlayer);
 await page.evaluate(async data=>{const m=await import('/data-cache.js');m.cachePublicValue(m.CATALOG_CACHE,data);window.dispatchEvent(new StorageEvent('storage',{key:m.CATALOG_CACHE}));},items.map(w=>w.id===first.id?{...w,hidden:true}:w));
 await page.locator('#watch').waitFor({state:'hidden'});assert.match(await page.locator('#notice').textContent(),/공개 목록이 변경/);
 assert.equal(errors.length,0,errors.join('; '));await page.close();

 // Cloud arrives while the fallback fetch is still pending: fallback must not win later.
 const delayed=await viewer();let release;
 const gate=new Promise(r=>release=r);await delayed.route('**/catalog.json',async r=>{await gate;await r.fulfill({json:items})});
 await delayed.goto(base);await delayed.waitForFunction(()=>typeof window.resolveCatalog==='function');
 await delayed.waitForTimeout(3700);await delayed.evaluate(data=>window.resolveCatalog(data),[added]);
 await delayed.locator('#hero').filter({hasText:added.title}).waitFor();const staticResponse=delayed.waitForResponse(r=>r.url().endsWith('/catalog.json'));release();
 await staticResponse;
 await delayed.evaluate(()=>new Promise(r=>setTimeout(r,100)));
 assert.match(await delayed.locator('#hero').textContent(),new RegExp(added.title));
 await delayed.evaluate(data=>window.manualCatalog=data,items);
 await delayed.locator('#refreshCatalog').click();await delayed.locator('#catalogRefreshStatus').filter({hasText:'최신 목록을 확인했습니다'}).waitFor();
 await delayed.locator('#refreshCatalog').click();assert.match(await delayed.locator('#catalogRefreshStatus').textContent(),/방금 확인/);await delayed.close();


 // The notice about a missing shared episode survives genre settings that arrive after the list.
 const missing=await viewer();
 await missing.route('**/cloud-catalog.js',r=>r.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(items)+'}export async function readRecommendations(){return null}export function readGenreSettings(){return new Promise(r=>window.resolveGenres=r)}'}));
 await missing.goto(base+'/?work='+first.id+'&ep=999');await missing.locator('.shared-link').filter({hasText:'요청한 회차는 현재 공개 목록에 없습니다'}).waitFor();
 await missing.evaluate(()=>{document.querySelector('.shared-link').dataset.old='1';window.resolveGenres(null)});
 await missing.waitForFunction(()=>!document.querySelector('.shared-link[data-old]'));assert.equal(await missing.locator('.shared-link').count(),1,'the shared-link notice must survive a list refresh');await missing.close();

 // Reuse the existing public recommendations response; no per-video network reads.
 const metricsPage=await viewer({viewport:{width:390,height:840}});
 const metricsVideoId=first.episodes[0].videoId;
 const metricFixture={ranked:[],popular:[],monthlyPopular:[],newWorks:[],youtubeStats:{at:Date.now(),rows:[[metricsVideoId,123456,789]]}};
 await metricsPage.route('**/cloud-catalog.js',r=>r.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(items)+'}export async function readRecommendations(){return '+JSON.stringify(metricFixture)+'}'}));
 await metricsPage.goto(base);
 await metricsPage.getByRole('button',{name:'작품',exact:true}).click();
 const metricsCard=metricsPage.locator('#listing .work[data-work="'+first.id+'"]').first();
 await metricsCard.locator('.youtube-counts').filter({hasText:'조회 123,456회'}).waitFor();
 assert.match(await metricsCard.locator('.youtube-counts').textContent(),/^YouTube (?:대표 )?조회 123,456회$/,'cards show one short figure');
 await metricsPage.locator('#advancedFilters > summary').click();
 await metricsPage.locator('#sortFilter').selectOption('ytViews');
 assert.equal(await metricsPage.locator('#sortFilter').inputValue(),'ytViews');
 assert.equal(await metricsPage.locator('#listing .work').first().getAttribute('data-work'),first.id);
 await metricsPage.locator('#sortFilter').selectOption('ytLikes');assert.match(await metricsCard.locator('.youtube-counts').textContent(),/좋아요 789$/,'sorting by likes shows likes');
 assert.equal(await metricsPage.locator('#listing .work').first().getAttribute('data-work'),first.id);
 await metricsCard.click();
 await metricsPage.locator('#youtubeOriginalStats').filter({hasText:'조회 123,456회'}).waitFor();
 assert.match(await metricsPage.locator('#youtubeOriginalStats').textContent(),/좋아요 789.*기준/);
 await metricsPage.close();
 // The time-budget coverflow keeps one centered card and exposes original counts.
 const layoutPage=await viewer({viewport:{width:1280,height:800}});
 const layoutWorks=[{...first,id:'layout-first',title:'장군님 출근하십니다',displayTitle:'',episodes:[{...first.episodes[0],number:1,title:'장군님 출근하십니다 - 1화 과거에서 돈 벌러 왔습니다',displayTitle:'',start:0,end:800,duration:800}]},{...first,id:'layout-second',title:'까칠한 북부대공',displayTitle:'',episodes:[{...first.episodes[0],videoId:'layout00001',number:1,title:'까칠한 북부대공 - 1화',displayTitle:'',start:0,end:600,duration:600}]}];
 const layoutMetrics={ranked:[],popular:[],monthlyPopular:[],newWorks:[],youtubeStats:{at:Date.now(),rows:[[layoutWorks[0].episodes[0].videoId,123456,789],['layout00001',2000,null]]}};
 await layoutPage.route('**/cloud-catalog.js',r=>r.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(layoutWorks)+'}export async function readRecommendations(){return '+JSON.stringify(layoutMetrics)+'}'}));
 await layoutPage.goto(base);
 await layoutPage.locator('#budgetResults .work').first().waitFor();
 await layoutPage.locator('#budgetResults .work[data-work="layout-first"] .youtube-counts').filter({hasText:'조회 123,456회'}).waitFor();
 assert.equal(await layoutPage.locator('#budgetResults .work').count(),2);
 const geometry=await layoutPage.locator('#budgetResults .work').evaluateAll(rows=>rows.map(r=>({top:r.querySelector('.art').getBoundingClientRect().top,height:r.querySelector('.art').getBoundingClientRect().height,meta:r.querySelector('.episode-card-meta').textContent})));
 assert.ok(geometry.every(g=>g.height>0));assert.equal(await layoutPage.locator('#budgetResults .work[data-position="center"]').count(),1);const centered=await layoutPage.locator('#budgetResults .work[data-position="center"]').evaluate(e=>{const a=e.getBoundingClientRect(),b=e.parentElement.getBoundingClientRect();return Math.abs((a.left+a.right-b.left-b.right)/2)});assert.ok(centered<2);
 assert.ok(geometry.every(x=>!/장군님|북부대공/.test(x.meta)));
 assert.match(await layoutPage.locator('#budgetResults .youtube-counts').nth(1).textContent(),/^YouTube 조회 2,000회$/);
 await layoutPage.setViewportSize({width:390,height:840});
 const activeId=await layoutPage.locator('#budgetResults .work[data-position="center"]').getAttribute('data-work');await layoutPage.locator('#budgetNext').click();assert.notEqual(await layoutPage.locator('#budgetResults .work[data-position="center"]').getAttribute('data-work'),activeId);await layoutPage.locator('#budgetPrev').click();assert.equal(await layoutPage.locator('#budgetResults .work[data-position="center"]').getAttribute('data-work'),activeId);const sideCard=layoutPage.locator('#budgetResults .work[data-position="right"]');await sideCard.scrollIntoViewIfNeeded();await layoutPage.waitForFunction(()=>{const e=document.querySelector('#budgetResults .work[data-position="right"]');if(!e)return false;const r=e.getBoundingClientRect();return e.getAnimations().every(a=>a.playState!=='running')&&e.contains(document.elementFromPoint((r.left+r.right)/2,(r.top+r.bottom)/2))});await sideCard.click();assert.notEqual(await layoutPage.locator('#budgetResults .work[data-position="center"]').getAttribute('data-work'),activeId);assert.ok(await layoutPage.locator('#watch').isHidden());const checkBudgetBounds=async()=>{
  await layoutPage.waitForFunction(()=>[...document.querySelectorAll('#budgetResults .work')].every(e=>e.getAnimations().every(a=>a.playState!=='running')));
  const mobile=await layoutPage.locator('#budgetResults').evaluate(e=>{
   const bounds=e.getBoundingClientRect(),center=e.querySelector('[data-position="center"]').getBoundingClientRect();
   const cards=[...e.querySelectorAll('.work')].filter(x=>x.getClientRects().length).map(x=>{const r=x.getBoundingClientRect();return {position:x.dataset.position,left:r.left-bounds.left,right:r.right-bounds.right,mid:(r.left+r.right)/2,boxLeft:r.left,boxRight:r.right,transform:getComputedStyle(x).transform}});
   return {viewport:innerWidth,scroll:e.scrollWidth,width:e.clientWidth,centerLeft:center.left,centerRight:center.right,cards};
  });
  assert.ok(mobile.scroll<=mobile.width+1,JSON.stringify(mobile));
  assert.ok(mobile.cards.every(x=>x.left>=-1&&x.right<=1),JSON.stringify(mobile));
  for(const x of mobile.cards.filter(x=>['left','right'].includes(x.position))){
   assert.ok(x.position==='left'?x.mid<mobile.centerLeft:x.mid>mobile.centerRight,JSON.stringify(mobile));
   if(mobile.viewport<=1000){assert.equal(x.transform,'none');assert.ok(x.position==='left'?x.boxRight<=mobile.centerLeft:x.boxLeft>=mobile.centerRight,JSON.stringify(mobile));}
  }
 };
 await checkBudgetBounds();
 for(const width of [320,360,390,412,760,768,1000,1001,1280,1920]){
  await layoutPage.setViewportSize({width,height:840});
  await checkBudgetBounds();
  const current=await layoutPage.locator('#budgetResults .work[data-position="center"]').getAttribute('data-work');
  await layoutPage.locator('#budgetNext').click();
  assert.notEqual(await layoutPage.locator('#budgetResults .work[data-position="center"]').getAttribute('data-work'),current);
  await checkBudgetBounds();
  await layoutPage.locator('#budgetPrev').click();
  assert.equal(await layoutPage.locator('#budgetResults .work[data-position="center"]').getAttribute('data-work'),current);
  await checkBudgetBounds();
 }
 await layoutPage.close();
 const genrePage=await viewer();
 const changedGenre=items.map(w=>w.id===first.id?{...w,genre:'판타지·'+first.type+'·사극'}:w);
 await genrePage.route('**/cloud-catalog.js',r=>r.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(changedGenre)+'}export async function readRecommendations(){return null}'}));
 const combined=[...(!['단편','시리즈','기타','영화','미분류'].includes(first.type)?[first.type]:[]),'판타지','사극'].join(' · ');
 await genrePage.goto(base+'/works/');
 const liveCard=genrePage.locator('[data-work-id="'+first.id+'"] [data-live-genre]');
 await liveCard.filter({hasText:combined}).waitFor();
 assert.equal(await liveCard.textContent(),'AI '+combined);
 await genrePage.goto(base+'/works/'+first.id+'/');
 const liveDetail=genrePage.locator('[data-live-detail-genre]');
 await liveDetail.filter({hasText:combined}).waitFor();
 assert.equal(await liveDetail.textContent(),combined);
 await genrePage.goto(base+'/works/');assert.equal(await genrePage.locator('[data-format],.seo-format-filter,#formats').count(),0);const searchBox=genrePage.locator('#discoverySearch');await searchBox.fill('판타지');await genrePage.locator('[data-work-id="'+first.id+'"]:not([hidden])').waitFor();assert.ok(await genrePage.locator('[data-discovery-card]:not([hidden])').count()>0);await searchBox.fill('없는검색어_zz987654');assert.equal(await genrePage.locator('[data-discovery-card]:not([hidden])').count(),0);await searchBox.fill('');assert.ok(await genrePage.locator('[data-discovery-card]:not([hidden])').count()>0);await genrePage.setViewportSize({width:1920,height:1000});assert.ok(Math.abs(await genrePage.locator('main').evaluate(e=>e.getBoundingClientRect().width)-1320)<=1);assert.ok(Math.abs(await genrePage.locator('.public-header-inner').evaluate(e=>e.getBoundingClientRect().width)-1320)<=1);await genrePage.close();
 const externalPage=await viewer();const externalWorks=items.map(w=>w.id===first.id?{...w,episodes:w.episodes.map((e,i)=>i===0?{...e,externalOnly:true}:e)}:w);await externalPage.route('**/cloud-catalog.js',r=>r.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(externalWorks)+'}export async function readRecommendations(){return null}'}));await externalPage.goto(base+'/?work='+first.id+'&ep=1');const externalLink=externalPage.getByRole('link',{name:'유튜브에서 보기'});await externalLink.waitFor();assert.equal(await externalPage.locator('#watch a[href*="youtube.com"]:visible').count(),1,'blocked episode shows one YouTube button');assert.match(await externalLink.getAttribute('href'),new RegExp(first.episodes[0].videoId));assert.equal(await externalPage.evaluate(()=>window.playerStarts||0),0);await externalPage.close();
 // A delayed statistics response remains valid after a different tab publishes the catalog.
 const racePage=await viewer();await racePage.route('**/cloud-catalog.js',r=>r.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(items)+'}export function readRecommendations(){return new Promise(r=>window.resolveMetrics=r)}'}));
 await racePage.goto(base);await racePage.waitForFunction(()=>typeof window.resolveMetrics==='function');
 await racePage.evaluate(async data=>{const m=await import('/data-cache.js');m.cachePublicValue(m.CATALOG_CACHE,data);window.dispatchEvent(new StorageEvent('storage',{key:m.CATALOG_CACHE}));},items);
 await racePage.evaluate(data=>window.resolveMetrics(data),metricFixture);
 await racePage.getByRole('button',{name:'작품',exact:true}).click();
 await racePage.locator('#listing .work[data-work="'+first.id+'"] .youtube-counts').first().filter({hasText:'조회 123,456회'}).waitFor();
 await racePage.close();

 const compilationPage=await viewer({viewport:{width:390,height:840}});
 const alternate={videoId:'testcomp001',title:'전체 몰아보기 원본',duration:1800,from:1,to:5};
 const withCompilation=items.map(w=>w.id===first.id?{...w,compilations:[alternate]}:w);
 await compilationPage.route('**/cloud-catalog.js',r=>r.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(withCompilation)+'}export async function readRecommendations(){return null}'}));
 await compilationPage.goto(base);
 await compilationPage.getByRole('button',{name:'작품',exact:true}).click();
 await compilationPage.locator('#listing .work[data-work="'+first.id+'"]').first().filter({hasText:'몰아보기 제공'}).click();
 const numberBefore=await compilationPage.locator('#episodes > button').count();
 await compilationPage.locator('#compilationList button').click();
 await compilationPage.locator('#watchTitle').filter({hasText:'1~5화 몰아보기'}).waitFor();
 assert.equal(await compilationPage.locator('#episodes > button').count(),numberBefore);
 assert.equal(await compilationPage.locator('#next').isDisabled(),true);
 assert.match(await compilationPage.locator('#original').getAttribute('href'),/testcomp001/);
 const timelineCompilation=compilationPage.locator('#episodes > button[data-timeline-compilation="testcomp001"]');
 assert.equal(await timelineCompilation.getAttribute('aria-current'),'true');
 assert.equal(await compilationPage.locator('#episodes > button:not([data-timeline-compilation])').count(),first.episodes.length);
 await compilationPage.locator('#episodes > button:not([data-timeline-compilation])').first().click();
 assert.equal(await compilationPage.locator('#compilationList button').getAttribute('aria-current'),'false');
 assert.equal(await timelineCompilation.getAttribute('aria-current'),'false');
 await timelineCompilation.click();
 await compilationPage.locator('#watchTitle').filter({hasText:'1~5화 몰아보기'}).waitFor();
 assert.equal(await timelineCompilation.getAttribute('aria-current'),'true');
 await compilationPage.close();

 // Explicitly linked seasons share one card but keep independent playback URLs and progress.
 const seasons=await viewer({viewport:{width:390,height:840}});
 const seasonFixture=[1,2,3].map(n=>({...first,id:'season-fixture-'+n,title:'시즌 검증 작품 시즌 '+n,displayTitle:'',seriesTitle:'시즌 검증 작품',season:n,creator:'시즌 검증 제작자',type:'드라마',status:'완결',featured:false,featuredFixed:false,episodes:[{number:1,title:'시즌 '+n+' 1화',videoId:'season0000'+n,duration:600}]}));
 await seasons.route('**/cloud-catalog.js',r=>r.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(seasonFixture)+'}export async function readRecommendations(){return null}'}));
 await seasons.addInitScript(()=>localStorage.setItem('sosoking.flix.history',JSON.stringify({'season-fixture-1:1':{time:600,done:true,updated:1}})));
 await seasons.goto(base+'/?tab=browse');await seasons.locator('#listing .work').first().waitFor();
 assert.equal(await seasons.locator('#listing .work').count(),1);assert.match(await seasons.locator('#resultSummary').textContent(),/작품 1개/);
 await seasons.locator('#listing .work').first().click();await seasons.locator('#seasonPanel').waitFor({state:'visible'});
 assert.equal(await seasons.locator('#seasonButtons button').count(),3);assert.equal(await seasons.locator('#seasonButtons [data-season="2"]').getAttribute('aria-pressed'),'true');assert.equal(new URL(seasons.url()).searchParams.get('work'),'season-fixture-2');
 await seasons.locator('#save').click();assert.deepEqual(await seasons.evaluate(()=>JSON.parse(localStorage.getItem('sosoking.flix.saved')).sort()),['season-fixture-1','season-fixture-2','season-fixture-3']);
 await seasons.locator('#seasonButtons [data-season="1"]').click();await seasons.locator('#seasonButtons [data-season="1"][aria-pressed="true"]').waitFor();assert.equal(new URL(seasons.url()).searchParams.get('work'),'season-fixture-1');
 await seasons.locator('#next').click();await seasons.locator('#seasonButtons [data-season="2"][aria-pressed="true"]').waitFor();assert.equal(new URL(seasons.url()).searchParams.get('ep'),'1');
 await seasons.locator('#back').click();await seasons.locator('#mainNav [data-tab="my"]').click();assert.equal(await seasons.locator('#mySavedCount').textContent(),'1편');assert.equal(await seasons.locator('#myResumeCount').textContent(),'1편');
 await seasons.close();

 const admin=await browser.newPage();await admin.route('https://**',r=>r.abort());admin.on('dialog',d=>d.accept());
 await admin.goto(base+'/admin/');await admin.locator('#authMessage').filter({hasText:'Firebase 연결 준비'}).waitFor();
 await admin.evaluate(async items=>{
  document.body.classList.add('studio-authenticated');document.querySelector('#workspace').hidden=false;
  const a=await import('/admin/admin.js');a.setOnlineCatalog(items);a.selectWorkForEditing(items[0].id);
 },items);
 await admin.locator('#studioNav [data-panel=works]').click();
 assert.equal(await admin.locator('#studioWorkTabs [data-work-panel=review]').count(),0);
 assert.ok(await admin.locator('section[data-studio-panel=review]').isHidden());
 await admin.locator('#studioNav [data-panel=links]').click();
 assert.ok(await admin.locator('#lookupHandle').isVisible());
 assert.ok(await admin.locator('#lookup').isHidden());
 assert.ok(await admin.locator('#standardRegistration').isHidden());
 await admin.locator('#advancedLookup > summary').click();
 assert.ok(await admin.locator('#lookup').isVisible());
 await admin.locator('#advancedLookup > summary').click();
 assert.ok(await admin.locator('#lookup').isHidden());
 await admin.close();
 console.log('Cost/reliability browser regressions passed: late response, fallback race, playback, desktop cinema, refresh, cross-tab publication, editor lock and unlock');
}finally{await browser?.close();server.close()}
