// Upright originals get an upright frame that fits one screen; wide originals stay unchanged.
import {chromium} from 'playwright';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve('dist-public'),shots=process.env.VERTICAL_SHOTS,types={'.js':'text/javascript','.json':'application/json','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png','.svg':'image/svg+xml','.webmanifest':'application/manifest+json'};
const catalog=JSON.parse(fs.readFileSync(path.join(root,'catalog.json'),'utf8')).filter(w=>!w.hidden),video=w=>w.episodes[0].videoId;
const upright=catalog[0],wide=catalog.find(w=>video(w)!==video(upright)&&!w.episodes[0].externalOnly);assert.ok(wide);
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://x').pathname,f=path.resolve(root,'.'+(p.endsWith('/')?p+'index.html':p));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.statusCode=404;res.end();return}res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f))});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port,browser=await chromium.launch();
try{
 for(const [width,height,touch] of [[320,568,true],[390,844,true],[844,390,true],[820,1180,true],[1280,800,false],[1920,1080,false]]){
  const context=await browser.newContext({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:shots?2:1}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.route('https://**/*',r=>r.abort());
  await page.route('https://www.youtube.com/iframe_api',r=>r.fulfill({contentType:'application/javascript',body:`window.YT={PlayerState:{PLAYING:1,PAUSED:2,ENDED:0},Player:class{constructor(id,o){window.mockPlayer=this;this.o=o;const f=document.createElement('iframe');f.id=id;f.srcdoc='<body style="margin:0;height:100vh;background:linear-gradient(#8a4a63,#26334f)">';document.getElementById(id).replaceWith(f);setTimeout(()=>o.events.onReady(),0)}getCurrentTime(){return 0}getDuration(){return 200}getPlayerState(){return 5}destroy(){}}};window.onYouTubeIframeAPIReady()`}));
  await page.addInitScript(({id})=>{localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1');const at=Date.now();localStorage.setItem('sosoking.flix.recommendations.v1',JSON.stringify({version:1,checkedAt:at,value:{ranked:[],popular:[],monthlyPopular:[],newWorks:[],youtubeStats:{at,rows:[[id,10,1]]},verticalVideos:[id]}}));window.locked=[];if(screen.orientation)screen.orientation.lock=async v=>{window.locked.push(v)}},{id:video(upright)});
  const open=async w=>{await page.goto(base+'/?work='+w.id+'&ep='+w.episodes[0].number);await page.waitForFunction(()=>!!window.mockPlayer)};
  const box=()=>page.locator('#playerWrap').boundingBox(),name=width+'x'+height;
  await open(upright);let b=await box();
  if(width>height&&touch){assert.ok(await page.locator('#cinema').evaluate(el=>el.classList.contains('cinema-fallback')),'landscape phone uses the whole screen');}
  else{
   assert.ok(b.height>b.width*1.7&&b.height<b.width*1.85,'upright frame '+name+' '+JSON.stringify(b));assert.ok(b.height<=height,'fits one screen '+name);assert.ok(b.width>=200);
   // The YouTube controls at the bottom edge must be reachable without scrolling.
   if(height>=800){const nav=await page.locator('#mainNav').boundingBox(),floor=nav&&nav.y>height/2?nav.y:height;assert.ok(b.y+b.height<=floor,'player bottom visible '+name+' '+(b.y+b.height)+' / '+floor)}
   if(shots)await page.screenshot({path:path.join(shots,'vertical-'+width+'.png')});
   await page.locator('#full').click();await page.waitForFunction(()=>document.fullscreenElement||document.querySelector('#cinema').classList.contains('cinema-fallback'));
   b=await box();assert.ok(b.width>=width-2,'cinema uses the full width '+name);if(touch)assert.deepEqual(await page.evaluate(()=>window.locked),['portrait']);
   await page.locator('#full').click();
  }
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow '+name);
  await open(wide);b=await box();if(!(width>height&&touch))assert.ok(Math.abs(b.width/b.height-16/9)<0.05,'wide frame '+name+' '+JSON.stringify(b));assert.ok(!await page.locator('#cinema').evaluate(el=>el.classList.contains('vertical-video')));
  assert.deepEqual(errors,[]);await context.close();
 }
 console.log('Upright and wide player frames passed at six screen sizes');
}finally{await browser.close();server.close()}
