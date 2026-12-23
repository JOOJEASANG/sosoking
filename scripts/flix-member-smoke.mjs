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
 await page.locator('#quickTools [data-tab="creator"]').click();
 await page.locator('.creator-directory-row').first().waitFor();
 const name=await page.locator('.creator-directory-name strong').first().textContent();
 const search=page.getByRole('searchbox',{name:'제작자명 또는 작품명 검색'});
 await search.fill('no-matching-creator-xyz');assert.equal(await page.locator('.creator-directory-row:visible').count(),0);
 await search.fill(name);assert.ok(await page.locator('.creator-directory-row:visible').count()>0);
 const rights=page.locator('.creator-directory-row:visible a[href*="tab=consent"]').first();assert.ok(await rights.isVisible());assert.match(await rights.getAttribute('href'),/^\/creator-studio\/approval\/\?tab=consent/);
 await page.locator('.creator-directory-row:visible .creator-directory-name').first().click();
 await page.locator('.creator-icon-actions').waitFor();
 for(const width of [320,390,768,1280]){await page.setViewportSize({width,height:844});const rects=await page.locator('.creator-icon-actions').evaluate(el=>[...el.children].map(b=>{const r=b.getBoundingClientRect();return {top:r.top,right:r.right,left:r.left,height:r.height}}));assert.ok(rects.length>=4&&rects.every((r,i)=>Math.abs(r.top-rects[0].top)<=1&&r.height>=44&&r.right<=width+1&&(!i||r.left>=rects[i-1].right-1)),JSON.stringify(rects));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))}
 await page.getByRole('searchbox',{name:'이 제작자의 작품 검색'}).fill('no-matching-work-xyz');assert.equal(await page.locator('.creator-work-results .work').count(),0);
 await page.getByRole('searchbox',{name:'이 제작자의 작품 검색'}).fill('');assert.ok(await page.locator('.creator-work-results .work').count()>0);
 await page.setViewportSize({width:390,height:844});await page.goto(base);await page.locator('#hero').waitFor({state:'visible'});
 // Mock only Firebase authentication; never create a real account. Like the real code, it leaves Firebase's browser database.
 await page.route('**/member-auth.js',r=>r.fulfill({contentType:'text/javascript',body:`export async function connectMember(onChange){indexedDB.open('firebaseLocalStorageDb');window.mockMemberChange=onChange;onChange(null);return {async signIn(){if(window.blockMember){const e=new Error();e.code='auth/popup-blocked';throw e}if(window.adminMember){onChange({name:'관리자',admin:true});return {admin:true}}onChange({name:'테스트 Google 프로필',photo:'https://lh3.googleusercontent.com/test-photo'});return {admin:false}},async signOut(){onChange(null)},async saveLibrary(){},async loadLibrary(){return null},async deleteLibrary(){},async readWork(id){const items=await(await fetch('/catalog.json')).json();return items.find(w=>w.id===id)},async editWork(id,baseline,changes){window.testQuickEdit=changes;const items=await(await fetch('/catalog.json')).json();return items.map(w=>w.id===id?{...w,displayTitle:changes.displayTitle,episodes:w.episodes.map((e,i)=>({...e,displayTitle:changes.episodes[i].displayTitle}))}:w)}}}`}));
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
  await page.locator('#memberLibrary').waitFor({state:'visible'});
  const layout=await page.locator('#memberDialog').evaluate(d=>{
   const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};
   return {dialog:rect('memberDialog'),upload:rect('libraryUpload'),download:rect('libraryDownload'),remove:rect('libraryDelete'),logout:rect('memberLogout'),close:rect('memberClose'),avatar:rect('memberLargeAvatar'),viewport:innerHeight,width:innerWidth,scrollTop:d.scrollTop,scrollWidth:d.scrollWidth,clientWidth:d.clientWidth,focused:document.activeElement?.id};
  });
  assert.ok(layout.dialog.top>=0&&layout.dialog.bottom<=layout.viewport+1&&layout.dialog.left>=0&&layout.dialog.right<=layout.width+1,JSON.stringify(layout));
  assert.ok(layout.scrollTop<=1&&layout.scrollWidth<=layout.clientWidth+1&&layout.close.top>=layout.dialog.top&&layout.avatar.top>=layout.dialog.top,JSON.stringify(layout));
  assert.ok(Math.abs(layout.upload.width-layout.download.width)<=1&&Math.abs(layout.upload.top-layout.download.top)<=1&&layout.upload.right<=layout.download.left&&Math.abs(layout.remove.left-layout.upload.left)<=1&&Math.abs(layout.remove.right-layout.download.right)<=1,JSON.stringify(layout));
  assert.ok([layout.upload,layout.download,layout.remove,layout.logout,layout.close].every(r=>r.height>=44),JSON.stringify(layout));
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
 // Exercise the exact rating card layout independent of live Firestore ratings.
 await page.evaluate(()=>{document.querySelector('#workRating').hidden=false;document.querySelector('#ratingForm').hidden=false;document.querySelector('#ratingValue').textContent='5.0 / 5 · 1명';document.querySelector('#ratingStatus').textContent='평점을 저장했습니다.'});
 for(const width of [320,360,390,768,1280]){
  await page.setViewportSize({width,height:844});
  const layout=await page.locator('#workRating').evaluate(card=>{const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,height:r.height}};return {card:rect('workRating'),load:rect('ratingLoad'),score:rect('ratingScore'),submit:rect('ratingSubmit'),remove:rect('ratingRemove'),overflow:card.scrollWidth>card.clientWidth+1}});
  assert.ok(!layout.overflow&&layout.score.right<=layout.submit.left+1&&layout.submit.right<=layout.remove.left+1&&layout.remove.right<=layout.card.right&&Math.abs(layout.score.top-layout.submit.top)<=2&&Math.abs(layout.submit.top-layout.remove.top)<=2,JSON.stringify(layout));
  assert.ok([layout.load,layout.score,layout.submit,layout.remove].every(r=>r.height>=44),JSON.stringify(layout));
  const actions=await page.locator('#watchActionsRow').evaluate(row=>{const rect=id=>{const r=document.getElementById(id).getBoundingClientRect();return {left:r.left,right:r.right,top:r.top,bottom:r.bottom,width:r.width,height:r.height}};return {row:rect('watchActionsRow'),rating:rect('workRating'),original:rect('original'),social:rect('ytSocial'),report:rect('reportPanel'),overflow:row.scrollWidth>row.clientWidth+1}});
  assert.ok(!actions.overflow&&actions.original.height>=44&&actions.row.bottom<=actions.social.top+1&&actions.social.bottom<=actions.report.top+1,JSON.stringify(actions));
  if(actions.row.width>540){assert.ok(Math.abs(actions.rating.width/(actions.rating.width+actions.original.width)-0.7)<0.01&&actions.rating.right<actions.original.left,JSON.stringify(actions))}
  else{assert.ok(Math.abs(actions.rating.width-actions.row.width)<=1&&Math.abs(actions.original.width-actions.row.width)<=1&&actions.rating.bottom<=actions.original.top,JSON.stringify(actions))}
 }
 await page.setViewportSize({width:1280,height:800});

 await page.evaluate(()=>window.mockMemberChange({name:'관리자',admin:true}));
 await page.locator('#quickEditWork').click();
 await page.waitForFunction(()=>document.querySelector('#quickEditor').open&&!document.querySelector('#quickEditorSave').disabled);
 await page.evaluate(()=>window.mockMemberChange(null));
 assert.ok(await page.locator('#quickEditWork').isHidden(),'logout hides editor immediately');
 assert.ok(await page.locator('#quickEditor').isHidden(),'logout closes editor dialog');
 await page.evaluate(()=>window.mockMemberChange({name:'관리자',admin:true}));
 await page.locator('#quickEditWork').click();
 await page.waitForFunction(()=>document.querySelector('#quickEditor').open&&!document.querySelector('#quickEditorSave').disabled);
 const original=await page.locator('#originalVideoTitle').textContent();
 await page.locator('#quickEditor [name=displayTitle]').fill('짧은 작품 제목');
 const picker=page.locator('#quickClassification');
 while(await picker.locator('.class-selected button').count())await picker.locator('.class-selected button').first().click();
 for(const value of ['직접 입력 유형','직접 입력 장르']){
  await picker.locator('input').fill(value);
  await picker.locator('.class-new button').click();
 }
 assert.deepEqual(await picker.locator('.class-selected button').evaluateAll(list=>list.map(b=>b.dataset.label)),['직접 입력 유형','직접 입력 장르']);
 await page.locator('#quickEpisodes [name=epDisplay]').first().fill('첫 번째 회차');
 page.once('dialog',d=>d.accept());
 await page.locator('#quickEditorSave').click();
 await page.waitForFunction(()=>!document.querySelector('#quickEditor').open);
 assert.equal(await page.evaluate(()=>window.testQuickEdit.type),'직접 입력 유형');assert.match(await page.evaluate(()=>window.testQuickEdit.genre),/직접 입력 장르/);
 assert.match(await page.locator('#watchTitle').textContent(),/짧은 작품 제목/);
 assert.equal(await page.locator('#originalVideoTitle').textContent(),original);
 await page.locator('#back').click();
 await page.evaluate(()=>window.mockMemberChange({name:'사진 없는 계정',photo:'https://googleusercontent.com.evil.invalid/photo'}));
 assert.ok(await page.locator('#memberAvatar').isHidden());assert.ok(await page.locator('#memberIcon').isVisible());assert.equal(await page.locator('#memberAvatar').getAttribute('src'),null);
 await page.locator('#memberAccount').click();await Promise.all([page.waitForEvent('framenavigated',f=>f===page.mainFrame()&&f.url()===base+'/'),page.locator('#memberLogout').click()]);await page.locator('#memberDialog').waitFor({state:'hidden'});await page.locator('#hero').waitFor({state:'visible'});await page.waitForFunction(()=>typeof window.mockMemberChange==='function'&&!document.querySelector('#memberGoogle').disabled);
 assert.equal(await page.locator('#memberLabel').textContent(),'로그인');assert.ok(await page.locator('#hero').isVisible());assert.equal(errors.length,0,errors.join('; '));await page.locator('#memberAccount').click();await page.evaluate(()=>window.adminMember=true);await Promise.all([page.waitForURL('**/admin/'),page.locator('#memberGoogle').click()]);assert.equal(new URL(page.url()).pathname,'/admin/');console.log('Google-only optional member UI passed: guest viewing, configuration failure, popup error, avatar, mobile layout, safe fallback and logout (mock auth)');
}finally{await browser?.close();server.close()}
