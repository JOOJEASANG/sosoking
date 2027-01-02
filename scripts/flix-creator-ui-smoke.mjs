import {assertAdminMobileNav} from './flix-admin-mobile-nav-test.mjs';
import {accountNumber} from './flix-reply-verification.mjs';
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
  await page.goto(base+'/creator-studio/');await page.locator('#title').waitFor();assert.equal(await page.locator('#publicBottomNav a').count(),5);assert.equal(await page.locator('#publicBottomNav').isVisible(),width<=1000);if(width<=1000){const rect=await page.locator('#publicBottomNav').boundingBox();assert.ok(Math.abs(rect.y+rect.height-844)<=2);assert.deepEqual(await page.locator('#publicBottomNav a').evaluateAll(l=>l.slice(3).map(a=>a.getAttribute('href'))),['/plaza/','/?tab=my']);}
  assert.ok(await page.locator('header a.public-header-cta[href="/creator-studio/approval/"]').isVisible());assert.equal(await page.locator('header nav a').count(),5);assert.ok((await page.locator('header .public-header-cta').boundingBox()).height>=44);
  await page.evaluate(()=>{const panel=document.querySelector('#publicPanel');panel.hidden=false;const root=document.querySelector('#profiles');root.replaceChildren();for(let i=0;i<3;i++){const card=document.createElement('article');card.className='creator-card';card.innerHTML='<div class="creator-cover cover-empty"><span>AI</span></div><div class="creator-card-body"><span class="tag">등록 제작자</span><h3></h3><p class="muted">공개 작품 12편</p><p></p><a class="secondary-action" href="/creator-studio/">스튜디오 방문</a></div>';card.querySelector('h3').textContent='긴 제작자 이름 '.repeat(8);card.querySelectorAll('p')[1].textContent='작품 소개 '.repeat(15);root.append(card)}});
  assert.equal(await page.locator('#profiles .creator-card').count(),3);
  if(width>=700&&width<=1000){assert.equal(await page.locator('#profiles').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2);assert.equal(await page.locator('.directory-tools').evaluate(el=>getComputedStyle(el).gridTemplateColumns.split(' ').length),2)}
  for(const id of ['creatorSearch','creatorSort'])assert.ok(await page.locator('#'+id).evaluate(el=>{const s=getComputedStyle(el),r=el.getBoundingClientRect();return parseFloat(s.borderTopLeftRadius)>=8&&s.boxSizing==='border-box'&&s.colorScheme==='dark'&&r.right<=innerWidth+1&&r.left>=-1}),'creator directory control '+id+' at '+width);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'directory overflow '+width);
  if(width<=1000)assert.ok(await page.locator('#publicBottomNav').isVisible()&&await page.locator('.public-nav').isHidden(),'one menu on phones');else assert.ok(await page.locator('.public-nav').isVisible());
  for(const a of await page.locator('header nav a:visible').all())assert.ok((await a.boundingBox()).height>=44);
  await page.evaluate(async()=>{
   const {appendInterview}=await import('/creator-display.js');
   const root=document.querySelector('#detail');
   root.hidden=false;
   const section=document.createElement('section');
   section.id='studio-interviews';root.append(section);
   appendInterview(section,{},'답변 없는 작품');
   appendInterview(section,{answer2:'마지막 열차를 눈여겨보세요.',body:'비공개'},'밤의 우편국');
  });
  // Characters: shown only when there are any, and as plain text.
  const people=await page.evaluate(async()=>{const {castList,showStory}=await import('/creator-display.js'),box=document.createElement('div'),id='UC'+'a'.repeat(22);showStory(box,{sourceChannelId:id,creatorStory:{channelId:id,hook:'소개',cast:'<img src=x>|주인공|'+'가'.repeat(60)+'\n도하'}});document.querySelector('#detail').append(box);return [castList(''),box.querySelectorAll('.story-cast li').length,box.querySelectorAll('img').length,document.documentElement.scrollWidth<=innerWidth+1]});
  assert.deepEqual(people,[null,2,0,true]);
  assert.equal(await page.locator('#studio-interviews summary').count(),1);
  await page.getByText('밤의 우편국',{exact:true}).click();
  assert.equal(await page.locator('#studio-interviews p').innerText(),'마지막 열차를 눈여겨보세요.');
  assert.doesNotMatch(await page.locator('#studio-interviews').textContent(),/비공개|답변 없는 작품/);
  await page.goto(base+'/for-creators/');assert.equal(await page.locator('.benefits li').count(),6);assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll('.guide-jump a')].map(x=>x.getAttribute('href')).concat('#works','#stats','#feedback','#profile','#stop').filter(id=>!document.querySelector(id))),[]);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'benefits overflow '+width);
  for(const href of ['/creator-studio/approval/?apply=1','/creator-studio/approval/?preview=creator','/rights/'])assert.ok(await page.locator('.next a[href="'+href+'"]').isVisible());
  if(process.env.BENEFIT_SHOTS&&(width===390||width===1280))await page.screenshot({path:process.env.BENEFIT_SHOTS+'/benefits-'+width+'.png',fullPage:true});
  await page.goto(base+'/creator-studio/approval/');await page.locator('#creatorWorkspaceNav').waitFor({state:'visible'});assert.equal(await page.locator('html').getAttribute('data-workspace'),'creator');assert.equal(await page.locator('header nav a').count(),1);assert.ok(await page.locator('#body').isVisible());assert.equal(await page.locator('#creatorWorkspaceNav a').count(),4);assert.ok(await page.locator('link[href*="link-buttons.css"]').count());assert.ok(await page.locator('#creatorWorkspaceNav a').first().evaluate(a=>parseFloat(getComputedStyle(a).borderTopWidth)>=1&&getComputedStyle(a).borderRadius==='4px'));assert.equal(await page.locator('.creator-rights-access a[href^="/for-creators/"]').getAttribute('href'),'/for-creators/#works');assert.match(await page.locator('#body').textContent(),/예시 AI 스튜디오/);assert.equal(await page.locator('#workspaceCreatorName').textContent(),'예시 AI 스튜디오');assert.ok(await page.locator('#workspaceCreatorBrand').isVisible());assert.ok(await page.locator('#workspaceSiteBrand').isHidden());assert.equal(await page.locator('#publicBottomNav').count(),0);assert.equal(await page.locator('#creatorWorkspaceNav').evaluate(el=>getComputedStyle(el).position),width<=900?'fixed':'sticky');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'guest preview overflow '+width);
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
 const news=page.locator('#creatorNews');await page.locator('#creatorWorkspaceNav a').first().click();await news.waitFor();assert.match(await news.textContent(),/예시 · 새 답변 1건/);assert.equal(await page.locator('.creator-news-count').textContent(),'1');
 for(const width of [320,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'news overflow '+width);if(process.env.TOOL_SHOTS)await page.screenshot({path:process.env.TOOL_SHOTS+'/news-'+width+'.png'})}
 await news.getByRole('button',{name:'확인 완료'}).click();assert.equal(await news.count(),0);assert.equal(await page.locator('.creator-news-count').count(),0);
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
 const soon=new Date(Date.now()+32400000+86400000).toISOString().slice(0,10);await page.getByLabel('다음 공개일 · 선택',{exact:true}).fill(soon);assert.match(await page.locator('.studio-proof').textContent(),/공개 예정/);
 // Characters: add, edit, remove, up to six, with the public look shown beside the form.
 const promo=page.locator('.studio-promo').first(),proof=promo.locator('.studio-proof .story-cast li');assert.equal(await proof.count(),2);
 await promo.getByRole('button',{name:'+ 등장인물 추가'}).click();await promo.getByLabel('등장인물 3 이름',{exact:true}).fill('하람');await promo.getByLabel('등장인물 3 역할',{exact:true}).fill('라이벌');
 assert.match(await proof.nth(2).textContent(),/하람라이벌/);await promo.getByRole('button',{name:'등장인물 1 지우기',exact:true}).click();assert.equal(await proof.count(),2);assert.equal(await promo.getByLabel('등장인물 2 이름',{exact:true}).inputValue(),'하람');
 for(let i=0;i<4;i++)await promo.getByRole('button',{name:'+ 등장인물 추가'}).click();assert.ok(await promo.getByRole('button',{name:'+ 등장인물 추가'}).isHidden());assert.match(await promo.locator('.cast-editor').textContent(),/6 \/ 6명/);assert.equal(await proof.count(),2);
 if(process.env.TOOL_SHOTS)for(const width of [390,1280]){await page.setViewportSize({width,height:900});await promo.screenshot({path:process.env.TOOL_SHOTS+'/cast-'+width+'.png'})}
 assert.ok(await page.getByRole('button',{name:'유튜브 고정 댓글 복사'}).isVisible());if(process.env.TOOL_SHOTS)await page.locator('.studio-promo').first().screenshot({path:process.env.TOOL_SHOTS+'/promo.png'});
 assert.ok(await page.getByRole('button',{name:'소개 검토 요청'}).isDisabled());
 const [cardFile]=await Promise.all([page.waitForEvent('download'),page.getByRole('button',{name:'PNG 저장'}).click()]);
 assert.match(cardFile.suggestedFilename(),/sosoking[.]png$/);
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:820});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'promotion overflow '+width)}
 // The three creator links stay one row of equal buttons on both pages.
 const linksPage=await browser.newPage();await linksPage.route('https://**/*',r=>r.abort());
 for(const url of ['/creator-studio/','/creator-studio/approval/?preview=creator&channel='+scoped])for(const width of [320,390,1280]){
  await linksPage.setViewportSize({width,height:844});await linksPage.goto(base+url);await linksPage.locator('.creator-rights-access a').nth(2).waitFor();
  const row=await linksPage.locator('.creator-rights-access a').evaluateAll(xs=>xs.map(x=>{const r=x.getBoundingClientRect();return {top:Math.round(r.top),width:Math.round(r.width),height:r.height,cut:x.scrollWidth-x.clientWidth,icon:!!x.querySelector('svg')}}));
  assert.equal(row.length,3);assert.equal(new Set(row.map(r=>r.top)).size,1,url+' '+width);assert.ok(Math.max(...row.map(r=>r.width))-Math.min(...row.map(r=>r.width))<=1);assert.ok(row.every(r=>r.height>=44&&r.cut<=1&&r.icon));
 }
 await linksPage.close();
 // Leaving stays folded away and cannot be pressed in the preview.
 await page.goto(base+'/creator-studio/approval/?preview=creator&channel='+scoped);const leaving=page.locator('#creatorLeave');await leaving.waitFor();
 assert.equal(await leaving.getAttribute('open'),null);assert.ok(await leaving.getByRole('button',{name:'제작자 공간 탈퇴하기'}).isHidden());
 await leaving.locator('summary').click();assert.ok(await leaving.getByRole('button',{name:'제작자 공간 탈퇴하기'}).isDisabled());assert.match(await leaving.textContent(),/모든 작품을 소소킹에서 내리도록/);
 for(const width of [320,1280]){await page.setViewportSize({width,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1);if(process.env.LEAVE_SHOTS)await leaving.screenshot({path:process.env.LEAVE_SHOTS+'/leave-'+width+'.png'})}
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
 assert.match(await page.locator('#intro').textContent(),/이메일 회신/);
 assert.match(await page.locator('#quickConsent [role=status]').textContent(),/sosoday1976@gmail\.com/);
 assert.equal(await page.getByRole('button',{name:'YouTube 계정 연결 · 채널 인증',exact:true}).count(),0);
 assert.ok(await page.getByText('이메일로 회신해 주세요').isVisible());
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

 // Run the real creator administration on an in-memory store that enforces the same limits as the real one.
 const memoryStore=()=>{
  const now={},fixture=window.adminFixture,store=fixture.records,isMap=v=>v&&typeof v==='object'&&!Array.isArray(v);let clock=Date.now();
  const time=ms=>({toMillis:()=>ms,toDate:()=>new Date(ms),isEqual:x=>x?.toMillis?.()===ms});
  const read=v=>isMap(v)?'ts' in v?time(v.ts):Object.fromEntries(Object.entries(v).map(([k,x])=>[k,read(x)])):v;
  const plain=v=>v===now?{ts:++clock}:v?.toMillis?{ts:v.toMillis()}:v;
  const snap=ref=>{const d=store[ref.col]?.[ref.id];return {id:ref.id,ref,exists:()=>!!d,data:()=>d&&read(d)}};
  const put=(ref,value,merge)=>{
   const next={...merge?store[ref.col]?.[ref.id]:{},...Object.fromEntries(Object.entries(value).map(([k,v])=>[k,plain(v)]))};
   if(fixture.refuse===ref.col)throw Object.assign(Error('denied'),{code:'permission-denied'});
   if(ref.col==='flixCreatorOutreach'&&(!store.flixCreatorChannels[ref.id]||next.state!=='ready'&&(!next.sentAt||next.method==='none')||next.note.length>500||next.state!=='sent'&&!next.note))throw Error('record rejected');
   (store[ref.col]||={})[ref.id]=next;
  };
  const list=q=>{
   const {max,after}=Object.assign({},...q.parts),filters=q.parts.filter(x=>x.field);if(!(max<=30))throw Error('list limit');
   const ids=Object.keys(store[q.col]||{}).sort().filter(id=>(!after||id>after.id)&&filters.every(f=>(f.field==='id'?id:store[q.col][id][f.field]??null)===f.value)),docs=ids.slice(0,max).map(id=>snap({col:q.col,id}));
   return {docs,size:docs.length};
  };
  return {
   getFirestore:()=>({}),serverTimestamp:()=>now,documentId:()=>'id',collection:(db,col)=>({col}),doc:(db,col,id)=>col?{col,id}:{col:db.col,id:'A'.repeat(20)},writeBatch:()=>{const writes=[];return {set:(ref,v,o)=>writes.push(()=>put(ref,v,o?.merge)),commit:async()=>{for(const write of writes)write()}}},
   query:(q,...parts)=>({...q,parts}),where:(field,op,value)=>({field,value}),limit:max=>({max}),orderBy:()=>({}),startAfter:after=>({after}),
   getDocFromServer:async ref=>snap(ref),getDocsFromServer:async q=>list(q),setDoc:async(ref,v,o)=>put(ref,v,o?.merge),updateDoc:async(ref,v)=>put(ref,v,true),deleteDoc:async ref=>{delete store[ref.col][ref.id]},
   runTransaction:async(db,run)=>{
    const writes=[],result=await run({get:async ref=>{if(writes.length)throw Error('read after write');return snap(ref)},set:(ref,v,o)=>writes.push(()=>put(ref,v,o?.merge)),update:(ref,v)=>writes.push(()=>put(ref,v,true)),delete:ref=>writes.push(()=>{delete store[ref.col][ref.id]})});
    for(const write of writes)write();return result;
   }
  };
 };
 const stubs={
  'firebase/auth':"module.exports={getAuth:()=>({currentUser:window.adminFixture.uid==='guest'?null:{uid:window.adminFixture.uid,getIdTokenResult:async()=>({signInProvider:'google.com',claims:{email_verified:true}})}}),GoogleAuthProvider:class{},onAuthStateChanged:(auth,run)=>{run(auth.currentUser);return()=>{}}}",
  'firebase/firestore':'module.exports=('+memoryStore+')()',
  './flix-intake-client.mjs':"module.exports={submitWork:async(videoId,kind)=>{const s=window.adminFixture.records.flixSubmissions;if(s.today)throw Error('하루에 한 번만 신청할 수 있습니다.');s.today={videoId,kind,status:'pending',createdAt:{ts:Date.now()}}}}",
  './flix-firebase-client.mjs':"module.exports={firebaseApp:async()=>({})}",
  './flix-admin-session.mjs':"module.exports={memberApp:()=>({}),sharedSiteSession:async()=>({app:{},auth:{currentUser:{uid:'operator',getIdTokenResult:async()=>({})}}}),hasAdminAccess:async()=>true}",
  './flix-admin-alert-ui.mjs':"module.exports={mountAdminAlerts:(root,{onCounts})=>{onCounts({services:2});return()=>{}},setAdminAlertBadge:(target,n)=>{if(target)target.dataset.waiting=n},totalAlertCount:counts=>Object.values(counts).reduce((a,b)=>a+(b||0),0)}",
  './flix-public-cloud.mjs':"module.exports={readPublicCatalog:async()=>{const f=window.adminFixture;if(f.offline)throw Error('offline');return JSON.parse(f.records.flixPublic.catalog.json)},readRecommendations:async()=>null,readCastPhotos:async id=>{const d=window.adminFixture.records.flixStudioPhotos?.[id];if(!d?.public)throw Error('closed');return d.photos}}"
 };
 const adminApp=await build({entryPoints:['scripts/flix-creator-approval.mjs'],bundle:true,format:'esm',platform:'browser',write:false,plugins:[{name:'sample-records',setup(b){b.onResolve({filter:/.*/},args=>stubs[args.path]?{path:args.path.replace('.mjs','.cjs'),namespace:'sample',pluginData:stubs[args.path]}:undefined);b.onLoad({filter:/.*/,namespace:'sample'},args=>({contents:args.pluginData,loader:'js'}))}}]});
 const openCreators=async(records,{path='',width=390,offline=false,youtube={},uid='',wait=''}={})=>{
  const admin=await browser.newPage({viewport:{width,height:844}});admin.on('pageerror',e=>errors.push(e.message));admin.on('dialog',d=>d.accept());
  await admin.route('https://**/*',r=>r.abort());await admin.route('**/youtube-config.json',r=>r.fulfill({json:{publicApiKey:'fixture'}}));await admin.route('**/creator-consent-config.json',r=>r.fulfill({json:{}}));
  for(const [name,items] of Object.entries(youtube))await admin.route('https://www.googleapis.com/youtube/v3/'+name+'?**',r=>r.fulfill({json:{items}}));
  await admin.route('**/creator-studio/approval/app.js*',r=>r.fulfill({contentType:'text/javascript',body:adminApp.outputFiles[0].text}));
  await admin.addInitScript(fixture=>{
   window.adminFixture=fixture;window.opened=[];window.copied='';
   window.open=url=>{if(url!=='about:blank')window.opened.push(url);return {location:{replace:to=>window.opened.push(to)},close(){}}};
   Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}});
  },{records,offline,uid});
  await admin.goto(base+(uid?'/creator-studio/approval/':'/admin/creators/')+path);await admin.locator(wait||(uid?'.creator-register button':offline?'.roster button':'.roster-rows')).first().waitFor();
  assert.ok(await admin.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'creator list overflow at '+width);
  return admin;
 };
 // Both ways of starting: the creator applied (public already, new video, studio number) or the operator registered first.
 const channelOf=letter=>'UC'+letter.repeat(22),before={ts:Date.parse('2026-12-20')};
 const sampleWork=(id,letter)=>({id,title:id+' 원제목',displayTitle:id+' 작품',creator:letter+' 제작자',sourceChannelId:channelOf(letter),genre:'드라마',type:'드라마',language:'한국어',description:'설명',status:'연재 중',addedAt:'2026-12-01',episodes:[{number:1,title:'1화',videoId:id.padEnd(11,'0')}]});
 const sampleChannel=letter=>[channelOf(letter),{name:letter+' 제작자',url:'https://www.youtube.com/@'+letter,ownerUid:'',updatedAt:before}];
 const sampleRecords=()=>({
  flixPublic:{catalog:{json:JSON.stringify([sampleWork('mine','m'),sampleWork('applied','a'),sampleWork('done','d'),sampleWork('leaving','x')]),revision:7}},
  flixCreatorChannels:Object.fromEntries(['m','a','d','x'].map(sampleChannel)),flixCreatorChannelKeys:{},flixCreatorRoles:{},
  flixCreatorOutreach:{[channelOf('d')]:{name:'d 제작자',state:'agreed',method:'channel',note:'답글',sentAt:before,updatedAt:before,promoPostedAt:null}},
  flixCreatorConsent:{[channelOf('x')]:{channelId:channelOf('x'),uid:'x',name:'x 제작자',state:'withdrawn',termsVersion:1,agreedAt:before,updatedAt:before,processedAt:null}},
  flixSubmissions:{first:{kind:'creator',videoId:'applied0000',status:'pending',createdAt:before},second:{kind:'creator',videoId:'newvideo001',status:'pending',createdAt:before},idea:{kind:'suggestion',videoId:'suggestion1',status:'pending',createdAt:before}},
  flixCreatorClaims:{member:{key:'@studio',url:'https://www.youtube.com/@studio',code:'0a1b2c3d-0000-4000-8000-000000000000',state:'pending',updatedAt:before}}
 });
 const youtube={commentThreads:[{snippet:{videoId:'ownvideo001',topLevelComment:{id:'comment-0001',snippet:{authorChannelId:{value:channelOf('s')},textDisplay:'소소킹 확인 0A1B2C · 현재와 앞으로 공개할 작품을 소소킹에서 소개하는 데 동의합니다',publishedAt:'2026-12-21T00:00:00Z'}}}}],playlistItems:[{snippet:{description:'문의 hello@example.com'}}],videos:[{id:'newvideo001',snippet:{title:'새로 신청한 영상',channelId:channelOf('n'),channelTitle:'n 제작자'}}],channels:[{id:channelOf('s'),snippet:{title:'s 제작자'}}]};
 const shots=process.env.TOOL_SHOTS,answered=sampleRecords(),sentRecord=letter=>[channelOf(letter),{name:letter+' 제작자',state:'sent',method:'channel',note:'',sentAt:before,updatedAt:before,promoPostedAt:null}];
 answered.flixPublic.catalog.json=JSON.stringify(['m','r','w','q'].map(l=>sampleWork('work-'+l,l)));answered.flixCreatorChannels=Object.fromEntries(['m','r','w','q'].map(sampleChannel));answered.flixSubmissions={};answered.flixCreatorClaims={};answered.flixCreatorConsent={};
 answered.flixCreatorOutreach=Object.fromEntries(['r','w','q'].map(sentRecord));
 answered.flixCreatorReplies={[channelOf('r')]:{ids:['thread.reply-1'],videoId:'abcdefghijk',at:before.ts+3600000,seenAt:before.ts,updatedAt:before},status:{checkedAt:before,checked:{},missing:[channelOf('w')],failed:[]}};
 for(const width of [320,390,1280]){
  const inbox=await openCreators(answered,{width,path:'?tab=mine',youtube:{comments:[{id:'thread.reply-1',snippet:{textDisplay:'네, 소개 동의합니다 <b>감사합니다</b>'}}]}}),rows=inbox.locator('.roster-row'),part=name=>inbox.locator('.roster-parts button').filter({hasText:name});
  assert.equal(await rows.count(),3);assert.match(await rows.first().textContent(),/r 제작자답글 도착/);assert.match(await rows.first().locator('.roster-reply p').textContent(),/동의합니다 <b>/);assert.equal(await rows.first().locator('.roster-reply a').getAttribute('href'),'https://www.youtube.com/watch?v=abcdefghijk&lc=thread.reply-1');
  assert.match(await inbox.locator('.roster-guide').first().textContent(),/마지막 확인: 12월 20일/);if(shots)await inbox.screenshot({path:shots+'/v-replies-'+width+'.png'});
  assert.match(await rows.filter({hasText:'w 제작자'}).textContent(),/소개를 알릴 차례(?!.*안내문)/);assert.equal(await rows.filter({hasText:'w 제작자'}).locator('[data-next]').getAttribute('data-tool'),'ask','a deleted comment is replaced by an email');
  await part('답장 기다리는 중').click();assert.deepEqual(await rows.locator('h3').allTextContents(),['q 제작자']);
  assert.ok(await inbox.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(shots&&width===390)await inbox.screenshot({path:shots+'/v-waiting.png'});
  await part('할 일').click();await rows.first().locator('[data-next]').click();if(shots&&width===390)await inbox.screenshot({path:shots+'/v-answer.png'});
  const choose=name=>inbox.locator('.roster-answer').getByRole('button',{name}).click(),kept=()=>inbox.evaluate(id=>window.adminFixture.records.flixCreatorOutreach[id],channelOf('r'));
  if(width===320){await choose(/더 기다리기/);await inbox.locator('.roster-answer').waitFor({state:'detached'});assert.equal((await kept()).state,'waiting');assert.equal(await part('답장 기다리는 중').locator('b').textContent(),'2');assert.equal(await inbox.locator('.roster-reply').count(),0)}
  else{await choose('동의했어요');const letter=inbox.locator('.roster-answer').filter({hasText:'제작자 공간 초대'});await letter.waitFor();assert.ok(await letter.evaluate(x=>x.scrollWidth<=x.clientWidth+1));if(shots)await inbox.screenshot({path:shots+'/v-invite-'+width+'.png'});await letter.getByRole('button',{name:'닫기',exact:true}).click();await inbox.locator('.roster-answer').waitFor({state:'detached'});assert.equal((await kept()).state,'agreed');assert.match((await kept()).note,/동의 확인 · https:\/\/www\.youtube\.com\/watch\?v=abcdefghijk&lc=thread\.reply-1\n제작자 공간 초대 [a-f0-9-]{36}$/)}
  await inbox.close();
 }
 // A creator introduces characters with a photo; it becomes public only with the operator's approval and survives the next edit.
 for(const width of [320,1280]){
  const records=sampleRecords(),id=channelOf('m');records.flixPublic.catalog.json=JSON.stringify([sampleWork('work-m','m')]);records.flixCreatorRoles={maker:{enabled:true,channelId:id,name:'m 제작자',updatedAt:before}};records.flixCreatorConsent={};records.flixStudioRequests={};records.flixStudioPhotos={};
  const picture=await browser.newPage({viewport:{width:600,height:900}});await picture.setContent('<body style="margin:0;height:900px;background:linear-gradient(#e88,#48c)">');const file={name:'face.png',mimeType:'image/png',buffer:await picture.screenshot()};await picture.close();
  const maker=await openCreators(records,{uid:'maker',path:'?tab=works',width}),promo=maker.locator('.studio-promo').first();await promo.locator('summary').first().click();
  await promo.getByLabel('한 줄 소개',{exact:true}).fill('달빛 아래 두 사람');await promo.locator('.cast-editor>summary').click();await promo.getByRole('button',{name:'+ 등장인물 추가'}).click();
  await promo.locator('.cast-person input[type=file]').setInputFiles({name:'x.png',mimeType:'image/png',buffer:Buffer.from('not a picture')});await promo.getByText('이 사진은 열 수 없습니다').waitFor();
  await promo.locator('.cast-person input[type=file]').setInputFiles(file);await promo.locator('.cast-photo img:not([hidden])').waitFor();
  await promo.getByRole('button',{name:'소개 검토 요청'}).click();await promo.getByText('등장인물 1의 이름을 입력하세요').waitFor();
  await promo.getByLabel('등장인물 1 이름',{exact:true}).fill('윤서');await promo.getByLabel('등장인물 1 역할',{exact:true}).fill('주인공');await promo.getByRole('button',{name:'+ 등장인물 추가'}).click();await promo.getByLabel('등장인물 2 이름',{exact:true}).fill('도하');
  await promo.locator('.studio-proof .story-cast img').waitFor();if(process.env.TOOL_SHOTS)await promo.screenshot({path:process.env.TOOL_SHOTS+'/cast-photo-'+width+'.png'});
  assert.ok(await maker.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'photo form overflow '+width);
  await promo.getByRole('button',{name:'소개 검토 요청'}).click();await promo.getByText('접수했습니다',{exact:false}).waitFor();
  const sent=await maker.evaluate(()=>window.adminFixture.records),[key,ask]=Object.entries(sent.flixStudioRequests)[0],kept=sent.flixStudioPhotos[key];await maker.close();
  assert.equal(ask.cast,'윤서|주인공|\n도하||');assert.equal(ask.photos,2);assert.equal(kept.public,false);assert.equal(kept.photos[1],'');assert.match(kept.photos[0],/^data:image\/jpeg;base64,/);assert.ok(kept.photos[0].length<=40000);
  const board=await openCreators(sent,{path:'?tab=services',width,wait:'.approval-list article'}),card=board.locator('.approval-list article').filter({hasText:'윤서'});await card.locator('.story-cast img').waitFor();
  assert.equal(await card.locator('.story-cast img').evaluate(async i=>{await i.decode();return i.naturalWidth}),240);if(process.env.TOOL_SHOTS)await card.screenshot({path:process.env.TOOL_SHOTS+'/cast-review-'+width+'.png'});
  await card.getByLabel('처리 상태').selectOption('published');await card.getByLabel('신청자에게 보낼 답변').fill('승인');await card.getByRole('button',{name:'검토 결과 저장'}).click();await board.waitForFunction(()=>Object.values(window.adminFixture.records.flixStudioPhotos)[0].public);
  const done=await board.evaluate(()=>window.adminFixture.records);await board.close();assert.equal(JSON.parse(done.flixPublic.catalog.json)[0].creatorStory.photos,key);
  // The next edit starts with the approved photo and sends it along.
  const again=await openCreators(done,{uid:'maker',path:'?tab=works',width}),form=again.locator('.studio-promo').first();await form.locator('summary').first().click();await form.locator('.cast-photo img:not([hidden])').waitFor();assert.equal(await form.locator('.cast-person').count(),2);
  await form.getByRole('button',{name:'소개 검토 요청'}).click();await form.getByText('접수했습니다',{exact:false}).waitFor();
  assert.deepEqual(await again.evaluate(old=>Object.entries(window.adminFixture.records.flixStudioPhotos).filter(([id])=>id!==old).map(([,d])=>[d.public,d.photos]),key),[[false,kept.photos]]);await again.close();
 }
 // A creator registers own videos, the operator publishes one and declines the other, and the creator sees both answers.
 const clip=(id,title,{channel='d',embeddable=true}={})=>({id,snippet:{title,description:'AI로 만든 작품입니다.',channelId:channelOf(channel),channelTitle:channel+' 제작자',publishedAt:'2026-12-10T00:00:00Z'},status:{privacyStatus:'public',embeddable,containsSyntheticMedia:true},contentDetails:{duration:'PT6M'}});
 const uploads=[clip('newseries02','달빛 여관 2화'),clip('newseries01','달빛 여관 1화'),clip('blockedclip','막힌 영상',{embeddable:false}),clip('otherclip01','남의 영상',{channel:'o'})];
 const studioRecords=()=>{const r=sampleRecords(),id=channelOf('d');r.flixCreatorRoles={maker:{channelId:id,name:'d 제작자',enabled:true,updatedAt:before}};r.flixCreatorChannels[id].ownerUid='maker';return r};
 for(const width of [320,390,1280]){
  const studio=await openCreators(studioRecords(),{uid:'maker',path:'?tab=works',width,youtube:{videos:uploads}}),part=studio.locator('.creator-register'),press=name=>part.getByRole('button',{name,exact:true}).click(),fits=async label=>assert.ok(await studio.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),label+' overflow at '+width);
  await press('새 작품 등록');await part.getByLabel('유튜브 영상 주소').fill(uploads.map(v=>'https://youtu.be/'+v.id).join('\n'));await press('영상 확인');await part.locator('.register-videos').waitFor();
  assert.deepEqual(await part.locator('.register-videos a').allTextContents(),['달빛 여관 1화','달빛 여관 2화'],'episode order');assert.match(await part.locator('.register-problems').textContent(),/blockedclip.*퍼가기 허용.*남의 영상.*인증한 채널/);
  assert.equal(await part.getByLabel('작품 이름').inputValue(),'달빛 여관');assert.equal(await part.getByLabel('작품 형태').inputValue(),'ongoing');
  for(const box of await part.locator('button:visible,.register-genres label').all())assert.ok((await box.boundingBox()).height>=44,'registration touch size at '+width);
  await fits('registration');
  assert.ok(await part.locator('.register-terms li').count()>2,'the consent terms stand on the same screen');
  await press('등록 신청');assert.match(await part.locator('.register-rest .studio-message').textContent(),/체크/);
  await part.locator('.register-genres input[value="판타지"]').check();await part.getByLabel('작품 소개').fill('달이 뜨면 문을 여는 여관 이야기입니다.');await part.locator('.register-check input').check();
  if(process.env.TOOL_SHOTS)await studio.screenshot({path:process.env.TOOL_SHOTS+'/register-'+width+'.png',fullPage:true});
  await press('등록 신청');await part.locator('.register-list article').waitFor();assert.match(await part.locator('.register-list').textContent(),/확인 중.*달빛 여관.*영상 2개/);await fits('history');
  // The same screen saved the consent that was missing, and a second application is asked for one more episode.
  await press('새 회차 추가');await part.getByLabel('유튜브 영상 주소').fill('https://youtu.be/newseries01');await press('영상 확인');await part.locator('.register-problems').waitFor();assert.match(await part.locator('.register-problems').textContent(),/이미 신청/);
  await studio.route('https://www.googleapis.com/youtube/v3/videos?**',r=>r.fulfill({json:{items:[clip('nextepisode','done 2화')]}}));await part.getByLabel('유튜브 영상 주소').fill('https://youtu.be/nextepisode');await press('영상 확인');await part.locator('.register-videos').waitFor();assert.doesNotMatch(await part.locator('.register-check').last().textContent(),/동의합니다/);
  await part.locator('.register-check input').last().check();await press('등록 신청');await part.locator('.register-list article').nth(1).waitFor();
  const applied=await studio.evaluate(()=>window.adminFixture.records);await studio.close();
  // Own uploads are offered to tick: nothing typed, the next episode is ticked already, and what waits is gone.
  const own=[clip('nextepisode','done 2화'),clip('filmclip001','아주 긴 제목의 새 단편 영화 바다의 끝에서 만난 마지막 등대지기'),clip('blockedclip','막힌 영상',{embeddable:false}),...Array.from({length:14},(_,i)=>clip('extra'+String(i).padStart(6,'0'),'다른 영상 '+String.fromCharCode(65+i)))],choose=await openCreators(studioRecords(),{uid:'maker',path:'?tab=works',width,youtube:{videos:own,channels:[{id:channelOf('d'),contentDetails:{relatedPlaylists:{uploads:'UUdddddddddd'}}}],playlistItems:own.map(v=>({contentDetails:{videoId:v.id}}))}}),form=choose.locator('.creator-register'),tap=name=>form.getByRole('button',{name,exact:true}).click();
  await tap('새 회차 추가');await form.getByRole('button',{name:'고른 영상 1개 확인',exact:true}).waitFor();assert.match(await form.locator('.register-uploads li').first().textContent(),/done 2화.*다음 회차로 보임.*6분/);assert.match(await form.locator('.register-uploads>p').textContent(),/퍼가기가 꺼진 영상 1개/);
  assert.equal(await form.locator('.register-uploads li').count(),6);await tap('영상 더 보기 · 10개');assert.equal(await form.locator('.register-uploads li').count(),16);assert.ok(await form.locator('.register-typed textarea').isHidden());
  for(const box of await form.locator('button:visible,.register-uploads label,.register-typed summary').all())assert.ok((await box.boundingBox()).height>=44,'choosing touch size at '+width);
  assert.ok(await choose.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'choosing overflow at '+width);if(process.env.TOOL_SHOTS)await choose.screenshot({path:process.env.TOOL_SHOTS+'/choose-'+width+'.png',fullPage:true});
  await tap('고른 영상 1개 확인');await form.locator('.register-videos').waitFor();assert.deepEqual(await form.locator('.register-videos a').allTextContents(),['done 2화']);
  await form.locator('.register-check input').last().check();await tap('등록 신청');await form.locator('.register-list article').waitFor();
  await tap('새 작품 등록');await form.locator('.register-uploads li').first().waitFor();assert.ok(!(await form.locator('.register-uploads').textContent()).includes('done 2화'));assert.ok(await form.getByRole('button',{name:'고른 영상 확인',exact:true}).isDisabled());
  await form.getByText('아주 긴 제목의').click();await tap('고른 영상 1개 확인');assert.equal(await form.getByLabel('작품 형태').inputValue(),'single');await form.locator('.register-uploads input').nth(1).check();assert.equal(await form.locator('.register-videos').count(),0,'a changed choice is checked again');await choose.close();
  const rated=studioRecords(),mine=JSON.parse(rated.flixPublic.catalog.json).filter(w=>w.sourceChannelId===channelOf('d')&&!w.hidden);rated.flixWorkRatings={[mine[0].id]:{count:2,story:9,visual:8,art:7,craft:6,fun:10}};
  const stats=await openCreators(rated,{uid:'maker',path:'?tab=stats',width,wait:'.creator-ratings article'}),votes=stats.locator('.creator-ratings');assert.match((await votes.locator('article').textContent()),/★ 4\.0 \/ 5 · 2명 참여스토리4\.5영상미4\.0작품성3\.5완성도3\.0재미5\.0/);assert.equal(await votes.locator('article').count(),1);
  if(process.env.TOOL_SHOTS)await stats.screenshot({path:process.env.TOOL_SHOTS+'/ratings-'+width+'.png',fullPage:true});await stats.close();
  assert.deepEqual(Object.values(applied.flixCreatorWorks).map(r=>[r.kind,r.videos,r.state,r.genre]),[['new','newseries01 newseries02','pending','판타지'],['episodes','nextepisode','pending','']]);assert.equal(applied.flixCreatorConsent[channelOf('d')].state,'agreed');
  assert.equal(JSON.parse(applied.flixPublic.catalog.json).length,4,'nothing is public before the operator approves');
  const board=await openCreators(applied,{width,youtube:{videos:[uploads[0],uploads[1]]}}),entry=board.locator('.roster-row').filter({hasText:'달빛 여관'}),dialog=board.locator('.register-review');
  assert.match(await entry.textContent(),/등록 신청 확인할 차례/);await entry.locator('[data-next]').click();await dialog.waitFor();assert.equal(await dialog.locator('.register-video').count(),2);
  assert.ok(await dialog.evaluate(x=>x.scrollWidth<=x.clientWidth+1),'review overflow at '+width);if(process.env.TOOL_SHOTS)await board.screenshot({path:process.env.TOOL_SHOTS+'/review-'+width+'.png'});
  await dialog.getByLabel('작품 소개').fill('운영자가 다듬은 소개');await dialog.getByRole('button',{name:'확인했어요 · 공개',exact:true}).click();await dialog.waitFor({state:'detached'});assert.equal(await entry.count(),0);
  await board.route('https://www.googleapis.com/youtube/v3/videos?**',r=>r.fulfill({json:{items:[]}}));
  const second=board.locator('.roster-row').filter({hasText:'새 회차 추가'});await second.locator('[data-next]').click();await dialog.waitFor();assert.match(await dialog.locator('.register-notes').textContent(),/찾을 수 없는/);assert.equal(await dialog.getByRole('button',{name:'확인했어요 · 공개',exact:true}).count(),0);
  await dialog.getByRole('button',{name:'반려',exact:true}).click();assert.match(await dialog.locator('.roster-answer-message').textContent(),/이유/);await dialog.getByLabel('반려할 때').fill('영상이 비공개입니다.');await dialog.getByRole('button',{name:'반려',exact:true}).click();await dialog.waitFor({state:'detached'});
  const answered=await board.evaluate(()=>window.adminFixture.records);await board.close();
  const made=JSON.parse(answered.flixPublic.catalog.json).at(-1);assert.deepEqual([made.title,made.description,made.status,made.episodes.map(e=>e.videoId)],['달빛 여관','운영자가 다듬은 소개','연재 중',['newseries01','newseries02']]);
  assert.equal(answered.flixAutomation.newWorkBudget.used,1);assert.ok(answered.flixOperations.v7||Object.keys(answered.flixOperations).length,'the publication can be undone');
  // More than three hundred old applications must not push out the newest ones.
  if(width===390)for(let i=0;i<310;i++)answered.flixCreatorWorks['maker_1'+String(i).padStart(4,'0')+'_1']={uid:'maker',channelId:channelOf('d'),kind:'new',workId:'',title:'옛 신청',form:'single',genre:'SF',description:'소개',videos:'oldvideo001',state:'declined',reply:'x',createdAt:{ts:i+1},updatedAt:{ts:i+1}};
  const after=await openCreators(answered,{uid:'maker',path:'?tab=works',width});await after.locator('.register-list article').nth(1).waitFor();assert.match(await after.locator('.register-list').textContent(),/반려 이유: 영상이 비공개입니다/);if(width===390)assert.match(await after.locator('.register-history').textContent(),/더 보기 · 307건/);assert.equal(await after.locator('.register-list a').getAttribute('href'),'/?work='+made.id);
  await after.locator('#creatorNews').waitFor();assert.match(await after.locator('#creatorNews').textContent(),/공개됨 · 달빛 여관/);assert.equal(await after.locator('.creator-news-count').locator('..').locator('span').textContent(),'내 작품');if(process.env.TOOL_SHOTS)await after.screenshot({path:process.env.TOOL_SHOTS+'/registered-'+width+'.png',fullPage:true});await after.close();
 }
 // One address applies for the work and the creator space; the operator sees one row and approves once.
 for(const width of [320,1280]){
  const own=channelOf('n'),guest=await openCreators(sampleRecords(),{uid:'guest',path:'?apply=newvideo001',width,wait:'#applyEntry'});assert.match(await guest.locator('#applyEntry').textContent(),/Google 로그인.*확인번호.*채널 설명/);assert.ok(await guest.getByRole('button',{name:'Google 로그인하고 신청하기',exact:true}).isVisible());if(shots)await guest.screenshot({path:shots+'/apply-guest-'+width+'.png'});await guest.close();
  const records={...sampleRecords(),flixSubmissions:{},flixCreatorClaims:{}},maker=await openCreators(records,{uid:'fresh',path:'?apply=newvideo001',width,youtube,wait:'#body form'}),form=maker.locator('#body form');
  assert.equal(await form.locator('input[type=url],input[inputmode=url]').inputValue(),'https://www.youtube.com/watch?v=newvideo001');if(shots)await maker.screenshot({path:shots+'/apply-form-'+width+'.png'});
  await form.locator('input[type=checkbox]').check();await form.getByRole('button',{name:'작품 등록 · 제작자 공간 함께 신청',exact:true}).click();await maker.locator('#status').filter({hasText:'함께 신청했습니다'}).waitFor();
  assert.ok((await maker.locator('#body').textContent()).includes('확인번호 '+await accountNumber('fresh')));assert.ok(await maker.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(shots)await maker.screenshot({path:shots+'/apply-number-'+width+'.png',fullPage:true});
  const sent=await maker.evaluate(()=>window.adminFixture.records),claim=sent.flixCreatorClaims.fresh;assert.deepEqual([claim.key,claim.url,claim.state],[own,'https://www.youtube.com/channel/'+own,'pending']);assert.deepEqual([sent.flixSubmissions.today.videoId,sent.flixSubmissions.today.kind],['newvideo001','creator']);await maker.close();
  const number=await accountNumber('fresh'),proof={commentThreads:[{snippet:{videoId:'newvideo001',topLevelComment:{id:'comment-0002',snippet:{authorChannelId:{value:own},textDisplay:'소소킹 확인 '+number+' · 현재와 앞으로 공개할 작품을 소소킹에서 소개하는 데 동의합니다',publishedAt:new Date(Date.now()+60000).toISOString()}}}}]};
  const board=await openCreators(sent,{width,path:'?tab=applied',youtube:{...youtube,channels:[{id:own,snippet:{title:'n 제작자'}}],...proof}}),line=board.locator('.roster-row').filter({hasText:'새로 신청한 영상'});
  await line.getByText('번호 확인됨 · 승인할 차례').waitFor();assert.equal(await board.locator('.roster-row').filter({hasText:'작품 등록 · 제작자 공간 신청'}).count(),1);assert.equal(await board.locator('.roster-row').filter({hasText:'신청'}).count(),1);if(shots)await board.screenshot({path:shots+'/apply-board-'+width+'.png'});
  await board.route('**/admin/?channel=*',r=>r.fulfill({contentType:'text/html',body:'<title>register</title>'}));await line.locator('[data-next]').click();const yes=board.locator('.roster-answer').getByRole('button',{name:'승인하고 영상 등록하기',exact:true});await yes.waitFor();
  await board.evaluate(()=>{addEventListener('pagehide',()=>sessionStorage.setItem('approved',JSON.stringify(window.adminFixture.records)))});await yes.click();await board.waitForURL('**/admin/?channel='+own+'&pick=newvideo001');
  const done=JSON.parse(await board.evaluate(()=>sessionStorage.getItem('approved')));assert.equal(done.flixCreatorRoles.fresh.channelId,own);assert.equal(done.flixCreatorOutreach[own].state,'agreed');assert.equal(done.flixCreatorClaims.fresh.state,'approved');await board.close();
 }
 // Turning down a claim keeps the work request, which may come from the real creator.
 {
  const own=channelOf('n'),records={...sampleRecords(),flixSubmissions:{real:{videoId:'newvideo001',kind:'creator',status:'pending',createdAt:{ts:Date.now()}}},flixCreatorClaims:{fake:{key:own,url:'https://www.youtube.com/channel/'+own,code:'0a1b2c3d-0000-4000-8000-000000000009',state:'pending',updatedAt:{ts:Date.now()}}}};
  const board=await openCreators(records,{path:'?tab=applied',youtube}),row=board.locator('.roster-row').filter({hasText:'새로 신청한 영상'});await row.getByText('작품 등록 · 제작자 공간 신청',{exact:false}).waitFor();let asked='';board.once('dialog',d=>{asked=d.message()});
  await row.getByRole('button',{name:/^제외/}).click();await board.locator('.roster-row').filter({hasText:'작품 등록 · 제작자 공간 신청'}).waitFor({state:'detached'});assert.match(asked,/작품 신청은 따로 남습니다/);assert.equal(await row.count(),1);
  const left=await board.evaluate(()=>window.adminFixture.records);assert.deepEqual([left.flixCreatorClaims.fake.state,left.flixSubmissions.real.status],['declined','pending']);await board.close();
 }
 // Registered by the operator first: whoever agreed opens the private link and needs no number.
 for(const width of [320,1280]){
  const id=channelOf('d'),board=await openCreators(sampleRecords(),{width,path:'?tab=done',youtube}),line=board.locator('.roster-row').filter({hasText:'d 제작자'});await line.getByRole('button',{name:'공간 초대 · d 제작자',exact:true}).click();
  const letter=board.locator('.roster-answer');await letter.waitFor();const text=await letter.getByLabel('보낼 내용').inputValue(),address=text.match(/https:\/\/sosoking\.co\.kr(\/creator-studio\/approval\/\S+)/)[1],kept=await board.evaluate(id=>window.adminFixture.records.flixCreatorOutreach[id],id);
  assert.deepEqual([kept.state,kept.note.split('\n')[0]],['agreed','답글']);assert.ok(address.endsWith('#invite='+kept.note.slice(-36)));await letter.getByRole('button',{name:'닫기',exact:true}).click();
  await line.getByRole('button',{name:'공간 초대 · d 제작자',exact:true}).click();await letter.waitFor();assert.equal(await letter.getByLabel('보낼 내용').inputValue(),text,'the link stays the same');const records=await board.evaluate(()=>window.adminFixture.records);await board.close();
  const maker=await openCreators(records,{uid:'invited',path:address.split('/approval/')[1],width,youtube,wait:'#body button'});if(shots)await maker.screenshot({path:shots+'/invite-form-'+width+'.png'});assert.match(await maker.locator('#body').textContent(),/소개하는 데 동의합니다.*done 작품|done 작품.*소개하는 데 동의합니다/);assert.ok(await maker.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await maker.getByRole('button',{name:'동의하고 제작자 공간 열기',exact:true}).click();await maker.getByText('제작자 공간이 열렸습니다',{exact:false}).waitFor();await maker.locator('.creator-register button').first().waitFor();
  assert.ok(!maker.url().includes('invite'),'the used link leaves the address');const applied=await maker.evaluate(()=>window.adminFixture.records),code=kept.note.slice(-36);assert.deepEqual([applied.flixCreatorInvites[code].state,applied.flixCreatorClaims.invited.state,applied.flixCreatorRoles.invited.channelId,applied.flixCreatorChannels[id].ownerUid,applied.flixCreatorConsent[id].state],['accepted','approved',id,'invited','agreed']);await maker.close();
  const late=await openCreators(applied,{uid:'someone',path:address.split('/approval/')[1],width,youtube,wait:'#creatorInvite'});assert.match(await late.locator('#creatorInvite').textContent(),/이미 사용한 링크/);await late.close();
  const back=await openCreators(applied,{uid:'invited',path:address.split('/approval/')[1],width,youtube,wait:'.creator-register button'});assert.equal(await back.locator('#creatorInvite').count(),0,'the owner of the space goes straight to it');await back.close();
  // Nothing is left to approve. The operator is told once, and can close a space that belongs to someone else.
  const again=await openCreators(applied,{width,path:'?tab=done',youtube}),entry=again.locator('.roster-row').filter({hasText:'d 제작자'});assert.match(await again.locator('.roster-news').textContent(),/새로 동의한 제작자 1명: d 제작자/);assert.ok(await again.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(shots)await again.screenshot({path:shots+'/invite-board-'+width+'.png'});
  await again.getByRole('button',{name:'확인',exact:true}).click();assert.ok(await again.locator('.roster-news').isHidden());assert.equal(await again.getByRole('button',{name:'공간 초대 · d 제작자',exact:true}).count(),0,'nobody is invited twice');
  await entry.getByRole('button',{name:'기록 · d 제작자',exact:true}).click();await again.getByRole('button',{name:'제작자 공간 끄기',exact:true}).click();await entry.getByRole('button',{name:'공간 초대 · d 제작자',exact:true}).click();await again.getByLabel('보낼 내용').waitFor();
  const end=await again.evaluate(()=>window.adminFixture.records),next=(await again.getByLabel('보낼 내용').inputValue()).match(/#invite=([a-f0-9-]{36})/)[1];assert.deepEqual([end.flixCreatorRoles.invited.enabled,end.flixCreatorChannels[id].ownerUid,end.flixCreatorInvites[next].state],[false,'','open']);assert.notEqual(next,code,'a used link is never sent again');await again.close();
 }
 // Applied before the creator space existed: one letter brings the consent and the space together.
 for(const width of [320,390,1280]){
  const id=channelOf('a'),board=await openCreators(sampleRecords(),{width,path:'?tab=applied',youtube}),line=board.locator('.roster-row').filter({hasText:'a 제작자'}),letter=board.locator('.roster-answer'),kept=()=>board.evaluate(id=>window.adminFixture.records.flixCreatorOutreach[id],id);
  // The list is drawn once more when the number of another applicant is found; measuring waits for it.
  await board.getByText('번호 확인됨 · 승인할 차례').waitFor();
  const tools=await line.locator('.roster-tool').evaluateAll(all=>all.map(x=>({label:x.textContent,top:x.getBoundingClientRect().top,fits:x.scrollWidth<=x.clientWidth})));assert.deepEqual(tools.map(x=>x.label),['이메일','인스타','공간 초대','답변 기록','영상 추가','채널']);assert.equal(new Set(tools.map(x=>x.top)).size,width>1000?1:2);assert.ok(tools.every(x=>x.fits));if(shots)await board.screenshot({path:shots+'/early-list-'+width+'.png'});
  await line.locator('[data-next]').click();await letter.waitFor();assert.match(await letter.textContent(),/먼저 신청했던 제작자.*채널에 공개된 이메일로만/);const text=await letter.getByLabel('보낼 내용').inputValue(),address=text.match(/https:\/\/sosoking\.co\.kr(\/creator-studio\/approval\/\S+)/)[1];assert.match(text,/동의하신 것으로 기록합니다/);assert.ok(await letter.getByRole('link',{name:/hello@example\.com · Gmail로 쓰기/}).isVisible());
  let record=await kept();assert.deepEqual([record.state,record.sentAt],['ready',null],'preparing a letter is not sending it');assert.ok(address.endsWith(record.note.slice(-36)));assert.ok(await letter.evaluate(d=>d.scrollWidth<=d.clientWidth+1));if(shots)await board.screenshot({path:shots+'/early-letter-'+width+'.png'});
  await letter.getByRole('button',{name:'메일을 보냈어요',exact:true}).click();await line.getByText('답장 기다리는 중').waitFor();record=await kept();assert.deepEqual([record.state,record.method],['sent','email']);
  const records=await board.evaluate(()=>window.adminFixture.records);await board.close();
  const maker=await openCreators(records,{uid:'early',path:address.split('/approval/')[1],width,youtube,wait:'#body button'});await maker.getByRole('button',{name:'동의하고 제작자 공간 열기',exact:true}).click();await maker.getByText('제작자 공간이 열렸습니다',{exact:false}).waitFor();const applied=await maker.evaluate(()=>window.adminFixture.records);await maker.close();
  const again=await openCreators(applied,{width,path:'?tab=done',youtube}),entry=again.locator('.roster-row').filter({hasText:'a 제작자'});await entry.waitFor();assert.match(await entry.textContent(),/완료/);assert.equal(applied.flixCreatorRoles.early.channelId,id);assert.equal(applied.flixCreatorConsent[id].uid,'early');await again.close();
 }
 // The first mail carries the link as well. Declining needs no account and waits for the operator.
 for(const width of [320,390,1280]){
  const id=channelOf('m'),board=await openCreators(sampleRecords(),{width,path:'?tab=mine',youtube}),line=board.locator('.roster-row').filter({hasText:'m 제작자'}),letter=board.locator('.roster-answer');await line.getByRole('button',{name:'이메일 · m 제작자',exact:true}).click();await letter.getByLabel('보낼 내용').waitFor();
  const text=await letter.getByLabel('보낼 내용').inputValue(),address=text.match(/https:\/\/sosoking\.co\.kr(\/creator-studio\/approval\/\S+#invite=\S+)/)[1],code=address.slice(-36);assert.match(text,/버튼 하나로 답하실 수 있습니다/);assert.equal(await board.evaluate(()=>Object.keys(window.adminFixture.records.flixCreatorInvites||{}).length),0,'opening the letter saves nothing');assert.ok(await letter.evaluate(d=>d.scrollWidth<=d.clientWidth+1));if(shots)await board.screenshot({path:shots+'/first-letter-'+width+'.png'});
  await letter.getByRole('button',{name:'메일을 보냈어요',exact:true}).click();await letter.waitFor({state:'detached'});const records=await board.evaluate(()=>window.adminFixture.records);assert.deepEqual([records.flixCreatorInvites[code].channelId,records.flixCreatorInvites[code].state,records.flixCreatorOutreach[id].state],[id,'open','sent']);await board.close();
  const maker=await openCreators(records,{uid:'guest',path:address.split('/approval/')[1],width,youtube,wait:'#creatorInvite'}),page=maker.locator('#creatorInvite');assert.ok(await page.getByRole('button',{name:'Google 로그인하고 동의하기',exact:true}).isVisible());
  for(const box of await page.locator('button,.invite-works a').all())assert.ok((await box.boundingBox()).height>=44,'answer touch size at '+width);assert.ok(await maker.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(shots)await maker.screenshot({path:shots+'/first-answer-'+width+'.png',fullPage:true});
  // Signed in as the creator of another channel: the answer still comes first, and refusing works.
  const busy=structuredClone(records);busy.flixCreatorRoles={...busy.flixCreatorRoles,busy:{channelId:channelOf('z'),name:'z 제작자',enabled:true,updatedAt:before}};const other=await openCreators(busy,{uid:'busy',path:address.split('/approval/')[1],width,youtube,wait:'#creatorInvite'});
  assert.match(await other.locator('#creatorInvite').textContent(),/이미 다른 채널의 제작자 계정입니다/);assert.equal(await other.getByRole('button',{name:'동의하고 제작자 공간 열기',exact:true}).count(),0);assert.ok(await other.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(shots)await other.screenshot({path:shots+'/other-channel-'+width+'.png',fullPage:true});
  await other.getByRole('button',{name:'소개를 원하지 않아요',exact:true}).click();await other.getByText('더 하실 일은 없습니다',{exact:false}).waitFor();const said=await other.evaluate(()=>window.adminFixture.records);assert.deepEqual([said.flixCreatorInvites[code].state,said.flixCreatorRoles.busy.enabled],['declined',true]);await other.close();
  await page.getByRole('button',{name:'소개를 원하지 않아요',exact:true}).click();await page.getByText('더 하실 일은 없습니다',{exact:false}).waitFor();const declined=await maker.evaluate(()=>window.adminFixture.records);assert.equal(declined.flixCreatorInvites[code].state,'declined');
  await page.getByRole('button',{name:'마음이 바뀌었어요',exact:true}).click();assert.ok(await page.getByRole('button',{name:'Google 로그인하고 동의하기',exact:true}).isVisible());await maker.close();
  const again=await openCreators(declined,{width,path:'?tab=declines',youtube}),entry=again.locator('.roster-row').filter({hasText:'m 제작자'});assert.match(await entry.textContent(),/거절함 · 작품 내릴 차례/);assert.equal(await entry.locator('.roster-contacts').count(),0);if(shots)await again.screenshot({path:shots+'/declined-'+width+'.png'});
  await entry.locator('[data-next]').click();await entry.getByText('거절함 · 작품 내릴 차례').waitFor({state:'detached'});const end=await again.evaluate(()=>window.adminFixture.records);assert.deepEqual([end.flixCreatorInvites[code].state,end.flixCreatorOutreach[id].state],['closed','declined']);assert.match(end.flixCreatorOutreach[id].note,/전용 링크에서 거절함/);assert.ok(JSON.parse(end.flixPublic.catalog.json).filter(w=>w.sourceChannelId===id).every(w=>w.hidden));
  await again.close();
 }
 // An application without a number: a letter to the channel's own address confirms it with one button.
 for(const width of [320,1280]){
  const id=channelOf('s'),none={...youtube,commentThreads:[]},board=await openCreators(sampleRecords(),{width,path:'?tab=applied',youtube:none}),line=board.locator('.roster-row').filter({hasText:'@studio'}),letter=board.locator('.roster-answer');
  await line.locator('[data-tool=verify]').click();await letter.waitFor();assert.ok((await letter.textContent()).includes(await accountNumber('member')));assert.match(await letter.textContent(),/댓글이나 채널 설명/);await letter.getByRole('button',{name:'확인 메일 보내기',exact:true}).click();
  await letter.filter({hasText:'s 제작자 · 확인 메일'}).waitFor();assert.match(await letter.textContent(),/따로 알려 준 주소로 보내면/);const address=(await letter.getByLabel('보낼 내용').inputValue()).match(/https:\/\/sosoking\.co\.kr(\/creator-studio\/approval\/\S+)/)[1];assert.ok(await letter.evaluate(d=>d.scrollWidth<=d.clientWidth+1));if(shots)await board.screenshot({path:shots+'/confirm-letter-'+width+'.png'});
  await letter.getByRole('button',{name:'메일을 보냈어요',exact:true}).click();await board.getByText('확인 메일의 답을 기다리는 중').waitFor();assert.equal(await board.locator('.roster-row').filter({hasText:'s 제작자'}).count(),1,'one row for one application');if(shots)await board.screenshot({path:shots+'/confirm-board-'+width+'.png'});const records=await board.evaluate(()=>window.adminFixture.records);await board.close();
  // Refusing instead: the operator sees the refusal beside the application, and recording it settles both.
  const refused=structuredClone(records);refused.flixCreatorInvites[address.slice(-36)].state='declined';const no=await openCreators(refused,{width,path:'?tab=declines',youtube:none}),denied=no.locator('.roster-row').filter({hasText:'거절함 · 기록할 차례'});assert.equal(await denied.count(),1);await denied.locator('[data-next]').click();await denied.waitFor({state:'detached'});
  const after=await no.evaluate(()=>window.adminFixture.records);assert.deepEqual([after.flixCreatorClaims.member.state,after.flixCreatorInvites[address.slice(-36)].state,after.flixCreatorOutreach[id].state],['declined','closed','declined']);await no.close();
  const maker=await openCreators(records,{uid:'member',path:address.split('/approval/')[1],width,youtube:none,wait:'#body button'});assert.doesNotMatch(await maker.locator('#body').textContent(),/확인번호 [0-9A-F]{6}/);if(shots)await maker.screenshot({path:shots+'/confirm-form-'+width+'.png'});await maker.getByRole('button',{name:'동의하고 제작자 공간 열기',exact:true}).click();await maker.getByText('제작자 공간이 열렸습니다',{exact:false}).waitFor();const applied=await maker.evaluate(()=>window.adminFixture.records);assert.deepEqual([applied.flixCreatorClaims.member.key,applied.flixCreatorClaims.member.state,applied.flixCreatorRoles.member.channelId],[id,'approved',id]);await maker.close();
  const again=await openCreators(applied,{width,path:'?tab=applied',youtube:none});assert.equal(await again.locator('.roster-row').filter({hasText:'@studio'}).count(),0,'the waiting application is settled');await again.close();
  // A link that was mailed before the answer page existed still applies, and the operator approves it.
  const early=structuredClone(records);delete early.flixCreatorInvites;const old=await openCreators(early,{uid:'member',path:address.split('/approval/')[1],width,youtube:none,wait:'#body button'});await old.getByRole('button',{name:'본인 확인하고 동의하기',exact:true}).click();await old.getByText('더 하실 일은 없습니다',{exact:false}).waitFor();const pending=await old.evaluate(()=>window.adminFixture.records);await old.close();
  const last=await openCreators(pending,{width,path:'?tab=applied',youtube:none}),entry=last.locator('.roster-row').filter({hasText:'초대한 제작자 · 승인할 차례'});await entry.locator('[data-next]').click();assert.match(await last.locator('.roster-answer').textContent(),/동의도 함께 기록합니다/);await last.locator('.roster-answer').getByRole('button',{name:'승인',exact:true}).click();await entry.waitFor({state:'detached'});const end=await last.evaluate(()=>window.adminFixture.records);assert.deepEqual([end.flixCreatorRoles.member.channelId,end.flixCreatorOutreach[id].state],[id,'agreed']);await last.close();
  // The number in the channel description is found as well.
  const text='소소킹 확인 '+await accountNumber('member')+' · 현재와 앞으로 공개할 작품을 소소킹에서 소개하는 데 동의합니다',about=await openCreators(sampleRecords(),{width,path:'?tab=applied',youtube:{...none,channels:[{id,snippet:{title:'s 제작자',description:'AI 영화\n'+text}}]}}),found=about.locator('.roster-row').filter({hasText:'@studio'});
  await found.getByText('번호 확인됨 · 승인할 차례').waitFor();await found.locator('[data-next]').click();assert.match(await about.locator('.roster-answer').textContent(),/채널 설명에 적은 확인번호/);assert.ok(await about.locator('.roster-answer input[type=checkbox]').isChecked());await about.close();
 }
 // Published addresses are on the list itself and open the letter that fits the creator.
 for(const width of [320,390,1280]){
  const records=sampleRecords(),described={...youtube,playlistItems:[{snippet:{description:'문의 studio.long-address@example.com 인스타 https://www.instagram.com/maker.ai'}}]},page=await openCreators(records,{width,path:'?tab=applied',youtube:described}),row=name=>page.locator('.roster-row').filter({hasText:name}),dialog=page.locator('.roster-answer');
  await page.getByText('번호 확인됨 · 승인할 차례').waitFor();const mail=row('a 제작자').locator('.roster-contact').filter({hasText:'studio.long-address@example.com'});await mail.waitFor();await page.waitForFunction(()=>!document.querySelector('.roster-contacts[data-state=wait]'));
  for(const box of await page.locator('.roster-contact').all())assert.ok((await box.boundingBox()).height>=44);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'addresses fit at '+width);if(shots)await page.screenshot({path:shots+'/contacts-'+width+'.png',fullPage:true});
  await mail.click();await dialog.filter({hasText:'제작자 공간 초대'}).waitFor();await dialog.getByRole('button',{name:'닫기',exact:true}).click();await dialog.waitFor({state:'detached'});
  await row('a 제작자').locator('.roster-contact').filter({hasText:'인스타그램 @maker.ai'}).click();await dialog.filter({hasText:'인스타로 보내기'}).waitFor();await dialog.getByRole('button',{name:'닫기',exact:true}).click();await dialog.waitFor({state:'detached'});
  await page.locator('.roster-groups [data-group=mine]').click();await row('m 제작자').locator('.roster-contact').first().click();await dialog.filter({hasText:'이메일로 알리기'}).waitFor();await dialog.getByRole('button',{name:'닫기',exact:true}).click();await dialog.waitFor({state:'detached'});
  await page.locator('.roster-groups [data-group=stopped]').click();assert.equal(await page.locator('.roster-contacts').count(),0,'whoever refused is not offered for contact');await page.close();
  if(width===390){const none=await openCreators({...records,flixCreatorClaims:{}},{width,path:'?tab=mine',youtube:{...youtube,playlistItems:[]}});await none.getByText('유튜브 설명에 이메일·인스타 주소가 없습니다').waitFor();
   const lists=[];none.on('request',r=>{if(r.url().includes('/playlistItems?'))lists.push(r.url())});await none.reload();await none.getByText('유튜브 설명에 이메일·인스타 주소가 없습니다').waitFor();await none.waitForLoadState('networkidle');assert.equal(new Set(lists).size,lists.length,'each creator is looked up once');await none.close()}
 }
 // One message on a social service, sent by hand: the text is copied, the profile opens, only the service is recorded.
 for(const width of [320,390,1280]){
  const id=channelOf('m'),records=sampleRecords(),today={ts:Date.now()};for(const l of ['h','i'])Object.assign(records.flixCreatorOutreach,{[channelOf(l)]:{name:l,state:'declined',method:'other',note:'인스타그램 메시지 보냄',sentAt:today,updatedAt:today,promoPostedAt:null}});
  const page=await openCreators(records,{width,path:'?tab=mine',youtube:{...youtube,playlistItems:[{snippet:{description:'인스타 https://www.instagram.com/maker.ai?igsh=1'}}]}}),line=page.locator('.roster-row').filter({hasText:'m 제작자'}),dialog=page.locator('.roster-answer'),kept=()=>page.evaluate(id=>window.adminFixture.records.flixCreatorOutreach[id],id);
  await page.context().route('https://www.instagram.com/**',r=>r.fulfill({contentType:'text/html',body:'profile'}));
  await line.locator('[data-tool=social]').click();await dialog.waitFor();assert.match(await dialog.textContent(),/오늘 보낸 메시지 2명 · 하루 3명까지만/);await dialog.getByLabel(/좋았던 점 한 줄/).fill('마지막 장면의 빛이 좋았습니다.');
  const text=await dialog.getByLabel('보낼 내용').inputValue();assert.match(text,/「mine 작품」 잘 봤습니다\. 마지막 장면의 빛이 좋았습니다\./);assert.match(text,/소개하고 있는데/);assert.doesNotMatch(text,/https?:/);
  for(const box of await dialog.locator('button:visible,a.roster-open:visible').all())assert.ok((await box.boundingBox()).height>=44);assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'message dialog fits at '+width);if(shots)await page.screenshot({path:shots+'/social-'+width+'.png'});
  await dialog.getByRole('button',{name:'메시지를 보냈어요',exact:true}).click();await dialog.getByText('먼저 위의 복사하고 열기 버튼으로',{exact:false}).waitFor();assert.equal(await kept(),undefined);
  const go=dialog.getByRole('link',{name:'복사하고 인스타그램 열기 · @maker.ai',exact:true});assert.equal(await go.getAttribute('href'),'https://www.instagram.com/maker.ai/');const popup=page.context().waitForEvent('page');await go.click();await (await popup).close();assert.equal(await page.evaluate(()=>window.copied),text);
  await dialog.getByLabel('다른 주소로 보내기 (선택)').fill('https://www.instagram.com/p/abc');assert.match(await dialog.textContent(),/프로필 주소여야 합니다/);await dialog.getByLabel('다른 주소로 보내기 (선택)').fill('');
  await dialog.getByRole('button',{name:'메시지를 보냈어요',exact:true}).click();await line.getByText('인스타그램 메시지 보냄',{exact:false}).waitFor();const record=await kept();assert.deepEqual([record.state,record.method,record.note],['sent','other','인스타그램 메시지 보냄'],'the address is not kept');
  // The third message of the day was the last one.
  await line.locator('[data-tool=social]').click();await dialog.waitFor();assert.match(await dialog.textContent(),/오늘은 그만 보내는 게 좋아요/);if(shots)await page.screenshot({path:shots+'/social-limit-'+width+'.png'});await page.close();
 }
 const creators=await openCreators(sampleRecords(),{youtube});await creators.getByText('번호 확인됨 · 승인할 차례').waitFor();
 const saved=(col,id)=>creators.evaluate(([col,id])=>window.adminFixture.records[col]?.[id],[col,id]),publicWorks=async()=>JSON.parse((await saved('flixPublic','catalog')).json);
 const group=name=>creators.locator('.roster-groups button').filter({hasText:name}),row=name=>creators.locator('.roster-row').filter({hasText:name}),next=name=>row(name).locator('[data-next]'),tool=(name,label)=>row(name).locator('.roster-tool').filter({hasText:label});
 const totals=async()=>Object.fromEntries(await creators.locator('.roster-groups button').evaluateAll(all=>all.map(b=>[b.dataset.group,Number(b.lastChild.textContent)])));
 const answer=async label=>{await creators.locator('.roster-answer').getByRole('button',{name:label,exact:true}).click();if(label==='동의했어요'){const letter=creators.locator('.roster-answer').filter({hasText:'제작자 공간 초대'});await letter.waitFor();await letter.getByRole('button',{name:'닫기',exact:true}).click()}await creators.locator('.roster-answer').waitFor({state:'detached'})};
 assert.deepEqual(await totals(),{applied:3,mine:1,done:1,stopped:1});assert.equal(await group('제작자가 먼저 신청').getAttribute('aria-pressed'),'true');
 assert.equal(await creators.locator('#adminMobileNav [aria-current=page]').getAttribute('data-waiting'),'4');assert.ok(await creators.locator('#creatorRecords,#creatorManage').evaluateAll(all=>all.every(x=>!x.open)));
 assert.ok((await creators.locator('.roster-row').first().boundingBox()).y<420,'the first creator must be on the first phone screen');
 for(const box of await creators.locator('.roster-row').all()){
  const tools=await box.locator('.roster-tool').evaluateAll(all=>all.map(x=>x.getBoundingClientRect()).map(r=>({top:r.top,height:r.height,width:r.width})));
  assert.ok(tools.length<=6&&tools.every(x=>x.height>=44&&x.width>=44)&&new Set(tools.map(x=>Math.round(x.top))).size===(tools.length>5?2:1),'even rows of buttons');assert.equal(await box.locator('[data-next]').count(),1);
 }
 // Applied and already public: the application ends by itself and the notice is optional.
 assert.equal((await saved('flixSubmissions','first')).status,'reviewed');assert.match(await row('a 제작자').textContent(),/공개 중 · 공간 초대는 선택.*applied 작품/);assert.equal(await row('a 제작자').locator('.roster-public').getAttribute('href'),'/?work=applied');
 await row('a 제작자').locator('[data-tool=answer]').click();await answer('동의했어요');await row('a 제작자').waitFor({state:'detached'});
 const agreed=await saved('flixCreatorOutreach',channelOf('a'));assert.equal(agreed.state,'agreed');assert.match(agreed.note,/^제작자 신청 · 제작자의 답변에서 동의 확인\n제작자 공간 초대 [a-f0-9-]{36}$/);assert.equal((await totals()).done,2);
 // Applied with a new video: one button registers the channel and opens its videos.
 assert.match(await row('n 제작자').textContent(),/영상 확인하고 등록할 차례.*새로 신청한 영상/);assert.equal(await next('n 제작자').getAttribute('data-tool'),'video');
 // The number the creator left under an own video is found by itself; the consent in the same comment is ready to save.
 await row('@studio').getByText('번호 확인됨 · 승인할 차례').waitFor();await next('@studio').click();await creators.locator('.roster-answer').waitFor();
 assert.match(await creators.locator('.roster-answer .roster-reply').textContent(),/소소킹 확인 0A1B2C/);assert.equal(await creators.locator('.roster-answer .roster-reply a').getAttribute('href'),'https://www.youtube.com/watch?v=ownvideo001&lc=comment-0001');assert.ok(await creators.locator('.roster-answer input[type=checkbox]').isChecked());
 if(shots)await creators.screenshot({path:shots+'/number-390.png'});await answer('승인');
 assert.equal((await saved('flixCreatorClaims','member')).state,'approved');assert.equal((await saved('flixCreatorRoles','member')).channelId,channelOf('s'));assert.equal((await saved('flixCreatorOutreach',channelOf('s'))).state,'agreed');assert.match((await saved('flixCreatorOutreach',channelOf('s'))).note,/lc=comment-0001/);assert.match(await row('s 제작자').textContent(),/영상 등록할 차례/);
 // Registered by the operator first: one email, then the answer. A refusal hides the works at once.
 await group('내가 먼저 등록').click();assert.match(creators.url(),/tab=mine/);await next('m 제작자').click();const mail=creators.locator('.roster-answer');await mail.waitFor();
 assert.match(await mail.textContent(),/유튜브 댓글로 올리지 마세요/);assert.match(await mail.getByLabel('보낼 내용').inputValue(),/^m 제작자님 안녕하세요[\s\S]*소개하고 있습니다/);assert.equal(await saved('flixCreatorOutreach',channelOf('m')),undefined,'opening the mail saves nothing');
 await mail.getByLabel('보낼 내용').fill('직접 고친 내용');const gmail=mail.getByRole('link',{name:/hello@example\.com · Gmail로 쓰기/});await gmail.evaluate(a=>{a.addEventListener('click',e=>e.preventDefault())});await gmail.click();
 const target=new URL(await gmail.getAttribute('href'));assert.deepEqual([target.host,target.searchParams.get('to'),target.searchParams.get('body')],['mail.google.com','hello@example.com','직접 고친 내용']);
 await answer('메일을 보냈어요');await row('m 제작자').getByText('답장 기다리는 중').waitFor();assert.deepEqual((r=>[r.state,r.method])(await saved('flixCreatorOutreach',channelOf('m'))),['sent','email']);
 await creators.evaluate(()=>{window.adminFixture.refuse='flixCreatorOutreach'});await next('m 제작자').click();await creators.locator('.roster-answer').getByRole('button',{name:'동의했어요',exact:true}).click();
 await creators.locator('.roster-answer-message').filter({hasText:'저장 권한'}).waitFor();assert.equal((await saved('flixCreatorOutreach',channelOf('m'))).state,'sent');await creators.evaluate(()=>{window.adminFixture.refuse=''});
 await answer('거절했어요');await row('m 제작자').waitFor({state:'detached'});assert.equal((await saved('flixCreatorOutreach',channelOf('m'))).state,'declined');
 assert.equal((await publicWorks()).find(w=>w.id==='mine').hidden,true);assert.equal((await saved('flixPublic','catalog')).revision,8);assert.equal((await saved('flixAutomation','catalogSignal')).revision,8);
 // A withdrawal made online waits for one button.
 await group('거절·철회').click();assert.match(await creators.locator('.roster-row').first().textContent(),/공개 중단할 차례/);await next('x 제작자').click();await creators.locator('#status').filter({hasText:'1개 숨김'}).waitFor();
 assert.ok((await saved('flixCreatorConsent',channelOf('x'))).processedAt);assert.equal((await publicWorks()).find(w=>w.id==='leaving').hidden,true);
 await creators.locator('.roster-rows').waitFor();await creators.getByLabel('제작자·작품 이름 찾기').fill('applied작품');assert.equal(await creators.locator('.roster-row').count(),1);await creators.close();
 // An application whose address names another channel can only be removed: nothing is opened, asked or approved.
 const forged=await openCreators({...sampleRecords(),flixCreatorClaims:{fake:{...sampleRecords().flixCreatorClaims.member,url:'https://www.youtube.com/@other'}}},{youtube}),suspect=forged.locator('.roster-row').filter({hasText:'주소를 확인할 수 없음'});
 assert.deepEqual(await suspect.locator('.roster-tool').allTextContents(),['제외']);await suspect.locator('.roster-tool').click();await suspect.waitFor({state:'detached'});assert.equal(await forged.evaluate(()=>window.adminFixture.records.flixCreatorClaims.fake.state),'declined');await forged.close();
 // Someone applied, but the creator answered no: the refusal closes the application, too.
 const refused=await openCreators(sampleRecords(),{youtube}),applicant=refused.locator('.roster-row').filter({hasText:'n 제작자'});
 await applicant.locator('[data-tool=answer]').click();await refused.locator('.roster-answer').getByRole('button',{name:'거절했어요',exact:true}).click();await applicant.waitFor({state:'detached'});
 assert.deepEqual(await refused.evaluate(()=>[window.adminFixture.records.flixSubmissions.second.status,window.adminFixture.records.flixSubmissions.first.status]),['declined','reviewed']);
 await refused.locator('[data-group=stopped]').click();assert.match(await applicant.textContent(),/거절·철회/);await refused.close();
 // The detailed record still opens from the row and the list is read again after saving.
 const details=await openCreators(sampleRecords(),{path:'?tab=done',youtube});await details.locator('[data-tool=record]').click();await details.getByRole('button',{name:'자세한 기록',exact:true}).click();
 await details.getByLabel('동의·거부 증빙 (댓글 주소 또는 실제 회신 내용, 개인정보 입력 금지)').fill('답글 주소 확인');await details.getByRole('button',{name:'연락 상태 저장',exact:true}).click();await details.locator('#status').filter({hasText:'연락 기록을 저장했습니다'}).waitFor();
 await details.locator('[data-tool=record]').click();assert.match(await details.locator('.roster-answer-past').textContent(),/답글 주소 확인$/);await details.close();
 // Links from other pages open one creator or one record list; without the public list nothing is guessed.
 // Removing a creator deletes the works for good, one creator at a time, and leaves the undo record.
 for(const width of [320,390,1280]){
  const page=await openCreators(answered,{width,path:'?tab=mine'}),target=page.locator('.roster-row').filter({hasText:'m 제작자'}),remove=target.getByRole('button',{name:'제거 · m 제작자',exact:true});
  await remove.evaluate(x=>x.scrollIntoView({block:'center'}));const box=await remove.boundingBox();assert.ok(box.height>=44&&box.width>=36,'remove touch size at '+width);
  const five=await target.locator('.roster-tool').evaluateAll(all=>all.map(x=>({label:x.textContent,top:x.getBoundingClientRect().top,fits:x.scrollWidth<=x.clientWidth&&x.lastElementChild.getBoundingClientRect().width<=x.clientWidth})));
  assert.deepEqual(five.map(x=>x.label),['이메일','인스타','답변 기록','영상 추가','채널','제거']);assert.equal(new Set(five.map(x=>x.top)).size,width>1000?1:2,'six buttons in even lines at '+width);assert.ok(five.every(x=>x.fits),'button labels fit at '+width+JSON.stringify(five));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));if(shots)await page.screenshot({path:shots+'/remove-'+width+'.png'});
  if(width===1280){page.removeAllListeners('dialog');page.once('dialog',d=>{assert.match(d.message(),/작품 1개를 홈페이지에서 삭제/);void d.dismiss()});await remove.click();assert.equal(await target.count(),1);page.on('dialog',d=>d.accept())}
  await remove.click();await target.waitFor({state:'detached'});
  const left=await page.evaluate(()=>window.adminFixture.records),items=JSON.parse(left.flixPublic.catalog.json);assert.deepEqual(items.map(w=>w.id),['work-r','work-w','work-q']);
  assert.deepEqual(left.flixAutomation.curation.excluded,['work-m00000']);assert.equal(left.flixCreatorOutreach[channelOf('m')].state,'closed');assert.equal(Object.values(left.flixOperations)[0].kind,'delete');await page.close();
 }
// Asking first: one pasted address leads to the notice, and nothing becomes public.
 for(const width of [320,390,1280]){
  const records=structuredClone(answered);records.flixCreatorOutreach[channelOf('g')]={name:'g 제작자',state:'closed',method:'other',note:'운영자가 목록에서 제거 · 작품 1개 삭제',sentAt:before,updatedAt:before,promoPostedAt:null};
  records.flixCreatorChannels[channelOf('g')]={name:'g 제작자',url:'https://www.youtube.com/channel/'+channelOf('g'),ownerUid:'',updatedAt:before};
  records.flixCreatorChannels[channelOf('z')]={name:'z 제작자',url:'https://www.youtube.com/channel/'+channelOf('z'),ownerUid:'',updatedAt:before};records.flixCreatorOutreach[channelOf('z')]={name:'z 제작자',state:'declined',method:'channel',note:'거절',sentAt:before,updatedAt:before,promoPostedAt:null};
  const page=await openCreators(records,{width,path:'?tab=mine'}),dialog=page.locator('.roster-answer'),letter={value:'k'};
  await page.route('https://www.googleapis.com/youtube/v3/videos?**',r=>r.fulfill({json:{items:[{id:'askfirst001',snippet:{title:'아직 등록하지 않은 영상',channelId:channelOf(letter.value),channelTitle:letter.value+' 제작자'}}]}}));
  const catalog=await page.evaluate(()=>window.adminFixture.records.flixPublic.catalog.json);
  const lookup=async()=>{await page.getByRole('button',{name:'먼저 요청하기',exact:true}).click();await dialog.getByLabel('유튜브 영상이나 채널 주소').fill('https://youtu.be/askfirst001');await dialog.getByLabel('유튜브 영상이나 채널 주소').press('Enter');await dialog.locator('.roster-invite-name').waitFor()};
  if(shots)await page.screenshot({path:shots+'/invite-list-'+width+'.png'});
  letter.value='z';await lookup();assert.match(await dialog.textContent(),/다시 요청하지 마세요/);assert.equal(await dialog.getByRole('button',{name:'이메일 준비하기',exact:true}).count(),0);await dialog.getByRole('button',{name:'닫기',exact:true}).click();
  letter.value='w';await lookup();assert.match(await dialog.textContent(),/이미 목록에 있는 제작자입니다. 지금 상태: 소개를 알릴 차례/);await dialog.getByRole('button',{name:'목록에서 보기',exact:true}).click();assert.deepEqual(await page.locator('.roster-row h3').allTextContents(),['w 제작자']);
  letter.value='k';await lookup();assert.ok(await page.evaluate(()=>{const d=document.querySelector('.roster-answer');return d.scrollWidth<=d.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1}),'ask-first dialog fits at '+width);if(shots)await page.screenshot({path:shots+'/invite-'+width+'.png'});
  assert.equal(await page.evaluate(id=>window.adminFixture.records.flixCreatorChannels[id],channelOf('k')),undefined,'finding a creator saves nothing');
  // A refusal that arrives while the dialog is open still stops the notice.
  await page.evaluate(id=>{window.adminFixture.records.flixCreatorConsent[id]={channelId:id,uid:'x',name:'k 제작자',state:'withdrawn',termsVersion:1,agreedAt:{ts:1},updatedAt:{ts:1},processedAt:{ts:1}}},channelOf('k'));
  await dialog.getByRole('button',{name:'이메일 준비하기',exact:true}).click();await page.locator('#status').filter({hasText:'다시 요청하지 마세요'}).waitFor();await dialog.waitFor({state:'detached'});
  assert.equal(await page.evaluate(id=>window.adminFixture.records.flixCreatorChannels[id],channelOf('k')),undefined);
  await page.evaluate(id=>{delete window.adminFixture.records.flixCreatorConsent[id]},channelOf('k'));await page.reload();await page.locator('.roster-rows').first().waitFor();letter.value='k';await lookup();
  for(const l of ['k','g']){
   if(l==='g'){letter.value='g';await lookup();assert.match(await dialog.textContent(),/전에 목록에서 제거한 제작자/)}
   await dialog.getByRole('button',{name:'이메일 준비하기',exact:true}).click();await dialog.getByLabel('보낼 내용').waitFor();assert.match(await dialog.getByLabel('보낼 내용').inputValue(),/소개하고자 합니다/);
   assert.ok((await dialog.getByRole('link',{name:'채널 정보에서 이메일 찾기'}).getAttribute('href')).endsWith(channelOf(l)+'/about'));assert.equal(await page.evaluate(id=>window.adminFixture.records.flixCreatorChannels[id]?.ownerUid,channelOf('k')),l==='k'?undefined:'');
   for(const box of await dialog.locator('button:visible,a.roster-open:visible').all())assert.ok((await box.boundingBox()).height>=44,'mail touch size at '+width);assert.ok(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1),'mail dialog fits at '+width);
   if(shots&&l==='k')await page.screenshot({path:shots+'/invited-'+width+'.png'});
   await dialog.getByRole('button',{name:'메일을 보냈어요',exact:true}).click();await page.locator('.roster-row').filter({hasText:l+' 제작자'}).getByText('답장 기다리는 중').waitFor();
   const record=await page.evaluate(id=>window.adminFixture.records.flixCreatorOutreach[id],channelOf(l));assert.deepEqual([record.state,record.method],['sent','email']);if(l==='g')assert.match(record.note,/제거.*\n다시 요청/);
  }
  // No public address: the creator moves to a list that needs nothing more, and the works stay.
  if(width===390){await page.getByLabel('제작자·작품 이름 찾기').fill('m 제작자');await page.locator('.roster-row [data-tool=ask]').click();await dialog.getByRole('button',{name:'이메일이 없어요 · 연락 안 함',exact:true}).click();await dialog.waitFor({state:'detached'});await page.getByLabel('제작자·작품 이름 찾기').fill('');await page.locator('.roster-parts button').filter({hasText:'연락 안 함'}).click();assert.deepEqual(await page.locator('.roster-row h3').allTextContents(),['m 제작자'])}
  assert.equal(await page.evaluate(()=>window.adminFixture.records.flixPublic.catalog.json),catalog,'asking never changes the public list');await page.close();
 }
 const single=await openCreators(sampleRecords(),{path:'?tab=channels&channel='+channelOf('d'),width:1280,youtube});
 assert.deepEqual(await single.locator('.roster-row h3').allTextContents(),['d 제작자']);const [name,side]=await single.evaluate(()=>['.roster-row h3','.roster-tools'].map(q=>document.querySelector(q).getBoundingClientRect().toJSON()));assert.ok(side.x>name.x+name.width&&side.y<name.y+name.height,'buttons sit beside the name on a wide screen');
 await single.getByRole('button',{name:'전체 제작자 보기',exact:true}).click();assert.doesNotMatch(single.url(),/channel=/);assert.ok(await single.locator('.roster-groups').isVisible());await single.close();
 const records=await openCreators(sampleRecords(),{path:'?tab=claims'});assert.equal(await records.locator('.roster-groups [data-group=applied]').getAttribute('aria-pressed'),'true');await records.close();
 const roles=await openCreators(sampleRecords(),{path:'?tab=roles'});assert.ok(await roles.locator('#creatorRecords').evaluate(x=>x.open&&x===x.parentElement.firstElementChild));assert.equal(await roles.locator('#creatorRecords .approval-list:visible h2').textContent(),'제작자 공간 권한');await roles.close();
 const offline=await openCreators(sampleRecords(),{offline:true});assert.match(await offline.locator('.roster').textContent(),/불러오지 못했습니다.*다시 불러오기/);assert.equal(await offline.locator('.roster-row').count(),0);await offline.close();

 // Removed planner files must not be present in the static hosting build.
 for(const path of ['planner/index.html','planner/app.js','planner-ui.js','planner-core.js','planner.css','production-calendar.js'])assert.equal(fs.existsSync(baseDir+'/creator-studio/'+path),false,path+' must not ship');
 assert.equal(await page.locator('a[href="/creator-studio/planner/"]').count(),0);
 assert.equal(errors.length,0,errors.join('; '));
 console.log('Creator directory, studio editor and approval layout passed at four widths (DOM fixtures; no production writes)');
}finally{await browser?.close();server.close()}
