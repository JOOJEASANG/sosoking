import {assertAdminMobileNav} from './flix-admin-mobile-nav-test.mjs';
import {chromium} from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
const baseDir=path.resolve('dist-public');
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost'),p=path.resolve(baseDir,'.'+(u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname));if(!p.startsWith(baseDir+path.sep)){res.statusCode=403;res.end();return}try{res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.json')?'application/json':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':'text/html');res.end(fs.readFileSync(p))}catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
let browser;
try{
 browser=await chromium.launch();const page=await browser.newPage();await page.route('https://**/*',r=>r.abort());const errors=[];page.on('pageerror',e=>errors.push(e.message));const base='http://127.0.0.1:'+server.address().port;
 for(const width of [320,390,768,820,1024,1280]){
  await page.setViewportSize({width,height:844});
  await page.goto(base+'/creator-studio/');await page.locator('#title').waitFor();assert.equal(await page.locator('#publicBottomNav a').count(),5);assert.equal(await page.locator('#publicBottomNav').isVisible(),width<=1000);if(width<=1000){const rect=await page.locator('#publicBottomNav').boundingBox();assert.ok(Math.abs(rect.y+rect.height-844)<=2);assert.equal(await page.locator('#publicBottomNav a').nth(3).getAttribute('href'),'/?tab=search');}
  assert.ok(await page.locator('header a.public-header-cta[href="/creator-studio/approval/"]').isVisible());assert.equal(await page.locator('header nav a').count(),5);assert.ok((await page.locator('header .public-header-cta').boundingBox()).height>=44);
  await page.evaluate(()=>{const panel=document.querySelector('#publicPanel');panel.hidden=false;const root=document.querySelector('#profiles');root.replaceChildren();for(let i=0;i<3;i++){const card=document.createElement('article');card.className='creator-card';card.innerHTML='<div class="creator-cover cover-empty"><span>AI</span></div><div class="creator-card-body"><span class="tag">등록 제작자</span><h3></h3><p class="muted">공개 작품 12편</p><p></p><a class="secondary-action" href="/creator-studio/">스튜디오 방문</a></div>';card.querySelector('h3').textContent='긴 제작자 이름 '.repeat(8);card.querySelectorAll('p')[1].textContent='작품 소개 '.repeat(15);root.append(card)}});
  assert.equal(await page.locator('#profiles .creator-card').count(),3);
  if(width>=700&&width<=1000){assert.equal(await page.locator('#profiles').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);assert.equal(await page.locator('.directory-tools').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2)}
  for(const id of ['creatorSearch','creatorSort'])assert.ok(await page.locator('#'+id).evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return parseFloat(s.borderTopLeftRadius)>=8&&s.boxSizing==='border-box'&&s.colorScheme==='dark'&&r.right<=innerWidth+1&&r.left>=-1}),'creator directory control '+id+' at '+width);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'directory overflow '+width);
  for(const a of await page.locator('header nav a').all())assert.ok((await a.boundingBox()).height>=44);
  await page.evaluate(async()=>{
   const {appendInterview}=await import('/creator-display.js');
   const root=document.querySelector('#detail');
   root.hidden=false;
   const section=document.createElement('section');
   section.id='studio-interviews';root.append(section);
   appendInterview(section,{},'답변 없는 작품');
   appendInterview(section,{answer2:'마지막 열차를 눈여겨보세요.',body:'비공개'},'밤의 우편국');
  });
  assert.equal(await page.locator('#studio-interviews summary').count(),1);
  await page.getByText('밤의 우편국',{exact:true}).click();
  assert.equal(await page.locator('#studio-interviews p').innerText(),'마지막 열차를 눈여겨보세요.');
  assert.doesNotMatch(await page.locator('#studio-interviews').textContent(),/비공개|답변 없는 작품/);
  await page.goto(base+'/for-creators/');assert.equal(await page.locator('.benefits li').count(),6);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'benefits overflow '+width);
  for(const href of ['/creator-studio/approval/','/creator-studio/approval/?preview=creator','/rights/'])assert.ok(await page.locator('.next a[href="'+href+'"]').isVisible());
  if(process.env.BENEFIT_SHOTS&&(width===390||width===1280))await page.screenshot({path:process.env.BENEFIT_SHOTS+'/benefits-'+width+'.png',fullPage:true});
  await page.goto(base+'/creator-studio/approval/');await page.locator('#creatorWorkspaceNav').waitFor({state:'visible'});assert.equal(await page.locator('html').getAttribute('data-workspace'),'creator');assert.equal(await page.locator('header nav a').count(),1);assert.ok(await page.locator('#body').isVisible());assert.equal(await page.locator('#creatorWorkspaceNav a').count(),4);assert.ok(await page.locator('link[href*="link-buttons.css"]').count());assert.ok(await page.locator('#creatorWorkspaceNav a').first().evaluate(a=>parseFloat(getComputedStyle(a).borderTopWidth)>=1&&getComputedStyle(a).borderRadius==='4px'));assert.match(await page.locator('#body').textContent(),/예시 AI 스튜디오/);assert.equal(await page.locator('#workspaceCreatorName').textContent(),'예시 AI 스튜디오');assert.ok(await page.locator('#workspaceCreatorBrand').isVisible());assert.ok(await page.locator('#workspaceSiteBrand').isHidden());assert.equal(await page.locator('#publicBottomNav').count(),0);assert.equal(await page.locator('#creatorWorkspaceNav').evaluate(el=>getComputedStyle(el).position),width<=900?'fixed':'sticky');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'guest preview overflow '+width);
  await page.goto(base+'/admin/creators/');await page.locator('#heading').waitFor();assert.equal(await page.locator('html').getAttribute('data-workspace'),'admin');assert.ok(await page.locator('#workspaceSiteBrand').isVisible());assert.ok(await page.locator('#workspaceCreatorBrand').isHidden());assert.ok(await page.locator('#body').isHidden());assert.ok(await page.locator('#adminMobileNav').isHidden());
  await page.evaluate(()=>{const root=document.querySelector('#body');root.hidden=false;root.innerHTML='<div class="studio-actions creator-admin-actions"><button type="button">목록 새로고침</button><a href="/admin/creators/?preview=creator">제작자 공간 미리보기</a><details><summary>추가 관리 · 채널 등록 및 기존 안내문</summary></details></div><nav class="approval-tabs"><button aria-pressed="true">인증 신청</button><button>작품 소개 동의</button><button>소개 신청</button><button>등록 채널</button></nav><section class="approval-list"><article><span class="state-label" data-state="approved">제작자 동의 완료</span><h2>작품 제목</h2><p></p><button data-tone="primary">승인</button><button class="request-delete">신청 삭제</button></article></section>';root.querySelector('p').textContent='UC'+'a'.repeat(120)});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'approval overflow '+width);
  assert.ok(await page.locator('.approval-tabs button').first().isVisible());
  const toolbar=page.locator('#body>.creator-admin-actions');const refreshBox=await toolbar.locator(':scope > button').boundingBox(),previewBox=await toolbar.locator(':scope > a').boundingBox();assert.equal(refreshBox.height,44,'refresh button height at '+width);assert.equal(previewBox.height,44,'preview link height at '+width);assert.ok(Math.abs(refreshBox.y-previewBox.y)<=0.5,'toolbar top alignment at '+width);assert.ok(Math.abs(refreshBox.y+refreshBox.height-previewBox.y-previewBox.height)<=0.5,'toolbar bottom alignment at '+width);
  // Navigation is normally revealed only after admin authentication. Exercise layout without a real account.
  await page.evaluate(()=>{document.querySelector('#adminMobileNav').hidden=false});
  assert.equal(await page.locator('#adminMobileNav').isVisible(),width<=900);
  if(width<=900){const nav=page.locator('#adminMobileNav');await assertAdminMobileNav(page,'#adminMobileNav','[aria-current=page]');assert.equal(await nav.locator(':scope > a').count(),5);assert.equal(await nav.locator('[aria-current=page]').textContent(),'제작자');const rect=await nav.boundingBox();assert.ok(Math.abs(rect.y+rect.height-844)<=2);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}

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
 await page.locator('.creator-owned-works').waitFor();
 assert.deepEqual(await page.locator('#creatorWorkspaceNav a span').allTextContents(),['내 작품','통계','요청사항','내 소개']);
 assert.equal(await page.locator('#creatorWorkspaceNav a').count(),4);
 assert.ok(await page.locator('.creator-rights-access a[href="/rights/"]').isVisible());await page.locator('.creator-rights-access a[href*="tab=consent"]').click();await page.locator('#channelConsent').waitFor();assert.equal(await page.locator('.creator-rights-access [aria-current=page] span').textContent(),'작품 소개 동의·철회');assert.ok(await page.getByRole('button',{name:'작품 소개 및 시청 제공 거부',exact:true}).isDisabled());assert.ok(await page.locator('#channelConsent a[href="/rights/?channel='+scoped+'"]').isVisible());assert.ok(await page.locator('#creatorConsentNotice').isVisible());assert.equal(await page.locator('#creatorConsentNotice a').getAttribute('href'),'/');assert.match(await page.locator('#creatorConsentNotice').textContent(),/미응답은 동의로 간주하지 않/);assert.ok(await page.locator('#channelConsent').evaluate(el=>Boolean(el.querySelector('#creatorConsentNotice').compareDocumentPosition(el.querySelector('button')) & Node.DOCUMENT_POSITION_FOLLOWING)));assert.ok(await page.locator('footer a[href="/rights/"]').evaluate(a=>parseFloat(getComputedStyle(a).borderTopWidth)>=1&&getComputedStyle(a).display==='inline-flex'));assert.match(await page.locator('#channelConsent').textContent(),/현재 및 향후 공개 작품/);assert.ok(await page.locator('#channelConsent input').isDisabled());assert.ok(await page.getByRole('button',{name:'동의하기',exact:true}).isDisabled());await page.evaluate(()=>window.creatorNavMarker='same-document');await page.locator('#creatorWorkspaceNav a').filter({hasText:'내 작품'}).click();await page.locator('.creator-owned-works').waitFor();assert.equal(await page.locator('#channelConsent').count(),0);assert.ok(await page.locator('#body a[href*="tab=consent"]').isVisible());assert.equal(await page.evaluate(()=>window.creatorNavMarker),'same-document');
 for(const [tab,selector] of [['stats','.creator-stats-panel'],['profile','#body form'],['feedback','.creator-feedback'],['works','.creator-owned-works']]){
  await page.locator('#creatorWorkspaceNav a[href*="tab='+tab+'"],#creatorWorkspaceNav a[href*="preview=creator"]:not([href*="tab="])').filter({hasText:{stats:'통계',profile:'내 소개',feedback:'요청사항',works:'내 작품'}[tab]}).click();
  await page.locator(selector).first().waitFor({state:'visible'});
  assert.match(page.url(),new RegExp('channel='+scoped));assert.equal(await page.locator('#workspaceCreatorName').textContent(),'예시 AI 스튜디오');assert.match(await page.locator('#workspaceCreatorBrand').getAttribute('href'),/preview=creator/);
  assert.ok(await page.getByRole('link',{name:/예시 AI 스튜디오/}).isVisible());
  assert.match(await page.locator('#status').textContent(),/예시 데이터/);
  assert.ok(await page.locator('#body form button:not([disabled])').count()===0);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'guest tab overflow '+tab);
 }
 await page.locator('.studio-promo summary').first().click();
 const canvas=page.locator('.studio-promo canvas');await canvas.waitFor();
 const original=await canvas.evaluate(el=>el.toDataURL());
 await page.getByLabel('한 줄 소개',{exact:true}).fill('별이 사라진 날');
 assert.notEqual(await canvas.evaluate(el=>el.toDataURL()),original);
 assert.ok(await page.getByRole('button',{name:'소개 검토 요청'}).isDisabled());
 const [cardFile]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'PNG 저장'}).click()]);
 assert.match(cardFile.suggestedFilename(),/sosoking[.]png$/);
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:820});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'promotion overflow '+width)}
 await page.goto(base+'/creator-studio/approval/?preview=creator&tab=submit&channel='+scoped);await page.locator('.creator-owned-works').waitFor();assert.equal(await page.locator('#creatorWorkspaceNav a').count(),4);assert.equal(await page.getByText('작품 등록 신청',{exact:true}).count(),0);assert.equal(await page.locator('#body form').count(),0);
 for(const tab of ['dashboard','news','schedule']){await page.goto(base+'/creator-studio/approval/?preview=creator&tab='+tab+'&channel='+scoped);await page.locator('.creator-owned-works').waitFor();assert.equal(await page.locator('#creatorWorkspaceNav a').count(),4);assert.equal(await page.locator('.production-planner').count(),0)}
 await page.goto(base+'/creator-studio/approval/?preview=creator&tab=profile&channel='+scoped);await page.getByLabel('소개',{exact:true}).waitFor();assert.ok(await page.getByRole('button',{name:'YouTube 채널 소개 가져오기',exact:true}).isDisabled());assert.equal(await page.locator('#body form textarea').count(),4);
 for(const title of ['신작 예고와 공개 일정','대표작','공식 SNS 주소','받고 싶은 협업 제안','작품 활동과 수상 이력'])assert.ok(await page.getByLabel(title,{exact:true}).isVisible(),title);assert.equal(await page.getByLabel('제작자명',{exact:true}).inputValue(),'예시 AI 스튜디오');assert.equal(await page.locator('#body a[href*="/about"]').count(),1);
 assert.deepEqual(guestRequests,[],'explicit guest preview must not fetch Firebase configuration or private data');
 page.off('request',monitor);
 // Previously sent withdrawal links still lead to a clearly separated consent entry.
 await page.goto(base+'/rights/?channel='+scoped);
 await page.waitForFunction(channel=>document.querySelector('#rightsToConsent')?.getAttribute('href')==='/creator-studio/approval/?tab=consent&channel='+channel,scoped);
 assert.ok(await page.locator('#rightsToConsent').isVisible());
 assert.match(await page.locator('#rightsToConsent').textContent(),/본인 채널 인증 · 동의 및 철회/);
 assert.match(await page.locator('#rightsUnverifiedNotice').textContent(),/채널 소유 확인이 아니며/);
 assert.equal(await page.locator('#rightsSend').textContent(),'권리 신고 접수');
 assert.match(await page.locator('#rightsForm').textContent(),/미인증 권리 신고/);
 assert.equal(await page.locator('#rightsSearch').inputValue(),scoped);
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:844});
  const layout=await page.locator('#rightsSearch').evaluate(input=>{const r=input.getBoundingClientRect(),b=document.querySelector('#rightsFind').getBoundingClientRect(),f=document.querySelector('#rightsForm').getBoundingClientRect(),css=getComputedStyle(input);return {left:r.left,right:r.right,formRight:f.right,buttonRight:b.right,height:r.height,buttonHeight:b.height,radius:parseFloat(css.borderTopLeftRadius),font:parseFloat(css.fontSize),overflow:document.documentElement.scrollWidth>innerWidth+1}});
  assert.ok(layout.left>=0&&layout.right<=layout.formRight+1&&layout.buttonRight<=layout.formRight+1&&!layout.overflow,'rights form overflow '+width);
  assert.ok(layout.height>=44&&layout.buttonHeight>=44&&layout.radius>=10&&layout.font>=16,'rights input styling '+width);
 }
 await page.setViewportSize({width:390,height:844});
 await page.locator('#rightsToConsent').click();
 await page.locator('#quickConsent').waitFor({state:'visible'});
 assert.match(await page.locator('#intro').textContent(),/공식 채널 답글이나 이메일 회신/);
 assert.match(await page.locator('#quickConsent [role=status]').textContent(),/sosoday1976@gmail\.com/);
 assert.equal(await page.getByRole('button',{name:'YouTube 계정 연결 · 채널 인증',exact:true}).count(),0);
 assert.ok(await page.getByText('공식 채널 답글 또는 이메일로 회신해 주세요').isVisible());
 assert.ok(await page.locator('#auth').isHidden());
 assert.equal(await page.locator('#channelConsent input').count(),0);
 assert.ok(await page.locator('#quickConsent a[href="/rights/?channel='+scoped+'"]').isVisible());
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 // Feature-enabled route uses the same Google account picker as YouTube comments, not Firebase Auth.
 await page.route('**/creator-consent-config.json',r=>r.fulfill({contentType:'application/json',body:JSON.stringify({clientId:'123-fixture.apps.googleusercontent.com',endpoint:'https://fixture.run.app/api/creator-consent'})}));
 await page.goto(base+'/creator-studio/approval/?tab=consent&channel='+scoped);
 await page.locator('#quickConsent').waitFor({state:'visible'});assert.ok(await page.locator('#auth').isHidden());assert.ok(await page.getByRole('button',{name:'YouTube 계정 연결 · 채널 인증',exact:true}).isVisible());assert.equal(await page.getByRole('button',{name:'작품 소개 동의하기',exact:true}).count(),0);
 await page.evaluate(async channel=>{
  const {mountQuickConsent}=await import('/creator-studio/quick-consent.js');
  window.quickCalls=[];window.quickInit=null;window.quickPrompt=null;window.quickMismatch=true;
  mountQuickConsent(document.querySelector('#body'),{channelId:channel,config:{clientId:'123-fixture.apps.googleusercontent.com',endpoint:'https://fixture.run.app/api/creator-consent'},googleReady:async()=>{},googleApi:()=>({hasGrantedAllScopes:()=>true,initTokenClient:options=>{window.quickInit={clientId:options.client_id,scope:options.scope,includeGranted:options.include_granted_scopes};return {requestAccessToken:prompt=>{window.quickPrompt=prompt;void options.callback({access_token:'fixture-google'})}}}}),request:async(url,options)=>{if(options.headers.Authorization!=='Bearer fixture-google'||options.headers['X-Firebase-ID-Token'])throw Error('unexpected identity');const body=JSON.parse(options.body);window.quickCalls.push(body);return {ok:true,json:async()=>body.action==='inspect'?{channels:[{id:window.quickMismatch?'UC'+'b'.repeat(22):channel,name:'Fixture',state:'unconfirmed'}]}:{channel:{id:channel,name:'Fixture',state:body.action,processed:false}}}}});
 },scoped);
 await page.getByRole('button',{name:'YouTube 계정 연결 · 채널 인증',exact:true}).click();
 await page.locator('#quickConsent [role=status]').filter({hasText:'일치하는 채널이 없습니다'}).waitFor();
 assert.equal(await page.getByRole('button',{name:'작품 소개 동의하기',exact:true}).count(),0);
 await page.evaluate(()=>window.quickMismatch=false);
 await page.getByRole('button',{name:'YouTube 계정 연결 · 채널 인증',exact:true}).click();
 await page.getByRole('heading',{name:'인증된 채널 확인',exact:true}).waitFor();
 await page.getByRole('button',{name:'작품 소개 동의하기',exact:true}).click();
 assert.ok(await page.getByRole('button',{name:'확인 및 동의하기',exact:true}).isDisabled());
 await page.locator('#quickConsent input').check();await page.getByRole('button',{name:'확인 및 동의하기',exact:true}).click();await page.getByRole('heading',{name:'작품 소개 동의 완료',exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>window.quickCalls.slice(-2)),[{action:'inspect',channelId:scoped},{action:'agreed',channelId:scoped,termsVersion:1,confirmed:true}]);assert.deepEqual(await page.evaluate(()=>window.quickInit),{clientId:'123-fixture.apps.googleusercontent.com',scope:'https://www.googleapis.com/auth/youtube.readonly',includeGranted:false});assert.deepEqual(await page.evaluate(()=>window.quickPrompt),{prompt:'select_account'});
 await page.getByRole('button',{name:'다시 인증하기',exact:true}).click();await page.getByRole('button',{name:'YouTube 계정 연결 · 채널 인증',exact:true}).click();await page.getByRole('button',{name:'작품 소개 거부·철회하기',exact:true}).click();await page.locator('#quickConsent input').check();await page.getByRole('button',{name:'확인 및 철회하기',exact:true}).click();await page.getByRole('heading',{name:'공개 중단 요청 접수 완료',exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>window.quickCalls.at(-1).action),'withdrawn');
 await page.unroute('**/creator-consent-config.json');
  // Check the real consent UI using mocked persistence, not production data.
 await page.evaluate(async()=>{const {mountChannelConsent}=await import('/creator-studio/channel-consent.js');const root=document.querySelector('#body');root.replaceChildren();window.consentCalls=0;mountChannelConsent(root,{channelName:'Fixture',save:async()=>{window.consentCalls++}})});
 assert.ok(await page.getByRole('button',{name:'동의하기',exact:true}).isDisabled());await page.locator('#channelConsent input').check();await page.getByRole('button',{name:'동의하기',exact:true}).click();assert.equal(await page.evaluate(()=>window.consentCalls),1);
 // Check explicit withdrawal and cancellation without live data.
 await page.evaluate(async()=>{const {mountChannelConsent}=await import('/creator-studio/channel-consent.js');const root=document.querySelector('#body');root.replaceChildren();window.withdrawCalls=0;mountChannelConsent(root,{channelName:'Fixture',record:{state:'agreed'},withdraw:async()=>{window.withdrawCalls++}})});
 page.once('dialog',d=>d.dismiss());await page.getByRole('button',{name:'동의 철회 · 전체 공개 중단',exact:true}).click();assert.equal(await page.evaluate(()=>window.withdrawCalls),0);
 page.once('dialog',d=>d.accept());await page.getByRole('button',{name:'동의 철회 · 전체 공개 중단',exact:true}).click();assert.equal(await page.evaluate(()=>window.withdrawCalls),1);
 // Private creator feedback module with mocked storage; no production writes.
 await page.evaluate(async()=>{const {mountFeedback}=await import('/creator-studio/feedback.js');const root=document.querySelector('#body');root.replaceChildren();window.feedbackSubmission=null;mountFeedback(root,{submit:async data=>{window.feedbackSubmission=data;root.replaceChildren();mountFeedback(root,{record:{...data,state:'pending',reply:''}})}})});
 await page.getByLabel('요청 유형',{exact:true}).selectOption('bug');await page.getByLabel('제목',{exact:true}).fill('모바일 개선');await page.getByLabel('요청 내용',{exact:true}).fill('버튼 위치 개선 요청');await page.getByRole('button',{name:'요청사항 제출',exact:true}).click();assert.deepEqual(await page.evaluate(()=>window.feedbackSubmission),{category:'bug',title:'모바일 개선',body:'버튼 위치 개선 요청'});assert.match(await page.locator('.feedback-record').textContent(),/접수 완료/);assert.equal(await page.getByRole('button',{name:'요청사항 제출',exact:true}).count(),0);
 await page.evaluate(async()=>{const {mountFeedback}=await import('/creator-studio/feedback.js');const root=document.querySelector('#body');root.replaceChildren();mountFeedback(root,{preview:true,submit:()=>{throw Error('preview write')}})});assert.ok(await page.getByRole('button',{name:'요청사항 제출',exact:true}).isDisabled());for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'feedback overflow '+width)}

 // Run the real creator administration with sample records: a registered channel is not yet a public work.
 const stubs={
  'firebase/auth':"module.exports={GoogleAuthProvider:class{},onAuthStateChanged:(auth,run)=>{run(auth.currentUser);return()=>{}}}",
  'firebase/firestore':"const rows=name=>window.adminFixture.records[name]||[];module.exports={getFirestore:()=>({}),collection:(db,name)=>name,doc:(db,...path)=>path,query:name=>name,where(){},limit(){},orderBy(){},documentId(){},startAfter(){},getDocFromServer:async()=>({exists:()=>false,data:()=>undefined}),getDocsFromServer:async name=>{const docs=rows(name).map(([id,data])=>({id,data:()=>data}));return {docs,size:docs.length}}}",
  './flix-firebase-client.mjs':"module.exports={firebaseApp:async()=>({})}",
  './flix-admin-session.mjs':"module.exports={sharedSiteSession:async()=>({app:{},auth:{currentUser:{uid:'operator',getIdTokenResult:async()=>({})}}}),hasAdminAccess:async()=>true}",
  './flix-admin-alert-ui.mjs':"module.exports={mountAdminAlerts:()=>()=>{},setAdminAlertBadge(){},totalAlertCount:()=>0}",
  './flix-public-cloud.mjs':"module.exports={readPublicCatalog:async()=>{if(!window.adminFixture.catalog)throw Error('offline');return window.adminFixture.catalog},readRecommendations:async()=>null}"
 };
 const adminApp=await build({entryPoints:['scripts/flix-creator-approval.mjs'],bundle:true,format:'esm',platform:'browser',write:false,plugins:[{name:'sample-records',setup(b){b.onResolve({filter:/.*/},args=>stubs[args.path]?{path:args.path.replace('.mjs','.cjs'),namespace:'sample',pluginData:stubs[args.path]}:undefined);b.onLoad({filter:/.*/,namespace:'sample'},args=>({contents:args.pluginData,loader:'js'}))}}]});
 const watched='UC'+'w'.repeat(22),waiting='UC'+'n'.repeat(22);
 const channelCards=async catalog=>{
  const admin=await browser.newPage({viewport:{width:390,height:844}});admin.on('pageerror',e=>errors.push(e.message));await admin.route('https://**/*',r=>r.abort());
  await admin.route('**/creator-studio/approval/app.js*',r=>r.fulfill({contentType:'text/javascript',body:adminApp.outputFiles[0].text}));
  await admin.addInitScript(fixture=>{window.adminFixture=fixture},{catalog,records:{flixCreatorChannels:[[watched,{name:'공개 제작자',url:'https://www.youtube.com/@watched'}],[waiting,{name:'새 제작자',url:'https://www.youtube.com/@waiting'}]]}});
  await admin.goto(base+'/admin/creators/');await admin.locator('.channel-public-works').nth(1).waitFor();
  assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'creator list overflow');
  return admin;
 };
 const listed=await channelCards([{id:'public-work',title:'원제목',displayTitle:'공개 작품',sourceChannelId:watched,episodes:[]},{id:'hidden-work',title:'숨긴 작품',hidden:true,sourceChannelId:waiting,episodes:[]}]);
 const shown=listed.locator('.approval-list article').filter({hasText:'공개 제작자'}).locator('.channel-public-works');
 assert.match(await shown.textContent(),/공개 중인 작품 1개/);assert.equal(await shown.getByRole('link',{name:'공개 작품',exact:true}).getAttribute('href'),'/?work=public-work');assert.ok((await shown.locator('a').boundingBox()).height>=44);
 const unpublished=listed.locator('.approval-list article').filter({hasText:'새 제작자'}).locator('.channel-public-works');
 assert.match(await unpublished.textContent(),/공개 중인 작품 없음/);assert.equal(await unpublished.locator('a').count(),0);await listed.close();
 const offline=await channelCards(null);assert.match(await offline.locator('.channel-public-works').first().textContent(),/확인하지 못했습니다/);await offline.close();

 // Removed planner files must not be present in the static hosting build.
 for(const path of ['planner/index.html','planner/app.js','planner-ui.js','planner-core.js','planner.css','production-calendar.js'])assert.equal(fs.existsSync(baseDir+'/creator-studio/'+path),false,path+' must not ship');
 assert.equal(await page.locator('a[href="/creator-studio/planner/"]').count(),0);
 assert.equal(errors.length,0,errors.join('; '));
 console.log('Creator directory, studio editor and approval layout passed at four widths (DOM fixtures; no production writes)');
}finally{await browser?.close();server.close()}
