// The question after the last episode: asked once, leads a guest through the login to the stars, and saves all five scores.
import {chromium} from 'playwright';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve('dist-public'),types={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png'},shots=process.env.TOOL_SHOTS;
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://x').pathname,f=path.resolve(root,'.'+(p.endsWith('/')?p+'index.html':p));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.statusCode=404;res.end();return}res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f))});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch();
const episode=(number,videoId)=>({number,title:number+'화',videoId,start:0,duration:600}),work=(id,title,count)=>({id,title,creator:'제작자',genre:'액션',status:'완결',language:'한국어',description:'시험 작품',type:'시리즈',addedAt:'2026-12-01',episodes:Array.from({length:count},(_,i)=>episode(i+1,'abcdefghi'+count+i))});
const works=[work('two-parts','두 편짜리',2),work('one-film','한 편짜리',1)];
const player='window.YT={PlayerState:{PLAYING:1,PAUSED:2,ENDED:0},Player:class{constructor(id,o){this.o=o;window.mockPlayer=this;this.t=0;const f=document.createElement("iframe");f.id=id;document.getElementById(id).replaceWith(f);setTimeout(()=>o.events.onReady(),0)}getCurrentTime(){return this.t}getDuration(){return 600}getPlayerState(){return this.state??5}playVideo(){}pauseVideo(){}destroy(){}}};window.onYouTubeIframeAPIReady();';
const member=`export async function connectMember(onChange){window.rated=[];const me={name:'시청자'};onChange(null);return {async signIn(){onChange(me);return {admin:false}},async signOut(){onChange(null)},
 async readRating(){window.reads=(window.reads||0)+1;const none={story:0,visual:0,art:0,craft:0,fun:0};return {count:0,...none,mine:none}},async rateWork(id,vote){window.rated.push([id,vote]);return {count:1,...vote,mine:vote}}}}`;
try{
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());
 await page.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));await page.route('https://**/*',r=>r.abort());
 await page.route('https://www.youtube.com/iframe_api',r=>r.fulfill({contentType:'text/javascript',body:player}));await page.route('**/member-auth.js*',r=>r.fulfill({contentType:'text/javascript',body:member}));await page.route('**/catalog.json*',r=>r.fulfill({json:works}));
 const ask=page.locator('#ratingAsk'),open=async(id,ep=1)=>{await page.goto(base+'/?work='+id+'&ep='+ep);await page.waitForFunction(()=>!!window.mockPlayer)};
 const finish=()=>page.evaluate(()=>{const p=window.mockPlayer;p.state=1;p.o.events.onStateChange({data:1});p.t=600;p.state=0;p.o.events.onStateChange({data:0})});
 // The first of two episodes asks nothing; the last one asks and "later" keeps it quiet afterwards.
 await open('two-parts');await page.locator('#auto').uncheck();await finish();await page.locator('#nextPrompt').waitFor();assert.ok(await ask.isHidden(),'more episodes to watch');
 await open('two-parts',2);assert.ok(await ask.isHidden());await finish();await ask.waitFor();assert.match(await ask.innerText(),/마지막 회차까지 보셨네요/);
 for(const width of [320,390,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));for(const b of await ask.locator('button').all())assert.ok((await b.boundingBox()).height>=44);if(shots)await page.screenshot({path:path.join(shots,'ask-'+width+'.png')})}
 await page.setViewportSize({width:390,height:844});await page.locator('#ratingAskNo').click();assert.ok(await ask.isHidden());await open('two-parts',2);await finish();await page.waitForTimeout(200);assert.ok(await ask.isHidden(),'asked once per work');
 // In theater mode the answer returns to the page; the login ends at the open stars.
 await open('one-film');await page.locator('#full').click();await finish();await ask.waitFor();assert.match(await ask.innerText(),/끝까지 보셨네요/);await page.locator('#ratingAskYes').click();
 assert.ok(await page.evaluate(()=>!document.fullscreenElement&&!document.querySelector('#cinema').classList.contains('cinema-fallback')));await page.locator('#memberDialog[open]').waitFor();assert.ok(await page.locator('#ratingForm').isHidden());
 await page.locator('#memberGoogle').click();await page.locator('#ratingForm').waitFor({state:'attached'});await page.waitForFunction(()=>!document.querySelector('#ratingForm').hidden);assert.equal(await page.evaluate(()=>window.reads),1);
 assert.equal(await page.locator('#memberDialog[open]').count(),0,'the account window no longer covers the stars');assert.ok(await page.locator('#workRating').evaluate(e=>{const r=e.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0}));
 const mine={story:5,visual:4,art:3,craft:2,fun:1};for(const [key,n] of Object.entries(mine))await page.locator('input[name="rating-'+key+'"][value="'+n+'"]').check();
 if(shots)await page.locator('#workRating').screenshot({path:path.join(shots,'stars-390.png')});
 await page.locator('#ratingSubmit').click();await page.locator('#ratingStatus').filter({hasText:'평점을 저장했습니다'}).waitFor();assert.deepEqual(await page.evaluate(()=>window.rated),[['one-film',mine]]);
 assert.match(await page.locator('#ratingValue').innerText(),/3\.0 \/ 5 · 1명/);assert.match((await page.locator('#ratingParts').innerText()).replace(/\s+/g,' '),/스토리 5\.0 영상미 4\.0 작품성 3\.0 완성도 2\.0 재미 1\.0/);
 assert.deepEqual(errors,[]);console.log('Rating question passed: once per work, theater mode, login and five saved scores');
}finally{await browser.close();server.close()}
