import {chromium} from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
const baseDir=path.resolve('dist-public');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),p=path.resolve(baseDir,'.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));if(!p.startsWith(baseDir+path.sep)){res.statusCode=403;res.end();return}try{res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.json')?'application/json':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':'text/html');res.end(fs.readFileSync(p))}catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch();const page=await browser.newPage();await page.route('https://**/*',r=>r.abort());const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port;
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  await page.goto(base+'/creator-studio/');await page.locator('#title').waitFor();assert.equal(await page.locator('#publicBottomNav a').count(),5);assert.equal(await page.locator('#publicBottomNav').isVisible(),width<=1000);if(width<=1000){const rect=await page.locator('#publicBottomNav').boundingBox();assert.ok(Math.abs(rect.y+rect.height-844)<=2);assert.equal(await page.locator('#publicBottomNav a').nth(3).getAttribute('href'),'/?tab=search');}
  assert.ok(await page.locator('header a.public-header-cta[href="/creator-studio/approval/"]').isVisible());assert.equal(await page.locator('header nav a').count(),5);assert.ok((await page.locator('header .public-header-cta').boundingBox()).height>=44);
  await page.evaluate(()=>{const panel=document.querySelector('#publicPanel');panel.hidden=false;const root=document.querySelector('#profiles');root.replaceChildren();for(let i=0;i<3;i++){const card=document.createElement('article');card.className='creator-card';card.innerHTML='<div class="creator-cover cover-empty"><span>AI</span></div><div class="creator-card-body"><span class="tag">등록 제작자</span><h3></h3><p class="muted">공개 작품 12편</p><p></p><a class="secondary-action" href="/creator-studio/">스튜디오 방문</a></div>';card.querySelector('h3').textContent='긴 제작자 이름 '.repeat(8);card.querySelectorAll('p')[1].textContent='작품 소개 '.repeat(15);root.append(card)}});
  assert.equal(await page.locator('#profiles .creator-card').count(),3);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'directory overflow '+width);
  for(const a of await page.locator('header nav a').all())assert.ok((await a.boundingBox()).height>=44);
  await page.goto(base+'/creator-studio/approval/');await page.locator('#creatorWorkspaceNav').waitFor({state:'visible'});assert.equal(await page.locator('html').getAttribute('data-workspace'),'creator');assert.equal(await page.locator('header nav a').count(),1);assert.ok(await page.locator('#body').isVisible());assert.equal(await page.locator('#creatorWorkspaceNav a').count(),7);assert.ok(await page.locator('link[href*="link-buttons.css"]').count());assert.ok(await page.locator('#creatorWorkspaceNav a').first().evaluate(a=>parseFloat(getComputedStyle(a).borderTopWidth)>=1&&getComputedStyle(a).borderRadius==='4px'));assert.match(await page.locator('#body').textContent(),/예시 AI 스튜디오/);assert.equal(await page.locator('#publicBottomNav').count(),0);assert.equal(await page.locator('#creatorWorkspaceNav').evaluate(el=>getComputedStyle(el).position),width<=900?'fixed':'sticky');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'guest preview overflow '+width);
  await page.goto(base+'/admin/creators/');await page.locator('#heading').waitFor();assert.equal(await page.locator('html').getAttribute('data-workspace'),'admin');assert.ok(await page.locator('#body').isHidden());
  await page.evaluate(()=>{const root=document.querySelector('#body');root.hidden=false;root.innerHTML='<nav class="approval-tabs"><button aria-pressed="true">인증 신청</button><button>작품 소개 동의</button><button>소개 신청</button><button>등록 채널</button></nav><section class="approval-list"><article><span class="state-label" data-state="approved">제작자 동의 완료</span><h2>작품 제목</h2><p></p><button data-tone="primary">승인</button><button class="request-delete">신청 삭제</button></article></section>';root.querySelector('p').textContent='UC'+'a'.repeat(120)});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'approval overflow '+width);
  assert.ok(await page.locator('.approval-tabs button').first().isVisible());
  assert.ok((await page.locator('[data-tone="primary"]').boundingBox()).height>=44);
 }
 // Public preview must work without Firebase and never issue auth/database requests.
 const guestRequests=[];const monitor=req=>{if(/firebase|googleapis|identitytoolkit|securetoken/i.test(req.url()))guestRequests.push(req.url())};
 page.on('request',monitor);
 const scoped='UC'+'d'.repeat(22);
 await page.goto(base+'/creator-studio/approval/?preview=creator&channel='+scoped);
 await page.locator('.creator-dashboard').waitFor();
 assert.equal(await page.locator('#creatorWorkspaceNav a').count(),7);
 assert.ok(await page.locator('footer a[href="/rights/"]').evaluate(a=>parseFloat(getComputedStyle(a).borderTopWidth)>=1&&getComputedStyle(a).display==='inline-flex'));await page.locator('#creatorWorkspaceNav a').filter({hasText:'내 작품'}).click();await page.locator('#channelConsent').waitFor();assert.ok(await page.locator('#channelConsent').isVisible());assert.match(await page.locator('#channelConsent').textContent(),/현재 및 향후 공개 작품/);assert.ok(await page.locator('#channelConsent input').isDisabled());assert.ok(await page.getByRole('button',{name:'동의하기',exact:true}).isDisabled());
 for(const [tab,selector] of [['dashboard','.creator-dashboard'],['stats','.creator-stats-panel'],['news','#body form'],['schedule','.production-planner'],['profile','#body form'],['feedback','.creator-feedback'],['works','.creator-owned-works']]){
  await page.locator('#creatorWorkspaceNav a[href*="tab='+tab+'"],#creatorWorkspaceNav a[href*="preview=creator"]:not([href*="tab="])').filter({hasText:{dashboard:'대시보드',stats:'작품 통계',news:'신작 홍보',schedule:'제작 일정',profile:'내 소개',feedback:'요청사항',works:'내 작품'}[tab]}).click();
  await page.locator(selector).first().waitFor({state:'visible'});
  assert.match(page.url(),new RegExp('channel='+scoped));
  assert.match(await page.locator('#status').textContent(),/예시 데이터/);
  assert.ok(await page.locator('#body form button:not([disabled])').count()===0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'guest tab overflow '+tab);
 }
 await page.goto(base+'/creator-studio/approval/?preview=creator&tab=submit&channel='+scoped);await page.locator('.creator-owned-works').waitFor();assert.equal(await page.locator('#creatorWorkspaceNav a').count(),7);assert.equal(await page.getByText('작품 등록 신청',{exact:true}).count(),0);assert.equal(await page.locator('#body form').count(),0);
 assert.deepEqual(guestRequests,[],'explicit guest preview must not fetch Firebase configuration or private data');
 page.off('request',monitor);
 // Check the real consent UI using mocked persistence, not production data.
 await page.evaluate(async()=>{const {mountChannelConsent}=await import('/creator-studio/channel-consent.js');const root=document.querySelector('#body');root.replaceChildren();window.consentCalls=0;mountChannelConsent(root,{channelName:'Fixture',save:async()=>{window.consentCalls++}})});
 assert.ok(await page.getByRole('button',{name:'동의하기',exact:true}).isDisabled());await page.locator('#channelConsent input').check();await page.getByRole('button',{name:'동의하기',exact:true}).click();assert.equal(await page.evaluate(()=>window.consentCalls),1);
 // Exercise the actual local planner module without Firebase or production writes.
 await page.goto(base+'/creator-studio/approval/?preview=creator&tab=schedule');await page.locator('.production-planner').waitFor();await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{const {mountProductionCalendar}=await import('/creator-studio/production-calendar.js');const root=document.querySelector('#body');root.hidden=false;root.replaceChildren();window.planner=mountProductionCalendar(root,{uid:'fixture-user',channel:'fixture-channel',today:'2026-12-02'})});
 await page.getByRole('button',{name:'+ 일정 추가',exact:true}).click();await page.getByLabel('일정명',{exact:true}).fill('3화 영상 편집');await page.getByLabel('작업 단계',{exact:true}).selectOption('편집');assert.ok(await page.getByLabel('작업 단계',{exact:true}).evaluate(e=>parseFloat(getComputedStyle(e).borderTopLeftRadius)<=6));await page.getByRole('button',{name:'저장',exact:true}).click();assert.match(await page.locator('.planner-events').textContent(),/3화 영상 편집/);assert.equal(await page.evaluate(()=>window.planner.getEvents().length),1);
 await page.locator('.planner-events').getByRole('button',{name:'완료',exact:true}).click();assert.match(await page.locator('.planner-events').textContent(),/편집 · 완료/);
 await page.evaluate(async()=>{const {mountProductionCalendar}=await import('/creator-studio/production-calendar.js');const root=document.querySelector('#body');root.replaceChildren();window.planner=mountProductionCalendar(root,{uid:'fixture-user',channel:'fixture-channel',today:'2026-12-02'})});assert.match(await page.locator('.planner-events').textContent(),/3화 영상 편집/);
 await page.locator('.planner-events').getByRole('button',{name:'수정',exact:true}).click();await page.getByLabel('일정명',{exact:true}).fill('최종 편집');await page.getByRole('button',{name:'저장',exact:true}).click();assert.match(await page.locator('.planner-events').textContent(),/최종 편집/);await page.getByRole('button',{name:'다음 달',exact:true}).click();assert.match(await page.locator('.planner-toolbar h3').textContent(),/2027년 1월/);await page.getByRole('button',{name:'오늘',exact:true}).click();
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'planner overflow '+width)}
 page.once('dialog',d=>d.accept());await page.locator('.planner-events').getByRole('button',{name:'삭제',exact:true}).click();assert.equal(await page.evaluate(()=>window.planner.getEvents().length),0);
 await page.evaluate(async()=>{const {mountProductionCalendar}=await import('/creator-studio/production-calendar.js');const root=document.querySelector('#body');root.replaceChildren();window.planner=mountProductionCalendar(root,{preview:true,today:'2026-12-02',storage:{getItem(){throw Error('preview read')},setItem(){throw Error('preview write')}}})});assert.ok(await page.getByRole('button',{name:'+ 일정 추가',exact:true}).isDisabled());assert.equal(await page.locator('.planner-events article').count(),2);
 // Private creator feedback module with mocked storage; no production writes.
 await page.evaluate(async()=>{const {mountFeedback}=await import('/creator-studio/feedback.js');const root=document.querySelector('#body');root.replaceChildren();window.feedbackSubmission=null;mountFeedback(root,{submit:async data=>{window.feedbackSubmission=data;root.replaceChildren();mountFeedback(root,{record:{...data,state:'pending',reply:''}})}})});
 await page.getByLabel('요청 유형',{exact:true}).selectOption('bug');await page.getByLabel('제목',{exact:true}).fill('모바일 개선');await page.getByLabel('요청 내용',{exact:true}).fill('버튼 위치 개선 요청');await page.getByRole('button',{name:'요청사항 제출',exact:true}).click();assert.deepEqual(await page.evaluate(()=>window.feedbackSubmission),{category:'bug',title:'모바일 개선',body:'버튼 위치 개선 요청'});assert.match(await page.locator('.feedback-record').textContent(),/접수 완료/);assert.equal(await page.getByRole('button',{name:'요청사항 제출',exact:true}).count(),0);
 await page.evaluate(async()=>{const {mountFeedback}=await import('/creator-studio/feedback.js');const root=document.querySelector('#body');root.replaceChildren();mountFeedback(root,{preview:true,submit:()=>{throw Error('preview write')}})});assert.ok(await page.getByRole('button',{name:'요청사항 제출',exact:true}).isDisabled());for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'feedback overflow '+width)}
 assert.equal(errors.length,0,errors.join('; '));
 console.log('Creator directory, studio editor and approval layout passed at four widths (DOM fixtures; no production writes)');
}finally{await browser?.close();server.close()}
