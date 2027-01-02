// First visit of a published build: few downloads, one read per list, and nothing on screen jumps.
import {chromium} from 'playwright';
import {build} from 'esbuild';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const project='demo-loading',documents='projects/'+project+'/databases/(default)/documents';
const {outputFiles}=await build({entryPoints:['scripts/flix-public-cloud.mjs'],bundle:true,format:'esm',platform:'browser',write:false,external:['/cloud-live.js'],define:{PUBLIC_PROJECT:JSON.stringify(project)}});
const publishedClient=outputFiles[0].text;
const server=http.createServer((req,res)=>{
 const u=new URL(req.url,'http://localhost'),file=path.join('dist-public',u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);
 try{
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':file.endsWith('.css')?'text/css':'text/html');
  const body=u.pathname==='/cloud-catalog.js'?publishedClient:fs.readFileSync(file);
  res.end(u.pathname==='/'?String(body).replace('<html lang="ko">','<html lang="ko" data-live-catalog="required">'):body);
 }catch{res.statusCode=404;res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const base='http://127.0.0.1:'+server.address().port;
const works=JSON.parse(fs.readFileSync('dist-public/catalog.json','utf8')).filter(w=>!w.hidden),first=works[0];
const lists={
 catalog:{json:{stringValue:JSON.stringify(works)},revision:{integerValue:'7'}},
 recommendations:{version:{stringValue:'editorial-watch-v2'},ranked:{arrayValue:{values:[{stringValue:works.at(-1).id}]}},popular:{arrayValue:{}},monthlyPopular:{arrayValue:{}},newWorks:{arrayValue:{}},verticalVideos:{arrayValue:{values:[{stringValue:first.episodes[0].videoId}]}}},
};
const listed=page=>page.locator('#listing .work, #episodes .episode').first().waitFor();
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));

let browser;
async function visit({width=390,address='/',history=null,login=false,direct=true,clock=false}={}){
 const phone=width<1000,context=await browser.newContext({viewport:{width,height:phone?844:768},isMobile:phone,hasTouch:phone});
 const page=await context.newPage(),state={context,page,own:[],reads:[],errors:[]};page.setDefaultTimeout(15000);
 page.on('pageerror',error=>state.errors.push(error.message));
 page.on('request',request=>{const u=new URL(request.url());if(u.origin===base)state.own.push(u.pathname)});
 await page.addInitScript(({saved,signedIn})=>{
  localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1');
  if(signedIn)localStorage.setItem('firebase:authUser:key:sosoking-member','{}');
  if(saved)localStorage.setItem('sosoking.flix.history',JSON.stringify(saved));
  window.shifts=[];new PerformanceObserver(list=>{for(const e of list.getEntries())if(!e.hadRecentInput)window.shifts.push([e.value,e.sources.map(s=>s.node?.id||s.node?.className||s.node?.nodeName).join(' ')])}).observe({type:'layout-shift',buffered:true});
 },{saved:history,signedIn:login==='stored'});
 await page.route('https://**',route=>route.abort());
 await page.route('https://firestore.googleapis.com/**',async route=>{
  if(!direct)return route.abort();
  const name=route.request().postDataJSON().documents[0];state.reads.push(name.split('/').at(-1));
  // Long enough for the placeholder to be painted, as on a real connection.
  await wait(350);
  const fields=name.includes('/flixWorkRatings/')?Object.fromEntries(Object.entries({count:12,story:54,visual:57,art:50,craft:48,fun:55}).map(([key,n])=>[key,{integerValue:String(n)}])):lists[name.split('/').at(-1)];
  await route.fulfill({json:[fields?{found:{name,fields}}:{missing:name}]}).catch(()=>{});
 });
 await page.route('https://www.youtube.com/iframe_api',route=>route.fulfill({contentType:'text/javascript',body:`window.YT={PlayerState:{PLAYING:1,PAUSED:2,ENDED:0},Player:class{constructor(id,o){setTimeout(()=>o.events.onReady(),0)}getCurrentTime(){return 0}getDuration(){return 802}getPlayerState(){return 2}destroy(){}}};window.onYouTubeIframeAPIReady();`}));
 await page.route('**/cloud-live.js',route=>route.fulfill({contentType:'text/javascript',body:`export async function readDocument(name){return name==='catalog'?{json:${JSON.stringify(JSON.stringify(works))}}:null}export async function watchDocument(name,onChange){window.changeGenres=onChange}`}));
 await page.route('**/member-auth.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function connectMember(onChange){onChange(null);return {}}'}));
 if(clock)await page.clock.install();
 if(login==='database'){await page.goto(base+'/robots.txt');await page.evaluate(()=>new Promise((resolve,reject)=>{const r=indexedDB.open('firebaseLocalStorageDb');r.onsuccess=()=>{r.result.close();resolve()};r.onerror=reject}));state.own.length=0}
 await page.goto(base+address,{waitUntil:'commit'});
 return state;
}
async function settled(state){await listed(state.page);await state.page.waitForTimeout(700)}

try{
 browser=await chromium.launch();
 const watch='/?work='+first.id+'&ep='+first.episodes[0].number,name=s=>s.width+'px '+s.address;
 const screens=[390,820,1366].flatMap(width=>['/','/?tab=browse','/?tab=latest',watch].map(address=>({width,address})));
 screens.push({width:390,address:'/',history:{[first.id+':1']:{time:120,done:false,updated:Date.now()}},resume:true});
 const checks=screens.map(screen=>async()=>{
  const state=await visit(screen),{page}=state;
  await page.locator('#catalogLoading').waitFor({state:'visible'});
  const box=await page.locator('#catalogLoading .loading-main').boundingBox();assert.ok(box.x>=0&&box.x+box.width<=screen.width,'placeholder fits '+name(screen));
  await settled(state);
  assert.equal(await page.locator('html').getAttribute('data-loading'),null);assert.ok(await page.locator('#catalogLoading').isHidden());
  if(screen.address===watch)assert.match(await page.locator('#ratingValue').innerText(),/4\.4 \/ 5 · 12명/,'the average arrives '+name(screen));
  if(screen.resume)assert.ok(await page.locator('#resumeShortcut').isVisible());
  const shifts=await page.evaluate(()=>window.shifts),total=shifts.reduce((sum,[value])=>sum+value,0);
  assert.ok(total<.03,'nothing jumps '+name(screen)+' '+JSON.stringify(shifts));
  assert.deepEqual(state.reads.sort(),['catalog','genreSettings','recommendations',...(screen.address===watch?[first.id]:[])].sort(),'one read per list, and the rating of an opened work '+name(screen));
  // Guests never download the sign-in code or the full database client, and no module twice.
  assert.ok(!state.own.some(p=>/member-auth|cloud-live/.test(p)),name(screen));
  const modules=state.own.filter(p=>p.endsWith('.js'));assert.equal(new Set(modules).size,modules.length,'a module was fetched twice: '+modules.filter((p,i)=>modules.indexOf(p)!==i));
  assert.deepEqual(state.errors,[]);await state.context.close();
 });
 checks.push(async()=>{
  // Without direct reads the full client answers instead.
  const state=await visit({direct:false});await settled(state);
  assert.ok(state.own.includes('/cloud-live.js'));assert.ok(await state.page.locator('#hero').isVisible());assert.deepEqual(state.errors,[]);await state.context.close();
 },async()=>{
  // Someone who has signed in on this device is recognised without pressing anything.
  for(const login of ['stored','database']){const state=await visit({login});await settled(state);assert.ok(state.own.includes('/member-auth.js'),login);await state.context.close()}
 },async()=>{
  // A guest gets the sign-in code by opening the account window.
  const state=await visit();await settled(state);await state.page.locator('#memberAccount').click();
  await state.page.waitForFunction(()=>!document.querySelector('#memberGoogle').disabled);assert.ok(state.own.includes('/member-auth.js'));await state.context.close();
 },async()=>{
  // Visitors who stay receive genre changes at once; an unchanged answer leaves the list alone.
  const state=await visit({clock:true}),{page}=state;await settled(state);
  assert.ok(!state.own.includes('/cloud-live.js'));await page.locator('#listing .work').first().evaluate(card=>card.dataset.kept='1');
  await page.clock.fastForward(31000);await page.waitForFunction(()=>window.changeGenres);
  await page.evaluate(()=>window.changeGenres(null));assert.equal(await page.locator('#listing .work[data-kept]').count(),1);
  const genre=await page.locator('#genres button').nth(1).textContent();
  await page.evaluate(label=>window.changeGenres({json:JSON.stringify([{label,name:'새 이름',state:'active'}])}),genre);
  await page.locator('#mainNav [data-tab=browse]').click();await page.locator('#genres button').filter({hasText:/^새 이름$/}).waitFor();
  while(state.reads.filter(name=>name==='catalog').length<2)await wait(50);
  assert.deepEqual(state.errors,[]);await state.context.close();
 });
 await Promise.all(Array.from({length:4},async()=>{while(checks.length)await checks.shift()()}));
 console.log('First visits stay still: one read per list, no sign-in or database client for guests');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
