// A tapped episode opens right below its row; the playing frame is never reloaded by list updates.
import {chromium} from 'playwright';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve('dist-public'),shots=process.env.INLINE_SHOTS,types={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const catalog=JSON.parse(fs.readFileSync(path.join(root,'catalog.json'),'utf8')).filter(w=>!w.hidden),work=catalog.find(w=>w.episodes.length>=6&&!w.compilations?.length&&w.episodes.every(e=>!e.externalOnly&&!e.end));assert.ok(work);
const upright=work.episodes[4].videoId;
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://x').pathname,f=path.resolve(root,'.'+(p.endsWith('/')?p+'index.html':p));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.statusCode=404;res.end();return}res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f))});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch();
async function check([width,height,touch,inline]){
 const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:shots?2:1}),page=await context.newPage(),errors=[],name=width+'x'+height;page.on('pageerror',e=>errors.push(e.message));
 await page.route('https://**/*',r=>r.abort());
 await page.route('https://www.youtube.com/iframe_api',r=>r.fulfill({contentType:'application/javascript',body:`window.made=[];window.YT={PlayerState:{PLAYING:1,PAUSED:2,ENDED:0},Player:class{constructor(id,o){window.mockPlayer=this;this.o=o;window.made.push(o.videoId);const f=document.createElement('iframe');f.id=id;f.srcdoc='<body style="margin:0;height:100vh;background:linear-gradient(#8a4a63,#26334f)">';f.onload=()=>{f.loads=(f.loads||0)+1};document.getElementById(id).replaceWith(f);this.f=f;setTimeout(()=>o.events.onReady(),0)}getCurrentTime(){return 5}getDuration(){return 200}getPlayerState(){return this.s??5}pauseVideo(){}destroy(){this.f.remove()}play(){this.s=1;this.o.events.onStateChange({data:1})}end(){this.s=0;this.o.events.onStateChange({data:0})}}};window.onYouTubeIframeAPIReady()`}));
 await page.addInitScript(({id})=>{localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1');const at=Date.now();localStorage.setItem('sosoking.flix.recommendations.v1',JSON.stringify({version:1,checkedAt:at,value:{ranked:[],popular:[],monthlyPopular:[],newWorks:[],youtubeStats:{at,rows:[[id,10,1]]},verticalVideos:[id]}}))},{id:upright});
 await page.goto(base+'/?work='+work.id+'&ep='+work.episodes[0].number);await page.waitForFunction(()=>!!window.mockPlayer);
 const rows=page.locator('#episodes > button'),made=n=>page.waitForFunction(id=>window.made.at(-1)===id,work.episodes[n].videoId);
 const state=()=>page.evaluate(()=>{const r=s=>{const b=document.querySelector(s).getBoundingClientRect();return {top:b.top,bottom:b.bottom,width:b.width}},box=document.querySelector('#playerBox'),row=box.previousElementSibling,nav=r('#mainNav');return {inList:box.parentElement.id==='episodes',current:row?.getAttribute('aria-current'),rowTop:row?.getBoundingClientRect().top,rowBottom:row?.getBoundingClientRect().bottom,wrap:r('#playerWrap'),header:r('.topbar').bottom,floor:nav.top>innerHeight/2?nav.top:innerHeight,rows:document.querySelectorAll('#episodes > .episode').length,order:[...document.querySelectorAll('#episodes > button')].findIndex(b=>b.getAttribute('aria-current')==='true'),overflow:document.documentElement.scrollWidth>innerWidth+1,loads:document.querySelector('#playerWrap iframe')?.loads}});
 assert.equal((await state()).inList,false,'opens at the top '+name);
 await rows.nth(2).click();await made(2);await page.waitForTimeout(80);let s=await state();
 if(!inline){
  assert.equal(s.inList,false,'side by side keeps its place '+name);assert.ok(s.wrap.bottom>0&&s.wrap.top<height);
  await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));await rows.nth(1).evaluate(b=>b.click());await made(1);s=await state();assert.ok(s.wrap.top>=0&&s.wrap.top<height,'returns to the player '+name);
 }else{
  const visible=label=>{assert.ok(s.inList&&s.current==='true',label+' below its row '+name);assert.ok(Math.abs(s.wrap.top-s.rowBottom)<24,label+' directly below '+name);assert.ok(s.wrap.top>=s.header-1&&s.wrap.bottom<=s.floor+1,label+' fully visible '+name+' '+JSON.stringify(s));assert.ok(!s.overflow,'overflow '+name)};
  visible('episode');assert.equal(s.order,2);assert.ok(s.rowTop>=s.header-1,'the tapped row stays visible '+name);const total=s.rows;
  if(shots)await page.screenshot({path:path.join(shots,'inline-'+width+'.png')});
  // List updates must not reload the frame or lose rows.
  await page.evaluate(()=>window.mockPlayer.play());const loads=s.loads;
  for(const id of ['reverse','spoiler','reverse','spoiler'])await page.locator('#'+id).evaluate(el=>el.click());
  await page.waitForTimeout(80);s=await state();assert.equal(s.loads,loads,'frame untouched '+name);assert.equal(s.rows,total);assert.equal(s.order,2);
  // Tapping the playing row again only brings its player back into view.
  const count=await page.evaluate(()=>window.made.length);await page.evaluate(()=>window.scrollTo(0,0));await rows.nth(2).evaluate(b=>b.click());await page.waitForTimeout(80);
  s=await state();assert.equal(await page.evaluate(()=>window.made.length),count,'the playing row is not reloaded '+name);assert.equal(s.loads,loads);assert.ok(s.wrap.top>=s.header-1&&s.wrap.top<s.floor,'its player is shown again '+name);
  await rows.nth(2).scrollIntoViewIfNeeded();
  // The next episode follows without leaving the full screen.
  await page.locator('#full').click();const full=()=>page.evaluate(()=>!!document.fullscreenElement||document.querySelector('#cinema').classList.contains('cinema-fallback'));await page.waitForFunction(()=>document.fullscreenElement||document.querySelector('#cinema').classList.contains('cinema-fallback'));
  await page.evaluate(()=>{window.mockPlayer.play();window.mockPlayer.end()});await made(3);assert.ok(await full(),'full screen kept '+name);
  // Leaving takes a moment; pressing the button meanwhile would open the full screen again.
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>!document.fullscreenElement&&!document.querySelector('#cinema').classList.contains('cinema-fallback'));await page.waitForTimeout(120);
  s=await state();assert.ok(s.inList&&s.order===3&&s.wrap.bottom>0&&s.wrap.top<height,'back beside the current row '+name);
  await rows.nth(4).click();await made(4);await page.waitForTimeout(80);s=await state();if(height>=800)visible('upright episode');else assert.ok(s.inList&&s.order===4);
  if(shots)await page.screenshot({path:path.join(shots,'inline-upright-'+width+'.png')});
  await page.evaluate(()=>{window.mockPlayer.play();window.mockPlayer.end()});await made(5);await page.waitForTimeout(80);s=await state();visible('following episode');
  await page.locator('#jumpPlayer').click();s=await state();assert.ok(s.wrap.top>=s.header-1);
  await page.locator('#prev').click();await made(4);s=await state();assert.equal(s.inList,false,'top buttons use the top player '+name);assert.ok(s.wrap.bottom>0&&s.wrap.top<s.floor,'the top player is shown '+name);
  await rows.nth(1).click();await made(1);await page.locator('#back').click();await page.waitForFunction(()=>document.querySelector('#watch').hidden);assert.equal((await state()).inList,false,'closing restores the page '+name);
 }
 assert.deepEqual(errors,[]);await context.close();
}
// Two or three creator episodes in one video keep the creator's numbers on the watch page.
async function bundled(width){
 const context=await browser.newContext({viewport:{width,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:shots?2:1}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 const {compilations,finalEpisode,...rest}=work,titles=['EP.01] 대문','EP.02] 첫 수업','EP.03-04] 격구전','EP.05-07] 누명'];
 const item={...rest,title:'별빛서원',displayTitle:'별빛서원',status:'완결',finalEpisode:4,episodes:titles.map((t,i)=>{const {sourceNumber,displayTitle,...e}=work.episodes[i];return {...e,title:'[별빛서원 '+t}})};
 await page.route('https://**/*',r=>r.abort());await page.route('**/catalog.json',r=>r.fulfill({json:[item]}));
 await page.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));
 await page.goto(base+'/?work='+item.id+'&ep=3');await page.locator('#episodes > .episode').nth(3).waitFor();
 const rows=(await page.locator('#episodes > .episode').allInnerTexts()).map(t=>t.match(/\d+(?:~\d+)?화/)?.[0]);assert.deepEqual(rows,['1화','2화','3~4화','5~7화']);
 assert.match(await page.locator('#episodeCoverage').textContent(),/\/ 7회/);assert.doesNotMatch(await page.locator('#watch').innerText(),/빈 회차|누락/);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'overflow '+width);
 if(shots){await page.screenshot({path:path.join(shots,'bundle-top-'+width+'.png')});await page.locator('#episodes').scrollIntoViewIfNeeded();await page.screenshot({path:path.join(shots,'bundle-list-'+width+'.png')})}
 assert.deepEqual(errors,[]);await context.close();
}
try{
 await Promise.all([320,390].map(bundled));
 await Promise.all([[320,568,true,true],[390,844,true,true],[820,1180,true,true],[1280,800,false,false],[1920,1080,false,false]].map(check));
 console.log('Episodes open below their rows on one-column screens; wide screens stay side by side');
}finally{await browser.close();server.close()}
