// Presses the everyday administrator buttons on the real page with an in-memory database.
import assert from 'node:assert/strict';import {chromium} from 'playwright';
import {adminFixture,at,video} from './flix-admin-fixture.mjs';import {POLICY_VERSION} from './flix-discovery-policy.mjs';
const now=Date.now(),day=new Date(now+32400000).toISOString().slice(0,10),ch=c=>'UC'+c.repeat(22);
const work=(id,title,n,letter,extra={})=>({id,title,type:'드라마',genre:'판타지',description:'소개',language:'한국어',adminReviewed:true,automationLocked:true,addedAt:'2026-12-03',creator:title+' 제작',status:'연재 중',sourceChannelId:ch(letter),episodes:Array.from({length:n},(_,i)=>({number:i+1,start:0,duration:600,publishedAt:'2026-12-01',title:title+' '+(i+1)+'화',videoId:letter+'video'+String(i+1).padStart(5,'0')})),...extra});
const works=[work('work-gone','사라진 작품',2,'a'),work('work-part','일부 작품',3,'b'),work('work-live','멀쩡한 작품',2,'c'),work('work-auto','자동 숨김 작품',1,'d',{hidden:true})];
const pick=(id,title,letter)=>({videoId:id,title,channelId:ch(letter),creator:title.slice(0,2)+' 채널',duration:'PT12M',recommendationReason:'1화부터 시청 가능'});
const picks=[pick('pickvideo01','달빛 여관 1화','e'),pick('pickvideo02','마지막 등대 본편','f'),pick('pickvideo03','고양이 탐정 1화','g')];
const down=(videoId,reason)=>({videoId,available:false,reason,checkedAt:new Date(now).toISOString()});
const seed={'admins/owner':{enabled:true},'flixPublic/catalog':{json:JSON.stringify(works),revision:7},'flixAutomation/curation':{excluded:[],held:[],trusted:[]},
 'flixAutomation/report':{policyVersion:POLICY_VERSION,state:'ok',checkedAt:at(now),healthAt:at(now),
  health:JSON.stringify([down('avideo00001','비공개 영상'),down('avideo00002','비공개 영상'),{videoId:'bvideo00001',available:true},down('bvideo00002','영상 없음'),{videoId:'bvideo00003',available:true},{videoId:'cvideo00001',available:true},{videoId:'cvideo00002',available:true}]),
  review:JSON.stringify(picks),dailyDiscoveryState:JSON.stringify({day,status:'ok'}),episodeUpdates:'[]',episodeUpdateState:'{}',members:{total:12,week:3,at:now},
  unavailableHeld:JSON.stringify({'work-auto':{at:now,key:ch('d')+' dvideo00001'}})},
 'flixSubmissions/one':{kind:'suggestion',status:'pending',videoId:'tipvideo001',createdAt:at(now)}};
const videos=[...picks.map(p=>video(p.videoId,p.title,p.channelId,p.creator)),video('pickvideo1b','달빛 여관 2화',ch('e'),'달빛 채널'),video('kvideo00005','[별빛서원 EP.05-07] 완결 이야기',ch('k'),'별빛서원 제작'),video('tipvideo001','이용자가 알려준 영상 1화',ch('h'),'추천 채널')];
const fx=await adminFixture({videos}),browser=await chromium.launch({headless:true});
try{
 for(const width of [390,1366]){
  const page=await fx.open(browser,seed,{viewport:{width,height:844}}),errors=[],asked=[];page.on('pageerror',e=>errors.push(e.message));
  let answer=true;page.on('dialog',d=>{asked.push(d.message());return answer?d.accept():d.dismiss()});
  const stored=()=>page.evaluate(()=>{const d=window.__db.get('flixPublic/catalog');return {revision:d.revision,hidden:JSON.parse(d.json).filter(w=>w.hidden).map(w=>w.id)}});
  const saved=revision=>page.waitForFunction(r=>window.__db.get('flixPublic/catalog').revision===r,revision);
  const wide=()=>page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
  const go=panel=>page.evaluate(p=>document.dispatchEvent(new CustomEvent('studio-panel',{detail:p})),panel);
  // Member totals come from the report; no member list or address is shown.
  await go('stats');await page.waitForFunction(()=>document.getElementById('statMembers').textContent==='12명');assert.ok(await page.locator('#statMembers').isVisible());
  assert.equal(await page.locator('#statMembersNew').textContent(),'3명');assert.match(await page.locator('#membersStatus').textContent(),/운영자 포함/);assert.ok(await wide()<=0,'statistics must fit '+width);
  if(process.env.TOOL_SHOTS)await page.locator('#viewerDashboard').screenshot({path:process.env.TOOL_SHOTS+'/members-'+width+'.png'});
  await go('overview');
  // Unplayable works: the reason and every action are on the to-do screen.
  const card=page.locator('.daily-grid>button',{hasText:'재생 안 되는 작품'});await card.waitFor();assert.match(await card.textContent(),/2$/);
  assert.ok(await page.locator('#healthBox').isHidden());await card.click();
  const gone=page.locator('#healthList article',{hasText:'사라진 작품'}),part=page.locator('#healthList article',{hasText:'일부 작품'});
  assert.match(await gone.textContent(),/전체 2편.*비공개 영상/s);assert.match(await part.textContent(),/2화.*영상 없음/s);assert.ok(await wide()<=0,'to-do list must fit '+width);
  // Declining the question changes nothing; accepting hides the work at once, and it can be opened again.
  answer=false;await gone.locator('button',{hasText:'숨기기'}).click();await page.waitForTimeout(150);assert.deepEqual(await stored(),{revision:7,hidden:['work-auto']});
  answer=true;const before=asked.length;await gone.locator('button',{hasText:'숨기기'}).click();await saved(8);
  assert.equal(asked.length,before+1,'one question only');assert.deepEqual((await stored()).hidden.sort(),['work-auto','work-gone']);
  await gone.waitFor({state:'detached'});await page.waitForFunction(()=>/1$/.test([...document.querySelectorAll('.daily-grid>button')].find(b=>b.textContent.includes('재생 안 되는'))?.textContent));
  assert.ok(await page.locator('#dailyBoard').isVisible(),'stay on the to-do screen');
  await page.evaluate(async()=>(await import('/admin/admin.js')).selectWorkForEditing('work-gone'));await go('works');
  assert.equal(await page.locator('#workToggleHidden').textContent(),'다시 공개');await page.locator('#workToggleHidden').click();await saved(9);assert.deepEqual((await stored()).hidden,['work-auto']);
  // Works the site hid by itself are listed with the promise to reopen them.
  await go('ops');assert.match(await page.locator('#autoHidden').textContent(),/자동 숨김 작품/);assert.ok(await wide()<=0);
  // Daily picks: skip one, register another from the same card.
  await go('overview');assert.equal(await page.locator('.pick-card').count(),3);
  await page.locator('.pick-card',{hasText:'마지막 등대'}).locator('button',{hasText:'추천 안 함'}).click();
  await page.waitForFunction(()=>document.querySelectorAll('.pick-card').length===2);
  assert.deepEqual(await page.evaluate(()=>window.__db.get('flixAutomation/curation').held),['pickvideo02']);
  await page.locator('.pick-card',{hasText:'달빛 여관'}).locator('button',{hasText:'등록하기'}).click();
  await page.waitForFunction(()=>document.querySelector('#creatorEpisodeDrop')?.textContent.includes('달빛 여관 1화'));
  assert.ok(await page.locator('section[data-studio-panel=links]').first().isVisible());assert.ok(await wide()<=0);
  // A viewer's suggestion leads to the same registration screen.
  await go('intake');await page.locator('#intakeReload').click();await page.locator('#intakeList article button',{hasText:'등록하기'}).click();
  await page.waitForFunction(()=>document.querySelector('#creatorEpisodeDrop')?.textContent.includes('이용자가 알려준 영상'));
  assert.deepEqual(errors,[]);await page.close();
 }
 // After approving a creator, the registration screen opens with the applied video already picked.
 const chosen=await fx.open(browser,{...seed,['flixCreatorChannels/'+ch('e')]:{name:'달빛 채널',url:'https://www.youtube.com/channel/'+ch('e'),ownerUid:'maker',updatedAt:at(now)}},{viewport:{width:390,height:844},search:'?channel='+ch('e')+'&pick=pickvideo1b'});
 await chosen.waitForFunction(()=>document.querySelector('#creatorEpisodeDrop')?.textContent.includes('달빛 여관 2화'));assert.ok(await chosen.locator('section[data-studio-panel=links]').first().isVisible());assert.doesNotMatch(chosen.url(),/pick=|channel=/,'a reload must not pick again');if(process.env.TOOL_SHOTS)await chosen.screenshot({path:process.env.TOOL_SHOTS+'/pick-390.png'});await chosen.close();
 // A failed save must put the work back, never leave it looking hidden.
 const page=await fx.open(browser,seed,{viewport:{width:390,height:844}});page.on('dialog',d=>d.accept());
 await page.locator('.daily-grid>button',{hasText:'재생 안 되는 작품'}).click();await page.evaluate(()=>{window.__db.get('flixPublic/catalog').revision=99});
 await page.locator('#healthList article',{hasText:'사라진 작품'}).locator('button',{hasText:'숨기기'}).click();await page.waitForTimeout(400);
 assert.ok(await page.evaluate(async()=>{const a=await import('/admin/admin.js');return !a.hasCatalogChanges()&&!a.getOnlineCatalog().find(w=>w.id==='work-gone').hidden}));
 assert.ok(await page.locator('#healthList article',{hasText:'사라진 작품'}).isVisible());
 // A creator who bundles episodes: the last video "EP.05-07" is added by its address alone and keeps the creator's numbers.
 const bundle=work('work-bundle','별빛서원',3,'k',{description:'소개',episodes:['EP.01] 대문','EP.02] 첫 수업','EP.03-04] 격구전'].map((t,i)=>({number:i+1,start:0,duration:600,publishedAt:'2026-12-01',title:'[별빛서원 '+t,videoId:'kvideo0000'+(i+1)}))});
 const b=await fx.open(browser,{...seed,'flixPublic/catalog':{json:JSON.stringify([bundle]),revision:7}},{viewport:{width:390,height:844}}),bundled=[];b.on('pageerror',e=>bundled.push(e.message));b.on('dialog',d=>d.accept());
 await b.evaluate(async()=>{(await import('/admin/admin.js')).selectWorkForEditing('work-bundle');document.dispatchEvent(new CustomEvent('studio-panel',{detail:'works'}))});
 assert.match(await b.locator('#quickEpisodeContext').textContent(),/다음 5회$/);assert.equal(await b.evaluate(async()=>(await import('/admin/admin.js')).hasEditorChanges()),false,'opening changes nothing');
 assert.deepEqual(await b.locator('#episodes [data-field=sourceNumber]').evaluateAll(x=>x.map(i=>i.value)),['','','']);
 await b.locator('#quickEpisodeLinks').fill('https://youtu.be/kvideo00005');await b.locator('#quickEpisodeAdd').click();await b.waitForFunction(()=>window.__db.get('flixPublic/catalog').revision===8);
 const list=await b.evaluate(()=>JSON.parse(window.__db.get('flixPublic/catalog').json)[0].episodes.map(e=>[e.number,e.sourceNumber??null,e.title]));
 assert.deepEqual(list.at(-1),[4,5,'[별빛서원 EP.05-07] 완결 이야기']);assert.equal(list.length,4);
 await b.waitForFunction(()=>/다음 8회$/.test(document.querySelector('#quickEpisodeContext').textContent));assert.match(await b.locator('#episodes').textContent(),/5~7화 · /);
 if(process.env.BUNDLE_SHOTS)await b.screenshot({path:process.env.BUNDLE_SHOTS+'/admin.png',fullPage:false});
 assert.deepEqual(bundled,[]);await b.close();
 console.log('Everyday administrator actions passed on phone and desktop');
}finally{await browser.close();await fx.close()}
