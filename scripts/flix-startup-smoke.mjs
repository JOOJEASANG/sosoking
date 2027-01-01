import {chromium} from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const server=http.createServer((req,res)=>{
 const url=new URL(req.url,'http://localhost');
 const file=path.join('dist-public',url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname);
 try{
  res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.json')?'application/json':file.endsWith('.css')?'text/css':'text/html');
  res.end(fs.readFileSync(file));
 }catch{res.statusCode=404;res.end()}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
let browser;
try{
 browser=await chromium.launch();
 const base='http://127.0.0.1:'+server.address().port;
 const page=await browser.newPage();
 const errors=[];page.on('pageerror',error=>errors.push(error.message));
 await page.route('https://**',route=>route.abort());
 await page.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return null}export async function readRecommendations(){return null}'}));
 let failMember=true,failViewer=false,viewerRequests=0,memberRequests=0;
 await page.route('**/member-profile.js?*',route=>{memberRequests++;return failMember?route.abort():route.continue()});
 await page.route('**/flix.js?*',route=>{viewerRequests++;return failViewer?route.abort():route.continue()});

 // Consent must still gate both viewer startup and optional member setup.
 await page.goto(base);
 await page.locator('#viewerConsent').waitFor({state:'visible'});
 assert.equal(viewerRequests,0);assert.equal(memberRequests,0);
 assert.equal(await page.locator('#viewerConsent input').count(),0);assert.equal(await page.evaluate(()=>['viewerConsentAllow','viewerConsentAccept'].includes(document.activeElement?.id)),false,'neither answer is preselected');
 await page.locator('#viewerConsentAccept').click();
 await page.locator('#hero').waitFor({state:'visible'});
 assert.equal(await page.evaluate(()=>localStorage.getItem('sosoking.flix.analyticsConsent')),null);assert.equal(await page.locator('#analyticsToggle').getAttribute('aria-pressed'),'false');
 assert.equal(await page.locator('#viewerConsent').isVisible(),false,'optional member module failure must not block viewing');
 await page.locator('#memberLabel').filter({hasText:'로그인 다시 연결'}).waitFor();
 await page.getByRole('button',{name:'작품',exact:true}).click();
 assert.ok(await page.locator('#listing .work').count()>0);

 // A failed dynamic import is cached by the browser: recovery needs a fresh page.
 failMember=false;
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#memberAccount').click()]);
 await page.locator('#memberAccount').filter({hasText:'로그인'}).waitFor();
 await page.locator('#listing .work').first().waitFor({state:'visible'});
 assert.match(page.url(),/tab=browse/);
 await page.getByRole('button',{name:'홈',exact:true}).click();
 await page.locator('#hero').waitFor({state:'visible'});
 assert.equal(await page.locator('#viewerConsent').isVisible(),false);
 assert.equal(await page.locator('#memberLabel').textContent(),'로그인');

 failViewer=true;
 await page.reload();
 await page.locator('#viewerConsentStatus').filter({hasText:'서비스를 시작하지 못했습니다'}).waitFor();
 assert.ok(await page.locator('#viewerConsent').isVisible());
 assert.equal(await page.locator('#viewerConsentAccept').textContent(),'새로고침 후 다시 시도');assert.ok(await page.locator('#viewerConsentAllow').isHidden());
 failViewer=false;
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#viewerConsentAccept').click()]);
 await page.locator('#hero').waitFor({state:'visible'});
 assert.equal(await page.locator('#viewerConsent').isVisible(),false);
 await page.locator('[data-tab="my"]').first().click();await page.locator('#personalPanel').waitFor({state:'visible'});assert.ok(await page.locator('#personalCloud').isHidden());assert.ok(await page.locator('#myTools').isVisible());assert.match(page.url(),/tab=my/);assert.ok(await page.locator('#exportHistory').isHidden());await page.locator('#myTools > summary').click();assert.ok(await page.locator('#exportHistory').isVisible());assert.ok(await page.locator('#importHistory').isVisible());
 // On a slow connection the first press must not be lost.
 const slow=await browser.newPage({viewport:{width:390,height:844}});await slow.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));await slow.route('https://**',route=>route.abort());await slow.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return null}export async function readRecommendations(){return null}'}));
 let release;const held=new Promise(resolve=>{release=resolve});await slow.route('**/flix.js?*',async route=>{await held;await route.continue()});
 await slow.goto(base);await slow.getByRole('button',{name:'작품',exact:true}).click();assert.doesNotMatch(slow.url(),/tab=/);release();
 await slow.waitForURL('**/?tab=browse');await slow.locator('#filters').waitFor({state:'visible'});await slow.locator('#listing .work').first().waitFor();await slow.close();
 const live=await browser.newPage();await live.route('https://**',route=>route.abort());await live.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return null}export async function readRecommendations(){return null}'}));let staleReads=0;await live.route('**/catalog.json',route=>{staleReads++;return route.continue()});await live.route(base+'/',route=>route.fulfill({contentType:'text/html',body:fs.readFileSync('dist-public/index.html','utf8').replace('<html lang="ko">','<html lang="ko" data-live-catalog="required">')}));await live.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));await live.goto(base+'/');await live.locator('#catalogLoading').filter({hasText:'작품을 불러오지 못했어요'}).waitFor();assert.equal(staleReads,0,'production must not resurrect deployment snapshot when cloud is unavailable');await live.close();
 // Statistics allowed on the first visit: YouTube moves are counted only then, and dated notices reach the calendar.
 const shots=process.env.TOOL_SHOTS,first=JSON.parse(fs.readFileSync('dist-public/catalog.json','utf8'))[0],channel='UC'+'a'.repeat(22),soon=new Date(Date.now()+32400000+3*86400000).toISOString().slice(0,10),noticed=[{...first,sourceChannelId:channel,creatorStory:{channelId:channel,hook:'소개',news:soon+' 공개 예정 · 저녁 7시 다음 화'}}];
 const visit=async(allow,legacy=false)=>{
  const context=await browser.newContext({viewport:{width:390,height:844}}),p=await context.newPage();await p.route('https://**',route=>route.abort());
  if(legacy)await p.addInitScript(()=>{localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1');localStorage.setItem('sosoking.flix.analyticsConsent','true')});
  await p.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(noticed)+'}export async function readRecommendations(){return null}'}));
  await p.route('**/viewer-stats.js',route=>route.fulfill({contentType:'text/javascript',body:'window.moves=[];export async function startViewerStats(){}export async function stopViewerStats(){}export async function sendReaction(){}export async function sendYoutubeVisit(t){window.moves.push(t)}'}));
  await p.goto(base+'/?tab=latest');
  if(!legacy){
   await p.locator('#viewerConsent').waitFor({state:'visible'});for(const width of [320,390,1280]){await p.setViewportSize({width,height:844});assert.ok(await p.locator('#viewerConsent').evaluate(d=>d.scrollWidth<=d.clientWidth+1),'consent overflow '+width);const look=await p.evaluate(()=>['viewerConsentAllow','viewerConsentAccept'].map(id=>{const e=document.getElementById(id),r=e.getBoundingClientRect(),c=getComputedStyle(e);return [r.width,r.height,c.backgroundColor,c.color,c.fontSize,c.fontWeight].map(x=>typeof x==='number'?Math.round(x):x)}));assert.deepEqual(look[0],look[1],'both answers look the same '+width);assert.ok(look[0][1]>=44);assert.ok(await p.evaluate(()=>['viewerConsentAllow','viewerConsentAccept'].every(id=>{const r=document.getElementById(id).getBoundingClientRect(),d=document.getElementById('viewerConsent').getBoundingClientRect();return r.top>=d.top&&r.bottom<=Math.min(d.bottom,innerHeight)})),'both answers are visible without scrolling '+width);if(shots&&allow)await p.screenshot({path:shots+'/consent-'+width+'.png'})}
   await p.setViewportSize({width:390,height:844});await p.getByRole('button',{name:allow?'통계 허용하고 시청하기':'통계 없이 시청하기',exact:true}).click();
  }
  const row=p.locator('.calendar-soon .calendar-row');await row.waitFor();assert.equal(await row.count(),1);assert.match(await row.textContent(),/월 .*일\(.\).*저녁 7시 다음 화/);if(shots&&allow)await p.locator('#calendarPanel').screenshot({path:shots+'/soon.png'});
  await row.locator('button').click();await p.locator('#watchStory').waitFor({state:'attached'});assert.match(await p.locator('#watchStory').textContent(),/공개 예정 · 저녁 7시 다음 화/);
  await p.locator('#fallbackOriginal').evaluate(a=>{a.addEventListener('click',e=>e.preventDefault());a.click()});await p.waitForTimeout(150);
  const moves=await p.evaluate(()=>window.moves||[]);await context.close();return moves;
 };
 const [allowed,refused,earlier]=await Promise.all([visit(true),visit(false),visit(true,true)]);
 assert.deepEqual(allowed,[first.id]);assert.deepEqual(refused,[]);assert.deepEqual(earlier,[],'an earlier choice does not cover the new item');
 // Random pick, first-consonant search and scene links.
 const scenes=await browser.newContext({viewport:{width:390,height:844}}),sp=await scenes.newPage();await sp.route('https://**',route=>route.abort());
 const youtube=r=>r.fulfill({contentType:'application/javascript',body:"window.made=[];window.YT={PlayerState:{PLAYING:1,PAUSED:2,ENDED:0},Player:class{constructor(id,o){this.o=o;window.mockPlayer=this;window.made.push({id:o.videoId,...o.playerVars});setTimeout(()=>o.events.onReady(),0)}getCurrentTime(){return this.at||0}getDuration(){return 600}getPlayerState(){return this.s||5}pauseVideo(){}destroy(){}play(at){this.at=at;this.s=1;this.o.events.onStateChange({data:1})}}};setTimeout(()=>window.onYouTubeIframeAPIReady(),0)"});
 await sp.route('https://www.youtube.com/iframe_api',youtube);
 await sp.addInitScript(()=>{localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1');Object.defineProperty(navigator,'share',{value:undefined});Object.defineProperty(navigator,'clipboard',{value:{writeText:async t=>{window.copied=t}}})});
 const base1={...first,compilations:[],episodes:[{...first.episodes[0],duration:600}]};delete base1.episodes[0].end;delete base1.episodes[0].start;
 const pair=[{...base1,id:'scene-a',title:'서초동 24시',displayTitle:'서초동 24시',creator:'가나'},{...base1,id:'scene-b',title:'바다의 별',displayTitle:'바다의 별',creator:'다라',episodes:[{...base1.episodes[0],videoId:'sceneBvideo'}]}];
 await sp.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(pair)+'}export async function readRecommendations(){return null}'}));
 await sp.goto(base+'/?tab=search');await sp.locator('#listing .work[data-work="scene-b"]').waitFor();
 await sp.locator('#search').fill('ㅅㅊㄷ');assert.deepEqual(await sp.locator('#listing .work').evaluateAll(x=>x.map(n=>n.dataset.work)),['scene-a']);
 if(shots)await sp.screenshot({path:shots+'/v-search.png'});
 await sp.goto(base);const lucky=sp.locator('#surprise');await lucky.waitFor();
 for(const width of [320,390,1280]){await sp.setViewportSize({width,height:844});assert.ok(await sp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(shots){await lucky.scrollIntoViewIfNeeded();await sp.screenshot({path:shots+'/v-home-'+width+'.png'})}}
 await sp.setViewportSize({width:390,height:844});
 const seenPicks=[];for(let i=0;i<2;i++){await lucky.click();await sp.waitForFunction(n=>window.made?.length===n,i+1);seenPicks.push(new URL(sp.url()).searchParams.get('work'));assert.equal((await sp.evaluate(()=>window.made.at(-1))).autoplay,1);if(!i){await sp.goBack();await lucky.waitFor()}}
 assert.deepEqual(seenPicks.sort(),['scene-a','scene-b'],'pressing again shows another work');
 const sceneButton=sp.locator('#shareScene');await sceneButton.click();assert.match(await sp.locator('#playerStatus').textContent(),/재생한 뒤/);assert.equal(await sp.evaluate(()=>window.copied),undefined);
 await sp.evaluate(()=>window.mockPlayer.play(83));await sceneButton.click();await sp.locator('#playerStatus').filter({hasText:'1:23부터 시작하는 링크를 복사했습니다.'}).waitFor();
 for(const width of [320,390,1280]){await sp.setViewportSize({width,height:844});assert.ok(await sceneButton.evaluate(b=>b.scrollWidth<=b.clientWidth+1&&b.getBoundingClientRect().height>=38),'scene button '+width);assert.ok(await sp.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(shots)await sp.locator('.watch-bar').screenshot({path:shots+'/v-actions-'+width+'.png'})}
 assert.ok(await sp.locator('#episodeSteps').isHidden(),'a single video needs no episode buttons');
 const link=await sp.evaluate(()=>window.copied);assert.equal(new URL(link).searchParams.get('t'),'83');
 // A friend with an older position of their own still starts at the shared scene, once.
 const friend=await scenes.newPage();await friend.route('https://**',route=>route.abort());await friend.route('https://www.youtube.com/iframe_api',youtube);await friend.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(pair)+'}export async function readRecommendations(){return null}'}));
 const opened=async url=>{await friend.goto(url);await friend.waitForFunction(()=>window.made?.length===1);return friend.evaluate(()=>window.made[0])};
 await friend.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));
 const player=await opened(link);assert.equal(player.start,83);assert.equal(player.autoplay,0);await friend.locator('#playerStatus').filter({hasText:'1:23 장면부터'}).waitFor();
 assert.equal((await opened(link.replace('t=83','t=9999'))).start===9999,false,'a time outside the episode is ignored');
 await scenes.close();
 // A work registered last must be on the first screen of every list, not behind several 'show more' steps.
 const sample=JSON.parse(fs.readFileSync('dist-public/catalog.json','utf8'))[0],works=Array.from({length:60},(_,i)=>({...sample,id:'order-'+i,title:'순서 확인 '+i,displayTitle:'순서 확인 '+i,featured:false,featuredFixed:false,compilations:[],addedAt:new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10),episodes:[{...sample.episodes[0],videoId:'order'+String(i).padStart(6,'0')}]}));
 const lists=await browser.newPage();await lists.route('https://**',route=>route.abort());await lists.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));
 await lists.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return '+JSON.stringify(works)+'}export async function readRecommendations(){return null}'}));
 await lists.goto(base+'/?tab=browse');await lists.locator('#listing .work[data-work^="order-"]').first().waitFor();
 const order=()=>lists.locator('#listing .work').evaluateAll(cards=>cards.map(card=>card.dataset.work));
 assert.deepEqual((await order()).slice(0,3),['order-59','order-58','order-57']);
 await lists.locator('.list-more').click();assert.deepEqual((await order()).slice(23,26),['order-36','order-35','order-34'],'the next step must continue the same order');
 await lists.locator('#sortFilter').evaluate(select=>{select.value='title';select.dispatchEvent(new Event('change',{bubbles:true}))});assert.equal((await order())[0],'order-0','a chosen order must still apply');
 await lists.close();
 assert.equal(errors.length,0,errors.join('; '));
 console.log('Startup regressions passed: consent gating, optional login outage, module reload recovery');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
