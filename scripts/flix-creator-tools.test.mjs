import {test} from 'node:test';
import assert from 'node:assert/strict';
import {getStory,joinPremiere,newsText,premiereNote,premiereOf,storyText,upcomingWorks} from '../public/flix/creator-stories.js';
import {creatorNews} from './flix-creator-news-core.mjs';
import {dispatchCreatorNews} from './flix-creator-news-worker.mjs';
import {weeklyReports,weekStart} from './flix-studio-reports.mjs';
import {dayOf} from './flix-stats-core.mjs';
const channel='UC'+'a'.repeat(22),at=ms=>({toMillis:()=>ms}),now=Date.parse('2027-01-14T03:00:00Z');
const work=(id,news)=>({id,title:id,sourceChannelId:channel,episodes:[{}],creatorStory:{channelId:channel,hook:'소개',news}});
test('a dated notice shows until its Korean day ends and ordinary news is untouched',()=>{
 const news=joinPremiere('2027-01-15','저녁 7시 5화 공개');
 assert.deepEqual(premiereOf(news),{date:'2027-01-15',note:'저녁 7시 5화 공개'});
 assert.equal(newsText(news),'1월 15일(금) 공개 예정 · 저녁 7시 5화 공개');
 assert.equal(newsText('매주 금요일 공개'),'매주 금요일 공개');assert.equal(joinPremiere('','휴재'),'휴재');
 for(const bad of ['2027-02-30 공개 예정','2027-1-5 공개 예정','내일 공개 예정','',undefined])assert.equal(premiereOf(bad),null);
 assert.equal(getStory(work('a',news),Date.parse('2027-01-15T14:59:00Z')).news,news);
 assert.equal(getStory(work('a',news),Date.parse('2027-01-15T15:00:00Z')).news,'');
 assert.equal(storyText({news:joinPremiere('2027-01-15','가'.repeat(premiereNote))}).news.length,premiereNote+19);
 const rows=upcomingWorks([work('late',joinPremiere('2027-02-01','')),work('soon',news),work('past',joinPremiere('2027-01-01','')),work('plain','휴재'),{...work('hidden',news),hidden:true},{...work('other',news),sourceChannelId:'x'}],now);
 assert.deepEqual(rows.map(r=>[r.w.id,r.date]),[['soon','2027-01-15'],['late','2027-02-01']]);
});
test('only new operator decisions and received proposals are answers',()=>{
 const data={claim:{state:'approved',updatedAt:at(50)},review:{approved:true,reviewedAt:at(40)},feedback:{state:'reviewing',reply:'',updatedAt:at(90)},
  requests:[{kind:'story',state:'published',updatedAt:at(60)},{kind:'fix',state:'pending',updatedAt:at(99)},{kind:'fix',state:'reviewing',reply:'',updatedAt:at(98)},{kind:'fix',state:'declined',updatedAt:at(10)}],
  inbox:[{state:'forwarded',updatedAt:at(70)},{state:'accepted',updatedAt:at(97)}]};
 assert.deepEqual(creatorNews(data,20).map(x=>x.at),[70,60,50,40]);
 assert.equal(creatorNews(data,20)[1].text,'작품 소개·홍보 · 소개 공개');
 assert.deepEqual(creatorNews({claim:{state:'pending',updatedAt:at(99)}}),[]);assert.deepEqual(creatorNews(),[]);
});
test('YouTube moves count once per browser and day and stay hidden below five browsers',()=>{
 const start=weekStart(dayOf(now)),w={id:'work-one',sourceChannelId:channel};
 const row=(i,day=start,target=w.id)=>({uid:'u'+i,day,target}),five=[0,1,2,3,4].map(i=>row(i));
 const make=visits=>weeklyReports([w],[],[],start,false,visits).get(channel);
 const report=make([...five,row(0),row(0,start+1),row(9,start-1),row(9,start+7),...[0,1,2,3].map(i=>row(i,start,channel))]);
 // The work has no visible viewing record, yet its moves are still reported.
 assert.equal(report.rows[0].current,null);assert.equal(report.rows[0].youtube,6);assert.equal(report.channelVisits,null);
 assert.deepEqual(make(five.slice(1)).rows,[]);assert.equal(make(five.map(x=>({...x,target:channel}))).channelVisits,5);
 assert.ok(!JSON.stringify(report).includes('u0'));
});
test('answer alerts are sent once, skip closed studios and drop dead devices',async()=>{
 const stamp=ms=>({toMillis:()=>ms}),store=new Map(),sent=[];let fail=null;
 const snap=key=>({id:key.split('/')[1],exists:store.has(key),data:()=>store.get(key),ref:ref(key)});
 function ref(key){return {key,get:async()=>snap(key),set:async v=>{store.set(key,v)}}}
 const db={doc:ref,collection:name=>{let filter=null,from='';const q={where(f,_,v){filter=[f,v];return q},orderBy:()=>q,limit:()=>q,startAfter:()=>q,startAt:id=>{from=id;return q},
  async get(){const docs=[...store.keys()].filter(k=>k.startsWith(name+'/')&&k.split('/')[1]>=from&&(!filter||store.get(k)[filter[0]]===filter[1])).map(snap);return {size:docs.length,docs}}};return q},
  runTransaction:async run=>run({get:async r=>snap(r.key),delete:r=>store.delete(r.key)})};
 const token='t'.repeat(30),send=async m=>{if(fail)throw Object.assign(Error('x'),{code:fail});sent.push(m)};
 store.set('flixCreatorPushSubscriptions/one',{token,updatedAt:stamp(100)});store.set('flixCreatorRoles/one',{enabled:true,channelId:channel});
 store.set('flixStudioRequests/r1',{uid:'one',kind:'fix',state:'completed',updatedAt:stamp(200)});
 store.set('flixCreatorPushSubscriptions/two',{token,updatedAt:stamp(100)});store.set('flixCreatorRoles/two',{enabled:false});store.set('flixCreatorReviews/two',{approved:false,reviewedAt:stamp(300)});
 const before=process.env.FLIX_PUSH_ENABLED;
 try{
  delete process.env.FLIX_PUSH_ENABLED;await dispatchCreatorNews(db,{send});assert.equal(sent.length,0);
  process.env.FLIX_PUSH_ENABLED='true';
  await dispatchCreatorNews(db,{send});await dispatchCreatorNews(db,{send});
  assert.deepEqual(sent.map(m=>m.data),[{kind:'sosoking-creator-news',count:'1'}]);
  // The answer to a registration counts too; an application still waiting does not.
  const today=Math.floor((Date.now()+32400000)/86400000);store.set('flixCreatorWorks/one_'+today+'_1',{uid:'one',kind:'new',title:'작품',state:'approved',updatedAt:stamp(Date.now()+1000)});store.set('flixCreatorWorks/one_'+today+'_2',{uid:'one',kind:'new',title:'작품',state:'pending',updatedAt:stamp(Date.now()+2000)});
  await dispatchCreatorNews(db,{send});assert.equal(sent.length,2);assert.equal(sent[1].data.count,'1');
  store.set('flixStudioRequests/r1',{uid:'one',kind:'fix',state:'declined',updatedAt:stamp(Date.now()+5000)});
  fail='messaging/internal-error';await dispatchCreatorNews(db,{send});assert.ok(store.has('flixCreatorPushSubscriptions/one'));
  fail='messaging/registration-token-not-registered';await dispatchCreatorNews(db,{send});assert.ok(!store.has('flixCreatorPushSubscriptions/one'));
 }finally{if(before===undefined)delete process.env.FLIX_PUSH_ENABLED;else process.env.FLIX_PUSH_ENABLED=before}
});
