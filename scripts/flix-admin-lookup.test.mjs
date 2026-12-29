import {test} from 'node:test';import assert from 'node:assert/strict';import {tryDirectLookup,lookupQueueStatus,queueConflict,reusableLookup,LOOKUP_WAIT,LOOKUP_REUSE,registeredLookupIds,createChannelLookupCache,readApprovalPages,readChannelApprovalRecords,shouldShowLookupSnapshot} from './flix-admin-lookup.mjs';
const link='https://youtu.be/abcdefghijk';
test('direct lookup uses only existing browser key for individual videos and falls back without key or API error',async()=>{
 const result={verified:true,items:[{videoId:'abcdefghijk'}],rejected:[]};let calls=0;
 const lookup=async(input,opts)=>{calls++;assert.equal(input,link);assert.equal(opts.key,'public');return result};
 assert.equal(await tryDirectLookup(link,{config:async()=>({publicApiKey:'public'}),lookup}),result);
 assert.equal(await tryDirectLookup(link,{config:async()=>({}),lookup}),null);
 assert.equal(await tryDirectLookup('https://youtube.com/playlist?list=PL1234567890',{config:async()=>({publicApiKey:'public'}),lookup}),null);
 assert.equal(await tryDirectLookup(link,{config:async()=>({publicApiKey:'public'}),lookup:async()=>{throw Error('quota')}}),null);
 assert.equal(calls,1);
 await assert.rejects(tryDirectLookup('bad link',{config:async()=>({})}),/유튜브/);
});
test('queue status exposes delayed execution and retains cooldowns',()=>{
 const row={status:'pending',requestedAt:{toMillis:()=>1000}};
 assert.match(lookupQueueStatus(row,1000+11*60000),/11분/);
 assert.match(lookupQueueStatus(row,1000+311*60000),/5시간 11분.*몇 시간/);
 assert.doesNotMatch(lookupQueueStatus(row,1000+LOOKUP_WAIT),/다시 요청/);
 assert.match(lookupQueueStatus(row,1001+LOOKUP_WAIT),/만료.*다시 요청/);
 assert.match(queueConflict(row,1000+29*60000),/대기/);
 assert.equal(queueConflict(row,1000+31*60000),'');
 assert.match(queueConflict({...row,status:'done'},31000),/1분/);
 assert.equal(queueConflict({...row,status:'done'},62000),'');
});

test('a finished queued lookup answers the same administrator and links again until it is stale',()=>{
 const row={status:'done',owner:'a',links:link,finishedAt:{toMillis:()=>1000}},ask={uid:'a',links:link};
 assert.equal(reusableLookup(row,ask,1000+LOOKUP_REUSE-1),true);
 assert.equal(reusableLookup(row,ask,1000+LOOKUP_REUSE),false);
 assert.equal(reusableLookup(row,{...ask,force:true},2000),false);
 assert.equal(reusableLookup(row,{...ask,uid:'b'},2000),false);
 assert.equal(reusableLookup(row,{...ask,links:'series:'+link},2000),false);
 for(const other of [undefined,{...row,status:'pending'},{...row,status:'error'},{...row,links:undefined},{...row,finishedAt:null}])assert.equal(reusableLookup(other,ask,2000),false);
});

test('single channel direct lookup uses existing restricted key without expensive search; mixed inputs stay queued',async()=>{let n=0;const lookup=async(input,opts)=>{n++;assert.equal(opts.key,'public');assert.equal(opts.searchFetcher,undefined);return {verified:true,items:[],rejected:[]}};const config=async()=>({publicApiKey:'public'});assert.ok(await tryDirectLookup('https://youtube.com/@test',{config,lookup}));assert.ok(await tryDirectLookup('https://youtube.com/channel/UC'+'a'.repeat(22),{config,lookup}));assert.equal(await tryDirectLookup('https://youtube.com/@test https://youtu.be/abcdefghijk',{config,lookup}),null);assert.equal(n,2)});

test('registered IDs include hidden works and compilations and only active approvals',()=>{const catalog=[{hidden:true,episodes:[{videoId:'abcdefghijk'}],compilations:[{videoId:'lmnopqrstuv'}]}],approval=(state,id,expires=2000)=>({state,expiresAt:{toMillis:()=>expires},work:JSON.stringify({episodes:[{videoId:id}]})});assert.deepEqual([...registeredLookupIds(catalog,[approval('pending','pending0001'),approval('approved','approved001',0),approval('pending','expired0001',0),approval('cancelled','cancelled01'),approval('declined','declined001')],1000)],['abcdefghijk','lmnopqrstuv','pending0001','approved001','declined001'])});
test('channel cache is bounded and invalidates on expiry, registered-set changes and force clear',()=>{let t=0;const c=createChannelLookupCache({ttl:300,max:1,now:()=>t}),ids=new Set(['abcdefghijk']),r={verified:true,items:[]};c.set('a',ids,r);assert.equal(c.get('a',ids).cached,true);assert.equal(c.get('a',new Set()),null);c.set('a',ids,r);t=300;assert.equal(c.get('a',ids),null);c.set('a',ids,r);c.set('b',ids,r);assert.equal(c.get('a',ids),null);c.clear();assert.equal(c.get('b',ids),null)});
test('direct lookup passes exclusions and reports missing key without exposing it',async()=>{let reason;await tryDirectLookup(link,{config:async()=>({}),onFallback:r=>reason=r});assert.match(reason,/키 미설정/);const skip=new Set(['abcdefghijk']);await tryDirectLookup(link,{config:async()=>({publicApiKey:'public'}),skipVideoIds:skip,lookup:async(input,opts)=>{assert.equal(opts.skipVideoIds,skip);return {verified:true,items:[]}}})});

test('approval lookup respects the Firestore rule page limit including exact multiples',async()=>{const docs=Array.from({length:61},(_,i)=>({id:i,data:()=>({id:i})})),sizes=[];const rows=await readApprovalPages(async(cursor,size)=>{sizes.push(size);return {docs:docs.slice(cursor?cursor.id+1:0,(cursor?cursor.id+1:0)+size)}});assert.equal(rows.length,61);assert.deepEqual(sizes,[30,30,30]);assert.deepEqual(rows.map(r=>r.id),docs.map(d=>d.id));await assert.rejects(readApprovalPages(async()=>({docs:docs.slice(0,30)}),{max:30}),/한도/)});

test('channel-scoped approvals page past 300, retain old refusals and exclude irrelevant states',async()=>{const channel='UC'+'a'.repeat(22),rows=Array.from({length:361},(_,i)=>({channelId:channel,state:i===360?'declined':i%2?'published':'approved',work:JSON.stringify({episodes:[{videoId:'v'+String(i).padStart(10,'0')}]})})),docs=rows.map((row,i)=>({id:String(i),data:()=>row}));let reads=0;const approved=await readChannelApprovalRecords(channel,['approved','declined'],async(id,cursor,size)=>{assert.equal(id,channel);assert.equal(size,30);reads++;const start=cursor?Number(cursor.id)+1:0;return {docs:docs.slice(start,start+size)}});assert.equal(reads,13);assert.equal(approved.length,181);assert.ok(registeredLookupIds([],approved).has('v0000000360'));await assert.rejects(readChannelApprovalRecords(channel,['declined'],async()=>({docs:[{data:()=>({channelId:'other'})}]})),/불일치/);});
test('channel-scoped exclusion resolver is forwarded only when provided',async()=>{const resolveChannelExclusions=async()=>new Set();await tryDirectLookup('https://youtube.com/@example',{config:async()=>({publicApiKey:'mock'}),resolveChannelExclusions,lookup:async(input,opts)=>{assert.equal(opts.resolveChannelExclusions,resolveChannelExclusions);return {verified:true,items:[]}}});});

test('persisted lookup cannot auto-restore on login or catalog reload, even for its original owner',()=>{const uid='test-account',old={owner:uid,id:'old-request',status:'done',result:JSON.stringify({channels:['UC'+'a'.repeat(22)]})};for(const status of ['pending','done','error']){const row={...old,status};assert.equal(shouldShowLookupSnapshot(row,{uid,mode:'idle',requestId:null}),false);assert.equal(shouldShowLookupSnapshot(row,{uid,mode:'direct',requestId:null}),false);assert.equal(shouldShowLookupSnapshot(row,{uid,mode:'queued',requestId:'new-request'}),false);assert.equal(shouldShowLookupSnapshot(row,{uid:'other',mode:'queued',requestId:old.id}),false);assert.equal(shouldShowLookupSnapshot(row,{uid,mode:'queued',requestId:old.id}),true);}assert.equal(shouldShowLookupSnapshot(null,{uid,mode:'queued',requestId:old.id}),false);assert.equal(shouldShowLookupSnapshot(old,{uid,mode:'queued',requestId:null}),false)});
