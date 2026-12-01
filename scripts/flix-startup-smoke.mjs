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
 await page.locator('#viewerConsentAccept').click();
 await page.locator('#hero').waitFor({state:'visible'});
 assert.equal(await page.locator('#viewerConsent').isVisible(),false,'optional member module failure must not block viewing');
 await page.locator('#memberLabel').filter({hasText:'로그인 다시 연결'}).waitFor();
 await page.getByRole('button',{name:'작품',exact:true}).click();
 assert.ok(await page.locator('#listing .work').count()>0);

 // A failed dynamic import is cached by the browser: recovery needs a fresh page.
 failMember=false;
 await Promise.all([page.waitForNavigation({waitUntil:'domcontentloaded'}),page.locator('#memberAccount').click()]);
 await page.locator('#memberAccount').filter({hasText:'로그인'}).waitFor();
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
 const live=await browser.newPage();await live.route('https://**',route=>route.abort());await live.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'export async function readPublicCatalog(){return null}export async function readRecommendations(){return null}'}));let staleReads=0;await live.route('**/catalog.json',route=>{staleReads++;return route.continue()});await live.route(base+'/',route=>route.fulfill({contentType:'text/html',body:fs.readFileSync('dist-public/index.html','utf8').replace('<html lang="ko">','<html lang="ko" data-live-catalog="required">')}));await live.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));await live.goto(base+'/');await live.locator('#catalogLoading').filter({hasText:'작품을 불러오지 못했어요'}).waitFor();assert.equal(staleReads,0,'production must not resurrect deployment snapshot when cloud is unavailable');await live.close();
 // A long-open list may contain a work removed by the operator before the click.
 const removed=await browser.newPage();await removed.route('https://**',route=>route.abort());
 const original=fs.readFileSync('dist-public/catalog.json','utf8');
 await removed.route('**/cloud-catalog.js',route=>route.fulfill({contentType:'text/javascript',body:'let reads=0;export async function readPublicCatalog(){return ++reads===1?'+original+':[]}export async function readRecommendations(){return null}'}));
 await removed.route(base+'/',route=>route.fulfill({contentType:'text/html',body:fs.readFileSync('dist-public/index.html','utf8').replace('<html lang="ko">','<html lang="ko" data-live-catalog="required">')}));
 await removed.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));
 await removed.goto(base+'/');await removed.locator('#hero .primary').click();
 await removed.locator('#notice').filter({hasText:'선택한 작품 또는 회차가 현재 공개 목록에 없습니다.'}).waitFor();
 assert.equal(await removed.locator('#watch').isVisible(),false,'a removed title cannot open a player from an old list');await removed.close();
 assert.equal(errors.length,0,errors.join('; '));
 console.log('Startup regressions passed: consent gating, optional login outage, module reload recovery');
}finally{await browser?.close();await new Promise(resolve=>server.close(resolve))}
