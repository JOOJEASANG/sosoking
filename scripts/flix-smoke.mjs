import {chromium} from 'playwright';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');const p=path.join('dist-public',u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);try{const data=fs.readFileSync(p);res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.json')?'application/json':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':p.endsWith('.png')?'image/png':p.endsWith('.webmanifest')?'application/manifest+json':'text/html');res.end(data)}catch{res.statusCode=404;res.end()}});await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});try{const page=await browser.newPage({viewport:{width:412,height:840},hasTouch:true});await page.route('https://i.ytimg.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360" viewBox="0 0 480 360"><rect width="480" height="360" fill="#333"/></svg>'}));await page.route('https://www.youtube.com/iframe_api',route=>route.fulfill({contentType:'application/javascript',body:'window.YT={PlayerState:{PLAYING:1,PAUSED:2,ENDED:0},Player:class{constructor(id,o){this.o=o;window.mockPlayer=this;this.t=o.playerVars.start||0;const frame=document.createElement("iframe");frame.id=id;frame.width="640";frame.height="360";frame.title="Mock YouTube player";document.getElementById(id).replaceWith(frame);setTimeout(()=>o.events.onReady(),0)}getCurrentTime(){return this.t}getDuration(){return 802}getPlayerState(){return this.state??5}playVideo(){window.mockPlays=(window.mockPlays||0)+1}destroy(){}}};window.onYouTubeIframeAPIReady();'}));const base='http://127.0.0.1:'+server.address().port;await page.goto(base+'/works/seocho-24/?ep=2');await page.locator('.shared-episode').waitFor();assert.match(await page.locator('#seoPlay').getAttribute('href'),/work=seocho-24&ep=2/);assert.equal(await page.locator('.shared-episode').getAttribute('data-episode'),'2');await page.goto(base+'/works/seocho-24/?ep=999');await page.waitForFunction(()=>document.getElementById('seoPlay')?.textContent.includes('최신 등록 상태 확인'));assert.match(await page.locator('#seoPlay').getAttribute('href'),/work=seocho-24&ep=999/);await page.goto(base+'/creators/');assert.ok(await page.locator('.seo-list a').count()>0);assert.ok(await page.locator('.public-header .public-nav svg').count()>=4);await page.locator('#discoverySearch').fill('no-such-creator-123');assert.ok(await page.locator('#discoveryEmpty').isVisible());await page.locator('#discoverySearch').fill('');assert.ok(await page.locator('.seo-card-art').first().isVisible());await page.goto(base);await page.locator('#viewerConsent').waitFor({state:'visible'});assert.equal(await page.evaluate(()=>localStorage.getItem('sosoking.flix.policyConsent')),null);await page.locator('#viewerConsentAccept').click();await page.locator('#viewerConsent').waitFor({state:'hidden'});assert.equal(await page.evaluate(()=>localStorage.getItem('sosoking.flix.policyConsent')),'2026-11-30-v1');await page.locator('#hero').waitFor({state:'visible'});
 // The same button finds a classification in either field, once per work.
 const group=page.locator('#genres'),classButton=name=>group.getByRole('button',{name,exact:true});
 assert.ok(await group.isHidden(),'genres belong to the work list');await page.locator('#mainNav [data-tab=browse]').click();
 assert.equal(await group.locator('[data-classification="드라마"]').count(),1);
 await page.locator('#classMore').click();
 const catalog=JSON.parse(fs.readFileSync('dist-public/catalog.json','utf8'));
 const expectGenre=async genre=>{
  const selectedWorks=await page.locator('#listing .work').evaluateAll(nodes=>nodes.map(node=>node.dataset.work));
  const expected=catalog.filter(w=>!w.hidden&&[w.type,...w.genre.split('·')].includes(genre));
  assert.ok(expected.length>0);
  assert.deepEqual(new Set(selectedWorks),new Set(expected.map(w=>w.id)));
  assert.equal(await group.locator('[aria-pressed=true]').count(),1);
  assert.equal(await classButton(genre).getAttribute('aria-pressed'),'true');
 };
 await classButton('액션').click();await expectGenre('액션');
 assert.ok(await classButton('드라마').isEnabled());
 await classButton('드라마').click();await expectGenre('드라마');
 assert.equal(await classButton('액션').getAttribute('aria-pressed'),'false');
 assert.doesNotMatch(await page.locator('#listing').innerText(),/드라마 · 드라마|액션 · 드라마 · 드라마/);
 await page.locator('#classMore').click();
 assert.equal(await group.locator('[aria-pressed=true]:visible').count(),1);
 await page.locator('#mainNav [data-tab=home]').click();
 await page.locator('#mainNav [data-tab=browse]').click();
 await expectGenre('드라마');
 await page.locator('#classMore').click();
 const next=group.locator('button[data-classification]:not([data-classification=""]):not([aria-pressed=true])').first();
 assert.ok(await next.isEnabled());await next.click();
 assert.equal(await group.locator('button[aria-pressed=true]').count(),1);
 assert.match(await page.locator('#classHint').innerText(),/선택한 장르만 표시/);
 await group.locator('button[data-classification]:not([data-classification=""])[aria-pressed=true]').click();
 assert.equal(await classButton('전체').getAttribute('aria-pressed'),'true');
 await classButton('액션').click();await classButton('전체').click();
 assert.equal(await classButton('전체').getAttribute('aria-pressed'),'true');
 assert.ok(await classButton('액션').isEnabled());
 assert.equal(await page.locator('#formFilters').count(),0);
 assert.equal(await group.locator('[data-classification="단편"],[data-classification="시리즈"],[data-classification="기타"],[data-classification="영화"]').count(),0);
 assert.equal(await page.locator('#classTitle').textContent(),'장르');
 await classButton('액션').click();
 assert.ok(await page.locator('#listing .work').count()>0);
 const cardMeta=await page.locator('#listing .work .details>.meta').allTextContents();
 assert.ok(cardMeta.every(t=>! /(?:^| · )(단편|시리즈|기타|영화)(?: · |$)/.test(t)));
 await classButton('전체').click();

 // The filter row stays on one line on phones and starts neutral.
 for(const width of [320,360,412,600]){
  await page.setViewportSize({width,height:840});
  const boxes=await page.locator('#filters select').evaluateAll(list=>list.map(e=>{const r=e.getBoundingClientRect();return {top:r.top,left:r.left,right:r.right,height:r.height,value:e.value}}));
  assert.equal(boxes.length,3);
  assert.ok(boxes.every((b,i)=>Math.abs(b.top-boxes[0].top)<=1&&b.height>=44&&b.right<=width&&(!i||boxes[i-1].right<=b.left+1)&&b.value===''),JSON.stringify(boxes));
  const views=await page.locator('#workViews button').evaluateAll(list=>list.map(e=>e.getBoundingClientRect().height));assert.equal(views.length,3);assert.ok(views.every(h=>h>=44));
 }
 await page.setViewportSize({width:412,height:840});await page.getByRole('button',{name:'홈',exact:true}).click();
 for(const id of ['workViews','searchArea','filters'])assert.ok(await page.locator('#'+id).isHidden(),id+' stays off the first screen');

// All five selectors stay in one fully visible row on mobile, and the first screen never moves by itself.
await page.locator('.hero-controls').waitFor({state:'visible'});assert.equal(await page.locator('.hero-pause').count(),0);
const checkHeroRow=async(width)=>{await page.setViewportSize({width,height:840});const result=await page.locator('.hero-controls').evaluate(el=>{const outer=el.getBoundingClientRect(),buttons=[...el.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {top:r.top,left:r.left,right:r.right,width:r.width,height:r.height,scroll:b.scrollWidth,client:b.clientWidth}});return {outer:{left:outer.left,right:outer.right},buttons}});assert.equal(result.buttons.length,5);const first=result.buttons[0];for(const b of result.buttons){assert.ok(Math.abs(b.top-first.top)<=1&&b.left>=result.outer.left-1&&b.right<=result.outer.right+1&&b.height>=44&&b.width>0&&b.scroll<=b.client+1,JSON.stringify({width,result}))}};
for(const width of [320,360,390,412,600])await checkHeroRow(width);
{const before=await page.locator('#hero h2').textContent();await page.locator('.hero-controls button').nth(1).click();assert.notEqual(await page.locator('#hero h2').textContent(),before,'a dot opens another work')}
await page.setViewportSize({width:412,height:840});
assert.equal(await page.getByRole('button',{name:'TV 모드',exact:true}).count(),0);assert.equal(await page.locator('#tvHelp,#tvExit,#tvMode').count(),0);await page.locator('#mainNav [data-tab=my]').click();assert.ok(await page.locator('#plazaInvite').isHidden(),'the plaza link stays on the home list');await page.locator('#myTools').evaluate(e=>{e.open=true});await page.getByRole('button',{name:'작품 추천하기',exact:true}).click();assert.ok(await page.locator('#submitPanel').isVisible());assert.ok(await page.locator('#submitStudio').isHidden());await page.locator('#submitKind').selectOption('creator');await page.locator('#submitLink').fill('https://youtu.be/abcdefghijk');await page.locator('#submitStudioLink').evaluate(a=>{a.addEventListener('click',e=>e.preventDefault(),{once:true});a.click()});assert.equal(await page.locator('#submitStudioLink').getAttribute('href'),'/creator-studio/approval/?apply=abcdefghijk');assert.ok((await page.locator('#submitStudioLink').boundingBox()).height>=44);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));assert.equal(await page.locator('#submitWorkButton').textContent(),'작품만 신청하기');if(process.env.TOOL_SHOTS)await page.locator('#submitPanel').screenshot({path:process.env.TOOL_SHOTS+'/apply-home-'+page.viewportSize().width+'.png'});await page.locator('#submitKind').selectOption('suggestion');await page.locator('#submitLink').fill('');assert.ok(await page.locator('#submitStudio').isHidden());for(const id of ['submitLink','submitKind'])assert.ok(await page.locator('#'+id).evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return parseFloat(s.borderTopLeftRadius)>=8&&s.boxSizing==='border-box'&&s.colorScheme==='dark'&&r.right<=innerWidth+1&&r.left>=-1}),'viewer form styling '+id);await page.locator('#mainNav [data-tab=browse]').click();await page.getByRole('button',{name:'인기',exact:true}).click();assert.equal(await page.locator('#mainNav [data-tab=browse]').getAttribute('aria-pressed'),'true');assert.match(await page.locator('#pageTitle').textContent(),/인기 작품/);await page.getByRole('button',{name:'홈',exact:true}).click();await page.locator('#bingeHub').waitFor({state:'visible'});assert.ok(await page.locator('#brandIntro').isVisible());assert.match(await page.locator('#brandIntro').textContent(),/소문난 AI 영상, 소소한 시간에\. 이달의 킹은 내 손으로!/);assert.ok(await page.locator('#brandIntro h1').isVisible());assert.equal(await page.locator('#brandIntro a,.home-search-links,#homeSearchLinks').count(),0);assert.equal(await page.locator('#siteFooter a[href="/category/drama/"]').count(),1);assert.equal(await page.locator('#brandIntro h1').textContent(),'소문난 AI 영상, 소소한 시간에. 이달의 킹은 내 손으로!');
await page.locator('[data-budget="120"]').click();
assert.ok(await page.locator('#budgetResults .work').count()>=2);
assert.ok(await page.locator('#budgetResults').evaluate(e=>e.scrollWidth>e.clientWidth&&document.documentElement.scrollWidth<=innerWidth+1),'the row scrolls by itself, not the page');
await page.locator('[data-budget="30"]').click();await page.locator('#mainNav [data-tab=browse]').click();await page.getByRole('button',{name:'제작자',exact:true}).click();await page.locator('.creator-grid button').first().click();await page.getByRole('button',{name:'제작자 팔로우',exact:true}).click();assert.ok(await page.getByRole('button',{name:'팔로우 해제',exact:true}).isVisible());await page.getByRole('button',{name:'홈',exact:true}).click();assert.equal(await page.locator('#plazaInvite:visible').getAttribute('href'),'/plaza/');assert.ok(await page.locator('[data-budget="30"]').evaluate(e=>parseFloat(getComputedStyle(e).borderTopLeftRadius)<=6));await page.locator('[data-budget="10"]').click();assert.equal(await page.locator('[data-budget="10"]').getAttribute('aria-pressed'),'true');await page.getByRole('button',{name:'신규 회차',exact:true}).click();assert.ok(await page.locator('#calendarPanel').isVisible());await page.locator('#calendarPrev').click();await page.getByRole('button',{name:'마이페이지',exact:true}).click();assert.ok(await page.locator('#personalPanel').isVisible());await page.getByRole('button',{name:'홈',exact:true}).click();await page.locator('.brand-logo').evaluate(img=>img.decode());assert.equal(await page.locator('.brand-logo').evaluate(img=>img.naturalWidth),480);for(const [url,size] of [['/icons/ai-brand-192.png',192],['/icons/ai-brand-512.png',512],['/icons/ai-brand-maskable-512.png',512]]){const dimensions=await page.evaluate(async url=>{const img=new Image();img.src=url;await img.decode();return [img.naturalWidth,img.naturalHeight]},url);assert.deepEqual(dimensions,[size,size])}assert.ok(await page.locator('#mainNav').isVisible());assert.deepEqual(await page.locator('#mainNav :is(button,a) span').allTextContents(),['홈','작품','신규 회차','광장','마이페이지']);assert.equal(await page.locator('#mainNav a').getAttribute('href'),'/plaza/');assert.equal(await page.locator('#mainNav [data-tab="browse"] svg rect').count(),1);assert.equal(await page.locator('#mainNav [data-tab="latest"] svg rect').count(),1);assert.equal(await page.locator('#mainNav [data-tab="my"] svg circle').count(),1);assert.equal(await page.locator('#mainNav').evaluate(el=>getComputedStyle(el).position),'fixed');const verifyBottom=async()=>{const g=await page.locator('#mainNav').evaluate(el=>{const r=el.getBoundingClientRect();return {bottom:r.bottom,top:r.top,height:r.height,viewport:innerHeight,headerFilter:getComputedStyle(el.parentElement).backdropFilter,outsideHeader:!el.closest('header'),position:getComputedStyle(el).position}});assert.equal(g.position,'fixed');assert.equal(g.headerFilter,'none');assert.ok(g.outsideHeader);assert.ok(Math.abs(g.bottom-g.viewport)<=2,JSON.stringify(g));assert.ok(g.top>g.viewport/2,JSON.stringify(g))};await verifyBottom();assert.equal(await page.locator('#seoDiscovery').count(),0);assert.equal(await page.locator('#siteFooter a[href="/works/"],#siteFooter a[href="/creators/"]').count(),2);const footerLinks=page.locator('#siteFooter .footer-links a');assert.ok(await footerLinks.count()>=5);for(const href of ['/rights/','/privacy/','/terms/'])assert.ok(await page.locator('#siteFooter a[href="'+href+'"]').isVisible(),href+' is always in view');const footerContact=page.locator('#siteFooter .footer-contact');assert.ok(await footerContact.isVisible());assert.match(await footerContact.textContent(),/sosoday1976@gmail\.com/);assert.equal(await page.locator('#siteFooter a[href^="mailto:"]').count(),0);assert.ok(await page.locator('#analyticsToggle').isHidden());await page.locator('#footerDetails summary').click();assert.ok(await page.locator('#analyticsToggle').isVisible());await page.locator('#footerDetails summary').click();await page.evaluate(()=>window.scrollTo(0,Math.min(600,document.documentElement.scrollHeight-innerHeight)));await verifyBottom();await page.evaluate(()=>window.scrollTo(0,0));await page.setViewportSize({width:320,height:700});await verifyBottom();await page.setViewportSize({width:1280,height:800});assert.equal(await page.locator('#mainNav').evaluate(el=>getComputedStyle(el).position),'fixed');await page.setViewportSize({width:412,height:840});await verifyBottom();await page.locator('#topSearch').click();assert.equal(await page.evaluate(()=>document.activeElement.id),'search','the search button is ready for typing');assert.ok(await page.locator('#brandIntro').isHidden());await page.locator('#search').fill('오늘, 사랑');assert.equal(await page.locator('#listing .work').count(),1);await page.locator('#mainNav [data-tab=home]').click();await page.locator('#mainNav [data-tab=browse]').click();assert.equal(await page.locator('#search').inputValue(),'오늘, 사랑');assert.equal(await page.locator('#listing .work').count(),1);
// Local search recovery must reset every constraint without another catalog request.
await page.locator('#search').fill('존재하지 않는 작품 UX 검증');
assert.match(await page.locator('#resultSummary').textContent(),/작품 0개/);
assert.ok(await page.getByRole('heading',{name:'조건에 맞는 작품이 없어요'}).isVisible());
await page.locator('#statusFilter').selectOption('완결');
await page.locator('#timeFilter').selectOption('10');
await page.locator('#listing .empty-state button').click();
assert.equal(await page.locator('#search').inputValue(),'');
assert.equal(await page.locator('#statusFilter').inputValue(),'');
assert.equal(await page.locator('#timeFilter').inputValue(),'');
assert.ok(await page.locator('#listing .work').count()>1);
assert.ok(await page.locator('#resetFilters').isHidden());
assert.ok(await page.locator('#searchArea').isHidden());await page.locator('#topSearch').click();
await page.locator('#search').fill('서초동');
await page.locator('#listing .work').first().click();
{const top=async id=>(await page.locator('#'+id).boundingBox()).y;assert.ok(await top('playerBox')<await top('episodePanel')&&await top('episodePanel')<await top('watchExtra'),'phone order: video, episodes, details');}
await page.locator('#jumpExtra').click();
assert.equal(await page.evaluate(()=>document.activeElement.id),'watchExtra');
await page.locator('#jumpPlayer').click();
await page.goBack();
await page.locator('#search').waitFor();
assert.equal(await page.locator('#search').inputValue(),'서초동');
await page.goForward();
await page.locator('#watchTitle').waitFor();
await page.locator('#back').click();
await page.locator('#search').waitFor();
await page.locator('#listing .work').first().click();
await page.locator('[data-tab=my]:visible').last().click();
await page.locator('#personalPanel').waitFor();
await page.goBack();
await page.locator('#search').waitFor();
assert.equal(await page.locator('#search').inputValue(),'서초동');
assert.ok(await page.locator('#personalPanel').isHidden());
await page.goForward();
await page.locator('#personalPanel').waitFor();
await page.goBack();
await page.locator('#search').waitFor();
assert.equal(await page.locator('#search').inputValue(),'서초동');
// Back walks through the visited screens instead of leaving the site.
await page.getByRole('button',{name:'홈',exact:true}).click();
const homeTitle=await page.title();
await page.locator('#mainNav [data-tab=browse]').click();
await page.getByRole('button',{name:'제작자',exact:true}).click();
assert.match(await page.title(),/^제작자 \| 소소킹$/);
const creatorName=await page.locator('.creator-directory-name strong').first().textContent();
await page.locator('.creator-directory-name').first().click();
assert.equal(await page.title(),creatorName+' | 소소킹');
await page.locator('#listing .work').first().click();
assert.equal(await page.title(),await page.locator('#watchTitle').textContent()+' | 소소킹');
assert.equal(await page.locator('h1:visible').count(),1);
await page.locator('.skip-link').focus();await page.keyboard.press('Enter');
assert.ok(await page.locator('#watch').isVisible(),'the skip link keeps the player open');
assert.equal(await page.evaluate(()=>document.activeElement.id),'mainContent');
await page.goBack();await page.locator('#pageTitle').filter({hasText:creatorName}).waitFor();
await page.goBack();await page.locator('#pageTitle').filter({hasText:/^제작자$/}).waitFor();
await page.goBack();await page.goBack();await page.locator('#hero').waitFor();assert.equal(await page.title(),homeTitle);
await page.goBack();await page.locator('#search').waitFor();
assert.equal(await page.locator('#search').inputValue(),'서초동');
await page.locator('#clearSearch').click();
assert.equal(await page.locator('#search').inputValue(),'');
assert.equal(await page.evaluate(()=>document.activeElement.id),'search');
// The header holds the only search box; a second press on X closes it.
assert.equal(await page.locator('#searchArea').evaluate(e=>!!e.closest('.site-chrome')),true);assert.ok(await page.locator('#topSearch').isHidden());
await page.locator('#clearSearch').click();assert.ok(await page.locator('#searchArea').isHidden());assert.equal(await page.evaluate(()=>document.activeElement.id),'topSearch');
await page.locator('#topSearch').click();await page.locator('#search').fill('서초동');await page.locator('#search').press('Escape');assert.ok(await page.locator('#searchArea').isHidden());assert.ok(await page.locator('#listing .work').count()>1);
await page.locator('#mainNav [data-tab=browse]').click();await page.locator('#listing .work[data-work="seocho-24"]').first().click();await page.waitForFunction(()=>!!window.mockPlayer);assert.equal(await page.evaluate(()=>window.mockPlayer.o.playerVars.autoplay),0);assert.equal(await page.evaluate(()=>window.mockPlayer.o.playerVars.controls),1);await page.locator('#playerStatus').filter({hasText:'플레이어의 ▶ 버튼'}).waitFor();assert.ok(await page.locator('#mainNav').isVisible());await verifyBottom();const youtubeButtons=()=>page.locator('#watch a[href*="youtube.com"]:visible').evaluateAll(l=>l.map(a=>a.id));assert.deepEqual(await youtubeButtons(),[],'no YouTube button while the video plays here');assert.equal(await page.locator('#full').textContent(),'극장 모드');assert.ok(await page.locator('#episodes .episode').first().isVisible());await page.locator('#reportPanel summary').click();assert.ok(await page.locator('#reportKind').evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return parseFloat(s.borderTopLeftRadius)>=8&&s.boxSizing==='border-box'&&s.colorScheme==='dark'&&r.right<=innerWidth+1&&r.left>=-1}),'report select style');await page.locator('#reportPanel summary').click();for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});const [steps,tools]=await page.locator('.watch-bar>div').evaluateAll(groups=>groups.map(g=>[...g.querySelectorAll('button')].map(b=>{const r=b.getBoundingClientRect();return {top:r.top,right:r.right,left:r.left,height:r.height,fits:b.scrollWidth<=b.clientWidth+1,icon:!!b.querySelector('svg'),text:b.textContent.trim()}})));assert.deepEqual([steps.length,tools.length],[2,3]);for(const rows of [steps,tools])assert.ok(rows.every((r,i)=>r.icon&&r.text&&r.fits&&r.height>=44&&Math.abs(r.top-rows[0].top)<=1&&r.right<=width+1&&(!i||r.left>=rows[i-1].right-1)),width+JSON.stringify(rows));assert.ok(width>=1280?Math.abs(steps[0].top-tools[0].top)<=1:tools[0].top>=steps[0].top,'both groups share one line on a wide screen');}await page.setViewportSize({width:412,height:840});assert.ok(await page.evaluate(()=>!document.fullscreenElement&&!document.querySelector('#cinema').classList.contains('cinema-fallback')));assert.match(await page.locator('#watchTitle').textContent(),/1화/);assert.equal(new URL(page.url()).searchParams.get('ep'),'1');await page.evaluate(()=>{window.mockPlayer.state=2;window.mockPlayer.o.events.onError({data:5})});assert.deepEqual(await youtubeButtons(),['fallbackOriginal'],'after a failure the button moves beside the message');await page.evaluate(()=>window.mockPlayer.o.events.onError({data:150}));assert.match(await page.locator('#playerStatus').textContent(),/외부 재생/);assert.ok(await page.locator('#skipFailed').isVisible());assert.deepEqual(await youtubeButtons(),[''],'a blocked video shows the button only in the player');await page.evaluate(()=>window.mockPlayer.o.events.onStateChange({data:0}));assert.match(await page.locator('#watchTitle').textContent(),/1화/);await page.locator('#skipFailed').click();await page.waitForFunction(()=>window.mockPlayer.o.playerVars.start===802);assert.deepEqual(await youtubeButtons(),[],'the next episode shows none again');await page.evaluate(()=>{if(document.fullscreenElement)return document.exitFullscreen()});if(await page.locator('#cinema').evaluate(el=>el.classList.contains('cinema-fallback')))await page.locator('#full').click();await page.locator('#back').click();await page.locator('#listing .work[data-work="seocho-24"]').first().click();await page.waitForFunction(()=>window.mockPlayer.o.playerVars.start===0);await page.setViewportSize({width:840,height:412});await page.waitForFunction(()=>document.querySelector('#cinema').classList.contains('cinema-fallback'));assert.ok(await page.locator('#mainNav').isHidden());assert.equal(await page.locator('#full').textContent(),'극장 모드 종료');await page.evaluate(()=>{window.mockPlayer.state=1;window.mockPlayer.o.events.onStateChange({data:1})});await page.locator('#cinemaBar').waitFor({state:'hidden',timeout:7000});assert.equal(await page.locator('#cinemaReveal').count(),0);const hiddenHeight=await page.locator('#playerWrap').evaluate(el=>el.clientHeight);const fullGeometry=await page.locator('#playerWrap').evaluate(el=>{const r=el.getBoundingClientRect(),c=document.querySelector('#cinema').getBoundingClientRect();return {width:r.width,cinemaWidth:c.width,left:r.left,cinemaLeft:c.left,height:r.height,cinemaHeight:c.height}});assert.ok(Math.abs(fullGeometry.width-fullGeometry.cinemaWidth)<=1&&Math.abs(fullGeometry.left-fullGeometry.cinemaLeft)<=1&&Math.abs(fullGeometry.height-fullGeometry.cinemaHeight)<=1,'idle cinema geometry '+JSON.stringify(fullGeometry));const assertCinemaFrame=async(label)=>{const geo=await page.evaluate(()=>{const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height}};return {frame:rect('player'),wrap:rect('playerWrap'),cinema:rect('cinema'),viewport:{width:innerWidth,height:innerHeight}}});for(const key of ['left','top','width','height'])assert.ok(Math.abs(geo.frame[key]-geo.cinema[key])<=1,label+' '+JSON.stringify(geo));assert.ok(Math.abs(geo.cinema.width-geo.viewport.width)<=1&&Math.abs(geo.cinema.height-geo.viewport.height)<=1,label+' viewport '+JSON.stringify(geo))};await assertCinemaFrame('landscape 840×412');await page.setViewportSize({width:932,height:430});await assertCinemaFrame('wide landscape 932×430');await page.setViewportSize({width:840,height:412});await page.keyboard.press('Shift');await page.locator('#cinemaBar').waitFor({state:'visible'});const shownHeight=await page.locator('#playerWrap').evaluate(el=>el.clientHeight);assert.ok(hiddenHeight>shownHeight);await page.evaluate(()=>{document.activeElement.blur();window.mockPlayer.state=1});await page.locator('#cinemaBar').waitFor({state:'hidden',timeout:7000});await page.evaluate(()=>{window.mockPlayer.state=2;window.mockPlayer.o.events.onStateChange({data:2})});await page.locator('#cinemaBar').waitFor({state:'visible'});await page.evaluate(()=>{window.mockPlayer.state=1;window.mockPlayer.o.events.onStateChange({data:1})});await page.locator('#cinemaBar').waitFor({state:'hidden',timeout:7000});await page.evaluate(()=>{window.mockPlayer.t=790});await page.locator('#nextPrompt').waitFor({state:'visible'});await page.locator('#nextPrompt').click();await page.waitForFunction(()=>window.mockPlayer.o.playerVars.start===802);assert.match(await page.locator('#watchTitle').textContent(),/2화/);assert.equal(new URL(page.url()).searchParams.get('ep'),'2');assert.equal(await page.evaluate(()=>window.mockPlayer.o.playerVars.autoplay),0);await page.locator('#playerStatus').filter({hasText:'플레이어의 ▶ 버튼'}).waitFor();await page.evaluate(()=>{window.mockPlayer.o.events.onStateChange({data:0})});assert.match(await page.locator('#watchTitle').textContent(),/2화/);await page.evaluate(()=>{window.mockPlayer.state=1;window.mockPlayer.o.events.onStateChange({data:1});window.mockPlayer.t=1754;window.mockPlayer.state=0;window.mockPlayer.o.events.onStateChange({data:0})});await page.waitForFunction(()=>window.mockPlayer.o.playerVars.start===1754);assert.match(await page.locator('#watchTitle').textContent(),/3화/);assert.equal(new URL(page.url()).searchParams.get('ep'),'3');assert.equal(await page.evaluate(()=>window.mockPlayer.o.playerVars.autoplay),0);await page.locator('#playerStatus').filter({hasText:'플레이어의 ▶ 버튼'}).waitFor();await page.setViewportSize({width:412,height:840});await page.waitForFunction(()=>!document.querySelector('#cinema').classList.contains('cinema-fallback'));assert.ok(await page.locator('#mainNav').isVisible());assert.ok(await page.locator('#episodes .episode').first().isVisible());assert.equal(await page.locator('#full').textContent(),'극장 모드');await page.setViewportSize({width:1280,height:800});await page.evaluate(()=>{window.mockPlays=0;window.mockPlayer.state=2});await page.locator('#full').click();assert.equal(await page.evaluate(()=>window.mockPlays),1,'theater mode starts the player');await page.waitForFunction(()=>document.fullscreenElement===document.querySelector('#cinema')||document.querySelector('#cinema').classList.contains('cinema-fallback'));await page.evaluate(()=>{window.mockPlayer.state=1;window.mockPlayer.t=1754;window.mockPlayer.getDuration=()=>3600;window.mockPlayer.o.events.onStateChange({data:1})});await page.locator('#cinemaBar').waitFor({state:'hidden',timeout:7000});await assertCinemaFrame('manual desktop 1280×800');await page.evaluate(()=>{window.mockPlayer.state=2;window.mockPlayer.o.events.onStateChange({data:2})});await page.locator('#full').click();await page.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector('#cinema').classList.contains('cinema-fallback'));await page.setViewportSize({width:412,height:840});await page.locator('#back').click();await page.getByRole('button',{name:'마이페이지'}).click();assert.ok(await page.locator('#listing').isVisible());await page.getByRole('button',{name:'홈',exact:true}).click();await page.setViewportSize({width:320,height:700});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.locator('#mainNav [data-tab=my]').click();await page.locator('#myTools').evaluate(e=>{e.open=true});await page.getByRole('button',{name:'작품 추천하기',exact:true}).click();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.getByRole('button',{name:'홈',exact:true}).click();await page.setViewportSize({width:820,height:600});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.evaluate(()=>{localStorage.setItem('sosoking.flix.history',JSON.stringify({'seocho-24:1':{time:802,done:true,updated:Date.now()}}))});await page.reload();await page.locator('#resumeShortcut .resume-shortcut-button').waitFor({state:'visible'});for(const width of [320,360,390,412,768,1280]){await page.setViewportSize({width,height:840});const geo=await page.locator('#resumeShortcut .resume-shortcut-button').evaluate(b=>{const card=b.getBoundingClientRect(),img=b.querySelector('img').getBoundingClientRect();return {height:card.height,width:card.width,thumbW:img.width,thumbH:img.height,inside:img.top>=card.top&&img.bottom<=card.bottom&&img.left>=card.left&&img.right<=card.right}});assert.ok(geo.height<=110&&geo.inside&&Math.abs(geo.thumbW-96)<=1&&Math.abs(geo.thumbH-54)<=1,'resume geometry '+width+' '+JSON.stringify(geo));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}await page.getByRole('button',{name:'마이페이지'}).click();await page.locator('#listing .work[aria-label="서초동 24시 2화"]').first().waitFor();
 // Geometry checks cover every navigation tab, thumbnails with 4:3 source
 // attributes, long titles, spoiler placeholders and failed image loading.
 const audit=async(label)=>{
   const m=await page.evaluate(()=>{
     const vw=innerWidth, visible=el=>el.getClientRects().length>0;
     const out=[...document.querySelectorAll('main,.intro,#hero,#workViews,#bingeHub,#myTools,#searchArea,#search,#filters,#filters select,#watch,.watch-layout,.watch-main,.episode-panel,#cinema,#playerWrap,#cinemaBar,#submitWorkForm,#submitLink,#submitKind,.site-footer,.footer-settings,#mainNav :is(button,a)')].filter(visible).map(el=>({id:el.id||el.className,r:el.getBoundingClientRect()})).filter(x=>x.r.left< -1||x.r.right>vw+1).map(x=>x.id);
     const thumbs=[...document.querySelectorAll('.work .art img,.episode-panel .episode img,.episode-panel .episode-placeholder,.seo-thumb')].filter(visible).map(el=>{const r=el.getBoundingClientRect();return [r.width,r.height]});
     return {vw,scroll:document.documentElement.scrollWidth,out,wrong:thumbs.filter(([w,h])=>w>0&&Math.abs(h-w*9/16)>1.5)};
   });
   assert.ok(m.scroll<=m.vw+1&&!m.out.length&&!m.wrong.length,label+' '+JSON.stringify(m));
 };
 const tabs=['home','browse','latest','my','creator','hall','submit'];
 for(const [width,height] of [[320,700],[360,800],[390,844],[412,840],[768,1024],[820,1180],[840,412],[1000,700],[1024,768],[1180,820],[1280,800],[1440,900]]){
   await page.setViewportSize({width,height});
   for(const name of tabs){
     if(['creator','hall'].includes(name))await page.locator('#mainNav [data-tab="browse"]').click();
     if(name==='submit'){await page.locator('#mainNav [data-tab="my"]').click();if(!await page.locator('#myTools').evaluate(e=>e.open))await page.locator('#myTools > summary').click()}
     await page.locator((name==='creator'||name==='hall'?'#workViews ':name==='submit'?'#myTools ':'#mainNav ')+'button[data-tab="'+name+'"]').click();
     await audit(width+'x'+height+' '+name);
     if(name==='browse'&&width>=700&&width<=1000){const grid=page.locator('#listing .grid').first();if(await grid.isVisible())assert.equal(await grid.evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),3,'tablet browse columns')}
     if(width<=1000)await verifyBottom();
   }
   // Use a stable card for the viewport matrix; the first screen may feature another work.
   await page.getByRole('button',{name:'작품',exact:true}).click();await page.locator('#listing .work[data-work="seocho-24"]').first().click();
   await page.waitForFunction(()=>!!window.mockPlayer);
   if(width>=1280||width<height){assert.equal(await page.locator('#full').textContent(),'극장 모드');assert.ok(await page.evaluate(()=>!document.fullscreenElement&&!document.querySelector('#cinema').classList.contains('cinema-fallback')));}
   await page.evaluate(async()=>{if(document.fullscreenElement)await document.exitFullscreen()});
   if(await page.locator('#cinema').evaluate(el=>el.classList.contains('cinema-fallback')))await page.locator('#full').click();
   await page.locator('#episodes .episode').first().waitFor();
   await audit(width+'x'+height+' watch');
   if(width===320){
     const first=page.locator('#episodes .episode').first();
     const img=first.locator('img');
     await img.evaluate(el=>{el.onerror?.();el.removeAttribute('src');el.classList.add('unavailable-thumb')});
     const oldTitle=await first.locator('.episode-copy strong').textContent();
     await first.locator('.episode-copy strong').evaluate(el=>el.textContent='긴회차제목'.repeat(35)+'A'.repeat(80));
     await audit('320px failed image + very long episode title');
     await first.locator('.episode-copy strong').evaluate((el,text)=>el.textContent=text,oldTitle);
   }
   await page.locator('#spoiler').check();
   await audit(width+'x'+height+' spoiler');
   await page.locator('#spoiler').uncheck();
   await page.locator('#reverse').check();
   await audit(width+'x'+height+' reverse');
   await page.locator('#reverse').uncheck();
   await page.locator('#ytSocial summary').click();
   await audit(width+'x'+height+' social');
   await page.locator('#back').click();
 }
 // Keep the viewer footer on the same centered shell and content edges,
 // including wide desktop monitors; mobile must still fill the viewport.
 await page.getByRole('button',{name:'홈',exact:true}).click();
 for(const width of [320,390,1000,1050,1051,1280,1440,1920,2560]){
   await page.setViewportSize({width,height:900});
   const geometry=await page.evaluate(()=>{
     const edges=el=>{const r=el.getBoundingClientRect(),s=getComputedStyle(el);return {left:r.left,right:r.right,width:r.width,contentLeft:r.left+parseFloat(s.paddingLeft),contentRight:r.right-parseFloat(s.paddingRight)}};
     return {main:edges(document.querySelector('#mainContent')),footer:edges(document.querySelector('#siteFooter')),vw:document.documentElement.clientWidth};
   });
   const {main,footer,vw}=geometry;
   assert.ok(Math.abs(main.left-footer.left)<=1&&Math.abs(main.right-footer.right)<=1&&Math.abs(main.contentLeft-footer.contentLeft)<=1&&Math.abs(main.contentRight-footer.contentRight)<=1,'footer/main alignment '+width+' '+JSON.stringify(geometry));
   assert.ok(Math.abs(main.width-Math.min(vw,1320))<=1,'preserve viewer shell '+width+' '+JSON.stringify(geometry));
 }
 await page.setViewportSize({width:320,height:700});
 await page.goto(base+'/works/seocho-24/?ep=2');
 await page.locator('.seo-thumb').waitFor();
 await audit('320px SEO work detail');
 // Simulate a removed or changed source without touching production.
 const retired=await browser.newPage();try{await retired.route('https://**',route=>route.abort());await retired.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return []}'}));await retired.goto(base+'/works/seocho-24/');await retired.locator('#seoWorkUnavailable').waitFor({state:'visible'});assert.equal(await retired.locator('#seoWorkContent').isVisible(),false);assert.equal(await retired.locator('meta[name="robots"]').getAttribute('content'),'noindex,follow');}finally{await retired.close();}
 await page.goto(base+'/creators/');
 await audit('320px SEO creator list');

 // Touch/coarse-pointer mode also uses the bottom menu beyond the normal
 // mobile-width breakpoint (e.g. a wide foldable or tablet).
 const touch=await browser.newPage({viewport:{width:1100,height:700},hasTouch:true,isMobile:true});await touch.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));
 try{
   await touch.route('https://i.ytimg.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#333"/></svg>'}));
   await touch.goto(base);await touch.locator('#hero').waitFor({state:'visible'});
   assert.ok(await touch.evaluate(()=>matchMedia('(hover:none) and (pointer:coarse)').matches));
   for(const [width,height] of [[1100,700],[390,844],[844,390],[820,1180],[1024,768],[1180,820]]){
     await touch.setViewportSize({width,height});
     const g=await touch.locator('#mainNav').evaluate(el=>({bottom:el.getBoundingClientRect().bottom,height:innerHeight,position:getComputedStyle(el).position,scroll:document.documentElement.scrollWidth,width:innerWidth}));
     assert.equal(g.position,'fixed');assert.ok(Math.abs(g.bottom-g.height)<=2,JSON.stringify(g));assert.ok(g.scroll<=g.width+1,JSON.stringify(g));
   }
 }finally{await touch.close()}
 // Follow an indexed share whose original chapter has moved to a different slot.
 const chapter=new URL(base+'/works/seocho-24/?ep=1');
 chapter.searchParams.set('source','gW58QTOplF0:802:1754');
 await page.goto(chapter.href);
 await page.locator('.shared-episode').waitFor();
 assert.equal(await page.locator('.shared-episode').getAttribute('data-episode'),'2');
 assert.match(await page.locator('#seoPlay').textContent(),/2회차/);
 const playerUrl=new URL(await page.locator('#seoPlay').getAttribute('href'),base);
 assert.equal(playerUrl.searchParams.get('source'),chapter.searchParams.get('source'));
 assert.equal(await page.locator('#seoWorkUnavailable a').first().getAttribute('href'),playerUrl.href);
 playerUrl.searchParams.set('ep','1');
 await page.goto(playerUrl.href);
 await page.waitForFunction(()=>window.mockPlayer?.o.playerVars.start===802);
 assert.match(await page.locator('#watchTitle').textContent(),/2화/);
 playerUrl.searchParams.set('source','removed0001:0:');
 await page.goto(playerUrl.href);
 await page.getByText('공유된 원본 회차는 현재 공개 목록에 없습니다.').waitFor();
 assert.equal(await page.locator('.shared-link button').count(),0);
  // A one-video short film is shown without an episode number or an episode list; a series keeps both.
  const shown=JSON.parse(fs.readFileSync('dist-public/catalog.json','utf8')).filter(w=>!w.hidden),filmWork=shown.find(w=>w.id==='today-love'),seriesWork=shown.find(w=>w.id==='seocho-24');assert.equal(filmWork.episodes.length,1);
  const single=await browser.newPage();try{await single.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));await single.route('https://**',route=>route.abort());
   await single.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(shown)+'}export async function readRecommendations(){return null}'}));
   for(const width of [320,1280]){await single.setViewportSize({width,height:840});
    await single.goto(base+'/?work='+filmWork.id);await single.waitForFunction(()=>document.getElementById('watchTitle').textContent);
    for(const id of ['watchTitle','cinemaTitle'])assert.equal(await single.locator('#'+id).textContent(),filmWork.title);
    assert.ok(await single.locator('#episodeListPanel').isHidden());assert.ok(await single.locator('#relatedPanel').isVisible());assert.ok(await single.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
    await single.goto(base+'/?work='+seriesWork.id);await single.waitForFunction(()=>/1화/.test(document.getElementById('watchTitle').textContent));assert.ok(await single.locator('#episodeListPanel').isVisible());
   }
  }finally{await single.close()}
  console.log('Viewer responsive geometry: twelve viewport sizes, seven tabs, watch, spoiler, reverse, social and SEO detail passed');
 console.log('Mobile viewer smoke passed (mock player; no live video claim)')}finally{await browser.close();server.close()}