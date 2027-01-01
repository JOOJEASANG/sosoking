import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import {shouldReadScan} from './flix-worker-state.mjs';
import {POLICY_VERSION} from './flix-discovery-policy.mjs';

const stamp=ms=>({toMillis:()=>ms,toDate:()=>new Date(ms)});
test('idle scans wait six hours, with publication, retry and manual exceptions',()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:2};
 assert.equal(shouldReadScan(state,{revision:2},POLICY_VERSION,now+600000),false);
 assert.equal(shouldReadScan(state,{revision:2},POLICY_VERSION,now+21600000),true);
 assert.equal(shouldReadScan({...state,generalAt:stamp(now-21600000)},{revision:2},POLICY_VERSION,now,false,true),true);
 assert.equal(shouldReadScan(state,{revision:3},POLICY_VERSION,now),true);
 assert.equal(shouldReadScan(state,{revision:2},POLICY_VERSION,now,true),true);
 assert.equal(shouldReadScan({...state,pendingCatalogChange:true},{revision:2},POLICY_VERSION,now),true);
 const partial={...state,state:'partial',retryAfter:stamp(now+3600000)};
 assert.equal(shouldReadScan(partial,{revision:2},POLICY_VERSION,now+600000),false);
 assert.equal(shouldReadScan(partial,{revision:2},POLICY_VERSION,now+3600000),true);
 assert.equal(shouldReadScan({...state,state:'api-key-missing'},{revision:2},POLICY_VERSION,now,false,true),true);
});

// Run the actual worker with an in-memory Admin SDK. No production credentials or reads.
async function runWorker(initial={},env={},fetchImpl=async()=>({ok:false,status:503}),collections={}){
 const source=await fs.readFile(new URL('./flix-online-worker.mjs',import.meta.url),'utf8');
 const rows=new Map(Object.entries(initial)),reads=[],writes=[],logs=[],projections=[];
 const snap=path=>({exists:rows.has(path),data:()=>rows.get(path)});
 const ref=path=>({path,get:async()=>{reads.push(path);return snap(path)},set:async(value,options)=>{writes.push(path);rows.set(path,options?.merge?{...rows.get(path),...value}:value)}});
 const db={doc:ref,getAll:async(r,{fieldMask})=>{reads.push(r.path);projections.push({path:r.path,fieldMask});const row=rows.get(r.path);return [{exists:rows.has(r.path),data:()=>row&&Object.fromEntries(fieldMask.filter(k=>k in row).map(k=>[k,row[k]]))}]},runTransaction:async fn=>fn({get:r=>r.get(),set:(r,v,opts)=>{writes.push(r.path);rows.set(r.path,opts?.merge?{...rows.get(r.path),...v}:v)}}),collection:name=>{const q={where:()=>q,limit:()=>q,get:async()=>{const docs=(collections[name]||[]).map(x=>({data:()=>x}));return {size:docs.length,docs}}};return q}};
 const process={env,exitCode:0};
 const args={fs,process,initializeApp:()=>{},applicationDefault:()=>({}),getFirestore:()=>db,FieldValue:{serverTimestamp:()=>stamp(Date.now())},Timestamp:{fromMillis:stamp},getAuth:()=>({getUser:async()=>({disabled:false}),listUsers:async()=>({users:[{uid:'u',email:'someone@example.com',providerData:[{providerId:'google.com'}],metadata:{creationTime:new Date().toUTCString()}}]})}),fetch:fetchImpl,console:{log:(...x)=>logs.push(x),error:(...x)=>logs.push(x)},dispatchPush:async()=>{throw Error('Unexpected push')}};
 for(const match of source.matchAll(/import\s*\{([^}]+)\}\s*from\s*'([^']+)'/g)){
  if(!match[2].startsWith('.')||match[2].includes('push-worker'))continue;
  const module=await import(new URL(match[2],import.meta.url));
  for(const name of match[1].split(',').map(x=>x.trim()))args[name]=module[name];
 }
 const lookup=args.lookupLinks;
 args.lookupLinks=(input,options)=>lookup(input,{...options,fetcher:fetchImpl});
 const body=source.replace(/import\s+[^;]+;/g,'');
 await new (Object.getPrototypeOf(async function(){}).constructor)(...Object.keys(args),body)(...Object.values(args));
 return {reads,writes,rows,exitCode:process.exitCode,logs,projections};
}
test('idle worker reads only four small queue/state documents and writes nothing',async()=>{
 const state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(Date.now()),signalRevision:0,membersAt:Date.now()};
 const r=await runWorker({'flixAutomation/tidyDueoksini':{},'flixAutomation/scanState':state,'flixAutomation/lookup':{status:'done',owner:'admin',id:'previous-request',requestedAt:stamp(Date.now()),result:'x'.repeat(600000)}});
 // The one-time correction marker is read only until its last day.
 assert.deepEqual(r.reads.filter(p=>p!=='flixAutomation/tidyDueoksini').sort(),['flixAutomation/catalogSignal','flixAutomation/lookup','flixAutomation/refresh','flixAutomation/scanState']);
 assert.deepEqual(r.writes,[]);assert.equal(r.exitCode,0);
 assert.deepEqual(r.projections,[{path:'flixAutomation/lookup',fieldMask:['status','owner','id','requestedAt','links']}]);
});
test('an hourly count adds member totals without identities and without reading the full report',async()=>{
 const state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(Date.now()),signalRevision:0,membersAt:Date.now()-3600001};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/report':{state:'ok',health:'[]'}}),report=r.rows.get('flixAutomation/report');
 assert.deepEqual([report.members.total,report.members.week,report.health,r.exitCode],[1,1,'[]',0]);assert.ok(Date.now()-r.rows.get('flixAutomation/scanState').membersAt<60000);
 assert.equal(r.reads.includes('flixAutomation/report'),false);assert.doesNotMatch(JSON.stringify([report,r.logs]),/someone@|"u"/);
});
test('missing API key is a failed execution, then idle retries avoid heavy reads',async()=>{
 const r=await runWorker({'flixPublic/catalog':{json:'[]',revision:1}});
 assert.equal(r.exitCode,1);assert.equal(r.rows.get('flixAutomation/report').state,'api-key-missing');
 assert.ok(r.rows.has('flixAutomation/scanState'));
 const retry=await runWorker(Object.fromEntries(r.rows));
 assert.equal(retry.exitCode,0);assert.equal(retry.reads.includes('flixAutomation/report'),false);
});
test('API error yields partial failure and a bounded retry instead of a green run',async()=>{
 const works=JSON.parse(await fs.readFile(new URL('../public/flix/catalog.json',import.meta.url),'utf8')).slice(0,1);
 const r=await runWorker({'flixPublic/catalog':{json:JSON.stringify(works),revision:1}},{YOUTUBE_API_KEY:'test-only'});
 assert.equal(r.exitCode,1);assert.equal(r.rows.get('flixAutomation/report').state,'partial');
 assert.ok(r.rows.get('flixAutomation/scanState').retryAfter.toMillis()>Date.now());
});

test('pending admin lookup retains request fields and reports a missing key rather than silently skipping',async()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:0,membersAt:now};
 const lookup={owner:'admin',id:'request-1234567890',status:'pending',links:'abcdefghijk',requestedAt:stamp(now)};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/lookup':lookup,'admins/admin':{enabled:true}});
 assert.equal(r.exitCode,1);const result=r.rows.get('flixAutomation/lookup');
 assert.equal(result.id,lookup.id);assert.equal(result.status,'error');assert.match(result.error,/YOUTUBE_API_KEY/);
 assert.deepEqual(r.projections,[{path:'flixAutomation/lookup',fieldMask:['status','owner','id','requestedAt','links']}]);
});

test('expired admin lookup finishes with a retry notice without failing an otherwise healthy worker',async()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:0,membersAt:now};
 const lookup={owner:'admin',id:'expired-lookup',status:'pending',links:'abcdefghijk',requestedAt:stamp(now-13*3600000)};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/lookup':lookup,'admins/admin':{enabled:true}}, {}, async()=>{throw Error('Expired requests must not call YouTube')});
 const result=r.rows.get('flixAutomation/lookup');
 assert.equal(result.id,lookup.id);assert.equal(result.status,'error');assert.match(result.error,/조회 요청 만료/);
 assert.ok(result.finishedAt);assert.equal(r.exitCode,0);
 assert.deepEqual(r.writes,['flixAutomation/lookup']);
 assert.ok(r.reads.includes('flixAutomation/scanState'));
});

test('admin lookup survives the hours between scheduled runs and keeps its links for a later visit',async()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),generalAt:stamp(now),signalRevision:0};
 const lookup={owner:'admin',id:'waiting-lookup',status:'pending',links:'https://youtu.be/abcdefghijk',requestedAt:stamp(now-11*3600000)};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/lookup':lookup,'admins/admin':{enabled:true}},{YOUTUBE_API_KEY:'test-only'},async()=>({ok:true,status:200,json:async()=>({items:[]})}));
 const result=r.rows.get('flixAutomation/lookup');
 assert.equal(result.status,'done',result.error);assert.equal(result.id,lookup.id);assert.equal(result.links,lookup.links);
 assert.equal(JSON.parse(result.result).rejected.length,1);assert.equal(r.exitCode,0);
});

test('expired refresh finishes with a retry notice and still checks the regular scan schedule',async()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:0,membersAt:now};
 const refresh={owner:'admin',id:'expired-refresh',status:'pending',requestedAt:stamp(now-13*3600000)};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/refresh':refresh,'admins/admin':{enabled:true}}, {}, async()=>{throw Error('An idle scan must not call YouTube')});
 const result=r.rows.get('flixAutomation/refresh');
 assert.equal(result.id,refresh.id);assert.equal(result.status,'error');assert.match(result.error,/점검 요청 만료/);
 assert.ok(result.finishedAt);assert.equal(r.exitCode,0);
 assert.deepEqual(r.writes,['flixAutomation/refresh']);
 assert.ok(r.reads.includes('flixAutomation/scanState'));
 assert.ok(r.reads.includes('flixAutomation/catalogSignal'));
});

test('expired refresh does not hide a genuine scheduled scan failure',async()=>{
 const refresh={owner:'admin',id:'expired-refresh',status:'pending',requestedAt:stamp(Date.now()-13*3600000)};
 const r=await runWorker({'flixAutomation/refresh':refresh,'admins/admin':{enabled:true},'flixPublic/catalog':{json:'[]',revision:1}});
 assert.equal(r.rows.get('flixAutomation/refresh').status,'error');
 assert.equal(r.rows.get('flixAutomation/report')?.state,'api-key-missing');
 assert.equal(r.exitCode,1);
});

test('a current lookup with a YouTube API failure still fails the worker',async()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:0,membersAt:now};
 const lookup={owner:'admin',id:'current-lookup',status:'pending',links:'abcdefghijk',requestedAt:stamp(now)};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/lookup':lookup,'admins/admin':{enabled:true}}, {YOUTUBE_API_KEY:'test-only'});
 assert.equal(r.rows.get('flixAutomation/lookup').status,'error');
 assert.match(r.rows.get('flixAutomation/lookup').error,/API 오류 503/);
 assert.equal(r.exitCode,1);
});

test('a wrong link is answered in the admin screen without failing the scheduled worker',async()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:0,membersAt:now};
 const video=title=>async url=>({ok:true,json:async()=>({items:url.pathname.endsWith('/videos')?[{id:'abcdefghijk',snippet:{title,channelTitle:'공식 채널',channelId:'UC'+'a'.repeat(22),publishedAt:'2026-11-30T00:00:00Z',description:'AI 제작'},status:{privacyStatus:'public',embeddable:true},contentDetails:{duration:'PT10M'},statistics:{}}]:[]})});
 for(const [links,fetcher,notice] of [
  ['series:abcdefghijk',video('별빛 여행 7화'),/본편 1화 링크/],
  ['series:https://www.youtube.com/@official',video('별빛 여행 1화'),/1화 영상 링크 한 개만/],
  ['https://example.com/video',video('별빛 여행 1화'),/유튜브 주소만/],
  ['https://www.youtube.com/@missing',video('별빛 여행 1화'),/채널을 찾을 수 없습니다/],
 ]){
  const lookup={owner:'admin',id:'wrong-link-lookup',status:'pending',links,requestedAt:stamp(now)};
  const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/lookup':lookup,'admins/admin':{enabled:true}},{YOUTUBE_API_KEY:'test-only'},async u=>fetcher(new URL(u)));
  assert.equal(r.rows.get('flixAutomation/lookup').status,'error');assert.match(r.rows.get('flixAutomation/lookup').error,notice);
  assert.equal(r.exitCode,0,links);
 }
});

test('empty catalog performs no automatic discovery',async()=>{const r=await runWorker({'flixPublic/catalog':{json:'[]',revision:1}},{YOUTUBE_API_KEY:'test-only'},async()=>{throw Error('No discovery API calls expected')});assert.equal(r.exitCode,0);assert.equal(r.rows.get('flixAutomation/report').candidateCount,0);assert.equal(r.rows.get('flixAutomation/report').general,'[]')});

test('manual catalog publication refreshes video counts even within six hours',async()=>{
 const now=Date.now(),works=JSON.parse(await fs.readFile(new URL('../public/flix/catalog.json',import.meta.url),'utf8')).slice(0,1);
 const id=works[0].episodes[0].videoId,report={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),generalAt:stamp(now),catalogRevision:1,signature:JSON.stringify([POLICY_VERSION,[]]),videoSignature:'[]'};
 const state={...report,signalRevision:1};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/report':report,'flixAutomation/catalogSignal':{revision:2},'flixPublic/catalog':{json:JSON.stringify(works),revision:2}},{YOUTUBE_API_KEY:'test-only'},async url=>({ok:true,json:async()=>({items:new URL(url).searchParams.get('id').split(',').map(videoId=>({id:videoId,snippet:{title:'테스트 원본',channelTitle:works[0].creator,channelId:'UC'+'a'.repeat(22),publishedAt:'2026-11-30T00:00:00Z',description:'AI 제작'},status:{privacyStatus:'public',embeddable:true},contentDetails:{duration:'PT10M'},statistics:{viewCount:'1234',likeCount:'56'},player:{embedWidth:'563',embedHeight:'1000'}}))})}));
 assert.equal(r.exitCode,0);
 const metrics=JSON.parse(r.rows.get('flixPublic/recommendations').youtubeStats);
 assert.ok(metrics.rows.some(row=>row[0]===id&&row[1]===1234&&row[2]===56));
 assert.deepEqual(Object.keys(metrics),['at','rows']);assert.ok(r.rows.get('flixPublic/recommendations').verticalVideos.includes(id));
});

test('refresh reports the actual episode count and propagates a failed channel lookup',async()=>{
 const channelId='UC'+'a'.repeat(22),first='episode0001',next='episode0002',creator='공식 채널';
 const work={id:'series',title:'별빛 여행',creator,genre:'드라마',language:'한국어',type:'드라마',status:'연재 중',description:'작품 소개',addedAt:'2026-12-01',sourceChannelId:channelId,episodes:[{number:1,title:'별빛 여행 1화',videoId:first}]};
 const initial={'flixPublic/catalog':{json:JSON.stringify([work]),revision:1},'admins/admin':{enabled:true},'flixAutomation/refresh':{owner:'admin',id:'episode-refresh',status:'pending',requestedAt:stamp(Date.now())}};
 for(const failChannel of [false,true]){
  const requests=[];
  const result=await runWorker(initial,{YOUTUBE_API_KEY:'test-only'},async url=>{
   const resource=url.pathname.split('/').at(-1);requests.push(resource);
   if(resource==='channels')return {ok:!failChannel,status:failChannel?503:200,json:async()=>({items:[{id:channelId,contentDetails:{relatedPlaylists:{uploads:'uploads'}}}]})};
   if(resource==='playlistItems')return {ok:true,json:async()=>({items:[{contentDetails:{videoId:next}}]})};
   assert.equal(resource,'videos');
   const id=url.searchParams.get('id');
   return {ok:true,json:async()=>({items:[{id,snippet:{title:work.title+(id===first?' 1화':' 2화'),channelTitle:creator,channelId,publishedAt:'2026-12-01T00:00:00Z'},status:{privacyStatus:'public',embeddable:true},contentDetails:{duration:'PT4M'}}]})};
  });
  const refresh=result.rows.get('flixAutomation/refresh'),report=result.rows.get('flixAutomation/report');
  assert.equal(requests.filter(x=>x==='channels').length,1);
  assert.equal(result.reads.filter(x=>x==='flixAutomation/report').length,1);
  assert.equal(report.episodeChannelsChecked,1);
  assert.equal(result.exitCode,failChannel?1:0);
  assert.equal(report.state,failChannel?'partial':'ok');
  assert.equal(refresh.status,failChannel?'error':'done');
  assert.equal(report.episodeChannelsFailed,Number(failChannel));
  if(failChannel)assert.match(refresh.error,/후속 회차 채널 1개 조회 실패/);
  else{assert.equal(refresh.count,1);assert.equal(report.candidateCount,JSON.parse(report.episodeUpdates).length)}
  assert.equal(JSON.parse(result.rows.get('flixPublic/catalog').json)[0].episodes.length,1);
 }
});

test('a missing API key preserves the reserved daily budget and previous candidates',async()=>{
 const previous={episodeUpdateState:JSON.stringify({used:8}),episodeUpdates:JSON.stringify([{workId:'series'}]),candidateCount:1};
 const result=await runWorker({'flixPublic/catalog':{json:'[]',revision:1},'flixAutomation/report':previous});
 const report=result.rows.get('flixAutomation/report');
 assert.equal(result.exitCode,1);
 assert.equal(report.state,'api-key-missing');
 assert.equal(report.episodeUpdateState,previous.episodeUpdateState);
 assert.equal(report.episodeUpdates,previous.episodeUpdates);
 assert.equal(report.candidateCount,1);
});

test('worker hides a vanished work after the second check, then reopens it unless someone objected',async()=>{
 const channel='UC'+'h'.repeat(22),id='vanish00001',old=new Date(Date.now()-7*3600000);
 const work={id:'vanish',title:'사라진 작품',creator:'제작자',sourceChannelId:channel,genre:'기타',type:'드라마',status:'완결',language:'한국어',description:'소개',automationLocked:true,episodes:[{number:1,title:'사라진 작품 1화',videoId:id,start:0}]};
 let live=false;
 const video={id,snippet:{title:'사라진 작품 1화',channelTitle:'제작자',channelId:channel,publishedAt:'2026-11-01T00:00:00Z'},contentDetails:{duration:'PT10M'},status:{privacyStatus:'public',embeddable:true}};
 const api=async()=>({ok:true,status:200,json:async()=>({items:live?[video]:[]})}),env={YOUTUBE_API_KEY:'test-only'};
 // Pretend the previous scan ran seven hours ago.
 const age=rows=>{const next=new Map(rows),report={...next.get('flixAutomation/report')};for(const k of ['checkedAt','generalAt','healthAt'])if(report[k])report[k]=stamp(old.getTime());report.health=JSON.stringify(JSON.parse(report.health||'[]').map(x=>({...x,checkedAt:old.toISOString()})));next.set('flixAutomation/report',report);next.delete('flixAutomation/scanState');return Object.fromEntries(next)};
 const catalog=r=>JSON.parse(r.rows.get('flixPublic/catalog').json)[0],report=r=>r.rows.get('flixAutomation/report');
 const first=await runWorker({'flixPublic/catalog':{json:JSON.stringify([work]),revision:1}},env,api);
 assert.ok(!catalog(first).hidden,'one failed check is not enough');
 const second=await runWorker(age(first.rows),env,api);
 assert.equal(catalog(second).hidden,true);assert.deepEqual(Object.keys(JSON.parse(report(second).unavailableHeld)),['vanish']);
 const third=await runWorker(age(second.rows),env,api);
 assert.equal(catalog(third).hidden,true);assert.deepEqual(Object.keys(JSON.parse(report(third).unavailableHeld)),['vanish'],'the record survives later checks');
 live=true;
 for(const [note,extra,collections] of [['a rights report',{},{flixSubmissions:[{kind:'report_rights',status:'reviewed',videoId:id}]}],['a withdrawal',{['flixCreatorConsent/'+channel]:{state:'withdrawn'}},{}],['an exclusion',{'flixAutomation/curation':{excluded:[id]}},{}]]){
  const stopped=await runWorker({...age(third.rows),...extra},env,api,collections);
  assert.equal(catalog(stopped).hidden,true,note);
 }
 const back=await runWorker(age(third.rows),env,api,{flixSubmissions:[{kind:'report_rights',status:'declined',videoId:id}]});
 assert.ok(!catalog(back).hidden);assert.deepEqual(JSON.parse(report(back).unavailableRestoredIds),['vanish']);assert.equal(report(back).unavailableHeld,'{}');
});
