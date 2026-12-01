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
  await page.goto(base+'/creator-studio/approval/');await page.locator('#heading').waitFor();assert.equal(await page.locator('html').getAttribute('data-workspace'),'creator');assert.equal(await page.locator('header nav a').count(),1);assert.ok(await page.locator('#body').isHidden());assert.equal(await page.locator('#publicBottomNav').count(),0);
  await page.goto(base+'/admin/creators/');await page.locator('#heading').waitFor();assert.equal(await page.locator('html').getAttribute('data-workspace'),'admin');assert.ok(await page.locator('#body').isHidden());
  await page.evaluate(()=>{const root=document.querySelector('#body');root.hidden=false;root.innerHTML='<nav class="approval-tabs"><button aria-pressed="true">인증 신청</button><button>작품 신청</button><button>소개 신청</button><button>등록 채널</button></nav><section class="approval-list"><article><span class="state-label" data-state="approved">제작자 동의 완료</span><h2>작품 제목</h2><p></p><button data-tone="primary">승인</button><button class="request-delete">신청 삭제</button></article></section>';root.querySelector('p').textContent='UC'+'a'.repeat(120)});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'approval overflow '+width);
  assert.ok(await page.locator('.approval-tabs button').first().isVisible());
  assert.ok((await page.locator('[data-tone="primary"]').boundingBox()).height>=44);
 }
 // Exercise the actual local planner module without Firebase or production writes.
 await page.goto(base+'/creator-studio/approval/?tab=schedule');await page.setViewportSize({width:390,height:844});
 await page.evaluate(async()=>{const {mountProductionCalendar}=await import('/creator-studio/production-calendar.js');const root=document.querySelector('#body');root.hidden=false;root.replaceChildren();window.planner=mountProductionCalendar(root,{uid:'fixture-user',channel:'fixture-channel',today:'2026-12-02'})});
 await page.getByRole('button',{name:'+ 일정 추가',exact:true}).click();await page.getByLabel('일정명',{exact:true}).fill('3화 영상 편집');await page.getByLabel('작업 단계',{exact:true}).selectOption('편집');assert.ok(await page.getByLabel('작업 단계',{exact:true}).evaluate(e=>parseFloat(getComputedStyle(e).borderTopLeftRadius)<=6));await page.getByRole('button',{name:'저장',exact:true}).click();assert.match(await page.locator('.planner-events').textContent(),/3화 영상 편집/);assert.equal(await page.evaluate(()=>window.planner.getEvents().length),1);
 await page.locator('.planner-events').getByRole('button',{name:'완료',exact:true}).click();assert.match(await page.locator('.planner-events').textContent(),/편집 · 완료/);
 await page.evaluate(async()=>{const {mountProductionCalendar}=await import('/creator-studio/production-calendar.js');const root=document.querySelector('#body');root.replaceChildren();window.planner=mountProductionCalendar(root,{uid:'fixture-user',channel:'fixture-channel',today:'2026-12-02'})});assert.match(await page.locator('.planner-events').textContent(),/3화 영상 편집/);
 await page.locator('.planner-events').getByRole('button',{name:'수정',exact:true}).click();await page.getByLabel('일정명',{exact:true}).fill('최종 편집');await page.getByRole('button',{name:'저장',exact:true}).click();assert.match(await page.locator('.planner-events').textContent(),/최종 편집/);await page.getByRole('button',{name:'다음 달',exact:true}).click();assert.match(await page.locator('.planner-toolbar h3').textContent(),/2027년 1월/);await page.getByRole('button',{name:'오늘',exact:true}).click();
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'planner overflow '+width)}
 page.once('dialog',d=>d.accept());await page.locator('.planner-events').getByRole('button',{name:'삭제',exact:true}).click();assert.equal(await page.evaluate(()=>window.planner.getEvents().length),0);
 await page.evaluate(async()=>{const {mountProductionCalendar}=await import('/creator-studio/production-calendar.js');const root=document.querySelector('#body');root.replaceChildren();window.planner=mountProductionCalendar(root,{preview:true,today:'2026-12-02',storage:{getItem(){throw Error('preview read')},setItem(){throw Error('preview write')}}})});assert.ok(await page.getByRole('button',{name:'+ 일정 추가',exact:true}).isDisabled());assert.equal(await page.locator('.planner-events article').count(),2);
 assert.equal(errors.length,0,errors.join('; '));
 console.log('Creator directory, studio editor and approval layout passed at four widths (DOM fixtures; no production writes)');
}finally{await browser?.close();server.close()}
