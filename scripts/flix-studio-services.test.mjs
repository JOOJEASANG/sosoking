import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {removeUnusedPhotos} from './flix-cast-photo-cleanup.mjs';
import {fetchDocument} from './flix-public-documents.mjs';
import {castMax,castOf,castText,getStory,photoData,reviewedStory,socialUrl,storyText} from '../public/flix/creator-stories.js';
import {weeklyReports,weekStart,publishReports} from './flix-studio-reports.mjs';
import {dayOf,dayLabel} from './flix-stats-core.mjs';
import {checkRules,beforeCast,beforeConsentHandover} from './flix-rules-guard.mjs';
import {generateSeo} from './flix-seo.mjs';
const channel='UC'+'a'.repeat(22);
const work={id:'work-one',sourceChannelId:channel,title:'작품'};
const ticket={workId:work.id,kind:'story',channelId:channel,hook:'연말 한 편',point:'관전 포인트',body:'비공개 메모',reply:'답변',uid:'creator'};
const now=Date.parse('2026-12-12T01:00:00Z');
test('reviewed story is bound to a public work and only contains publishable fields',()=>{
 const story=reviewedStory(work,ticket,{pick:'month',reason:'선정 이유'},'',now);
 assert.equal(story.hook,ticket.hook);
 assert.ok(!('body' in story||'uid' in story||'reply' in story));
 for(const change of [{sourceChannelId:'different'},{hidden:true},{id:'another-work'}]){
  assert.throws(()=>reviewedStory({...work,...change},ticket,{}));
 }
 assert.throws(()=>reviewedStory(work,ticket,{pick:'award'}));
 assert.throws(()=>reviewedStory(work,{...ticket,kind:'other'},{}));
 assert.equal(getStory({...work,creatorStory:story},now).pick,'month');
 assert.equal(getStory({...work,creatorStory:story},Date.parse('2026-12-31T15:00:00Z')).pick,'');
 assert.equal(getStory({...work,sourceChannelId:'another',creatorStory:story}),null);
});
test('characters keep name, role and one line, within the limits, and only reach the public story once reviewed',()=>{
 assert.deepEqual(castOf('윤서|주인공|기억을 찾는 수사관\n도하||\n|이름 없음|버림'),[{name:'윤서',role:'주인공',about:'기억을 찾는 수사관'},{name:'도하',role:'',about:''}]);
 for(const bad of [undefined,null,'',7,['윤서'],'\n\n||'])assert.deepEqual(castOf(bad),[]);
 // A separator or a line break typed inside a value never creates another person.
 assert.equal(castText([{name:'가|나\n다',role:' 주 인공 ',about:'한\n줄'},{name:' ',role:'이름 없음'}]),'가 나 다|주 인공|한 줄');
 const full=castText(Array.from({length:9},()=>({name:'가'.repeat(30),role:'나'.repeat(30),about:'다'.repeat(90)})));
 assert.equal(castOf(full).length,castMax);assert.equal(full.length,617);assert.equal(storyText({cast:full}).cast,full);
 const story=reviewedStory(work,{...ticket,cast:'윤서|주인공|'},{},'',now);
 assert.equal(getStory({...work,creatorStory:story},now).cast,'윤서|주인공|');
 assert.equal(getStory({...work,creatorStory:{channelId:channel,hook:'예전 소개'}},now).cast,'');
});
test('photos follow the characters of a reviewed story and accept small JPEG data only',()=>{
 const id='9999999999999-'+'A'.repeat(20),named={...ticket,cast:'윤서||'},shown=(request,photos)=>getStory({...work,creatorStory:reviewedStory(work,request,{photos},'',now)},now).photos;
 assert.equal(shown(named,id),id);assert.equal(shown(ticket,id),'','no characters, no photos');assert.equal(shown(named,'../flixPublic/catalog'),'');
 // A request can never name another photo record by itself.
 assert.equal(shown({...named,photos:id}),'');
 assert.equal(photoData('data:image/jpeg;base64,AAAA=='),'data:image/jpeg;base64,AAAA==');
 for(const bad of ['https://example.com/a.jpg','data:image/svg+xml;base64,AAAA','data:text/html;base64,AAAA','data:image/jpeg;base64,AA"onerror',7,null])assert.equal(photoData(bad),'');
});
test('public photos are read from their own collection',async()=>{
 const name='projects/p/databases/(default)/documents/flixStudioPhotos/one',request=async(url,options)=>{assert.deepEqual(JSON.parse(options.body),{documents:[name]});return {ok:true,json:async()=>[{found:{name,fields:{photos:{arrayValue:{values:[{stringValue:'a'},{stringValue:''}]}}}}}]}};
 assert.deepEqual((await fetchDocument('p','one',{request,collection:'flixStudioPhotos'})).photos,['a','']);
});
test('unused photos are removed: declined, replaced and withdrawn ones, never open requests, current ones or fresh replacements',async()=>{
 const old=now-3*86400000,rows={open:[false,old],declined:[false,old],gone:[false,old],current:[true,old],hidden:[true,old],withdrawn:[true,old],replaced:[true,old],fresh:[true,now-3600000],busy:[false,old]},deleted=[];
 const story=(photos,change)=>({id:photos,sourceChannelId:channel,creatorStory:{photos},...change});
 const records={'flixPublic/catalog':{json:JSON.stringify([story('current'),story('hidden',{hidden:true}),story('withdrawn',{hidden:true,sourceChannelId:'left'}),{id:'plain'}])},'flixCreatorConsent/left':{state:'withdrawn'},'flixStudioRequests/open':{state:'reviewing'},'flixStudioRequests/declined':{state:'declined'},'flixStudioRequests/busy':{state:'declined'}};
 const docs=Object.entries(rows).map(([id,[open,at]])=>({id,data:()=>({public:open}),updateTime:{toMillis:()=>at},ref:{delete:async()=>{if(id==='busy')throw Object.assign(Error('changed'),{code:9});deleted.push(id)}}}));
 const db={collection:()=>({select(){return this},limit(){return this},get:async()=>({empty:!docs.length,docs})}),doc:key=>({get:async()=>({exists:!!records[key],data:()=>records[key]})})};
 assert.equal(await removeUnusedPhotos(db,now),4);assert.deepEqual(deleted.sort(),['declined','gone','replaced','withdrawn']);
 delete records['flixPublic/catalog'];await assert.rejects(removeUnusedPhotos(db,now),/catalogue/);
});
test('profile links retain only approved profile paths and drop query parameters',()=>{
 assert.equal(socialUrl('https://www.instagram.com/mychannel/?ref=tracking'),'https://www.instagram.com/mychannel/');
 for(const bad of ['http://x.com/profile','https://x.com.invalid/t','javascript:location.reload()','https://user@www.facebook.com/link','https://www.youtube.com/redirect?url=x'])assert.equal(socialUrl(bad),'');
});
const start=weekStart(dayOf(now));
const records=Array.from({length:5},(_,i)=>({uid:'user-'+i,workId:work.id,day:start,watchSeconds:60}));
test('Korean last complete week, view and answer thresholds, deduplication, no estimates from truncated input',()=>{
 assert.equal(dayLabel(start),'2026-11-30');
 assert.equal(weekStart(dayOf(Date.parse('2026-12-13T15:00:00Z'))),start+7);
 const week=Array.from({length:7},(_,i)=>records.map(x=>({...x,day:start+i}))).flat();
 const answers=records.map(x=>({...x,answer:'mood'}));
 const aggregate=(views,polls,partial=false)=>weeklyReports([work],views,polls,start,partial).get(channel);
 const report=aggregate([...week,...records.map(x=>({...x,day:start-7}))],[...answers,answers[0],{...answers[1],uid:'unknown'}]);
 const row=report.rows[0];
 assert.deepEqual(row.current,{count:5,seconds:2100,days:Array(7).fill(300)});
 assert.equal(row.previous.count,5);assert.equal(row.poll.mood,5);
 assert.ok(!JSON.stringify(report).includes('user-'));
 assert.deepEqual(aggregate(records.slice(1),answers).rows,[]);
 assert.equal(aggregate(records,answers.slice(1)).rows[0].poll,null);
 assert.deepEqual(aggregate(week,answers,true).rows,[]);
 assert.deepEqual(aggregate(records,answers).rows[0].current.days,[]);
 assert.equal(weeklyReports([{...work,hidden:true}],week,answers,start).size,0);
});
test('weekly worker writes only verified channels, skips repeats and aborts if catalog changes',async()=>{
 const state=new Map([['flixPublic/catalog',{revision:10,json:JSON.stringify([work,{...work,id:'second',sourceChannelId:'UC'+'c'.repeat(22)}])}]]);
 let reads=0;
 const db={doc:key=>({key,get:async()=>({ref:{key},data:()=>state.get(key)})}),
  collection:name=>({where(){return this},limit(){return this},async get(){reads++;const list=name==='flixCreatorRoles'?[{channelId:channel}]:name==='flixViewerWorkDays'?records:[];return {size:list.length,docs:list.map(item=>({data:()=>item}))}}}),
  runTransaction:async run=>run({get:async ref=>({data:()=>state.get(ref.key)}),set:(ref,data)=>state.set(ref.key,data)})};
 await publishReports(db,now);await publishReports(db,now);
 assert.equal(reads,4);assert.equal(state.get('flixStudioReports/'+channel).rows.length,1);
 assert.equal([...state.keys()].filter(k=>k.startsWith('flixStudioReports/')).length,1);
 state.delete('flixAutomation/studioWeek');
 db.runTransaction=async run=>run({get:async()=>({data:()=>({revision:11})}),set:()=>assert.fail('must not publish stale report')});
 await publishReports(db,now);
});
test('SEO uses confirmed compilations, unique synopsis and an external first action',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'studio-seo-'));
 try{
  fs.writeFileSync(path.join(dir,'index.html'),'<head></head><body><footer></footer></body>');
  const seed=JSON.parse(fs.readFileSync('public/flix/catalog.json'))[0];
  const w={...seed,...work,description:'내일의 기억이 담긴 편지',episodes:[
   {number:1,title:'1화 (전편)',videoId:'aaaaaaaaaaa',duration:120,externalOnly:true},
   {number:2,title:'1화 (후편)',videoId:'bbbbbbbbbbb',duration:180}]};
  for(const key of ['seriesTitle','season','finalEpisode','compilations','sourceSynopsis'])delete w[key];
  const urls=generateSeo(dir,[w]);
  assert.ok(!urls.includes('/binge/'));
  const read=suffix=>fs.readFileSync(path.join(dir,'works',w.id,suffix,'index.html'),'utf8');
  const content=read('').split('<body')[1].split('</body>')[0];
  assert.equal(content.split(w.description).length,2);
  const ep=read('episode/1');
  assert.match(ep,/YouTube에서 보기 · 1화/);assert.doesNotMatch(ep,/소소킹에서 1화 시청하기/);
  assert.match(read('episode/2'),/소소킹에서 2화 시청하기/);
  w.creatorStory=reviewedStory(w,{...ticket,hook:'<태그>',answer1:'<script>bad</script>',cast:'<b>윤서|주인공|기억을 찾는 <script>bad'},{pick:'award',reason:'기억에 남는 서사'});
  generateSeo(dir,[w]);assert.match(read(''),/소소킹 선정 우수작/);assert.match(read(''),/<h3>등장인물<\/h3><ul class="story-cast"><li><p><b>&lt;b&gt;윤서<\/b><span>주인공<\/span>/);assert.doesNotMatch(read(''),/<script>bad|비공개 메모/);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
test('migration requires exact studio changes and unchanged legacy rules',()=>{
 const rules=fs.readFileSync('firestore.rules','utf8').replace(/  \/\/ BEGIN DAILY NEW WORK BUDGET\n[\s\S]*?  \/\/ END DAILY NEW WORK BUDGET\n/,'').replace(fs.readFileSync('scripts/flix-genre-settings.rules','utf8'),'').replace(fs.readFileSync('scripts/flix-youtube-refresh.rules','utf8'),''),service=fs.readFileSync('scripts/flix-studio-services.rules','utf8');
 const old=beforeConsentHandover(beforeCast(rules)).replace(service,'').replace('&& validStudioExtras(d) && studioText(d.bio,1500)','&& studioText(d.bio,1500)')
 .replace("'channel','video','extra','updatedAt'","'channel','video','updatedAt'").replace("'channel','video','extra','catalogName'","'channel','video','catalogName'");
 assert.equal(checkRules(rules,old),'apply');
 assert.throws(()=>checkRules(rules,old+'\n// foreign change'));
 assert.throws(()=>checkRules(rules.replace('myInbox()','changedInbox()'),old));
});
