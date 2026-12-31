import {build} from 'esbuild';
import {assertAdminMobileNav} from './flix-admin-mobile-nav-test.mjs';
import {chromium} from 'playwright';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');const p=path.join('dist-public',u.pathname==='/'?'index.html':u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);try{res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.json')?'application/json':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':'text/html');res.end(fs.readFileSync(p))}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;try{browser=await chromium.launch();const page=await browser.newPage({viewport:{width:390,height:844}});page.setDefaultTimeout(8000);const errors=[];page.on('pageerror',e=>errors.push(e.message));const openPanel=async name=>{const main=['overview','links','works','menu'].includes(name);await page.locator('#studioNav [data-panel='+(main?name:'menu')+']').click();if(!main)await page.locator('#studioMenu [data-panel='+name+']').click()};const saveDraft=()=>page.evaluate(()=>document.querySelector('#editor').requestSubmit());await page.goto('http://127.0.0.1:'+server.address().port+'/admin/');await page.locator('#authMessage').filter({hasText:'Firebase 연결 준비'}).waitFor();assert.ok(await page.locator('#workspace').isHidden());for(const id of ['creatorVideoManager','creatorVideoList','creatorEpisodeDrop','creatorApply','seriesAliases','seriesPlaylist','reclassPanel','reclassApply','autoHistoryLoad','autoHistoryStatus','autoHistoryList','healthBox','careOverview','dailyPicks','careEvents','workHidden','manualLookup','trackReport','healthReport','viewerDashboard','statLive','statWatching','statsRefresh','studioNav','studioTitle','candidateRefresh','candidateKind','candidateSort','featured','featuredFixed','intakeAdmin','intakeReload','opsAdmin','searchBudget','healthList','autoHidden','workSearch','editState','studioDraft','cloudStatus'])assert.equal(await page.locator('#'+id).count(),1,id);assert.ok(await page.locator('#loginButton').isDisabled());assert.equal(errors.length,0,errors.join('; '));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.ok(await page.locator('#authPanel').evaluate(el=>el.getBoundingClientRect().width<=innerWidth));for(const field of await page.locator('#authPanel input:not([type=hidden])').all())assert.ok(await field.evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return parseFloat(s.borderTopLeftRadius)>=8&&s.boxSizing==='border-box'&&s.colorScheme==='dark'&&r.right<=innerWidth+1&&r.left>=-1}),'admin login field');console.log('Online admin fails closed without configuration; mobile login UI passed');
 // Exercise the real studio panel switcher using a DOM-only fixture after the
 // fail-closed assertion above. This does not authenticate or contact Firebase.
 await page.evaluate(()=>{
   document.body.classList.add('studio-authenticated');
   document.querySelector('#workspace').hidden=false;
   for(const id of ['loginForm','googleLogin'])document.getElementById(id).hidden=true;
   const account=document.querySelector('#accountInfo');account.hidden=false;
   account.textContent='계정: '+ 'long-admin-account-'.repeat(10)+'@example.test / UID: '+ 'x'.repeat(90);
   document.querySelector('#logout').hidden=false;
   document.querySelector('#authMessage').textContent='관리자 인증 완료';
   document.querySelector('#intakeStatus').textContent='테스트 데이터';
   const option=document.createElement('option');option.textContent='긴작품명'.repeat(80);document.querySelector('#works').append(option);
   const candidate=document.createElement('article');candidate.className='candidate-group';candidate.innerHTML='<div class="candidate-heading"><strong></strong></div><div class="candidate-actions"><button>선택한 연속 회차를 모두 작품에 추가</button><button>다음 수집에서 제외</button></div>';candidate.querySelector('strong').textContent='A'.repeat(180);document.querySelector('#candidates').append(candidate);
   const link=document.createElement('article');link.className='link-row';link.innerHTML='<input type="checkbox"><img alt=""><div><strong></strong></div>';link.querySelector('strong').textContent='B'.repeat(180);document.querySelector('#linkResults').append(link);
   const row=document.createElement('div');row.className='stat-row';row.innerHTML='<span></span><div class="stat-bar"></div><strong>123456789012345</strong>';row.querySelector('span').textContent='긴작품명'.repeat(50);document.querySelector('#statRank').append(row);
 });
 // Exercise the deployed operations UI without connecting to a production account.
 const opsSource=fs.readFileSync('flix-review/admin/operations.js','utf8').replace(/^import .* from 'firebase\/firestore';/m,`
  const collection=()=>null,doc=()=>null,query=()=>null,where=()=>null,limit=()=>null,
   getCountFromServer=async()=>({data:()=>({count:2})}),
   getDocsFromServer=async()=>({docs:[],size:0}),getDocFromServer=async()=>({data:()=>window.noteFixture}),
   serverTimestamp=()=>0,setDoc=async(_,v)=>{window.noteFixture=v},deleteDoc=async()=>{};
 `);
 await page.route('**/scripts/*.mjs',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('scripts/'+new URL(r.request().url()).pathname.split('/').pop(),'utf8')}));
 await page.route('**/public/flix/*.js',r=>r.fulfill({contentType:'application/javascript',body:fs.readFileSync('public/flix/'+new URL(r.request().url()).pathname.split('/').pop(),'utf8')}));
 await page.route('**/admin/operations-fixture.js',r=>r.fulfill({contentType:'application/javascript',body:opsSource}));
 await page.evaluate(async()=>{
  const {mountOperations}=await import('/admin/operations-fixture.js');
  window.unmountOps=mountOperations({},'test',()=>true,()=>42);
 });
 await page.locator('#dailyBoard').waitFor();
 assert.equal(await page.locator('#youtubeMetrics').count(),0);
 const panelBundle=await build({entryPoints:['flix-review/admin/youtube-panel.js'],bundle:true,platform:'browser',format:'esm',write:false});
 await page.route('**/admin/youtube-panel-fixture.js',r=>r.fulfill({contentType:'application/javascript',body:panelBundle.outputFiles[0].text}));
 await page.evaluate(async()=>{
  const {mountYoutubePanel}=await import('/admin/youtube-panel-fixture.js');
  const id='aaaaaaaaaaa',comp='ccccccccccc',other='bbbbbbbbbbb';
  const works=[{title:'여름의 기억',episodes:[{videoId:id,number:1},{videoId:other,number:2}],
    compilations:[{videoId:comp,title:'여름의 기억 몰아보기'}]}];
  window.mountMetrics=expired=>{
   window.refreshCalls=[];
   window.removeMetrics=mountYoutubePanel({
    root:document.querySelector('#studioSummary'),active:()=>true,getWorks:()=>works,
    watch:receive=>{receive({at:Date.now()-(expired?7:1)*3600000,rows:[[id,100,null]]});return ()=>{}},
    refresh:async(automatic,report)=>{
     window.refreshCalls.push(automatic);report(3,3);
     return {json:JSON.stringify({at:Date.now(),rows:[[id,102,1],[other,12,0],[comp,14,1]]}),retryAt:Date.now()+600000};
    }
   });
  };
  window.mountMetrics(false);
 });
 const metrics=page.locator('#youtubeMetrics');
 await metrics.waitFor({state:'visible',timeout:5000});
 assert.match(await metrics.innerText(),/1 \/ 3개/);
 await metrics.locator('summary').click();
 await metrics.locator('li a').first().waitFor();
 assert.equal(await metrics.locator('li a').count(),3);
 assert.match(await metrics.locator('ul').innerText(),/여름의 기억 · 2화/);
 assert.match(await metrics.locator('ul').innerText(),/몰아보기/);
 assert.match(await metrics.locator('ul').innerText(),/좋아요 정보 없음/);
 assert.deepEqual(await page.evaluate(()=>window.refreshCalls),[]);
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:850});
  assert.ok(await metrics.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&el.getBoundingClientRect().right<=innerWidth+1),'metric panel overflow '+width);
 }
 await metrics.getByRole('button',{name:'지금 갱신'}).click();
 await metrics.getByText('3 / 3개').waitFor();
 assert.deepEqual(await page.evaluate(()=>window.refreshCalls),[false]);
 assert.ok(await metrics.locator('details').isHidden());
 assert.ok(await metrics.locator('div>button').last().isDisabled());
 await page.evaluate(()=>{window.removeMetrics();window.mountMetrics(true)});
 await metrics.getByText('3 / 3개').waitFor();
 assert.deepEqual(await page.evaluate(()=>window.refreshCalls),[true]);
 await page.evaluate(()=>window.removeMetrics());
 assert.equal(await metrics.count(),0);
 assert.match(await page.locator('#dailyBoard').textContent(),/공개 해제 신고2/);
 // Two applications for a work and one for the studio are one task; the inbox no longer counts them.
 await page.evaluate(()=>document.dispatchEvent(new CustomEvent('operator-counts',{detail:{claims:1}})));
 assert.match(await page.locator('#dailyBoard').textContent(),/제작자 신청3/);assert.ok(await page.locator('#dailyBoard button').filter({hasText:'이용자 추천'}).isHidden());
 await page.evaluate(async()=>{
  const admin=await import('/admin/admin.js'),at=days=>new Date(Date.now()-days*86400000).toISOString().slice(0,10);
  const work=(id,days,status='연재 중')=>({id,title:id+' 작품',creator:'제작자',genre:'기타',type:'드라마',status,language:'한국어',description:'소개',episodes:[{number:1,title:'1화',videoId:'idle0000'+id,start:0,publishedAt:at(days)}]});
  window.idlePrevious=admin.getPublishedCatalog();
  admin.setOnlineCatalog([work('aaa',45),work('bbb',3),work('ccc',90,'완결')]);
  document.dispatchEvent(new CustomEvent('operator-counts',{detail:{}}));
 });
 const idle=page.locator('#dailyBoard button').filter({hasText:'오래 멈춘 연재 작품'});
 assert.match(await idle.textContent(),/작품1$/);
 assert.ok(await idle.isHidden());await page.locator('#dailyLater > summary').click();await idle.click();
 assert.match(await page.locator('#dailyBoard .daily-state').textContent(),/작품 저장 공간 1% 사용/);
 assert.deepEqual(await page.locator('#dailyBoard .finale-work strong').allTextContents(),['aaa 작품']);assert.match(await page.locator('#dailyBoard .finale-work p').first().textContent(),/45일째 새 회차 없음/);assert.ok(await page.locator('#dailyBoard .finale-finish').isVisible());
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'home overflow at '+width);
  if(process.env.TOOL_SHOTS)await page.locator('#dailyBoard').screenshot({path:process.env.TOOL_SHOTS+'/daily-'+width+'.png'});
 }
 // A newest episode titled like a finale is one task: publish as finished, or keep it ongoing until the next episode.
 await page.evaluate(async()=>{
  const admin=await import('/admin/admin.js');
  const work=(id,titles,extra={})=>({id,title:id+' 작품',creator:'제작자',genre:'기타',type:'드라마',status:'연재 중',language:'한국어',description:'소개',tracking:{enabled:true,autoPublish:true,matchTitle:id},episodes:titles.map((title,i)=>({number:i+1,title,videoId:('finale'+id+i).padEnd(11,'0'),start:0})),...extra});
  admin.setOnlineCatalog([work('aaa',['1화','2화 (최종화) 아주 긴 마지막 회차 제목이 좁은 화면에서도 버튼을 밀어내지 않고 줄바꿈되는지 확인합니다']),work('bbb',['1화','2화 결말 엔딩']),work('ccc',['1화 최종 대결','2화'])]);
  localStorage.removeItem('sosoking-admin-still-ongoing');window.finalePublishes=0;window.failFinale=true;
  admin.connectDirectPublish(async options=>{if(options?.confirmed!==true)throw Error('one question only');if(window.failFinale)throw Error('저장 실패 시험');window.finalePublishes++;admin.markCatalogPublished();return true});
  document.dispatchEvent(new CustomEvent('operator-counts',{detail:{}}));
 });
 const finale=page.locator('#dailyBoard .daily-grid button').filter({hasText:'완결로 보이는 작품'}),cards=page.locator('#dailyBoard .finale-work');
 assert.match(await finale.textContent(),/작품2$/);await finale.click();assert.equal(await cards.count(),2);
 for(const width of [320,390,1280]){
  await page.setViewportSize({width,height:844});
  const fit=await cards.first().evaluate(card=>{const all=[...card.querySelectorAll('.finale-actions>*')];return {rows:new Set(all.map(b=>Math.round(b.getBoundingClientRect().top))).size,ok:all.every(b=>b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().height>=44),wide:document.documentElement.scrollWidth<=innerWidth+1}});
  assert.deepEqual(fit,{rows:1,ok:true,wide:true},width+'px finale buttons');
  if(process.env.TOOL_SHOTS)await cards.first().locator('..').screenshot({path:process.env.TOOL_SHOTS+'/finale-'+width+'.png'});
 }
 const finaleState=()=>page.evaluate(async()=>{const w=(await import('/admin/admin.js')).getPublishedCatalog().find(x=>x.id==='aaa');return [w.status,w.finalEpisode??null,w.tracking.enabled,window.finalePublishes]});
 const finishFirst=async accept=>{const asked=page.waitForEvent('dialog').then(async d=>{const text=d.message();await (accept?d.accept():d.dismiss());return text});await cards.first().getByRole('button',{name:'완결로 공개'}).click();return asked};
 assert.match(await finishFirst(false),/aaa 작품[\s\S]*마지막 회차: 2화 \(최종화\)/);assert.deepEqual(await finaleState(),['연재 중',null,true,0]);
 await finishFirst(true);await page.waitForFunction(()=>!document.querySelector('.finale-finish').disabled);assert.deepEqual(await finaleState(),['연재 중',null,true,0],'a failed save changes nothing');
 await page.evaluate(()=>{window.failFinale=false});await finishFirst(true);await cards.nth(1).waitFor({state:'detached'});
 assert.deepEqual(await finaleState(),['완결',2,false,1]);assert.match(await finale.textContent(),/작품1$/);
 await cards.first().getByRole('button',{name:'아직 연재 중'}).click();assert.equal(await cards.count(),0);assert.ok(await finale.isHidden());
 await page.evaluate(async()=>{const admin=await import('/admin/admin.js'),items=admin.getPublishedCatalog(),b=items.find(x=>x.id==='bbb');b.episodes.push({number:3,title:'3화 진짜 최종화',videoId:'finalebbb20',start:0});admin.setOnlineCatalog(items);document.dispatchEvent(new CustomEvent('operator-counts',{detail:{}}))});
 assert.match(await finale.textContent(),/작품1$/);
 await page.evaluate(async()=>(await import('/admin/admin.js')).setOnlineCatalog(window.idlePrevious));
 for(const width of [320,360,390,412,768,820,900,1024,1180,1440]){
   await page.setViewportSize({width,height:844});
   for(const panel of ['overview','intake','links','works','updates','menu','genres','stats','backup','ops']){
     await openPanel(panel);
     assert.equal(await page.locator('#studioBack').isVisible(),!['overview','links','works','menu'].includes(panel),panel+' way back');
     const home={overview:'todo',intake:'todo',updates:'todo',links:'links',works:'works'}[panel]||'more';
     if(width<=900)await assertAdminMobileNav(page,'#studioNav','[data-group='+home+']');
     else assert.equal(await page.locator('#studioNav [aria-pressed=true]').getAttribute('data-group'),home);
     assert.ok(await page.locator(panel==='overview'?'#dailyBoard':'section[data-studio-panel="'+panel+'"]').first().isVisible());
     const result=await page.evaluate(()=>{
       const w=innerWidth;
       const selectors='#authPanel,.workspace-shell,.studio-sidebar,.studio-content, #studioNav button,#studioBack,#studioMenu button,section[data-studio-panel],section[data-studio-panel] button,section[data-studio-panel] input,section[data-studio-panel] select,section[data-studio-panel] textarea';
       return {scroll:document.documentElement.scrollWidth,overflow:[...document.querySelectorAll(selectors)].filter(el=>el.getClientRects().length).map(el=>({name:el.id||el.tagName,rect:el.getBoundingClientRect()})).filter(({rect:r})=>r.left< -1||r.right>w+1).map(x=>x.name)};
     });
     assert.ok(result.scroll<=width+1 && !result.overflow.length,width+'px '+panel+': '+JSON.stringify(result));
   }
   await page.locator('#studioNav [data-panel=menu]').click();await page.locator('#studioMenu [data-panel=stats]').click();await page.locator('#studioBack').click();
   assert.equal(await page.locator('#studioTitle').textContent(),'더보기','back returns to the list');
   const columns=await page.locator('.workspace-shell').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length);
   assert.equal(columns,width<=900?1:2);if(width<=900){const nav=await page.locator('.studio-sidebar').evaluate(el=>({position:getComputedStyle(el).position,bottom:el.getBoundingClientRect().bottom,viewport:innerHeight}));assert.equal(nav.position,'fixed');assert.ok(Math.abs(nav.bottom-nav.viewport)<=2)}
 }

 assert.deepEqual(await page.locator('#studioNav > * > span').allTextContents(),['할 일','영상 등록','작품','제작자','더보기']);assert.equal(await page.locator('#studioCreatorsNav').getAttribute('href'),'/admin/creators/');
 assert.equal(await page.locator('.studio-tasks,.studio-shortcuts,.studio-workbar,#studioMoreMenu,#studioWorkflow,#mobileSave,#episodeUpdatesShortcut').count(),0,'each destination has one entry point');
 assert.ok(await page.locator('#publish').isHidden());assert.equal(await page.locator('#stageDialog,#stageApproval').count(),0);
 // Mobile menu, edit dock and collapsible episode editor. Load the real
 // editor with a local catalog fixture: draft state must come from actual
 // input/change events, not a synthetic status that a blur can overwrite.
 await page.setViewportSize({width:390,height:844});
 await page.locator('#studioNav [data-panel=works]').click();
 await page.evaluate(async()=>{
   const admin=await import('/admin/admin.js');
   const items=await (await fetch('/catalog.json')).json();
   admin.setOnlineCatalog(items);
   if(!admin.selectWorkForEditing(items[0].id))throw Error('Fixture selection failed');
   document.querySelector('#publish').disabled=false;
 });
 const dock=page.locator('#studioMobileDock');
 assert.ok(await dock.isHidden(),'nothing to save yet');
 assert.ok(await page.locator('.work-master').isHidden());await page.locator('#backToWorks').click();assert.ok(await page.locator('#workMasterList').isVisible());assert.ok(await page.locator('.work-detail').isHidden());
 await page.locator('#workMasterList .work-master-item[aria-pressed=true]').click();assert.ok(await page.locator('.work-detail').isVisible());
 const existing=page.locator('#episodes article').first();
 assert.equal(await existing.locator('details').getAttribute('open'),null);
 assert.ok(await page.locator('#workInfoPanel').evaluate(e=>!e.open));
 assert.ok(await page.locator('#workToolsPanel').evaluate(e=>!e.open));
 assert.ok(await page.locator('#quickEpisodePanel').isVisible());assert.ok(await page.locator('#quickEpisodeLinks').isVisible());assert.equal(await page.locator('#quickEpisodePanel :is(input:not([type=checkbox]),textarea):visible').count(),1,'one address box');assert.ok(await page.locator('#externalEpisodePosition').isHidden());await page.locator('#episodePlace').selectOption('middle');assert.ok(await page.locator('#externalEpisodePosition').isVisible());assert.ok(await page.locator('#episodeNumberOptions').isVisible());await page.locator('#episodePlace').selectOption('');assert.ok(await page.locator('#episodeNumberOptions').isHidden());
 await page.locator('#workInfoPanel > summary').click();
 const originalTitle=await page.locator('#editor [name=title]').inputValue();
 if(!await page.locator('#workInfoPanel').evaluate(e=>e.open))await page.locator('#workInfoPanel > summary').click();await page.locator('#editor [name=title]').fill(originalTitle+' 모바일 편집');
 assert.match(await page.locator('#mobileDraftState').textContent(),/수정한 내용/);
 await page.locator('#studioNav [data-panel=links]').click();
 assert.ok(await dock.isVisible());
 assert.equal(await page.locator('#mobilePublish').textContent(),'수정하던 작품으로 이동');
 await page.locator('#mobilePublish').click();
 assert.equal(await page.locator('#studioTitle').textContent(),'작품');
 assert.equal(await page.locator('#editor [name=title]').inputValue(),originalTitle+' 모바일 편집');
 await saveDraft();
 await page.waitForFunction(()=>document.querySelector('#mobileDraftState').textContent==='아직 공개하지 않은 변경이 있습니다');
 const draftTitle=await page.evaluate(async()=>{const admin=await import('/admin/admin.js');return admin.getOnlineCatalog()[0].title});
 assert.equal(draftTitle,originalTitle+' 모바일 편집');
 // Mock only the actual publishing handler; never contact production.
 await page.evaluate(()=>{const b=document.querySelector('#publish');window.testPublishCount=0;b.onclick=()=>window.testPublishCount++});
 await page.locator('#mobilePublish').click();
 assert.equal(await page.evaluate(()=>window.testPublishCount),1);
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.markCatalogPublished()});
 if(!await page.locator('#workInfoPanel').evaluate(e=>e.open))await page.locator('#workInfoPanel > summary').click();
 await page.locator('#editor [name=title]').fill(originalTitle+' 한번에 저장');
 assert.equal(await page.locator('#mobilePublish').textContent(),'저장하고 공개');
 await page.locator('#mobilePublish').click();
 assert.equal(await page.evaluate(()=>window.testPublishCount),2);
 assert.equal(await page.evaluate(async()=>{const a=await import('/admin/admin.js');return a.getOnlineCatalog()[0].title}),originalTitle+' 한번에 저장');
 page.once('dialog',d=>d.accept());await page.locator('#cancelWorkEdit').click();
 assert.equal(await page.locator('#editor [name=title]').inputValue(),originalTitle+' 모바일 편집');
 assert.ok(await page.locator('#cancelWorkEdit').isDisabled());
 await page.locator('#arrangeEpisodes').click();await page.locator('#addEpisode').click();await page.locator('#arrangeEpisodes').click();
 const episode=page.locator('#episodes article').last(),details=episode.locator('details');
 assert.equal(await details.getAttribute('open'),'');
 await episode.locator('[data-field=title]').fill('모바일 테스트 회차');
 assert.match(await episode.locator('summary').textContent(),/모바일 테스트 회차/);
 await episode.locator('summary').click();
 assert.equal(await details.getAttribute('open'),null);
 assert.ok(await episode.locator('[data-field=title]').isHidden());
 await episode.locator('summary').click();
 assert.equal(await episode.locator('[data-field=title]').inputValue(),'모바일 테스트 회차');
 await page.evaluate(()=>{document.activeElement.blur();window.scrollTo(0,document.documentElement.scrollHeight)});
 const nav=await page.locator('.studio-sidebar').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,viewport:innerHeight,position:getComputedStyle(el).position}));
 assert.equal(nav.position,'fixed');assert.ok(Math.abs(nav.bottom-nav.viewport)<=2);
 const dockBounds=await dock.evaluate(el=>el.getBoundingClientRect().toJSON());
 const navBounds=await page.locator('.studio-sidebar').evaluate(el=>el.getBoundingClientRect().toJSON());
 assert.ok(dockBounds.bottom<=navBounds.top+1,'mobile save buttons must not be covered by navigation');


 // Use a mocked worker result, but real admin draft creation and validation.
 await page.locator('#studioNav [data-panel=links]').click();
 assert.ok(await page.locator('#lookupHandle').isVisible());assert.equal(await page.locator('.channel-lookup .channel-prefix-field').count(),0);await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.connectOnlineLookup(async input=>{window.fullChannelLookup=input;return null})});await page.locator('#creatorHandle').fill('https://www.youtube.com/@anasienstudio/videos?si=test');await page.locator('#lookupHandle').click();await page.waitForFunction(()=>window.fullChannelLookup==='https://www.youtube.com/@anasienstudio');assert.equal(await page.locator('#creatorHandle').inputValue(),'https://www.youtube.com/@anasienstudio');assert.ok(await page.locator('#seriesLookup').isHidden());assert.ok(await page.locator('#creatorVideoManager').isHidden());assert.ok(await page.locator('#standardRegistration').isHidden());await page.locator('#advancedLookup > summary').click();assert.ok(await page.locator('#seriesLookup').isVisible());
 await page.evaluate(async()=>{const admin=await import('/admin/admin.js');admin.connectOnlineLookup(async input=>{window.lookupRequest=input;return null});document.querySelector('#links').value='https://youtu.be/aaaaaaa0001'});
 await page.locator('#seriesLookup').click();
 assert.equal(await page.evaluate(()=>window.lookupRequest),'series:https://youtu.be/aaaaaaa0001');
 await page.evaluate(async()=>{const admin=await import('/admin/admin.js');const items=[1,2,3].map(n=>({title:'AI 드라마 검증작 '+n+'화',creator:'테스트 채널',videoId:'aaaaaaa000'+n,episodeHint:n,duration:'PT8M',publishedAt:'2026-11-20',source:'https://youtu.be/aaaaaaa000'+n,autoKind:'드라마',verifiedPublic:true,channelId:'UC'+'s'.repeat(22)}));admin.setOnlineLookupResult({verified:true,items,rejected:[],channels:[],playlists:[],series:{matchTitle:'AI 드라마 검증작',count:3,complete:true,warnings:[]}})});
 await page.locator('#reviewed').check();
 await page.locator('#linkResults input[type=checkbox]').nth(1).uncheck();
 await page.locator('#newFromLinks').click();
 assert.match(await page.locator('#lookupStatus').textContent(),/연속된 회차/);
 await page.locator('#linkResults input[type=checkbox]').nth(1).check();
 page.once('dialog',d=>d.accept());
 await page.locator('#newFromLinks').click();
 assert.equal(await page.locator('#editor [name=title]').inputValue(),'AI 드라마 검증작');
 assert.equal(await page.locator('#episodes article').count(),3);
 assert.equal(await page.locator('#trackEnabled').count(),0);
 assert.equal(await page.locator('#trackAuto').count(),0);
 await saveDraft();
 await page.waitForFunction(()=>document.querySelector('#mobileDraftState').textContent==='아직 공개하지 않은 변경이 있습니다');

 await page.evaluate(async()=>{(await import('/admin/admin.js')).markCatalogPublished()});
 await page.setViewportSize({width:1280,height:800});
 await page.locator('#studioNav [data-panel=links]').click();
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const channel='UC'+'c'.repeat(22),items=[2,1].map(n=>({title:'AI 드라마 강철주먹 '+n+'화',creator:'테스트 제작자',channelId:channel,videoId:'ccccccc000'+n,duration:'PT8M',publishedAt:'2026-11-20',source:'https://youtu.be/ccccccc000'+n,aiEvidence:true,verifiedPublic:true,autoKind:'드라마',typeHint:'review'}));items.push({...items[0],videoId:'ccccccc0003',title:'일반 드라마 줄거리 요약',nonOriginal:true,aiEvidence:false,duration:'PT45S',typeHint:'trailer'},{...items[0],videoId:'ccccccc0004',title:'강철주먹 1~2화 몰아보기',duration:'PT4M',typeHint:'compilation',aiEvidence:true});a.setOnlineLookupResult({verified:true,items,rejected:[],channels:[channel],playlists:[]})});
 assert.ok(await page.locator('#creatorOnlyEpisodes').isChecked());assert.equal(await page.locator('#creatorVideoList article').count(),3,'binge videos are listed with the episodes');assert.match(await page.locator('#creatorVideoCount').textContent(),/그 밖의 영상 1개 숨김/);await page.locator('#creatorOnlyEpisodes').uncheck();assert.equal(await page.locator('#creatorVideoList article').count(),4);const flagged=page.locator('#creatorVideoList article').filter({hasText:'일반 드라마 줄거리 요약'});assert.ok(await flagged.getByRole('button',{name:'회차 선택',exact:true}).isEnabled());assert.match(await flagged.textContent(),/검토 참고/);await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.setRegisteredLookupIds(new Set(['ccccccc0003']));document.querySelector('#creatorVideoSearch').dispatchEvent(new Event('input'))});assert.equal(await page.locator('#creatorVideoList article').count(),3);assert.equal(await page.locator('#creatorVideoList article').filter({hasText:'일반 드라마 줄거리 요약'}).count(),0);assert.ok(await page.locator('#creatorChannelManage').isVisible());assert.match(await page.locator('#creatorChannelManage').getAttribute('href'),/\/admin\/creators\/\?tab=channels&channel=UC/);assert.ok(await page.locator('#creatorRegister').isVisible());assert.equal(await page.locator('#creatorRegister').textContent(),'새 작품으로 등록하고 공개');assert.ok(await page.locator('#creatorVideoManager').isVisible());assert.ok(await page.locator('#standardRegistration').isHidden());
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.connectCuration(async(kind,ids,add)=>{if(kind!=='excluded'||add||ids.join()!=='ccccccc0001')throw Error('unexpected exclusion write');window.releasedVideo=ids[0];return {excluded:[],held:[],trusted:[]}});a.setCuration({excluded:['ccccccc0001']})});
 const blocked=page.locator('#creatorVideoList article').filter({hasText:'AI 드라마 강철주먹 1화'});assert.ok(await blocked.getByRole('button',{name:'회차 선택',exact:true}).isDisabled());assert.match(await blocked.textContent(),/제외/);page.once('dialog',d=>d.dismiss());await blocked.getByRole('button',{name:'재등록 허용 (제외 해제)',exact:true}).click();assert.ok(await blocked.getByRole('button',{name:'회차 선택',exact:true}).isDisabled());page.once('dialog',d=>d.accept());await blocked.getByRole('button',{name:'재등록 허용 (제외 해제)',exact:true}).click();await page.waitForFunction(()=>window.releasedVideo==='ccccccc0001');await blocked.getByRole('button',{name:'회차 선택',exact:true}).waitFor();assert.ok(await blocked.getByRole('button',{name:'회차 선택',exact:true}).isEnabled());
 await page.locator('#creatorFilterOptions > summary').click();await page.locator('#creatorOnlyAI').check();
 assert.equal(await page.locator('#creatorVideoList article').count(),3);
 await page.locator('#creatorVideoList article').first().dragTo(page.locator('#creatorEpisodeDrop'),{sourcePosition:{x:12,y:12},targetPosition:{x:20,y:20}});
 assert.equal(await page.locator('#creatorEpisodeDrop article').count(),1);assert.match(await page.locator('#creatorEpisodeDrop [data-episode-gap="1"]').textContent(),/비워 두기/);
 await page.locator('#creatorVideoList article').nth(1).getByRole('button',{name:'회차 선택',exact:true}).click();assert.match(await page.locator('#creatorEpisodeDrop article').first().textContent(),/강철주먹 1화/);assert.equal(await page.locator('#creatorEpisodeDrop [data-episode-gap]').count(),0);assert.equal(await page.locator('#creatorVideoList article').nth(1).locator('button').count(),2);
 await page.locator('#creatorSelectionOptions > summary').click();await page.locator('#creatorSortEpisodes').click();
 assert.match(await page.locator('#creatorEpisodeDrop article').first().textContent(),/강철주먹 1화/);
 await page.locator('#creatorVideoList article').filter({has:page.locator('strong').filter({hasText:'강철주먹 1~2화 몰아보기'})}).getByRole('button',{name:'몰아보기 선택',exact:true}).click();assert.match(await page.locator('#creatorCompilationList').textContent(),/강철주먹/);await page.locator('#creatorConfirm').check();
 await page.locator('#creatorApply').click();
 assert.equal(await page.locator('#editor [name=title]').inputValue(),'강철주먹');
 assert.equal(await page.locator('#episodes article').count(),2);
 assert.equal(await page.locator('#trackAuto').count(),0);
 await saveDraft();
 await page.waitForFunction(()=>document.querySelector('#mobileDraftState').textContent==='아직 공개하지 않은 변경이 있습니다');
 const created=await page.evaluate(async()=>{const a=await import('/admin/admin.js');return a.getOnlineCatalog().find(w=>w.id==='yt-ccccccc0001')});
 assert.ok(created,'newly saved creator work must exist by its unique ID');
 assert.equal(created.title,'강철주먹');
 assert.deepEqual(created.episodes.map(e=>[e.number,e.videoId]),[[1,'ccccccc0001'],[2,'ccccccc0002']]);assert.equal(created.sourceChannelId,'UC'+'c'.repeat(22));assert.equal(created.compilations[0].videoId,'ccccccc0004');assert.equal(created.compilations[0].from,1);assert.equal(created.compilations[0].to,2);
 const creatorBoardExistingWork=await page.evaluate(async()=>{const a=await import('/admin/admin.js');return a.getOnlineCatalog().find(w=>w.id==='steel-fist')});
 const creatorBoardBaselineWork=await page.evaluate(async()=>{const items=await(await fetch('/catalog.json')).json();return items.find(w=>w.id==='steel-fist')});
 assert.deepEqual(creatorBoardExistingWork,creatorBoardBaselineWork,'same-title existing work must remain unchanged');
 // Finish the independent creator-board fixture before the existing clean desktop test.
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.markCatalogPublished()});
 await page.locator('#studioNav [data-panel=links]').click();
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const channel='UC'+'d'.repeat(22);a.setOnlineLookupResult({verified:true,channels:[channel],playlists:[],rejected:[],items:[{videoId:'direct00001',title:'직접 공개 테스트 1화',creator:'직접 공개 제작자',channelId:channel,duration:'PT90S',verifiedPublic:true,aiEvidence:true,autoKind:'드라마',typeHint:'review'}]});a.connectDirectPublish(async()=>{const w=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');if(!w||!w.adminReviewed||w.sourceChannelId!==channel)throw Error('직접 공개 검토 누락');if(w.type!=='실험 영화'||w.genre!=='역사·과학')throw Error('작품 분류 저장 누락');window.directPublishCount=(window.directPublishCount||0)+1;a.markCatalogPublished()})});await page.locator('#creatorVideoList').getByRole('button',{name:'회차 선택'}).click();await page.locator('#creatorRegister').click();assert.match(await page.locator('#creatorBoardStatus').textContent(),/체크/);assert.equal(await page.locator('#creatorEpisodeDrop article').count(),1);const creatorPicker=page.locator('#creatorClassification');
 assert.equal(await creatorPicker.locator('select option[value="모션코믹"]').count(),0);
 while(await creatorPicker.locator('.class-selected button').count())await creatorPicker.locator('.class-selected button').first().click();
 for(const t of ['실험 영화','역사','과학']){
  await creatorPicker.locator('input').fill(t);
  await creatorPicker.locator('.class-new button').click();
 }
 assert.deepEqual(await creatorPicker.locator('.class-selected button').evaluateAll(list=>list.map(b=>b.dataset.label)),['실험 영화','역사','과학']);
 await creatorPicker.locator('input').fill('판타지');await creatorPicker.locator('.class-new button').click();
 assert.match(await creatorPicker.locator('.class-error').textContent(),/최대 3개/);
 assert.equal(await creatorPicker.locator('.class-selected button').count(),3);
 await page.locator('#creatorConfirm').check();await page.locator('#creatorRegister').click();await page.waitForFunction(()=>window.directPublishCount===1);assert.equal(await page.locator('#studioTitle').textContent(),'영상 등록');
 await page.locator('#studioNav [data-panel=works]').click();await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.selectWorkForEditing('yt-direct00001');const before=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');window.quickEpisodeBefore=before;a.connectOnlineLookup(async(input,options)=>{if(input!=='direct00002'||!options.directOnly)throw Error('expected direct video-only lookup');return {verified:true,channels:[],playlists:[],rejected:[],items:[{videoId:'direct00002',title:'다른 부제목의 원본 2화',creator:before.creator,channelId:before.sourceChannelId,duration:'PT80S',verifiedPublic:true,typeHint:'review'}]}});a.connectDirectPublish(async options=>{if(!options.stayOnWork)throw Error('stay in work editor');window.quickEpisodeAfter=a.getOnlineCatalog().find(w=>w.id===before.id);a.markCatalogPublished();return true})});await page.locator('#quickEpisodeLinks').fill('https://youtu.be/direct00002?si=test');page.once('dialog',d=>{assert.match(d.message(),/기존 작품명/);return d.accept()});await page.locator('#quickEpisodeAdd').click();await page.waitForFunction(()=>!!window.quickEpisodeAfter);const comparison=await page.evaluate(()=>({before:window.quickEpisodeBefore,after:window.quickEpisodeAfter}));assert.deepEqual(comparison.after,{...comparison.before,episodes:[...comparison.before.episodes,{number:2,title:'다른 부제목의 원본 2화',videoId:'direct00002',start:0,duration:80}]});assert.match(await page.locator('#quickEpisodeStatus').textContent(),/공개 완료/);
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const w=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');window.beforeQuickCompilation=w.episodes;a.connectOnlineLookup(async(input,options)=>{if(input!=='comp0000001'||!options.directOnly)throw Error('expected direct compilation lookup');return {verified:true,items:[{videoId:input,title:'직접 공개 테스트 1~2화 몰아보기',creator:w.creator,channelId:w.sourceChannelId,duration:'PT8M',publishedAt:'2026-12-10',verifiedPublic:true,typeHint:'compilation'}]}})});
 await page.locator('#episodePlace').selectOption('compilation');await page.locator('#quickEpisodeLinks').fill('https://youtu.be/comp0000001');page.once('dialog',d=>d.accept());await page.locator('#quickEpisodeAdd').click();await page.locator('#quickEpisodeStatus').filter({hasText:'몰아보기 연결 및 공개 완료'}).waitFor();
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const w=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');if(JSON.stringify(w.episodes)!==JSON.stringify(window.beforeQuickCompilation)||w.compilations[0]?.videoId!=='comp0000001'||!a.publicationEvidence().some(c=>c.videoId==='comp0000001'))throw Error('compilation connection lost original episodes or publication evidence')});
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const w=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');window.beforeMiddleCompilation=w.episodes;a.connectOnlineLookup(async(input,options)=>{if(input!=='midcomp0001'||!options.directOnly)throw Error('expected middle compilation lookup');return {verified:true,items:[{videoId:input,title:'직접 공개 테스트 3~5화 몰아보기',creator:w.creator,channelId:w.sourceChannelId,duration:'PT12M',publishedAt:'2026-12-10',verifiedPublic:true,typeHint:'compilation'}]}})});
 await page.locator('#episodePlace').selectOption('middle');await page.locator('#quickEpisodeLinks').fill('https://youtu.be/midcomp0001');page.once('dialog',d=>d.accept());await page.locator('#quickEpisodeAdd').click();await page.locator('#quickEpisodeStatus').filter({hasText:'회차 삽입 및 공개 완료'}).waitFor();
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const w=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');const c=w.compilations.find(x=>x.videoId==='midcomp0001');if(JSON.stringify(w.episodes)!==JSON.stringify(window.beforeMiddleCompilation)||c?.from!==3||c?.to!==5)throw Error('middle compilation range or original episodes lost')});
await page.evaluate(async()=>{const a=await import('/admin/admin.js');const w=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');a.connectOnlineLookup(async(input,options)=>{if(input!=='repair00001'||!options.directOnly)throw Error('expected direct replacement lookup');return {verified:true,items:[{videoId:'repair00001',title:'수정된 2화',creator:w.creator,channelId:w.sourceChannelId,duration:'PT90S',publishedAt:'2026-11-30T00:00:00Z',verifiedPublic:true,typeHint:'review'}]}})});const repairRow=page.locator('#episodes > article').nth(1);await repairRow.locator('summary').click();await repairRow.locator('[data-field=displayTitle]').fill('이전 표시 제목');await repairRow.locator('[data-replacement-link]').fill('https://youtu.be/repair00001');await saveDraft();assert.match(await page.locator('#editorMessage').textContent(),/확인하지 않은 회차 링크/);page.once('dialog',d=>d.accept());await repairRow.getByRole('button',{name:'새 링크 확인 및 교체'}).click();await repairRow.getByRole('status').filter({hasText:'교체 확인 완료'}).waitFor();assert.equal(await repairRow.locator('[data-field=videoId]').inputValue(),'repair00001');assert.equal(await repairRow.locator('[data-field=duration]').inputValue(),'90');assert.equal(await repairRow.locator('[data-field=title]').inputValue(),'수정된 2화');assert.equal(await repairRow.locator('[data-field=displayTitle]').inputValue(),'');assert.equal(await repairRow.locator('[data-field=publishedAt]').inputValue(),'2026-11-30');assert.match(await repairRow.locator('a').first().getAttribute('href'),/repair00001/);assert.equal(await repairRow.locator('[data-field=start]').inputValue(),'0');await saveDraft();await page.evaluate(async()=>{const a=await import('/admin/admin.js');const w=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');if(w.episodes[1].videoId!=='repair00001'||w.episodes[1].number!==2||w.episodes[1].title!=='수정된 2화'||w.episodes[1].displayTitle||w.episodes[1].duration!==90||w.episodes[1].publishedAt!=='2026-11-30'||!a.publicationEvidence().some(x=>x.videoId==='repair00001'))throw Error('replacement draft not retained');a.markCatalogPublished()});await page.evaluate(async()=>{const a=await import('/admin/admin.js');const w=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');window.beforeMode=w.episodes[1];a.connectOnlineLookup(async(input,options)=>{if(input!=='repair00001'||!options.directOnly)throw Error('expected current original lookup');return {verified:true,items:[{videoId:input,title:'공식 제목',creator:w.creator,channelId:w.sourceChannelId,verifiedPublic:true,externalOnly:true}]}})});await repairRow.locator('summary').click();page.once('dialog',d=>d.accept());await repairRow.getByRole('button',{name:'재생 상태 확인 · YouTube 전환'}).click();await repairRow.getByRole('status').filter({hasText:'YouTube 전용 전환 완료'}).waitFor();assert.equal(await repairRow.locator('[data-field=externalOnly]').inputValue(),'true');await saveDraft();await page.evaluate(async()=>{const a=await import('/admin/admin.js');const e=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001').episodes[1];if(JSON.stringify({...window.beforeMode,externalOnly:true})!==JSON.stringify(e)){const {externalOnly,...rest}=e;if(externalOnly!==true||Object.keys(window.beforeMode).some(k=>window.beforeMode[k]!==rest[k]))throw Error('playback switch changed episode metadata')}a.markCatalogPublished()});if(!await page.locator('#workInfoPanel').evaluate(e=>e.open))await page.locator('#workInfoPanel > summary').click();while(await page.locator('#editorClassification .class-selected button').count())await page.locator('#editorClassification .class-selected button').first().click();const genreAddEditor=page.locator('#editorClassification .class-new');await genreAddEditor.locator('input').fill('액션');await genreAddEditor.locator('button').click();await genreAddEditor.locator('input').fill('판타지');await genreAddEditor.locator('button').click();await saveDraft();await page.evaluate(async()=>{const a=await import('/admin/admin.js');const w=a.getOnlineCatalog().find(w=>w.id==='yt-direct00001');if(w.type!=='액션'||w.genre!=='판타지')throw Error('multi-classification save failed');a.markCatalogPublished()});await openPanel('works');await page.locator('#newWork').click();assert.ok(await page.locator('#editor').isVisible(),'a blank work opens the editor');assert.ok(await page.locator('#editorClassification select option[value="액션"]').count());assert.ok(await page.locator('#editorClassification select option[value="판타지"]').count());if(!await page.locator('#workInfoPanel').evaluate(e=>e.open))await page.locator('#workInfoPanel > summary').click();await page.locator('#editorClassification select').selectOption('액션');if(!await page.locator('#workInfoPanel').evaluate(e=>e.open))await page.locator('#workInfoPanel > summary').click();await page.locator('#editorClassification select').selectOption('판타지');assert.deepEqual(await page.locator('#editorClassification .class-selected button').evaluateAll(list=>list.map(b=>b.dataset.label)),['액션','판타지']);if(!await page.locator('#workInfoPanel').evaluate(e=>e.open))await page.locator('#workInfoPanel > summary').click();while(await page.locator('#editorClassification .class-selected button').count())await page.locator('#editorClassification .class-selected button').first().click();await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.selectWorkForEditing('yt-direct00001')});await page.locator('#studioNav [data-panel=links]').click();await page.evaluate(async()=>{const a=await import('/admin/admin.js');const channel='UC'+'f'.repeat(22);a.setOnlineLookupResult({verified:true,channels:[channel],playlists:[],rejected:[],items:[{videoId:'single00001',title:'단독 작품 전편 몰아보기',creator:'단독 테스트 제작자',channelId:channel,duration:'PT3M',verifiedPublic:true,typeHint:'compilation',autoKind:'드라마'}]});a.connectDirectPublish(async()=>{window.singlePublication=a.getOnlineCatalog().find(w=>w.id==='yt-single00001');a.markCatalogPublished();return true})});await page.locator('#creatorOnlyEpisodes').check();assert.equal(await page.locator('#creatorVideoList article').count(),1,'a binge video is visible without changing a filter');await page.locator('#creatorVideoList').getByRole('button',{name:'몰아보기 선택'}).click();assert.ok(await page.locator('#creatorRegister').isEnabled());assert.match(await page.locator('#creatorPublishHint').textContent(),/따로 된 작품/);await page.locator('#creatorConfirm').check();page.once('dialog',d=>d.accept());await page.locator('#creatorRegister').click();await page.waitForFunction(()=>!!window.singlePublication);const single=await page.evaluate(()=>window.singlePublication);assert.equal(single.episodes.length,1);assert.equal(single.episodes[0].videoId,'single00001');assert.equal(single.status,'완결');
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const channel='UC'+'g'.repeat(22);a.setOnlineLookupResult({verified:true,channels:[channel],playlists:[],rejected:[],items:[{videoId:'mixed000001',title:'첫 번째 부제 1화',creator:'동일 제작자',channelId:channel,duration:'PT2M',verifiedPublic:true,typeHint:'review',autoKind:'드라마'},{videoId:'mixed000002',title:'두 번째 부제 2화',creator:'동일 제작자',channelId:channel,duration:'PT2M',verifiedPublic:true,typeHint:'review',autoKind:'드라마'}]});a.connectDirectPublish(async()=>{window.mixedPublication=a.getOnlineCatalog().find(w=>w.id==='yt-mixed000001');a.markCatalogPublished();return true})});await page.locator('#creatorVideoList article').first().getByRole('button',{name:'회차 선택'}).click();await page.locator('#creatorVideoList article').nth(1).getByRole('button',{name:'회차 선택'}).click();assert.match(await page.locator('#creatorTitleWarning').textContent(),/서로 다른 작품명/);await page.locator('#creatorConfirm').check();page.once('dialog',d=>{assert.match(d.message(),/서로 다른 작품명/);return d.dismiss()});await page.locator('#creatorRegister').click();assert.equal(await page.locator('#creatorEpisodeDrop article').count(),2);assert.match(await page.locator('#creatorBoardStatus').textContent(),/취소/);page.once('dialog',d=>d.accept());await page.locator('#creatorRegister').click();await page.waitForFunction(()=>!!window.mixedPublication);assert.deepEqual(await page.evaluate(()=>window.mixedPublication.episodes.map(e=>[e.number,e.videoId])),[[1,'mixed000001'],[2,'mixed000002']]);
 await dock.waitFor({state:'hidden'});
 assert.ok(await dock.isHidden());
  await page.setViewportSize({width:1280,height:800});
 // Desktop keeps the same actions available for long episode lists.
 await page.locator('#studioNav [data-panel=works]').click();
 await page.evaluate(async()=>{const admin=await import('/admin/admin.js');const items=await(await fetch('/catalog.json')).json();admin.setOnlineCatalog(items);admin.selectWorkForEditing(items[0].id)});
 assert.ok(await dock.isHidden());
 assert.equal(await page.locator('#episodes details[open]').count(),0);
 assert.equal(await page.locator('#episodes .episode-row-actions:visible').count(),0,'episode rows are quiet until asked');assert.ok(await page.locator('#addEpisode').isHidden());
 await page.locator('#arrangeEpisodes').click();assert.equal(await page.locator('#episodes .episode-row-actions:visible').count(),await page.locator('#episodes article').count());assert.ok(await page.locator('#addEpisode').isVisible());
 await page.locator('#arrangeEpisodes').click();assert.equal(await page.locator('#episodes .episode-row-actions:visible').count(),0);
 await page.locator('#workSearch').fill('없는 작품 필터');
 assert.match(await page.locator('#workSearchStatus').textContent(),/검색 결과 0개/);
 assert.equal(await page.locator('#works').inputValue(),'seocho-24','search must preserve the active editor');
 await page.locator('#workSearch').fill('');
 await page.setViewportSize({width:1440,height:900});
 assert.ok(await page.locator('#workMasterList').isVisible());
 assert.ok(await page.locator('#workMasterList .work-master-item[aria-pressed=true]').isVisible());
 const masterGeometry=await page.locator('.work-master-detail').evaluate(e=>{const [a,b]=[...e.children].map(x=>x.getBoundingClientRect());return {left:a.right,right:b.left}});
 assert.ok(masterGeometry.left<=masterGeometry.right);
 // Registered work list and episode labels prefer the separate display titles.
 const titleFixture=await page.evaluate(async()=>{const admin=await import('/admin/admin.js');const items=await(await fetch('/catalog.json')).json();const w=items[0];const original={title:w.title,episode:w.episodes[0].title};w.displayTitle='  등록 표시용 작품  ';w.episodes[0].displayTitle='  등록 표시용 회차  ';admin.setOnlineCatalog(items);admin.selectWorkForEditing(w.id);return {id:w.id,...original}});
 assert.equal(await page.locator('#works option:checked').textContent(),'등록 표시용 작품');
 assert.equal(await page.locator('#workMasterList .work-master-item[aria-pressed=true] strong').textContent(),'등록 표시용 작품');
 assert.equal(await page.locator('#workDetailTitle').textContent(),'등록 표시용 작품');
 assert.match(await page.locator('#episodes .episode-edit-summary').first().textContent(),/등록 표시용 회차/);
 assert.equal(await page.locator('#editor [name=title]').inputValue(),titleFixture.title);
 const titleRow=page.locator('#episodes > article').first();
 await titleRow.locator('summary').click();
 assert.equal(await titleRow.locator('[data-field=title]').inputValue(),titleFixture.episode);
 await titleRow.locator('[data-field=displayTitle]').fill('실시간 회차 표시명');
 assert.match(await titleRow.locator('summary').textContent(),/실시간 회차 표시명/);
 await titleRow.locator('[data-field=displayTitle]').fill('   ');
 assert.ok((await titleRow.locator('summary').textContent()).includes(titleFixture.episode.trim()));
 await titleRow.locator('[data-field=displayTitle]').fill('  등록 표시용 회차  ');
 await page.locator('#workSearch').fill(titleFixture.title);
 assert.ok(await page.locator('#workMasterList .work-master-item[aria-pressed=true]').isVisible());
 await page.locator('#workSearch').fill('');
 await page.evaluate(async()=>{const admin=await import('/admin/admin.js');const items=await(await fetch('/catalog.json')).json();items[0].displayTitle='   ';admin.setOnlineCatalog(items);admin.selectWorkForEditing(items[0].id)});
 assert.equal(await page.locator('#works option:checked').textContent(),titleFixture.title.trim());
 assert.equal(await page.locator('#workMasterList .work-master-item[aria-pressed=true] strong').textContent(),titleFixture.title.trim());
 await page.evaluate(async()=>{const admin=await import('/admin/admin.js');const items=await(await fetch('/catalog.json')).json();admin.setOnlineCatalog(items);admin.selectWorkForEditing(items[0].id)});
 // Both panes must fit a bounded workspace, independently of the amount of editor content.
 for(const height of [900,1080,800]){
  await page.setViewportSize({width:1440,height});
  await page.waitForFunction(()=>{
   const grid=document.querySelector('.work-master-detail'),left=document.querySelector('.work-master'),right=document.querySelector('.work-detail'),list=document.querySelector('#workMasterList');
   const h=grid.getBoundingClientRect().height;
   return h>0&&h<=innerHeight&&Math.abs(left.getBoundingClientRect().height-h)<=2&&Math.abs(right.getBoundingClientRect().height-h)<=2&&list.clientHeight>0&&getComputedStyle(right).overflowY==='auto';
  },{},{timeout:5000});
 }
 await page.setViewportSize({width:1440,height:900});
 // Add temporary overflowing content and wheel repeatedly at the editor bottom.
 await page.locator('.work-detail').evaluate(pane=>{const spacer=document.createElement('div');spacer.id='workScrollTestSpacer';spacer.style.height='1800px';pane.append(spacer);pane.scrollTop=pane.scrollHeight});
 await page.locator('.work-master-detail').scrollIntoViewIfNeeded();
 // Resizing schedules pane fitting on the next animation frame; scroll only once geometry settles.
 await page.evaluate(async()=>{for(let frame=0;frame<3;frame++)await new Promise(requestAnimationFrame);const pane=document.querySelector('.work-detail');pane.scrollTop=pane.scrollHeight;});
 await page.waitForFunction(()=>{const pane=document.querySelector('.work-detail');return pane.scrollHeight>pane.clientHeight&&Math.abs(pane.scrollTop+pane.clientHeight-pane.scrollHeight)<=2},{},{timeout:5000});
 const paneState=()=>page.evaluate(()=>{const pane=document.querySelector('.work-detail'),grid=document.querySelector('.work-master-detail'),list=document.querySelector('#workMasterList');return {pageHeight:document.documentElement.scrollHeight,pageY:window.scrollY,gridHeight:grid.clientHeight,listHeight:list.clientHeight,paneHeight:pane.clientHeight,scrollHeight:pane.scrollHeight,scrollTop:pane.scrollTop}});
 const bounds=await page.locator('.work-detail').boundingBox();
 await page.mouse.move(bounds.x+bounds.width/2,bounds.y+Math.min(bounds.height/2,100));
 const initial=await paneState();
 assert.ok(initial.scrollHeight>initial.paneHeight);
 assert.ok(Math.abs(initial.scrollTop+initial.paneHeight-initial.scrollHeight)<=2);
 for(let i=0;i<4;i++){
  await page.mouse.wheel(0,1000);
  await page.evaluate(async()=>{for(let frame=0;frame<12;frame++)await new Promise(requestAnimationFrame)});
  const now=await paneState();
  for(const key of ['pageHeight','pageY','gridHeight','listHeight','paneHeight','scrollHeight','scrollTop'])assert.ok(Math.abs(now[key]-initial[key])<=2,'editor bottom scroll must not change '+key);
 }
 await page.locator('.work-detail').evaluate(pane=>{pane.querySelector('#workScrollTestSpacer').remove();pane.scrollTop=0});

 // Regression: overflowing lists must never compress multi-line titles into adjacent rows.
 const listLayout=await page.locator('#workMasterList').evaluate(list=>{
  const originals=[...list.children],scrollTop=list.scrollTop;
  const rows=Array.from({length:24},(_,i)=>{const row=originals[0].cloneNode(true);row.removeAttribute('data-work-id');row.querySelector('strong').textContent=i%2?'긴 작품 제목 [이능력 퇴마 판타지] 매우 긴 부제 '+i:'짧은 제목 '+i;row.querySelector('small').textContent='길이가 긴 제작자 이름 · 21회 · 연재 중';return row});
  list.replaceChildren(...rows);
  const measured=rows.map(row=>{const box=row.getBoundingClientRect(),title=row.querySelector('strong').getBoundingClientRect(),meta=row.querySelector('small').getBoundingClientRect();return {top:box.top,bottom:box.bottom,titleBottom:title.bottom,metaTop:meta.top,metaBottom:meta.bottom,shrink:getComputedStyle(row).flexShrink}});
  const overflow=list.scrollHeight>list.clientHeight;
  list.replaceChildren(...originals);list.scrollTop=scrollTop;
  return {measured,overflow};
 });
 assert.ok(listLayout.overflow,'long lists must scroll');
 assert.ok(listLayout.measured.every((r,i)=>r.shrink==='0'&&r.titleBottom<=r.metaTop&&r.metaBottom<=r.bottom&&(!i||listLayout.measured[i-1].bottom<=r.top)),'titles, metadata and rows must not overlap');

  const masterIds=await page.locator('#workMasterList .work-master-item').evaluateAll(rows=>rows.map(x=>x.dataset.workId));
  const registered=await page.evaluate(async()=>{const a=await import('/admin/admin.js');return Object.fromEntries(a.getOnlineCatalog().map(w=>[w.id,w.addedAt||'']))});
  assert.ok(masterIds.every((id,i)=>!i||registered[masterIds[i-1]]>=registered[id]),'the newest registration must be on top of the work list');
  assert.ok(masterIds.length>1);
  await page.locator('#workMasterList .work-master-item').nth(1).click();
  assert.equal(await page.locator('#works').inputValue(),masterIds[1]);
  assert.equal(await page.locator('#workMasterList .work-master-item[aria-pressed=true]').getAttribute('data-work-id'),masterIds[1]);
  await page.locator('#workMasterList .work-master-item').first().click();
  assert.equal(await page.locator('#works').inputValue(),masterIds[0]);
 await page.setViewportSize({width:390,height:844});
 const firstTitle=page.locator('#episodes article').first().locator('[data-field=title]');
 await page.locator('#episodes article summary').first().click();
 const episodeTitle=await firstTitle.inputValue();await firstTitle.fill('');
 await page.locator('#episodes article summary').first().click();await saveDraft();
 assert.ok(await firstTitle.isVisible(),'required invalid input must expand its episode');
 await firstTitle.fill(episodeTitle);
 // Hidden required work information must expand on validation; no data is lost by folding.
 if(!await page.locator('#workInfoPanel').evaluate(e=>e.open))await page.locator('#workInfoPanel > summary').click();
 const titleField=page.locator('#editor [name=title]'),savedTitle=await titleField.inputValue();await titleField.fill('');await page.locator('#workInfoPanel > summary').click();await saveDraft();assert.ok(await titleField.isVisible());await titleField.fill(savedTitle);
 if(!await page.locator('#workInfoPanel').evaluate(e=>e.open))await page.locator('#workInfoPanel > summary').click();await page.locator('#editor [name=title]').fill('초안 보존 검증');await saveDraft();
 assert.ok(await page.locator('#mobilePublish').isEnabled());
 await openPanel('backup');
 page.once('dialog',d=>d.dismiss());
 await page.locator('#catalogFile').setInputFiles({name:'empty-catalog.json',mimeType:'application/json',buffer:Buffer.from('[]')});
 await page.waitForFunction(()=>document.querySelector('#catalogFile').value==='');
 assert.ok(await page.evaluate(async()=>(await import('/admin/admin.js')).getOnlineCatalog().some(w=>w.title==='초안 보존 검증')),'cancelled import must keep the unpublished draft');
 for(const width of [768,900,901,1280,1320,1440,1920,2560]){await page.setViewportSize({width,height:800});const dockAlignment=await page.evaluate(()=>{const content=document.querySelector('.studio-content').getBoundingClientRect(),dock=document.querySelector('#studioMobileDock').getBoundingClientRect();return Math.abs(content.left-dock.left)+Math.abs(content.right-dock.right)});assert.ok(dockAlignment<=2,'desktop action dock must align with editor content at '+width+'px; deviation '+dockAlignment)}
 await page.setViewportSize({width:1280,height:800});

 // Exclude non-registerable candidates and delete registered works via mocked writes.
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.setOnlineCatalog(await(await fetch('/catalog.json')).json());a.connectCuration(async(kind,ids,add)=>{window.moderationExcluded=ids;return {excluded:add?ids:[],held:[],trusted:[]}});a.setOnlineCandidates([{title:'일반 영상 테스트',creator:'테스트 채널',videoId:'ccccccc0001',duration:'PT8M',discoveryKind:'popular'}]);a.connectWorkDelete(async ids=>{window.deletedWorks=ids;const old=a.getOnlineCatalog();a.acceptQuickCatalog(old.filter(w=>!ids.includes(w.id)));return {count:ids.length,removed:1}})});
 await page.locator('#studioNav [data-panel=works]').click();
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.selectWorkForEditing(a.getOnlineCatalog()[0].id)});
 const checkId=await page.locator('#works').inputValue();
 await page.locator('#confirmFinal').click();
 assert.equal(await page.locator('#editor [name=status]').inputValue(),'완결');
 assert.ok(await page.locator('#finalConfirmed').isChecked());
 await saveDraft();
 assert.ok(await page.evaluate(async(id)=>{const w=(await import('/admin/admin.js')).getOnlineCatalog().find(w=>w.id===id);return w.finalEpisode===w.episodes.length},checkId));
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.setOnlineCatalog(await(await fetch('/catalog.json')).json());a.selectWorkForEditing(a.getOnlineCatalog()[0].id)});
 // Unchecked works are one choice in the work list; the check itself is part of the work.
 await openPanel('works');await page.locator('#workStatusFilter').selectOption('pending');
 {const expected=await page.evaluate(async()=>(await import('/admin/admin.js')).getOnlineCatalog().filter(w=>!w.hidden&&!w.adminReviewed).length);assert.ok(expected>0);assert.match(await page.locator('#workSearchStatus').textContent(),new RegExp('검색 결과 '+expected+'개'));}
 await page.locator('#workStatusFilter').selectOption('flagged');
 await page.evaluate(async()=>{const a=await import('/admin/admin.js'),id=a.getOnlineCatalog()[1].id;window.flaggedId=id;a.setCatalogReviewFlags([{id,rows:[{reason:'회차 번호 확인'}]}])});
 {const row=page.locator('#workMasterList [data-work-id="'+await page.evaluate(()=>window.flaggedId)+'"]');assert.match(await row.textContent(),/회차 번호 확인/);}
 await page.locator('#workStatusFilter').selectOption('');
 await page.evaluate(()=>{for(let n=document.querySelector('#adminReviewed');n;n=n.parentElement)if(n.tagName==='DETAILS')n.open=true});
 await page.locator('#adminReviewed').check();await saveDraft();
 assert.ok(await page.evaluate(async(id)=>(await import('/admin/admin.js')).getOnlineCatalog().find(w=>w.id===id).adminReviewed,checkId));
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.setOnlineCatalog(await(await fetch('/catalog.json')).json());a.selectWorkForEditing(a.getOnlineCatalog()[0].id)});
 await page.locator('#studioNav [data-panel=works]').click();const deleteId=await page.locator('#works').inputValue();
 page.once('dialog',d=>d.accept());
 await page.evaluate(()=>{document.querySelector('#workToolsPanel').open=true});await page.locator('#removeWork').click();
 await page.waitForFunction(()=>document.querySelector('#message').textContent.includes('삭제 완료'));
 assert.deepEqual(await page.evaluate(()=>window.deletedWorks),[deleteId]);
 assert.ok(await page.evaluate(async()=>!(await import('/admin/admin.js')).getOnlineCatalog().some(w=>w.id===window.deletedWorks[0])));
 // Final compact style keeps square controls and accessible touch targets.
 assert.ok(await page.locator('#mobilePublish').evaluate(e=>parseFloat(getComputedStyle(e).borderTopLeftRadius)<=6));
 // Selecting or deselecting a lower mobile upload preserves both nested and page scroll offsets.
 await page.setViewportSize({width:390,height:844});await page.locator('#studioNav [data-panel=links]').click();
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const channel='UC'+'m'.repeat(22);const rows=Array.from({length:28},(_,i)=>({videoId:'mob'+String(i).padStart(8,'0'),title:'스크롤 검증 '+(i+1)+'화',creator:'모바일 검증 제작자',channelId:channel,duration:'PT8M',publishedAt:'2026-11-20',verifiedPublic:true,aiEvidence:true,autoKind:'드라마',typeHint:'review'}));a.setRegisteredLookupIds([]);a.setCuration({});a.setOnlineLookupResult({verified:true,items:rows,channels:[channel],playlists:[],rejected:[]})});
 await page.locator('#creatorOnlyEpisodes').check();const lower=page.locator('#creatorVideoList [data-video-id="mob00000016"] .creator-select[data-kind=episode]');await lower.scrollIntoViewIfNeeded();const position=()=>page.evaluate(()=>({list:document.querySelector('#creatorVideoList').scrollTop,page:window.scrollY}));const beforeSelect=await position();assert.ok(beforeSelect.list>100,'mobile list must be scrolled before selecting');await lower.click();assert.equal(await lower.getAttribute('aria-pressed'),'true');const afterSelect=await position();assert.ok(Math.abs(afterSelect.list-beforeSelect.list)<=3&&Math.abs(afterSelect.page-beforeSelect.page)<=3,'selection should preserve scroll position: '+JSON.stringify({beforeSelect,afterSelect}));assert.match(await page.locator('#creatorJumpSelection').textContent(),/선택 1개/);await lower.click();assert.equal(await lower.getAttribute('aria-pressed'),'false');const afterDeselect=await position();assert.ok(Math.abs(afterDeselect.list-beforeSelect.list)<=3&&Math.abs(afterDeselect.page-beforeSelect.page)<=3,'deselection should preserve scroll position: '+JSON.stringify(afterDeselect));
 // A successful public registration removes selected rows; continue on the next original without resetting lookup or filters.
 await page.locator('#creatorVideoSearch').fill('스크롤 검증');await page.locator('#creatorFilterOptions > summary').click();await page.locator('#creatorOnlyAI').check();
 await lower.scrollIntoViewIfNeeded();await lower.click();await page.evaluate(()=>{const root=document.querySelector('#creatorVideoList'),row=root.querySelector('[data-video-id="mob00000016"]');root.scrollTop+=row.getBoundingClientRect().top-root.getBoundingClientRect().top-root.clientTop});
 const nextId='mob00000017';await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.connectDirectPublish(async()=>{a.markCatalogPublished();a.refreshCreatorLookupBoard();document.querySelector('#creatorNextActions').hidden=false;a.refreshCreatorLookupBoard();return true})});
 await page.locator('#creatorJumpSelection').click();await page.locator('#creatorConfirm').check();await page.locator('#creatorRegister').click();await page.waitForFunction(()=>document.querySelector('#creatorBoardStatus').textContent.includes('작품 공개 완료'));
 assert.equal(await page.locator('#creatorVideoSearch').inputValue(),'스크롤 검증');assert.ok(await page.locator('#creatorOnlyAI').isChecked());assert.ok(await page.locator('#creatorOnlyEpisodes').isChecked());assert.equal(await lower.count(),0);
 const resumed=await page.evaluate(id=>{const root=document.querySelector('#creatorVideoList'),row=root.querySelector('[data-video-id="'+id+'"]');return {scroll:root.scrollTop,offset:row.getBoundingClientRect().top-root.getBoundingClientRect().top-root.clientTop,pageTop:root.getBoundingClientRect().top}},nextId);
 assert.ok(resumed.scroll>100&&Math.abs(resumed.offset)<=4&&resumed.pageTop<744,'publish must resume at the next original: '+JSON.stringify(resumed));
 assert.ok(await page.locator('#creatorVideoList [data-video-id="'+nextId+'"] .creator-select[data-kind=episode]').isEnabled());
 // Icon controls, genre rename preview and explicit catalog publication boundary.
 await page.locator('#studioNav [data-panel=works]').click();await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.selectWorkForEditing(a.getOnlineCatalog()[0].id)});
 assert.equal(await page.locator('.adminhead .backlink').getAttribute('aria-label'),'시청 사이트');assert.equal(await page.locator('.adminhead .backlink svg').count(),1);assert.equal(await page.locator('#confirmFinal').textContent(),'회차마감');const firstEpisode=page.locator('#episodes > article').first();await page.locator('#arrangeEpisodes').click();assert.equal(await firstEpisode.getByRole('button',{name:'회차 삭제',exact:true}).locator('svg').count(),1);assert.ok(await firstEpisode.getByRole('button',{name:'회차 삭제',exact:true}).isVisible());assert.ok(await firstEpisode.getByRole('button',{name:'위로 이동',exact:true}).isDisabled());page.once('dialog',d=>d.dismiss());const originalRows=await page.locator('#episodes > article').count();await firstEpisode.getByRole('button',{name:'회차 삭제',exact:true}).click();assert.equal(await page.locator('#episodes > article').count(),originalRows);await page.locator('#arrangeEpisodes').click();
 assert.equal(await page.locator('#studioNav [data-panel=genres]').count(),0);

 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.markCatalogPublished();window.classificationBefore=a.getOnlineCatalog()});
 await openPanel('genres');assert.ok(await page.locator('#workGenrePanel').isVisible());assert.ok(await page.locator('#resetClassifications').isHidden());
 await page.locator('#workGenrePanel>summary').click();
 for(const width of [320,390,760,901,1280,1440]){
  await page.setViewportSize({width,height:900});
  assert.ok(await page.locator('#resetClassifications').evaluate(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.left>=0&&r.right<=innerWidth+1&&document.documentElement.scrollWidth<=innerWidth+1}));
 }
 await page.setViewportSize({width:390,height:844});
 // A local-only option can be deleted. Used options support a reversible rename.
 await page.evaluate(async()=>{
  const core=await import('/admin/curation-core.js');
  core.rememberClassificationOption('genre','미사용 항목');
  document.getElementById('workGenrePanel').open=false;
 });
 await page.locator('#workGenrePanel>summary').click();
 await page.locator('#classSource').selectOption('미사용 항목');
 assert.ok(await page.locator('#forgetClass').isEnabled());
 page.once('dialog',d=>d.accept());await page.locator('#forgetClass').click();
 assert.equal(await page.locator('#classSource option[value="미사용 항목"]').count(),0);
 const used=await page.locator('#classSource option').evaluateAll(opts=>opts.find(o=>o.textContent.includes('개'))?.value);
 assert.ok(used);
 await page.locator('#classSource').selectOption(used);
 assert.ok(await page.locator('#forgetClass').isDisabled());
 await page.locator('#classDestination').fill('테스트 새 분류');
 page.once('dialog',d=>d.accept());await page.locator('#renameClass').click();
 assert.match(await page.locator('#classManageStatus').textContent(),/아직 공개 전/);
 assert.ok(await page.evaluate(async()=>{
  const a=await import('/admin/admin.js');
  return JSON.stringify(a.getPublishedCatalog())===JSON.stringify(window.classificationBefore)&&a.hasCatalogChanges()&&a.getOnlineCatalog().some(w=>[w.type,...w.genre.split('·')].includes('테스트 새 분류'));
 }));
 page.once('dialog',d=>d.accept());
 await page.evaluate(async()=>{document.getElementById('publish').disabled=false;(await import('/admin/admin.js')).cancelCurrentEdit()});
 assert.ok(await page.evaluate(async()=>JSON.stringify((await import('/admin/admin.js')).getOnlineCatalog())===JSON.stringify(window.classificationBefore)));
 await openPanel('genres');await page.evaluate(()=>{document.getElementById('workGenrePanel').open=true});
 page.once('dialog',d=>d.dismiss());await page.locator('#resetClassifications').click();
 assert.ok(await page.evaluate(async()=>JSON.stringify((await import('/admin/admin.js')).getOnlineCatalog())===JSON.stringify(window.classificationBefore)));
 page.once('dialog',d=>d.accept());await page.locator('#resetClassifications').click();
 assert.match(await page.locator('#classificationResetStatus').textContent(),/아직 공개 전/);
 assert.equal(await page.locator('#workStatusFilter').inputValue(),'unclassified');
 assert.ok(await page.evaluate(async()=>{const a=await import('/admin/admin.js');const next=a.getOnlineCatalog();return JSON.stringify(next)===JSON.stringify(window.classificationBefore.map(w=>({...w,type:'미분류',genre:'미분류'})))&&JSON.stringify(a.getPublishedCatalog())===JSON.stringify(window.classificationBefore)}));
 // Shared settings fixture: existing works change immediately, without a catalog draft.
 await page.evaluate(async()=>{
  const a=await import('/admin/admin.js'),c=await import('/admin/classification.js');
  a.setOnlineCatalog(window.classificationBefore);let settings=null;
  a.connectGenreManagement(async action=>{const result=c.planGenreChange(a.getPublishedCatalog(),settings,action);settings=result.rows;a.acceptQuickCatalog(result.items);return result});
 });
 await openPanel('genres');await page.evaluate(()=>{document.getElementById('workGenrePanel').open=true});
 await page.locator('#classSource').selectOption(used);
 assert.ok(await page.locator('#forgetClass').isEnabled());
 page.once('dialog',d=>d.accept());await page.locator('#forgetClass').click();
 await page.locator('#classManageStatus').filter({hasText:'장르 설정 저장 완료'}).waitFor();
 assert.ok(await page.evaluate(async label=>{const a=await import('/admin/admin.js'),c=await import('/admin/classification.js');const items=a.getPublishedCatalog();return !a.hasCatalogChanges()&&items.every(w=>!c.hasClassification(w,label))&&JSON.stringify(items.map(w=>w.episodes))===JSON.stringify(window.classificationBefore.map(w=>w.episodes))},used));
 await page.locator('#classLevel').selectOption('format');
 assert.ok(await page.locator('#classSource option[value="시리즈"]').count());
 await page.locator('#newSharedGenre').fill('장편');await page.locator('#addSharedGenre').click();
 await page.locator('#classSource option[value="장편"]').waitFor({state:'attached'});
 await page.evaluate(async()=>{(await import('/admin/admin.js')).connectGenreManagement(null)});
 // Review-only update list: same work/channel, no publication or lookup until explicit approval.
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const fixture={id:'yt-direct00001',title:'후속 검증 작품',displayTitle:'후속 검증 작품',creator:'후속 검증 제작자',genre:'기타',language:'한국어',type:'드라마',status:'연재 중',description:'후속 회차 후보 회귀 검사용 작품',addedAt:'2026-12-01',sourceChannelId:'UC'+'d'.repeat(22),adminReviewed:true,automationLocked:true,tracking:{enabled:false,autoPublish:false,matchTitle:'후속 검증 작품'},episodes:[{number:1,title:'후속 검증 작품 1화',videoId:'direct00001',start:0,duration:90}]};a.setOnlineCatalog([fixture]);a.setEpisodeUpdates([{workId:fixture.id,videoId:'newupdate01',title:'후속 검증 작품 2화',episode:2,channelId:fixture.sourceChannelId,externalOnly:true,publishedAt:'2026-12-01',checkedAt:Date.now()}],{eligible:1,state:{used:1}})});
 await openPanel('updates');assert.equal(await page.locator('#studioMenu [data-panel=updates] .candidate-count').textContent(),'1');assert.match(await page.locator('#episodeUpdatesList').textContent(),/YouTube 전용/);await page.locator('#episodeUpdatesList').getByRole('button',{name:'회차 추가'}).click();assert.equal(await page.locator('#quickEpisodeLinks').inputValue(),'https://www.youtube.com/watch?v=newupdate01');assert.equal(await page.evaluate(async()=>{const a=await import('/admin/admin.js');return a.getOnlineCatalog().find(x=>x.id==='yt-direct00001').episodes.length}),1);
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.setCuration({excluded:['newupdate01']})});assert.match(await page.locator('#episodeUpdatesStatus').textContent(),/후보 0개/);
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');const w=a.getOnlineCatalog()[0];a.connectOnlineLookup(async(input,options)=>{if(input!=='https://www.youtube.com/channel/'+w.sourceChannelId||!options.directOnly)throw Error('expected direct channel lookup');return {verified:true,channels:[w.sourceChannelId],items:[{videoId:'newupdate02',title:'후속 검증 작품 2화',creator:w.creator,channelId:w.sourceChannelId,verifiedPublic:true,typeHint:'review',duration:'PT90S',publishedAt:'2026-12-01'}]}})});await page.locator('#scanWorkUpdates').click();await page.locator('#workUpdateCandidates').getByText('2화 · 후속 검증 작품 2화',{exact:true}).waitFor();await page.locator('#workUpdateCandidates').getByRole('button',{name:'회차 추가'}).click();assert.equal(await page.locator('#quickEpisodeLinks').inputValue(),'https://www.youtube.com/watch?v=newupdate02');assert.match(await page.locator('#workScanStatus').textContent(),/후보 1개/);
 // One press checks the original and asks; declining keeps the catalogue, accepting adds and publishes.
 await page.evaluate(async()=>{
  const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];window.updatePublished=0;
  a.connectOnlineLookup(async()=>({verified:true,channels:[],playlists:[],rejected:[],items:[{videoId:'newupdate02',title:w.title+' 2화',creator:w.creator,channelId:w.sourceChannelId,verifiedPublic:true,typeHint:'review',duration:'PT90S',publishedAt:'2026-12-01'}]}));
  a.connectDirectPublish(async()=>{window.updatePublished++;a.markCatalogPublished();return true});
 });
 assert.match(await page.locator('#workMasterList .candidate-count').textContent(),/새 회차 1/);
 page.once('dialog',d=>d.dismiss());await page.locator('#workUpdateCandidates').getByRole('button',{name:'회차 추가'}).click();
 await page.locator('#quickEpisodeStatus').filter({hasText:'취소'}).waitFor();assert.equal(await page.evaluate(()=>window.updatePublished),0);
 page.once('dialog',d=>d.accept());await page.locator('#workUpdateCandidates').getByRole('button',{name:'회차 추가'}).click();
 await page.locator('#quickEpisodeStatus').filter({hasText:'공개 완료'}).waitFor();
 assert.deepEqual(await page.evaluate(async()=>[(await import('/admin/admin.js')).getPublishedCatalog()[0].episodes.map(e=>e.videoId),window.updatePublished]),[['direct00001','newupdate02'],1]);
 assert.ok(await page.locator('#workUpdateCandidates').isHidden());assert.equal(await page.locator('#workMasterList .candidate-count').count(),0);
 // A follow-up found through the channel lookup is offered to its registered work, and stays changeable.
 await page.evaluate(async()=>{
  const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];
  document.dispatchEvent(new CustomEvent('studio-panel',{detail:'links'}));
  a.setOnlineLookupResult({verified:true,channels:[w.sourceChannelId],playlists:[],rejected:[],items:[{videoId:'followup003',title:w.title+' 3화',creator:w.creator,channelId:w.sourceChannelId,verifiedPublic:true,typeHint:'review',duration:'PT90S',publishedAt:'2026-12-02'}]});
 });
 await page.locator('#creatorVideoList').getByRole('button',{name:'회차 선택'}).click();
 assert.equal(await page.locator('#creatorTarget').inputValue(),'yt-direct00001');
 assert.equal(await page.locator('#creatorRegister').textContent(),'기존 작품에 회차 추가하고 공개');
 await page.locator('#creatorTarget').selectOption('');assert.equal(await page.locator('#creatorRegister').textContent(),'새 작품으로 등록하고 공개');
 await page.evaluate(async()=>{const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];a.setOnlineCatalog([{...w,episodes:w.episodes.slice(0,1)}])});
 // Every upload offers both uses; a binge title is found, matched to its work and one press moves it either way.
 await page.evaluate(async()=>{
  const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];a.setCuration({});
  const row=(videoId,title,extra={})=>({videoId,title,creator:w.creator,channelId:w.sourceChannelId,verifiedPublic:true,typeHint:'review',duration:'PT40M',publishedAt:'2026-12-02',...extra});
  a.setOnlineLookupResult({verified:true,channels:[w.sourceChannelId],playlists:[],rejected:[],items:[row('bingepick01','['+w.title+' EP.01-12] 시즌1 1부 몰아보기 · 누명 | 부제',{typeHint:'compilation'}),row('bingepick02','한 번에 보는 이야기 [풀버전]'),row('bingepick03','사이트에서 못 트는 몰아보기',{typeHint:'compilation',externalOnly:true}),row('bingepick04','예고편',{typeHint:'trailer'})]});
 });
 // Other uploads stay one press away.
 await page.locator('#creatorVideoSearch').fill('예고편');assert.equal(await page.locator('#creatorVideoList article').count(),0);await page.locator('#creatorVideoList').getByRole('button',{name:'전체 영상 보기',exact:true}).click();assert.equal(await page.locator('#creatorVideoList article').count(),1);await page.locator('#creatorOnlyEpisodes').check();await page.locator('#creatorVideoSearch').fill('');
 const binge=id=>page.locator('#creatorVideoList [data-video-id="'+id+'"]'),use=(id,kind)=>binge(id).locator('.creator-select[data-kind='+kind+']');
 assert.ok(await page.locator('#creatorOnlyEpisodes').isChecked());assert.equal(await page.locator('#creatorVideoList article').count(),3);assert.ok(await page.locator('#creatorCompilationBox').isHidden());
 assert.match(await use('bingepick01','compilation').getAttribute('class'),/suggested/);assert.match(await use('bingepick02','compilation').getAttribute('class'),/suggested/);assert.ok(await use('bingepick03','compilation').isDisabled());assert.ok(await use('bingepick03','episode').isEnabled());
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});await use('bingepick01','compilation').click();const g=await binge('bingepick01').evaluate(row=>{const [a,b]=[...row.querySelectorAll('.creator-kind button')].map(x=>x.getBoundingClientRect());return {clip:[...row.querySelectorAll('.creator-kind button')].some(x=>x.scrollWidth>x.clientWidth+1),line:Math.abs(a.top-b.top),height:a.height,right:b.right,row:row.getBoundingClientRect().right,over:document.documentElement.scrollWidth-innerWidth}});assert.ok(!g.clip&&g.line<1&&g.height>=(width<=760?44:36)&&g.right<=g.row+1&&g.over<=1,JSON.stringify(g));if(process.env.BINGE_SHOTS)await page.locator('#creatorVideoManager').screenshot({path:process.env.BINGE_SHOTS+'/binge-'+width+'.png'});await use('bingepick01','compilation').click()}
 await use('bingepick01','compilation').click();assert.equal(await use('bingepick01','compilation').getAttribute('aria-pressed'),'true');
 assert.equal(await page.locator('#creatorTarget').inputValue(),'yt-direct00001');assert.equal(await page.locator('#creatorTargetLabel').textContent(),'어느 작품의 몰아보기인가요?');assert.equal(await page.locator('#creatorRegister').textContent(),'기존 작품에 몰아보기 추가하고 공개');assert.match(await page.locator('#creatorBoardStatus').textContent(),/몰아보기로 보여/);
 await use('bingepick01','episode').click();assert.equal(await use('bingepick01','compilation').getAttribute('aria-pressed'),'false');assert.equal(await page.locator('#creatorEpisodeDrop article').count(),1);assert.ok(await page.locator('#creatorCompilationBox').isHidden());assert.equal(await page.locator('#creatorTarget').inputValue(),'');
 await use('bingepick01','episode').click();assert.equal(await page.locator('#creatorWorkTitle').inputValue(),'','the offered name leaves with the last video');
 await use('bingepick02','compilation').click();assert.equal(await page.locator('#creatorTarget').inputValue(),'','an unknown name is never attached by itself');assert.equal(await page.locator('#creatorRegister').textContent(),'새 작품으로 등록하고 공개');await use('bingepick02','compilation').click();
 await use('bingepick01','compilation').click();await page.evaluate(async()=>{const a=await import('/admin/admin.js');window.beforeBinge=a.getOnlineCatalog()[0].episodes;a.connectDirectPublish(async()=>{window.bingeWork=structuredClone(a.getOnlineCatalog());a.markCatalogPublished();return true})});
 await page.locator('#creatorConfirm').check();await page.locator('#creatorRegister').click();await page.waitForFunction(()=>!!window.bingeWork);
 assert.deepEqual(await page.evaluate(()=>[window.bingeWork.length,JSON.stringify(window.bingeWork[0].episodes)===JSON.stringify(window.beforeBinge),window.bingeWork[0].compilations.map(c=>[c.videoId,c.from,c.to]).at(-1)]),[1,true,['bingepick01',1,12]]);
 // Adding a binge link to a work without choosing its place first is noticed instead of refused.
 await page.evaluate(async()=>{const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));a.selectWorkForEditing(w.id);a.connectOnlineLookup(async()=>({verified:true,items:[{videoId:'bingepick05',title:w.title+' 13~24화 몰아보기',creator:w.creator,channelId:w.sourceChannelId,duration:'PT40M',publishedAt:'2026-12-10',verifiedPublic:true,typeHint:'compilation'}]}))});
 await page.locator('#episodePlace').selectOption('');await page.locator('#quickEpisodeLinks').fill('https://youtu.be/bingepick05');await page.locator('#quickEpisodeAdd').click();await page.locator('#quickEpisodeStatus').filter({hasText:'한 번 더'}).waitFor();assert.equal(await page.locator('#episodePlace').inputValue(),'compilation');
 page.once('dialog',d=>d.accept());await page.locator('#quickEpisodeAdd').click();await page.locator('#quickEpisodeStatus').filter({hasText:'몰아보기 연결 및 공개 완료'}).waitFor();
 await page.evaluate(async()=>{const a=await import('/admin/admin.js'),{compilations,...w}=a.getOnlineCatalog()[0];a.setOnlineCatalog([w])});
 // A single video becomes a finished short film with one button and one question, from both lookup lists.
 await page.evaluate(async()=>{
  const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];window.beforeFilms=a.getOnlineCatalog();window.filmPublishes=0;
  const row=(videoId,title,extra={})=>({videoId,title,creator:w.creator,channelId:w.sourceChannelId,verifiedPublic:true,aiEvidence:true,typeHint:'review',duration:'PT12M',publishedAt:'2026-12-20',source:'https://youtu.be/'+videoId,...extra});
  window.filmRow=row;document.dispatchEvent(new CustomEvent('studio-panel',{detail:'links'}));
  a.connectDirectPublish(async options=>{if(options?.confirmed!==true)throw Error('one question only');if(window.failFilm)throw Error('저장 실패 시험');window.filmPublishes++;a.markCatalogPublished();return true});
  a.setOnlineLookupResult({verified:true,channels:[w.sourceChannelId],playlists:[],rejected:[],items:[row('shortfilm01','AI 단편 영화 | 바다의 끝',{chapters:[{title:'하나',start:0},{title:'둘',start:300}]}),row('shortfilm02','마지막 등대'),row('shortfilm03','새로운 이야기 1화'),row('shortfilm04','예고편',{typeHint:'trailer'}),row('shortfilm05','짧은 장면',{duration:'PT40S'})]});
 });
 const filmButton=id=>page.locator('#creatorVideoList [data-video-id="'+id+'"] [data-kind=film]');
 assert.deepEqual(await page.locator('#creatorVideoList > article').evaluateAll(list=>list.map(x=>x.dataset.videoId)),['shortfilm01','shortfilm02','shortfilm03'],'single films are listed without opening every upload');
 assert.equal(await filmButton('shortfilm03').count(),0,'a numbered episode is not offered as a film');
 assert.match(await filmButton('shortfilm02').getAttribute('class'),/suggested/);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});const g=await filmButton('shortfilm01').evaluate(b=>({clip:b.scrollWidth>b.clientWidth+1,height:b.getBoundingClientRect().height,right:b.getBoundingClientRect().right,row:b.closest('article').getBoundingClientRect().right,over:document.documentElement.scrollWidth-innerWidth}));assert.ok(!g.clip&&g.height>=(width<=760?44:36)&&g.right<=g.row+1&&g.over<=1,JSON.stringify(g));if(process.env.FILM_SHOTS)await page.locator('#creatorVideoManager').screenshot({path:process.env.FILM_SHOTS+'/film-'+width+'.png'})}
 await page.locator('#creatorVideoList [data-video-id=shortfilm03] [data-kind=episode]').click();
 const films=()=>page.evaluate(async()=>(await import('/admin/admin.js')).getOnlineCatalog().filter(w=>w.id.startsWith('yt-shortfilm')));
 page.once('dialog',d=>d.dismiss());await filmButton('shortfilm01').click();assert.equal((await films()).length,0,'declining registers nothing');
 await page.evaluate(()=>{window.failFilm=true});page.once('dialog',d=>d.accept());await filmButton('shortfilm01').click();await page.locator('#creatorBoardStatus').filter({hasText:'저장 실패 시험'}).waitFor();
 assert.equal((await films()).length,0);assert.equal(await page.evaluate(async()=>(await import('/admin/admin.js')).hasCatalogChanges()),false,'a failed save leaves no draft');
 await page.evaluate(()=>{window.failFilm=false});
 let filmQuestions=0;const countFilm=d=>{filmQuestions++;assert.match(d.message(),/단편영화로 등록하고 바로 공개/);return d.accept()};page.on('dialog',countFilm);
 await filmButton('shortfilm01').click();await page.locator('#creatorBoardStatus').filter({hasText:'단편영화 공개 완료'}).waitFor();page.off('dialog',countFilm);
 assert.equal(filmQuestions,1);assert.equal(await page.evaluate(()=>window.filmPublishes),1);
 const [film]=await films();assert.deepEqual([film.type,film.workForm,film.status,film.episodes.length,film.title],['영화','단편','완결',1,'AI 단편 영화 | 바다의 끝']);
 assert.equal(await page.locator('#creatorVideoList [data-video-id=shortfilm01]').count(),0,'a registered film leaves the list');assert.equal(await page.locator('#creatorEpisodeDrop article').count(),1,'videos being arranged stay selected');
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');a.setOnlineLookupResult({verified:true,channels:[],playlists:[],rejected:[],items:[window.filmRow('shortfilm02','마지막 등대')]})});
 page.once('dialog',d=>d.accept());await page.locator('#linkResults [data-kind=film]').click();await page.locator('#lookupStatus').filter({hasText:'단편영화 공개 완료'}).waitFor();
 assert.equal((await films()).length,2);assert.equal(await page.locator('#linkResults [data-kind=film]').count(),0);
 // A short film can be refiled as a series; binge videos and seasons open up right after saving.
 const placeOff=()=>page.evaluate(()=>document.querySelector('#episodePlace option[value=compilation]').disabled||document.querySelector('#episodePlace option[value=compilation]').hidden);
 await page.evaluate(async()=>{const a=await import('/admin/admin.js');document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));a.selectWorkForEditing('yt-shortfilm01');document.querySelector('#workInfoPanel').open=true});
 assert.match(await page.locator('#seasonStatus').textContent(),/유형을 시리즈로 바꿔/);assert.equal(await placeOff(),true);
 await page.locator('#editor [data-form-type="시리즈"]').click();await page.evaluate(()=>document.querySelector('#editor').requestSubmit());await page.locator('#seasonStatus').filter({hasText:'연결된 시즌이 없습니다'}).waitFor();
 const refiled=(await films()).find(w=>w.id==='yt-shortfilm01');assert.deepEqual([refiled.type==='영화',refiled.workForm,refiled.episodes.length,refiled.title],[false,'시리즈',1,film.title]);assert.equal(await placeOff(),false);
 await page.evaluate(async()=>{(await import('/admin/admin.js')).setOnlineCatalog(window.beforeFilms)});
 // Same-title seasons are reported as linked; a differently titled one is linked from both ends by one choice.
 await page.evaluate(async()=>{
  const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];window.beforeSeasons=w;
  const make=(id,title)=>({...w,id,title,displayTitle:'',type:'드라마',seriesTitle:undefined,season:undefined,episodes:[{number:1,title:title+' 1화',videoId:id.padEnd(11,'0'),start:0,duration:60}]});
  a.setOnlineCatalog(JSON.parse(JSON.stringify([make('season-a1','시즌 연결 작품 시즌 1'),make('season-a2','시즌 연결 작품 시즌 2'),make('season-b1','지옥 이야기 처음 편'),make('season-b2','지옥 이야기 시즌2')])));
  document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}));a.selectWorkForEditing('season-a2');document.querySelector('#workInfoPanel').open=true;
 });
 assert.match(await page.locator('#seasonStatus').textContent(),/연결됨 · 시즌 연결 작품 · 시즌 1, 시즌 2\(이 작품\)/);assert.equal(await page.evaluate(async()=>(await import('/admin/admin.js')).hasEditorChanges()),false);
 await page.evaluate(async()=>{(await import('/admin/admin.js')).selectWorkForEditing('season-b2');document.querySelector('#workInfoPanel').open=true});
 assert.match(await page.locator('#seasonStatus').textContent(),/연결된 시즌이 없습니다/);assert.ok(await page.locator('#seasonPartner').isVisible());
 await page.locator('#seasonPartner').selectOption('season-b1');assert.equal(await page.locator('#editor [name=season]').inputValue(),'2');assert.equal(await page.locator('#editor [name=seriesTitle]').inputValue(),'지옥 이야기 처음 편');assert.match(await page.locator('#seasonStatus').textContent(),/저장하고 공개하면/);await page.locator('#editor [name=seriesTitle]').fill('지옥 이야기');
 if(process.env.SEASON_SHOTS)for(const width of [390,1280]){await page.setViewportSize({width,height:844});await page.locator('.season-editor').screenshot({path:process.env.SEASON_SHOTS+'/admin-'+width+'.png'})}
 await page.evaluate(()=>document.querySelector('#editor').requestSubmit());await page.locator('#seasonStatus').filter({hasText:'연결됨 · 지옥 이야기 · 시즌 1, 시즌 2(이 작품)'}).waitFor();
 assert.deepEqual(await page.evaluate(async()=>(await import('/admin/admin.js')).getOnlineCatalog().map(w=>[w.id,w.seriesTitle??null,w.season??null])),[['season-a1',null,null],['season-a2',null,null],['season-b1','지옥 이야기',1],['season-b2','지옥 이야기',2]]);
 await page.evaluate(async()=>{(await import('/admin/admin.js')).setOnlineCatalog([window.beforeSeasons])});
 // A batch must start at the next episode, stop at the first gap and never publish on preparation.
 await page.evaluate(async()=>{
  const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];
  a.setOnlineCatalog([w]);a.setCuration({});
  a.setEpisodeUpdates([5,3,2].map(n=>({workId:w.id,channelId:w.sourceChannelId,videoId:'batchtest0'+n,episode:n,title:w.title+' '+n+'화',checkedAt:Date.now()})));
 });
 await openPanel('updates');
 await page.locator('#episodeUpdatesList .batch-prepare').click({timeout:5000});
 assert.equal(await page.locator('#quickEpisodeLinks').inputValue(),'https://www.youtube.com/watch?v=batchtest02\nhttps://www.youtube.com/watch?v=batchtest03');
 assert.equal(await page.evaluate(async()=>(await import('/admin/admin.js')).getOnlineCatalog()[0].episodes.length),1);
 // A partial manual check supersedes checked videos and keeps unseen scheduled candidates.
 await page.evaluate(async()=>{
  const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];
  a.setOnlineCatalog([w]);a.selectWorkForEditing(w.id);a.setCuration({});
  const row=n=>({workId:w.id,channelId:w.sourceChannelId,videoId:'partial'+String(n).padStart(4,'0'),episode:n,title:w.title+' '+n+'화',publishedAt:'2026-12-01',checkedAt:Date.now()-60000});
  a.setEpisodeUpdates([row(2),row(3),row(4)]);
  a.connectOnlineLookup(async()=>({verified:true,channels:[w.sourceChannelId],truncated:true,items:[2,6].map(n=>({...row(n),verifiedPublic:true,typeHint:'review',duration:'PT90S'})),rejected:[{videoId:row(3).videoId}]}));
 });
 await page.locator('#scanWorkUpdates').click();
 await page.locator('#workUpdateCandidates').getByText(/4화 ·/).waitFor();
 assert.equal(await page.locator('#workUpdateCandidates .episode-update-row').count(),3);
 assert.doesNotMatch(await page.locator('#workUpdateCandidates').textContent(),/3화 ·/);
 await page.locator('#workUpdateCandidates').getByRole('button',{name:'회차 추가'}).click();
 assert.match(await page.locator('#workScanStatus').textContent(),/후보 3개 · 최근 영상 일부 확인/);
 const reportTime=await page.evaluate(async()=>{
  const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0],at=Date.now();
  const fresh={workId:w.id,channelId:w.sourceChannelId,videoId:'partial0005',episode:5,title:w.title+' 5화',checkedAt:at};
  a.setEpisodeUpdates([fresh],{state:{audit:{[w.sourceChannelId]:{at,status:'ok',truncated:true,inspected:['partial0002','partial0005']}}}});
  return at;
 });
 const partialList=await page.locator('#episodeUpdatesList').textContent();
 assert.match(partialList,/6화 ·/);assert.match(partialList,/5화 ·/);assert.match(partialList,/4화 ·/);
 assert.doesNotMatch(partialList,/[23]화 ·/);
 await page.evaluate(async at=>{
  const a=await import('/admin/admin.js'),w=a.getOnlineCatalog()[0];
  a.setEpisodeUpdates([],{state:{audit:{[w.sourceChannelId]:{at:at+1,status:'ok',truncated:false}}}});
 },reportTime);
 assert.equal(await page.locator('#episodeUpdatesList .episode-update-row').count(),0);
 // Regression: open and closed episode rows must keep icon geometry at desktop/mobile widths.
 const episodeRow=page.locator('#episodes > article').first();await page.locator('#arrangeEpisodes').click();await episodeRow.locator('.episode-edit-summary').click();
 for(const width of [320,390,760,1024,1280,1920]){await page.setViewportSize({width,height:900});const geometry=await episodeRow.evaluate(row=>{const a=row.querySelector('.episode-row-actions'),s=row.querySelector('.episode-edit-summary'),check=row.querySelector('.episode-keep-label input'),rect=e=>e.getBoundingClientRect(),ar=rect(a),sr=rect(s),cr=rect(check),buttons=[...a.querySelectorAll('button')].map(b=>({w:rect(b).width,h:rect(b).height,svg:!!b.querySelector('svg')}));return {buttons,header:ar.top>=sr.top-3&&ar.bottom<=sr.bottom+6,check:{w:cr.width,h:cr.height},row:rect(row).width,body:row.querySelector('.episode-edit-fields').scrollWidth,overflow:document.documentElement.scrollWidth>innerWidth+1}});assert.ok(geometry.header,'actions must stay in episode header '+JSON.stringify(geometry));assert.ok(geometry.buttons.every(b=>b.svg&&b.w<=44&&b.h<=44&&b.h>=(width<=760?44:30)),'no stretched deletion buttons '+JSON.stringify(geometry));assert.ok(geometry.check.w<=20&&geometry.check.h<=20,'native checkbox must not stretch');assert.ok(!geometry.overflow,'episode editor overflow at '+width);}
 await episodeRow.locator('.episode-edit-summary').click();assert.ok(await episodeRow.getByRole('button',{name:'회차 삭제',exact:true}).isVisible());
 await page.setViewportSize({width:1280,height:900});
 await page.evaluate(async()=>{
  const admin=await import('/admin/admin.js');
  const items=await(await fetch('/catalog.json')).json();
  admin.setOnlineCatalog(items);admin.selectWorkForEditing(items[0].id);
  admin.connectWorkDelete(async()=>{throw Error('unexpected deletion')});
 });
 await page.locator('#studioNav [data-panel=works]').click();
 const id=await page.evaluate(async()=>(await import('/admin/admin.js')).getOnlineCatalog()[0].episodes[0].videoId);
 await page.locator('#workSearch').fill('https://youtu.be/'+id+'?t=3');
 assert.ok(await page.locator('#workMasterList .work-master-item').count()>0);
 assert.doesNotMatch(await page.locator('#workSearchStatus').textContent(),/검색 결과 0개/);
 await page.locator('#operatorNote summary').click({timeout:4000});
 await page.locator('#operatorNote textarea').fill('다시 확인');
 await page.locator('#operatorNote button').click();
 assert.equal(await page.evaluate(()=>window.noteFixture.text),'다시 확인');
 await openPanel('genres');
 await page.locator('#deleteWorkList input').first().check();
 await page.locator('.batch-tools > summary').click();
 await page.locator('.batch-tools select[aria-label="일괄 분류 처리"]').selectOption('replace');
 await page.locator('#batchClassification [data-form-type="단편"]').click();
 page.once('dialog',d=>d.accept());
 await page.locator('.batch-tools > button').click();
 assert.ok(await page.evaluate(async()=>{const a=await import('/admin/admin.js');return a.hasCatalogChanges()&&a.getOnlineCatalog()[0].workForm==='단편'&&a.getPublishedCatalog()[0].workForm!=='단편'}));
 await openPanel('updates');
 await page.locator('#trackingBoard summary').click();
 await page.locator('#trackingBoard article').first().waitFor({timeout:5000});
 await page.evaluate(()=>window.unmountOps());
 assert.equal(errors.length,0,errors.join('; '));
 console.log('Admin workspace responsive layout passed for ten panels at ten viewport widths');
 }finally{await browser?.close();server.close()}
