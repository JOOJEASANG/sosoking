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
 assert.equal(await page.locator('#viewerConsentStats').isChecked(),false,'statistics must never be preselected');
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
 assert.equal(await page.locator('#viewerConsentAccept').textContent(),'새로고침 후 다시 시도');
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
   await p.locator('#viewerConsent').waitFor({state:'visible'});for(const width of [320,390,1280]){await p.setViewportSize({width,height:844});assert.ok(await p.locator('#viewerConsent').evaluate(d=>d.scrollWidth<=d.clientWidth+1),'consent overflow '+width);if(shots&&allow)await p.screenshot({path:shots+'/consent-'+width+'.png'})}
   await p.setViewportSize({width:390,height:844});if(allow)await p.locator('.consent-stats').click();await p.locator('#viewerConsentAccept').click();
  }
  const row=p.locator('.calendar-soon .calendar-row');await row.waitFor();assert.equal(await row.count(),1);assert.match(await row.textContent(),/월 .*일\(.\).*저녁 7시 다음 화/);if(shots&&allow)await p.locator('#calendarPanel').screenshot({path:shots+'/soon.png'});
  await row.locator('button').click();await p.locator('#original').waitFor({state:'attached'});assert.match(await p.locator('#watchStory').textContent(),/공개 예정 · 저녁 7시 다음 화/);
  await p.locator('#original').evaluate(a=>{a.addEventListener('click',e=>e.preventDefault());a.click()});await p.locator('#fallbackOriginal').evaluate(a=>{a.addEventListener('click',e=>e.preventDefault());a.click()});await p.waitForTimeout(150);
  const moves=await p.evaluate(()=>window.moves||[]);await context.close();return moves;
 };
 const [allowed,refused,earlier]=await Promise.all([visit(true),visit(false),visit(true,true)]);
 assert.deepEqual(allowed,[first.id,first.id]);assert.deepEqual(refused,[]);assert.deepEqual(earlier,[],'an earlier choice does not cover the new item');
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
