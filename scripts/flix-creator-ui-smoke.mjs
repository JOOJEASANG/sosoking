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
  await page.goto(base+'/creator-studio/approval/');await page.locator('#creatorWorkspaceNav').waitFor({state:'visible'});assert.equal(await page.locator('html').getAttribute('data-workspace'),'creator');assert.equal(await page.locator('header nav a').count(),1);assert.ok(await page.locator('#body').isVisible());assert.equal(await page.locator('#creatorWorkspaceNav a').count(),8);assert.ok(await page.locator('link[href*="link-buttons.css"]').count());assert.ok(await page.locator('#creatorWorkspaceNav a').first().evaluate(a=>parseFloat(getComputedStyle(a).borderTopWidth)>=1&&getComputedStyle(a).borderRadius==='4px'));assert.match(await page.locator('#body').textContent(),/예시 AI 스튜디오/);assert.equal(await page.locator('#workspaceCreatorName').textContent(),'예시 AI 스튜디오');assert.ok(await page.locator('#workspaceCreatorBrand').isVisible());assert.ok(await page.locator('#workspaceSiteBrand').isHidden());assert.equal(await page.locator('#publicBottomNav').count(),0);assert.equal(await page.locator('#creatorWorkspaceNav').evaluate(el=>getComputedStyle(el).position),width<=900?'fixed':'sticky');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'guest preview overflow '+width);
  await page.goto(base+'/admin/creators/');await page.locator('#heading').waitFor();assert.equal(await page.locator('html').getAttribute('data-workspace'),'admin');assert.ok(await page.locator('#workspaceSiteBrand').isVisible());assert.ok(await page.locator('#workspaceCreatorBrand').isHidden());assert.ok(await page.locator('#body').isHidden());assert.ok(await page.locator('#adminMobileNav').isHidden());
  await page.evaluate(()=>{const root=document.querySelector('#body');root.hidden=false;root.innerHTML='<nav class="approval-tabs"><button aria-pressed="true">인증 신청</button><button>작품 소개 동의</button><button>소개 신청</button><button>등록 채널</button></nav><section class="approval-list"><article><span class="state-label" data-state="approved">제작자 동의 완료</span><h2>작품 제목</h2><p></p><button data-tone="primary">승인</button><button class="request-delete">신청 삭제</button></article></section>';root.querySelector('p').textContent='UC'+'a'.repeat(120)});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'approval overflow '+width);
  assert.ok(await page.locator('.approval-tabs button').first().isVisible());
  // Navigation is normally revealed only after admin authentication. Exercise layout without a real account.
  await page.evaluate(()=>{document.querySelector('#adminMobileNav').hidden=false});
  assert.equal(await page.locator('#adminMobileNav').isVisible(),width<=900);
  if(width<=900){const nav=page.locator('#adminMobileNav');assert.equal(await nav.locator(':scope > a').count(),4);assert.equal(await nav.locator('[aria-current=page]').textContent(),'제작자 관리');const rect=await nav.boundingBox();assert.ok(Math.abs(rect.y+rect.height-844)<=2);await nav.locator('#adminMobileMore').click();assert.equal(await nav.locator('#adminMobileMoreMenu a').count(),7);assert.ok(await nav.locator('#adminMobileMoreMenu').isVisible());await page.keyboard.press('Escape');assert.ok(await nav.locator('#adminMobileMoreMenu').isHidden());assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}

  assert.ok((await page.locator('[data-tone="primary"]').boundingBox()).height>=44);
  // Reproduce the real outreach checkbox markup without contacting Firebase.
  await page.evaluate(()=>{const d=document.createElement('dialog');d.className='outreach-dialog';d.innerHTML='<form><label class="outreach-check"><input type="checkbox"><span>이번에 실제로 안내문을 발송했습니다.</span></label></form>';document.body.append(d);d.showModal()});
  const row=page.locator('.outreach-check');const geometry=await row.evaluate(el=>{const input=el.querySelector('input'),span=el.querySelector('span'),a=input.getBoundingClientRect(),b=span.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(span);return {width:a.width,height:a.height,right:a.right,left:b.left,lines:r.getClientRects().length,overflow:el.scrollWidth>el.clientWidth+1}});
  assert.equal(geometry.width,18);assert.equal(geometry.height,18);assert.ok(geometry.right<geometry.left);assert.equal(geometry.lines,1,'outreach text must fit one line at '+width);assert.equal(geometry.overflow,false);await row.locator('span').click();assert.ok(await row.locator('input').isChecked());await page.evaluate(()=>document.querySelector('.outreach-dialog').remove());
 }
 // Public preview must work without Firebase and never issue auth/database requests.
 const guestRequests=[];const monitor=req=>{if(/firebase|googleapis|identitytoolkit|securetoken/i.test(req.url()))guestRequests.push(req.url())};
 page.on('request',monitor);
 const scoped='UC'+'d'.repeat(22);
 await page.goto(base+'/creator-studio/approval/?preview=creator&channel='+scoped);
 await page.locator('.creator-dashboard').waitFor();
 assert.equal(await page.locator('#creatorWorkspaceNav a').count(),8);
 assert.ok(await page.locator('.creator-rights-access a[href="/rights/"]').isVisible());await page.locator('#creatorWorkspaceNav a[href*="tab=consent"]').click();await page.locator('#channelConsent').waitFor();assert.equal(await page.locator('#creatorWorkspaceNav [aria-current=page]').textContent(),'동의·철회');assert.ok(await page.getByRole('button',{name:'작품 소개 및 시청 제공 거부',exact:true}).isDisabled());assert.ok(await page.locator('#channelConsent a[href="/rights/?channel='+scoped+'"]').isVisible());assert.ok(await page.locator('#creatorConsentNotice').isVisible());assert.equal(await page.locator('#creatorConsentNotice a').getAttribute('href'),'/');assert.match(await page.locator('#creatorConsentNotice').textContent(),/미응답은 동의로 간주하지 않/);assert.ok(await page.locator('#channelConsent').evaluate(el=>Boolean(el.querySelector('#creatorConsentNotice').compareDocumentPosition(el.querySelector('button')) & Node.DOCUMENT_POSITION_FOLLOWING)));assert.ok(await page.locator('footer a[href="/rights/"]').evaluate(a=>parseFloat(getComputedStyle(a).borderTopWidth)>=1&&getComputedStyle(a).display==='inline-flex'));assert.match(await page.locator('#channelConsent').textContent(),/현재 및 향후 공개 작품/);assert.ok(await page.locator('#channelConsent input').isDisabled());assert.ok(await page.getByRole('button',{name:'동의하기',exact:true}).isDisabled());await page.evaluate(()=>window.creatorNavMarker='same-document');await page.locator('#creatorWorkspaceNav a').filter({hasText:'내 작품'}).click();await page.locator('.creator-owned-works').waitFor();assert.equal(await page.locator('#channelConsent').count(),0);assert.ok(await page.locator('#body a[href*="tab=consent"]').isVisible());assert.equal(await page.evaluate(()=>window.creatorNavMarker),'same-document');
 for(const [tab,selector] of [['dashboard','.creator-dashboard'],['stats','.creator-stats-panel'],['news','#body form'],['schedule','.production-planner'],['profile','#body form'],['feedback','.creator-feedback'],['works','.creator-owned-works']]){
  await page.locator('#creatorWorkspaceNav a[href*="tab='+tab+'"],#creatorWorkspaceNav a[href*="preview=creator"]:not([href*="tab="])').filter({hasText:{dashboard:'대시보드',stats:'작품 통계',news:'신작 홍보',schedule:'제작 일정',profile:'내 소개',feedback:'요청사항',works:'내 작품'}[tab]}).click();
  await page.locator(selector).first().waitFor({state:'visible'});
  assert.match(page.url(),new RegExp('channel='+scoped));assert.equal(await page.locator('#workspaceCreatorName').textContent(),'예시 AI 스튜디오');assert.match(await page.locator('#workspaceCreatorBrand').getAttribute('href'),/preview=creator/);
  assert.match(await page.locator('#status').textContent(),/예시 데이터/);
  assert.ok(await page.locator('#body form button:not([disabled])').count()===0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'guest tab overflow '+tab);
 }
 await page.goto(base+'/creator-studio/approval/?preview=creator&tab=submit&channel='+scoped);await page.locator('.creator-owned-works').waitFor();assert.equal(await page.locator('#creatorWorkspaceNav a').count(),8);assert.equal(await page.getByText('작품 등록 신청',{exact:true}).count(),0);assert.equal(await page.locator('#body form').count(),0);
 assert.deepEqual(guestRequests,[],'explicit guest preview must not fetch Firebase configuration or private data');
 page.off('request',monitor);
 // Check the real consent UI using mocked persistence, not production data.
 await page.evaluate(async()=>{const {mountChannelConsent}=await import('/creator-studio/channel-consent.js');const root=document.querySelector('#body');root.replaceChildren();window.consentCalls=0;mountChannelConsent(root,{channelName:'Fixture',save:async()=>{window.consentCalls++}})});
 assert.ok(await page.getByRole('button',{name:'동의하기',exact:true}).isDisabled());await page.locator('#channelConsent input').check();await page.getByRole('button',{name:'동의하기',exact:true}).click();assert.equal(await page.evaluate(()=>window.consentCalls),1);
 // Check explicit withdrawal and cancellation without live data.
 await page.evaluate(async()=>{const {mountChannelConsent}=await import('/creator-studio/channel-consent.js');const root=document.querySelector('#body');root.replaceChildren();window.withdrawCalls=0;mountChannelConsent(root,{channelName:'Fixture',record:{state:'agreed'},withdraw:async()=>{window.withdrawCalls++}})});
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'동의 철회 · 전체 공개 중단',exact:true}).click();assert.equal(await page.evaluate(()=>window.withdrawCalls),0);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'동의 철회 · 전체 공개 중단',exact:true}).click();assert.equal(await page.evaluate(()=>window.withdrawCalls),1);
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

 // The real pilot entry must not expose the planner without desktop + administrator authorization.
 await page.setViewportSize({width:390,height:844});
 await page.goto(base+'/creator-studio/approval/?preview=creator');await page.locator('#creatorWorkspaceNav').waitFor({state:'visible'});
 assert.equal(await page.locator('a[href="/creator-studio/planner/"]').count(),0);
 await page.goto(base+'/creator-studio/planner/');await page.locator('#gateStatus').filter({hasText:'PC 관리자 전용'}).waitFor();
 assert.ok(await page.locator('#plannerWorkspace').isHidden());assert.equal(await page.locator('#planner').evaluate(el=>el.children.length),0);
 await page.setViewportSize({width:1280,height:844});await page.reload();
 await page.locator('#gateStatus').filter({hasText:'Firebase 연결'}).waitFor();assert.ok(await page.locator('#plannerWorkspace').isHidden());
 assert.equal(await page.locator('#planner').evaluate(el=>el.children.length),0);
 // Exercise only the actual workspace module with a synthetic authorized user, not a production login.
 const pilotApp=base+'/creator-studio/planner/app.js';
 await page.route(pilotApp,r=>r.fulfill({contentType:'text/javascript',body:"import {mountPlanner} from '/creator-studio/planner-ui.js';const desktop=matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine)');const root=document.querySelector('#plannerWorkspace');let dispose;function sync(){dispose?.();dispose=null;root.hidden=!desktop.matches;document.querySelector('#plannerGate').hidden=desktop.matches;if(desktop.matches)dispose=mountPlanner({uid:'test-admin',isAllowed:()=>desktop.matches})}desktop.addEventListener('change',sync);sync();"}));
 await page.goto(base+'/creator-studio/planner/');await page.getByRole('button',{name:'+ 새 프로젝트',exact:true}).click();
 await page.getByLabel('작품명',{exact:true}).fill('작업실 검증');await page.getByRole('button',{name:'장면·컷',exact:true}).click();
 await page.getByRole('button',{name:'+ 장면 추가',exact:true}).click();
 const scenePanel=page.locator('.pp-card').filter({has:page.getByRole('heading',{name:'장면 및 컷 작업실',exact:true})});
 const quick=scenePanel.locator('.pp-quick-add').filter({hasText:'+ 등장인물 바로 등록'});await quick.locator('summary').click();await quick.getByLabel('등장인물 이름',{exact:true}).fill('도현');await quick.locator('textarea').fill('짧은 검은 머리');await quick.getByRole('button',{name:'등록 후 선택'}).click();
 const locQuick=scenePanel.locator('.pp-quick-add').filter({hasText:'+ 장소 바로 등록'});await locQuick.locator('summary').click();await locQuick.getByLabel('장소 이름',{exact:true}).fill('지하철');await locQuick.locator('textarea').fill('긴 승강장');await locQuick.getByRole('button',{name:'등록 후 선택'}).click();
 const propQuick=scenePanel.locator('.pp-quick-add').filter({hasText:'+ 소품 바로 등록'});await propQuick.locator('summary').click();await propQuick.getByLabel('소품 이름',{exact:true}).fill('손전등');await propQuick.getByRole('button',{name:'등록 후 선택'}).click();
 await page.getByRole('button',{name:'+ 컷 추가',exact:true}).click();
 assert.ok(await page.locator('fieldset').filter({hasText:'이 컷에 등장하는 인물'}).getByLabel('도현',{exact:true}).isChecked());
 assert.ok(await page.locator('fieldset').filter({hasText:'이 컷에 등장하는 소품'}).getByLabel('손전등',{exact:true}).isChecked());
 await page.getByLabel('개별 행동·이동 방향',{exact:true}).fill('오른쪽을 바라봄');await page.getByLabel('종료 자세·손 위치',{exact:true}).fill('손을 든 자세');
 await page.getByLabel('종료 위치·상태',{exact:true}).fill('바닥 위 손전등');
 assert.match(await page.locator('textarea[readonly]').inputValue(),/오른쪽을 바라봄/);
 assert.match(await page.locator('textarea[readonly]').inputValue(),/긴 승강장/);
 await page.getByLabel('외부 AI 답변 붙여넣기',{exact:true}).fill('video draft');await page.getByRole('button',{name:'답변을 최종 프롬프트로 사용',exact:true}).click();
 await page.getByLabel('작업 종류',{exact:true}).selectOption('시작 프레임');
 await page.getByLabel('외부 AI 답변 붙여넣기',{exact:true}).fill('start frame draft');await page.getByRole('button',{name:'답변을 최종 프롬프트로 사용',exact:true}).click();
 await page.getByLabel('작업 종류',{exact:true}).selectOption('영상 프롬프트');assert.equal(await page.getByLabel('최종 프롬프트',{exact:true}).inputValue(),'video draft');
 assert.match(await page.locator('textarea[readonly]').inputValue(),/start frame draft/);
 await page.getByRole('button',{name:'+ 컷 추가',exact:true}).click();page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'이전 컷 인물·소품·종료 상태 가져오기',exact:true}).click();assert.equal(await page.getByLabel('시작 자세·손 위치',{exact:true}).inputValue(),'손을 든 자세');assert.equal(await page.getByLabel('시작 위치·방향',{exact:true}).inputValue(),'바닥 위 손전등');
 await page.reload();await page.getByRole('button',{name:'장면·컷',exact:true}).click();assert.equal(await page.getByLabel('최종 프롬프트',{exact:true}).inputValue(),'video draft');assert.match(await page.locator('textarea[readonly]').inputValue(),/오른쪽을 바라봄/);
 for(const width of [1024,1280,1920]){await page.setViewportSize({width,height:844});const geometry=await page.locator('#planner').evaluate(el=>{const r=el.getBoundingClientRect(),panes=[...el.querySelectorAll('[data-pane]')].map(n=>{const b=n.getBoundingClientRect();return {left:b.left,right:b.right,height:b.height,scroll:getComputedStyle(n).overflowY}});return {width:r.width,height:r.height,panes}});assert.ok(geometry.width>=width-2&&geometry.height>550,'desktop full workspace '+JSON.stringify(geometry));assert.equal(geometry.panes.length,3);assert.ok(geometry.panes.every((p,i)=>p.scroll==='auto'&&(!i||p.left>=geometry.panes[i-1].right-1)&&p.right<=width+1));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'preproduction overflow '+width)}
 await page.setViewportSize({width:390,height:844});await page.locator('#plannerWorkspace').waitFor({state:'hidden'});assert.equal(await page.locator('#planner').evaluate(el=>el.children.length),0);
 await page.unroute(pilotApp);

 assert.equal(errors.length,0,errors.join('; '));
 console.log('Creator directory, studio editor and approval layout passed at four widths (DOM fixtures; no production writes)');
}finally{await browser?.close();server.close()}
