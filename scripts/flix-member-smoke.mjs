import {chromium} from 'playwright';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const server=http.createServer((req,res)=>{const u=new URL(req.url,'http://localhost');const p=path.join('dist-public',u.pathname.endsWith('/')?u.pathname+'index.html':u.pathname);try{res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.json')?'application/json':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':p.endsWith('.png')?'image/png':'text/html');res.end(fs.readFileSync(p))}catch{res.statusCode=404;res.end()}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
try{
 browser=await chromium.launch();const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];await page.addInitScript(()=>localStorage.setItem('sosoking.flix.policyConsent','2026-11-30-v1'));page.on('pageerror',e=>errors.push(e.message));
 const base='http://127.0.0.1:'+server.address().port;
 await page.route('https://i.ytimg.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#333"/></svg>'}));
 // First test the actual bundled adapter: missing configuration cannot stop guest viewing.
 await page.goto(base);await page.locator('#hero').waitFor({state:'visible'});await page.locator('#memberAccount').click();
 await page.waitForFunction(()=>document.querySelector('#memberStatus').textContent.includes('준비하지 못했습니다'));
 assert.ok(await page.locator('#memberGoogle').isDisabled());await page.locator('#memberClose').click();
 assert.ok(await page.locator('#hero').isVisible());
 // Creator directory search and one-row detail actions use the existing catalog.
 await page.locator('#mainNav [data-tab=browse]').click();await page.locator('#workViews [data-tab=creator]').click();
 await page.locator('.creator-directory-row').first().waitFor();
 const name=await page.locator('.creator-directory-name strong').first().textContent();
 const search=page.getByRole('searchbox',{name:'제작자명 또는 작품명 검색'});
 await search.fill('no-matching-creator-xyz');assert.equal(await page.locator('.creator-directory-row:visible').count(),0);
 await search.fill(name);assert.ok(await page.locator('.creator-directory-row:visible').count()>0);
 assert.equal(await page.locator('.creator-directory-row a[href*="tab=consent"]').count(),0,'rows only open the creator');
 await page.locator('.creator-directory-row:visible .creator-directory-name').first().click();
 await page.locator('.creator-icon-actions').waitFor();const rights=page.locator('a[href*="tab=consent"]:visible').first();assert.ok(await rights.isVisible());assert.match(await rights.getAttribute('href'),/^\/creator-studio\/approval\/\?tab=consent/);
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});const rects=await page.locator('.creator-icon-actions').evaluate(el=>[...el.children].map(b=>{const r=b.getBoundingClientRect();return {top:r.top,right:r.right,left:r.left,height:r.height}}));assert.ok(rects.length>=4&&rects.every((r,i)=>Math.abs(r.top-rects[0].top)<=1&&r.height>=44&&r.right<=width+1&&(!i||r.left>=rects[i-1].right-1)),JSON.stringify(rects));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
 await page.getByRole('searchbox',{name:'이 제작자의 작품 검색'}).fill('no-matching-work-xyz');assert.equal(await page.locator('.creator-work-results .work').count(),0);
 await page.getByRole('searchbox',{name:'이 제작자의 작품 검색'}).fill('');assert.ok(await page.locator('.creator-work-results .work').count()>0);
 await page.setViewportSize({width:390,height:844});await page.goto(base);await page.locator('#hero').waitFor({state:'visible'});
 // Mock only Firebase authentication; never create a real account. Like the real code, it leaves Firebase's browser database.
 await page.route('**/member-auth.js',r=>r.fulfill({contentType:'text/javascript',body:`export async function connectMember(onChange){indexedDB.open('firebaseLocalStorageDb');window.mockMemberChange=onChange;onChange(null);return {async signIn(){if(window.blockMember){const e=new Error();e.code='auth/popup-blocked';throw e}if(window.adminMember){onChange({name:'관리자',admin:true});return {admin:true}}onChange({name:'테스트 Google 프로필',photo:'https://lh3.googleusercontent.com/test-photo'});return {admin:false}},async signOut(){onChange(null)},async saveLibrary(){},async loadLibrary(){return null},async deleteLibrary(){}}}`}));
 await page.route('https://lh3.googleusercontent.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96"><rect width="96" height="96" fill="#78aaee"/></svg>'}));
 await page.reload();await page.locator('#hero').waitFor({state:'visible'});
 await page.locator('#memberAccount').click();await page.waitForFunction(()=>!document.querySelector('#memberGoogle').disabled);
 assert.equal(await page.locator('#memberDialog input[type=password],#memberDialog input[type=email]').count(),0);
 await page.evaluate(()=>window.blockMember=true);await page.locator('#memberGoogle').click();await page.waitForFunction(()=>document.querySelector('#memberStatus').textContent.includes('팝업 차단'));
 await page.evaluate(()=>window.blockMember=false);await page.locator('#memberGoogle').click();await page.locator('#memberLargeAvatar').waitFor({state:'visible'});
 assert.equal(await page.locator('#memberName').textContent(),'테스트 Google 프로필');assert.ok(await page.locator('#memberGoogle').isHidden());assert.ok(await page.locator('#memberAdmin').isHidden());assert.equal(new URL(page.url()).pathname,'/');
 await page.locator('#memberClose').click();await page.locator('#memberAvatar').waitFor({state:'visible'});
 assert.equal(await page.locator('#memberAvatar').getAttribute('src'),'https://lh3.googleusercontent.com/test-photo');assert.ok(await page.locator('#memberLabel').isHidden());assert.equal(await page.locator('#memberAccount').getAttribute('data-signed-in'),'true');
 for(const [width,height] of [[320,700],[390,844],[844,390],[1280,800]]){
  await page.setViewportSize({width,height});const g=await page.locator('#memberAccount').evaluate(el=>{const r=el.getBoundingClientRect();return {left:r.left,right:r.right,width:innerWidth,scroll:document.documentElement.scrollWidth}});assert.ok(g.left>=0&&g.right<=g.width+1&&g.scroll<=g.width+1,JSON.stringify(g));
  await page.locator('#memberAccount').click();
  await page.locator('#memberLogout').waitFor({state:'visible'});
  const layout=await page.locator('#memberDialog').evaluate(d=>{
   const rect2=q=>{const r=document.querySelector(q).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}},rect=id=>rect2('#'+id);
   return {dialog:rect('memberDialog'),creator:rect2('.member-creator-link'),logout:rect('memberLogout'),close:rect('memberClose'),avatar:rect('memberLargeAvatar'),viewport:innerHeight,width:innerWidth,scrollTop:d.scrollTop,scrollWidth:d.scrollWidth,clientWidth:d.clientWidth,focused:document.activeElement?.id};
  });
  assert.ok(layout.dialog.top>=0&&layout.dialog.bottom<=layout.viewport+1&&layout.dialog.left>=0&&layout.dialog.right<=layout.width+1,JSON.stringify(layout));
  assert.ok(layout.scrollTop<=1&&layout.scrollWidth<=layout.clientWidth+1&&layout.close.top>=layout.dialog.top&&layout.avatar.top>=layout.dialog.top,JSON.stringify(layout));
  assert.ok([layout.creator,layout.logout,layout.close].every(r=>r.height>=44),JSON.stringify(layout));
  await page.locator('#memberLogout').scrollIntoViewIfNeeded();
  assert.ok(await page.locator('#memberLogout').isVisible());
  await page.locator('#memberClose').click();

 }
 await page.route('https://www.youtube.com/iframe_api',r=>r.fulfill({contentType:'application/javascript',body:'window.YT={PlayerState:{PLAYING:1,PAUSED:2,ENDED:0},Player:class{constructor(id,o){this.o=o;setTimeout(()=>o.events.onReady(),0)}getCurrentTime(){return 0}getDuration(){return 1000}getPlayerState(){return 2}destroy(){}}};window.onYouTubeIframeAPIReady();'}));
 await page.getByRole('button',{name:/서초동 24시 바로 시청/}).click();
 assert.ok(await page.locator('#quickEditWork').isHidden(),'normal members cannot edit');
 await page.evaluate(()=>window.mockMemberChange(null));
 assert.ok(await page.locator('#quickEditWork').isHidden(),'guests cannot edit');
 await page.evaluate(()=>window.mockMemberChange({name:'일반 회원',admin:'true'}));
 assert.ok(await page.locator('#quickEditWork').isHidden(),'unverified admin flag cannot expose editor');
 await page.evaluate(()=>window.mockMemberChange({name:'테스트 Google 프로필'}));
 // A visitor without an account is led to the login instead of a dead button.
 assert.ok(await page.locator('#ratingLoad').evaluate(b=>!b.disabled&&b.textContent.includes('평가')||b.textContent==='평점 보기'));
 // Exercise the exact rating card layout independent of live Firestore ratings.
 await page.evaluate(()=>{document.querySelector('#workRating').hidden=false;document.querySelector('#ratingForm').hidden=false;document.querySelector('#ratingValue').textContent='5.0 / 5 · 1명';document.querySelector('#ratingStatus').textContent='평점을 저장했습니다.'});
 // Five rows of five stars: a tap fills the stars up to that score, and the arrow keys work too.
 assert.deepEqual(await page.locator('#ratingFields legend').evaluateAll(n=>n.map(e=>e.firstChild.textContent)),['스토리','영상미','작품성','완성도','재미']);
 await page.locator('input[name="rating-story"][value="4"]').check();await page.locator('input[name="rating-visual"][value="2"]').check();await page.keyboard.press('ArrowRight');
 const gold=await page.locator('#ratingFields fieldset').evaluateAll(rows=>rows.map(r=>[...r.querySelectorAll('span')].filter(s=>getComputedStyle(s).color==='rgb(239, 189, 97)').length));assert.deepEqual(gold,[4,3,0,0,0]);
 assert.equal(await page.locator('#ratingForm').evaluate(f=>f.checkValidity()),false,'every part needs a score');
 for(const width of [320,360,390,768,1280]){
  await page.setViewportSize({width,height:844});
  const layout=await page.locator('#watchActionsRow').evaluate(row=>{const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {row:rect('watchActionsRow'),card:rect('workRating'),parts:[...row.querySelectorAll('.rating-stars')].map(g=>[...g.children].map(e=>{const r=e.getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}})),names:[...row.querySelectorAll('legend')].map(e=>e.getBoundingClientRect().right),load:rect('ratingLoad'),submit:rect('ratingSubmit'),remove:rect('ratingRemove'),social:rect('ytSocial'),report:rect('reportPanel'),overflow:document.documentElement.scrollWidth>innerWidth+1}});
  assert.ok(!layout.overflow&&layout.parts.length===5&&layout.parts.every((stars,i)=>stars.length===5&&stars.every((r,n)=>r.height>=44&&r.width>=30&&r.right<=layout.card.right&&Math.abs(r.top-stars[0].top)<=1&&r.left>=(n?stars[n-1].right-1:layout.names[i]-1))),'five stars share one line per part at '+width+JSON.stringify(layout));
  const lowest=Math.max(...layout.parts.map(stars=>stars[0].bottom));
  assert.ok([layout.load,layout.submit,layout.remove].every(r=>r.height>=44&&r.right<=layout.card.right)&&layout.submit.right<=layout.remove.left+1&&layout.submit.top>=lowest-1,JSON.stringify(layout));
  assert.ok(Math.abs(layout.card.width-layout.row.width)<=1&&layout.row.bottom<=layout.social.top+1&&layout.social.bottom<=layout.report.top+1,JSON.stringify(layout));
  if(process.env.TOOL_SHOTS&&[320,390,1280].includes(width))await page.locator('#workRating').screenshot({path:process.env.TOOL_SHOTS+'/rating-'+width+'.png'});
 }
 await page.setViewportSize({width:1280,height:800});

 // Viewers get a quiet line; only the approval record turns the account into a creator.
 const link=page.locator('#memberCreatorLink');
 assert.equal(await link.textContent(),'제작자이신가요? 채널 연결하기');assert.equal(await page.locator('#memberCreator').getAttribute('hidden'),'');
 await page.evaluate(()=>window.mockMemberChange({name:'꾸민 회원',creator:true}));assert.equal(await page.locator('#memberAccount').getAttribute('data-creator'),'false');
 const channel='아주 긴 이름의 인공지능 영화 제작 채널 <b>스튜디오</b>';
 await page.evaluate(name=>window.mockMemberChange({name:'테스트 제작자',creator:{name}}),channel);
 for(const width of [320,390,768,1100,1280]){
  await page.setViewportSize({width,height:844});
  const bar=await page.evaluate(()=>{const r=q=>{const b=document.querySelector(q).getBoundingClientRect();return {left:b.left,right:b.right,width:b.width,height:b.height}};return {account:r('#memberAccount'),label:r('#memberLabel'),scroll:document.documentElement.scrollWidth,inner:innerWidth}});
  assert.ok(bar.account.right<=bar.inner+1&&bar.scroll<=bar.inner+1&&bar.account.height>=44&&(width<1100||bar.label.width>0),JSON.stringify(bar));
  await page.locator('#memberAccount').click();await link.waitFor();
  assert.equal(await link.textContent(),'내 작품 관리');assert.equal(await link.getAttribute('href'),'/creator-studio/approval/');assert.equal(await page.locator('#memberCreator').textContent(),'제작자 '+channel);
  const box=await page.evaluate(()=>{const d=document.querySelector('#memberDialog'),a=document.querySelector('#memberCreatorLink').getBoundingClientRect(),out=document.querySelector('#memberLogout').getBoundingClientRect();return {over:d.scrollWidth>d.clientWidth+1,link:a.height,first:a.bottom<=out.top}});
  assert.ok(!box.over&&box.link>=44&&box.first,JSON.stringify(box));
  if(process.env.MEMBER_SHOTS)await page.screenshot({path:process.env.MEMBER_SHOTS+'/creator-'+width+'.png'});
  await page.locator('#memberClose').click();
 }
 await page.evaluate(()=>window.mockMemberChange({name:'테스트 시청자'}));await page.setViewportSize({width:390,height:844});await page.locator('#memberAccount').click();await link.waitFor();assert.ok((await link.boundingBox()).height>=44);assert.ok(await page.locator('#memberCreator').isHidden(),'the badge leaves with the creator account');
 if(process.env.MEMBER_SHOTS)await page.screenshot({path:process.env.MEMBER_SHOTS+'/viewer-390.png'});
 await page.locator('#memberClose').click();await page.setViewportSize({width:1280,height:800});

 await page.evaluate(()=>window.mockMemberChange({name:'관리자',admin:true}));
 assert.ok(await page.locator('#quickEditWork').isVisible());assert.equal(await page.locator('#quickEditWork').getAttribute('href'),'/admin/?work=seocho-24','the operator edits in one place');
 await page.evaluate(()=>window.mockMemberChange(null));
 assert.ok(await page.locator('#quickEditWork').isHidden(),'logout hides the edit link immediately');
 await page.locator('#back').click();
 await page.evaluate(()=>window.mockMemberChange({name:'사진 없는 계정',photo:'https://googleusercontent.com.evil.invalid/photo'}));
 assert.ok(await page.locator('#memberAvatar').isHidden());assert.ok(await page.locator('#memberIcon').isVisible());assert.equal(await page.locator('#memberAvatar').getAttribute('src'),null);
 await page.locator('#memberAccount').click();await Promise.all([page.waitForEvent('framenavigated',f=>f===page.mainFrame()&&f.url()===base+'/'),page.locator('#memberLogout').click()]);await page.locator('#memberDialog').waitFor({state:'hidden'});await page.locator('#hero').waitFor({state:'visible'});await page.waitForFunction(()=>typeof window.mockMemberChange==='function'&&!document.querySelector('#memberGoogle').disabled);
 assert.equal(await page.locator('#memberLabel').textContent(),'로그인');assert.ok(await page.locator('#hero').isVisible());assert.equal(errors.length,0,errors.join('; '));await page.locator('#memberAccount').click();await page.evaluate(()=>window.adminMember=true);await Promise.all([page.waitForURL('**/admin/'),page.locator('#memberGoogle').click()]);assert.equal(new URL(page.url()).pathname,'/admin/');console.log('Google-only optional member UI passed: guest viewing, configuration failure, popup error, avatar, mobile layout, safe fallback and logout (mock auth)');
}finally{await browser?.close();server.close()}
