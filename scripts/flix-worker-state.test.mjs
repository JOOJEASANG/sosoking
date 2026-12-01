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
async function runWorker(initial={},env={},fetchImpl=async()=>({ok:false,status:503})){
 const source=await fs.readFile(new URL('./flix-online-worker.mjs',import.meta.url),'utf8');
 const rows=new Map(Object.entries(initial)),reads=[],writes=[],logs=[],projections=[];
 const snap=path=>({exists:rows.has(path),data:()=>rows.get(path)});
 const ref=path=>({path,get:async()=>{reads.push(path);return snap(path)},set:async value=>{writes.push(path);rows.set(path,value)}});
 const db={doc:ref,getAll:async(r,{fieldMask})=>{reads.push(r.path);projections.push({path:r.path,fieldMask});const row=rows.get(r.path);return [{exists:rows.has(r.path),data:()=>row&&Object.fromEntries(fieldMask.filter(k=>k in row).map(k=>[k,row[k]]))}]},runTransaction:async fn=>fn({get:r=>r.get(),set:(r,v)=>{writes.push(r.path);rows.set(r.path,v)}}),collection:()=>{const q={where:()=>q,limit:()=>q,get:async()=>({size:0,docs:[]})};return q}};
 const process={env,exitCode:0};
 const args={fs,process,initializeApp:()=>{},applicationDefault:()=>({}),getFirestore:()=>db,FieldValue:{serverTimestamp:()=>stamp(Date.now())},Timestamp:{fromMillis:stamp},getAuth:()=>({getUser:async()=>({disabled:false})}),fetch:fetchImpl,console:{log:(...x)=>logs.push(x),error:(...x)=>logs.push(x)},dispatchPush:async()=>{throw Error('Unexpected push')}};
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
 const state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(Date.now()),signalRevision:0};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/lookup':{status:'done',owner:'admin',id:'previous-request',requestedAt:stamp(Date.now()),result:'x'.repeat(600000)}});
 assert.deepEqual(r.reads.sort(),['flixAutomation/catalogSignal','flixAutomation/lookup','flixAutomation/refresh','flixAutomation/scanState']);
 assert.deepEqual(r.writes,[]);assert.equal(r.exitCode,0);
 assert.deepEqual(r.projections,[{path:'flixAutomation/lookup',fieldMask:['status','owner','id','requestedAt','links']}]);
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
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:0};
 const lookup={owner:'admin',id:'request-1234567890',status:'pending',links:'abcdefghijk',requestedAt:stamp(now)};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/lookup':lookup,'admins/admin':{enabled:true}});
 assert.equal(r.exitCode,1);const result=r.rows.get('flixAutomation/lookup');
 assert.equal(result.id,lookup.id);assert.equal(result.status,'error');assert.match(result.error,/YOUTUBE_API_KEY/);
 assert.deepEqual(r.projections,[{path:'flixAutomation/lookup',fieldMask:['status','owner','id','requestedAt','links']}]);
});

test('expired admin lookup finishes with a retry notice without failing an otherwise healthy worker',async()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:0};
 const lookup={owner:'admin',id:'expired-lookup',status:'pending',links:'abcdefghijk',requestedAt:stamp(now-7200000)};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/lookup':lookup,'admins/admin':{enabled:true}}, {}, async()=>{throw Error('Expired requests must not call YouTube')});
 const result=r.rows.get('flixAutomation/lookup');
 assert.equal(result.id,lookup.id);assert.equal(result.status,'error');assert.match(result.error,/조회 요청 만료/);
 assert.ok(result.finishedAt);assert.equal(r.exitCode,0);
 assert.deepEqual(r.writes,['flixAutomation/lookup']);
 assert.ok(r.reads.includes('flixAutomation/scanState'));
});

test('expired refresh finishes with a retry notice and still checks the regular scan schedule',async()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:0};
 const refresh={owner:'admin',id:'expired-refresh',status:'pending',requestedAt:stamp(now-7200000)};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/refresh':refresh,'admins/admin':{enabled:true}}, {}, async()=>{throw Error('An idle scan must not call YouTube')});
 const result=r.rows.get('flixAutomation/refresh');
 assert.equal(result.id,refresh.id);assert.equal(result.status,'error');assert.match(result.error,/재수집 요청 만료/);
 assert.ok(result.finishedAt);assert.equal(r.exitCode,0);
 assert.deepEqual(r.writes,['flixAutomation/refresh']);
 assert.ok(r.reads.includes('flixAutomation/scanState'));
 assert.ok(r.reads.includes('flixAutomation/catalogSignal'));
});

test('expired refresh does not hide a genuine scheduled scan failure',async()=>{
 const refresh={owner:'admin',id:'expired-refresh',status:'pending',requestedAt:stamp(Date.now()-7200000)};
 const r=await runWorker({'flixAutomation/refresh':refresh,'admins/admin':{enabled:true},'flixPublic/catalog':{json:'[]',revision:1}});
 assert.equal(r.rows.get('flixAutomation/refresh').status,'error');
 assert.equal(r.rows.get('flixAutomation/report')?.state,'api-key-missing');
 assert.equal(r.exitCode,1);
});

test('a current lookup with a YouTube API failure still fails the worker',async()=>{
 const now=Date.now(),state={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),signalRevision:0};
 const lookup={owner:'admin',id:'current-lookup',status:'pending',links:'abcdefghijk',requestedAt:stamp(now)};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/lookup':lookup,'admins/admin':{enabled:true}}, {YOUTUBE_API_KEY:'test-only'});
 assert.equal(r.rows.get('flixAutomation/lookup').status,'error');
 assert.match(r.rows.get('flixAutomation/lookup').error,/API 오류 503/);
 assert.equal(r.exitCode,1);
});

test('empty catalog performs no automatic discovery',async()=>{const r=await runWorker({'flixPublic/catalog':{json:'[]',revision:1}},{YOUTUBE_API_KEY:'test-only'},async()=>{throw Error('No discovery API calls expected')});assert.equal(r.exitCode,0);assert.equal(r.rows.get('flixAutomation/report').candidateCount,0);assert.equal(r.rows.get('flixAutomation/report').general,'[]')});

test('manual catalog publication refreshes video counts even within six hours',async()=>{
 const now=Date.now(),works=JSON.parse(await fs.readFile(new URL('../public/flix/catalog.json',import.meta.url),'utf8')).slice(0,1);
 const id=works[0].episodes[0].videoId,report={policyVersion:POLICY_VERSION,state:'ok',checkedAt:stamp(now),generalAt:stamp(now),catalogRevision:1,signature:JSON.stringify([POLICY_VERSION,[]]),videoSignature:'[]'};
 const state={...report,signalRevision:1};
 const r=await runWorker({'flixAutomation/scanState':state,'flixAutomation/report':report,'flixAutomation/catalogSignal':{revision:2},'flixPublic/catalog':{json:JSON.stringify(works),revision:2}},{YOUTUBE_API_KEY:'test-only'},async url=>({ok:true,json:async()=>({items:new URL(url).searchParams.get('id').split(',').map(videoId=>({id:videoId,snippet:{title:'테스트 원본',channelTitle:works[0].creator,channelId:'UC'+'a'.repeat(22),publishedAt:'2026-11-30T00:00:00Z',description:'AI 제작'},status:{privacyStatus:'public',embeddable:true},contentDetails:{duration:'PT10M'},statistics:{viewCount:'1234',likeCount:'56'}}))})}));
 assert.equal(r.exitCode,0);
 const metrics=JSON.parse(r.rows.get('flixPublic/recommendations').youtubeStats);
 assert.ok(metrics.rows.some(row=>row[0]===id&&row[1]===1234&&row[2]===56));
});
