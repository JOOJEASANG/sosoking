import {chromium} from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const catalog=JSON.parse(fs.readFileSync('dist-public/catalog.json','utf8'));
const server=http.createServer((req,res)=>{
  const pathname=new URL(req.url,'http://localhost').pathname;
  const file=path.join('dist-public',pathname.endsWith('/')?pathname+'index.html':pathname);
  try {
    res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':file.endsWith('.css')?'text/css':'text/html');
    res.end(fs.readFileSync(file));
  } catch {res.statusCode=404;res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true});
const playerMock=`window.YT={PlayerState:{PLAYING:1,PAUSED:2,ENDED:0},Player:class{
 constructor(id,options){this.options=options;this.time=options.playerVars.start||0;window.mockPlayer=this;window.playerCreations=(window.playerCreations||0)+1;const iframe=document.createElement('iframe');iframe.id=id;iframe.title='YouTube test player';document.getElementById(id).replaceWith(iframe);setTimeout(()=>options.events.onReady(),0)}
 getCurrentTime(){return this.time}getDuration(){return 802}getPlayerState(){return 2}destroy(){}
}};window.onYouTubeIframeAPIReady();`;
async function prepare(page) {
  await page.route('https://**',route=>route.abort());
  await page.route('https://www.youtube.com/iframe_api',route=>route.fulfill({contentType:'text/javascript',body:playerMock}));
}
async function change(page,language) {
  await page.locator('.topbar .language-select').selectOption(language);
  await page.waitForFunction(lang=>document.documentElement.lang===lang,language);
}
async function noOverflow(page,label) {
  const result=await page.evaluate(()=>({width:innerWidth,scroll:document.documentElement.scrollWidth,controls:[...document.querySelectorAll('.topbar>*,.topbar select,#mainNav button,#quickTools>button,#watch .actions>button,#filters>select')].filter(el=>el.checkVisibility()).map(el=>{const r=el.getBoundingClientRect();return {id:el.id||el.className,left:r.left,right:r.right,height:r.height}})}));
  assert.ok(result.scroll<=result.width+1,label+' document overflow: '+JSON.stringify(result));
  assert.ok(result.controls.every(r=>r.left>=-1&&r.right<=result.width+1),label+' controls overflow: '+JSON.stringify(result));
  const header=await page.evaluate(()=>{
    if(getComputedStyle(document.querySelector('.site-chrome')).display!=='grid')return null;
    return [...document.querySelectorAll('.site-chrome .brand,.site-chrome #mainNav,.site-chrome #topSearch,.site-chrome #memberAccount,.site-chrome .language-picker')].map(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,center:r.y+r.height/2}}).sort((a,b)=>a.left-b.left);
  });
  if(header){
    assert.ok(header.every(r=>Math.abs(r.center-header[0].center)<4),label+' header controls must stay on one row');
    assert.ok(header.every((r,i)=>!i||r.left>=header[i-1].right-1),label+' header controls must not overlap');
  }
}
try {
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  await prepare(page);
  let catalogReads=0;page.on('request',r=>{if(/catalog\.json|firestore\.googleapis/.test(r.url()))catalogReads++;});
  await page.goto(base);
  await page.locator('#viewerConsent').waitFor({state:'visible'});
  assert.equal(await page.locator('html').getAttribute('lang'),'ko');
  assert.equal(await page.locator('.language-select').count(),2,'one header picker and one accessible consent picker');
  await page.locator('#viewerConsent .language-select').selectOption('en');
  assert.equal(await page.locator('#viewerConsentTitle').textContent(),'Welcome to SOSOKING');
  assert.equal(await page.evaluate(()=>localStorage.getItem('sosoking.flix.policyConsent')),null,'language selection must not accept consent');
  await page.locator('#viewerConsentAccept').click();
  await page.locator('#hero').waitFor({state:'visible'});
  assert.equal(await page.locator('#mainNav [data-tab=home] span').textContent(),'Home');
  const awaitTitle=await page.locator('#hero h1').textContent();
  assert.ok(catalog.some(w=>[w.title,w.displayTitle,w.seriesTitle].includes(awaitTitle)), 'original catalog title');
  const beforeSwitch=await page.evaluate(()=>({origin:performance.timeOrigin,reads:localStorage.getItem('sosoking.flix.saved')}));
  const reads=catalogReads;
  for(const language of ['ko','en','ko','en'])await change(page,language);
  assert.equal(await page.evaluate(()=>performance.timeOrigin),beforeSwitch.origin,'switch without navigation');
  assert.equal(catalogReads,reads,'language changes must not read the catalog again');
  assert.equal(await page.evaluate(()=>localStorage.getItem('sosoking.flix.saved')),beforeSwitch.reads);

  await page.locator('#mainNav [data-tab=browse]').click();
  assert.deepEqual(await page.locator('#statusFilter option').evaluateAll(options=>options.map(o=>o.value)),['','완결','연재 중']);
  await page.locator('#statusFilter').selectOption('완결');
  const completed=await page.locator('#listing .work').evaluateAll(nodes=>nodes.map(n=>n.dataset.work));
  assert.ok(completed.length>0);
  assert.ok(completed.every(id=>catalog.find(w=>w.id===id).status==='완결'));
  await change(page,'ko');await change(page,'en');
  assert.equal(await page.locator('#statusFilter').inputValue(),'완결');
  assert.deepEqual(await page.locator('#listing .work').evaluateAll(nodes=>nodes.map(n=>n.dataset.work)),completed);
  await page.locator('#statusFilter').selectOption('');
  await page.locator('#classMore').click();
  await page.locator('[data-classification="액션"]').click();
  assert.equal(await page.locator('[data-classification="액션"]').textContent(),'Action');
  assert.equal(await page.locator('[data-classification="액션"]').getAttribute('aria-pressed'),'true');
  await page.locator('[data-classification=""]').click();

  await page.locator('#mainNav [data-tab=search]').click();
  await page.locator('#search').fill('action');
  assert.ok(await page.locator('#listing .work').count()>0,'English genre search');
  await change(page,'ko');
  assert.equal(await page.locator('#search').inputValue(),'action','typed search must not be translated');
  await change(page,'en');
  await page.locator('#search').fill('');
  for(const width of [320,360,390,768,1024,1440]) {
    await page.setViewportSize({width,height:900});
    for(const tab of ['home','browse','latest','search','my','creator','hall','submit']) {
      await page.locator('#mainNav [data-tab='+tab+'],#quickTools [data-tab='+tab+']').first().click();
      await noOverflow(page,width+' '+tab);
    }
  }
  await page.setViewportSize({width:390,height:844});
  await page.locator('#mainNav [data-tab=my]').click();
  await page.locator('#resetLocalReport').evaluate(el=>{for(let p=el.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;});
  let confirmText='';page.once('dialog',dialog=>{confirmText=dialog.message();void dialog.dismiss();});
  await page.locator('#resetLocalReport').click();
  assert.match(confirmText,/Reset this device/);

  await page.locator('#mainNav [data-tab=browse]').click();
  await page.locator('#listing .work[data-work="seocho-24"]').first().click();
  await page.waitForFunction(()=>!!window.mockPlayer);
  assert.equal(await page.evaluate(()=>window.mockPlayer.options.playerVars.hl),'en');
  await page.locator('#save').click();
  await page.locator('#ytSocial summary').click();
  await page.locator('#ytComment').evaluate(el=>{el.value='좋아요 · 홈: my comment';});
  await page.evaluate(()=>{window.keepPlayer=window.mockPlayer;window.mockPlayer.time=123;});
  const workUrl=page.url();const saved=await page.evaluate(()=>localStorage.getItem('sosoking.flix.saved'));
  await change(page,'ko');await change(page,'en');
  assert.equal(await page.evaluate(()=>window.keepPlayer===window.mockPlayer&&window.mockPlayer.time===123),true,'no player recreation or seek on language change');
  assert.equal(await page.locator('#ytComment').inputValue(),'좋아요 · 홈: my comment');
  assert.equal(await page.evaluate(()=>localStorage.getItem('sosoking.flix.saved')),saved);
  assert.equal(new URL(page.url()).searchParams.get('work'),new URL(workUrl).searchParams.get('work'));
  assert.equal(new URL(page.url()).searchParams.get('ep'),new URL(workUrl).searchParams.get('ep'));
  assert.match(await page.locator('#playerStatus').textContent(),/Press ▶/);
  assert.equal(await page.locator('#ytConnect').textContent(),'Connect YouTube');
  for(const width of [320,390,768,1440]){await page.setViewportSize({width,height:900});await noOverflow(page,width+' player');}
  await page.locator('#next').click();
  await page.waitForFunction(()=>window.playerCreations===2);
  await page.waitForFunction(()=>document.getElementById('watchTitle').textContent.includes('Ep. 2'));
  await change(page,'ko');
  assert.match(await page.locator('#watchTitle').textContent(),/2화/);
  await change(page,'en');

  // Public pages retain the language choice, including real link navigation.
  await page.goto(base+'/terms/');
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  assert.equal(await page.locator('main h1').textContent(),'Terms of service');
  await page.locator('main a[href="/privacy/"]').first().click();
  await page.waitForFunction(()=>document.documentElement.lang==='en');
  assert.equal(new URL(page.url()).searchParams.get('lang'),'en');
  assert.equal(await page.locator('main h1').textContent(),'Privacy notice');
  for(const route of ['/rights/','/works/','/creators/','/works/seocho-24/']) {
    await page.goto(base+route);await page.locator('.language-select').waitFor();
    assert.equal(await page.locator('html').getAttribute('lang'),'en');
    assert.equal(await page.locator('.public-nav a').first().textContent(),'Home');
  }
  await page.goto(base);await page.locator('#hero').waitFor({state:'visible'});
  assert.equal(await page.locator('#mainNav [data-tab=home] span').textContent(),'Home');
  await page.reload();await page.locator('#hero').waitFor({state:'visible'});
  assert.equal(await page.locator('html').getAttribute('lang'),'en');
  assert.deepEqual(errors,[]);

  // Catalog text can equal an interface key. It must still remain verbatim.
  const originalPage=await browser.newPage();await prepare(originalPage);
  const fixture=structuredClone(catalog);Object.assign(fixture[0],{title:'홈',displayTitle:'홈',creator:'좋아요',description:'작품 소개',sourceSynopsis:'로그인',featuredFixed:true});
  await originalPage.route('**/catalog.json',route=>route.fulfill({json:fixture}));
  await originalPage.goto(base+'/?lang=en');await originalPage.locator('#viewerConsentAccept').click();await originalPage.locator('#hero').waitFor({state:'visible'});
  assert.equal(await originalPage.locator('#hero h1').textContent(),'홈');
  assert.equal(await originalPage.locator('#hero .hero-description').textContent(),'작품 소개');
  await originalPage.locator('#hero .primary').click();await originalPage.waitForFunction(()=>!!window.mockPlayer);
  assert.match(await originalPage.locator('#watchTitle').textContent(),/^홈 · Ep\. 1/);
  assert.equal(await originalPage.locator('#creator button').textContent(),'좋아요');
  await originalPage.close();

  const blocked=await browser.newPage();await prepare(blocked);
  await blocked.addInitScript(()=>{const read=Storage.prototype.getItem,write=Storage.prototype.setItem;Storage.prototype.getItem=function(key){if(key==='sosoking.flix.language')throw Error('blocked');return read.call(this,key)};Storage.prototype.setItem=function(key,value){if(key==='sosoking.flix.language')throw Error('blocked');return write.call(this,key,value)};});
  await blocked.goto(base+'/?lang=invalid');await blocked.locator('#viewerConsent').waitFor();
  assert.equal(await blocked.locator('html').getAttribute('lang'),'ko');
  await blocked.locator('#viewerConsent .language-select').selectOption('en');
  await blocked.reload();await blocked.locator('#viewerConsent').waitFor();
  assert.equal(await blocked.locator('html').getAttribute('lang'),'en','URL keeps the language when storage is blocked');
  await blocked.close();
  console.log('Bilingual viewer: consent, 8 tabs × 6 widths, filters, player state, comments, native confirms, original content, public pages, persistence and blocked storage passed (mock YouTube; no live OAuth claim).');
} finally {await browser.close();server.close();}
