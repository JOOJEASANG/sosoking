import {test} from 'node:test';import assert from 'node:assert/strict';import {careSchedule,carePlan,careIdentity,hideUnavailable,inspectSeed,uploadCoverage,unavailableHeld,keepUnavailableHeld,restoreAvailable} from './flix-catalog-care.mjs';
const now=Date.now(),c=(n,id,extra={})=>({videoId:id,title:'별빛 이야기 '+n+'화',creator:'제작자',channelId:'UCabcdefghijklmnopqrstuv',duration:'PT10M',typeHint:'review',verifiedPublic:true,publishedAt:'2026-01-01',...extra}),a=c(1,'aaaaaaaaaaa'),b=c(2,'bbbbbbbbbbb'),d=c(3,'ccccccccccc'),w={id:'star',title:'별빛 이야기',creator:'제작자',genre:'SF',type:'드라마',status:'완결',language:'한국어',description:'소개',episodes:[{number:1,title:a.title,videoId:a.videoId,start:0}]},m=new Map([[a.videoId,a]]);
test('reopen incorrectly completed series, fill consecutive episodes and preserve original metadata',()=>{const p=carePlan([w],w.id,m,[d,b]);assert.equal(p.added,2);assert.equal(p.reopened,true);assert.equal(p.items[0].status,'연재 중');assert.deepEqual(p.items[0].episodes.map(e=>e.videoId),[a.videoId,b.videoId,d.videoId]);assert.equal(p.items[0].title,w.title);assert.equal(p.items[0].tracking.autoPublish,true)});
test('do not bypass explicit finish, manual lock, review-only, uncertain or excluded candidates',()=>{assert.equal(carePlan([{...w,automationLocked:true}],w.id,m,[b]).added,0);assert.equal(carePlan([{...w,title:'별빛 이야기 (완결)'}],w.id,m,[b]).added,0);assert.equal(carePlan([{...w,tracking:{enabled:true,autoPublish:false,matchTitle:w.title}}],w.id,m,[b]).reason,'review-only');for(const opts of [{excluded:[b.videoId]},{truncated:true}])assert.equal(carePlan([w],w.id,m,[b],opts).added,0);assert.equal(carePlan([w],w.id,m,[d]).added,0);assert.equal(carePlan([w],w.id,m,[b,{...b,videoId:'ddddddddddd'}]).added,0)});
test('fill a verified gap while retaining existing episode objects; separate seasons',()=>{const old={...w,episodes:[w.episodes[0],{number:2,title:d.title,videoId:d.videoId,displayTitle:'수동 표시명'}]};const p=carePlan([old],w.id,new Map([...m,[d.videoId,d]]),[b]);assert.equal(p.added,1);assert.equal(p.items[0].episodes[2].displayTitle,'수동 표시명');assert.notEqual(careIdentity('별빛 시즌 1 1화').key,careIdentity('별빛 시즌 2 2화').key);assert.equal(careIdentity('별빛 이야기 2화 | 반격').key,careIdentity(a.title).key)});
test('schedule oldest first, skip locked and films, observe 24-hour completed interval',()=>{assert.deepEqual(careSchedule([w,{...w,id:'movie',type:'영화'},{...w,id:'lock',automationLocked:true}],{},now).map(x=>x.id),['star']);assert.deepEqual(careSchedule([w],{star:{at:now-7*3600000}},now),[]);assert.equal(careSchedule([{...w,status:'연재 중',tracking:{enabled:true}}],{star:{at:now-7*3600000}},now).length,1)});
test('hide only fully unavailable works after repeated permanent observations',()=>{const row={videoId:a.videoId,available:false,reason:'비공개 영상',checkedAt:new Date(now-6*3600000).toISOString()};assert.deepEqual(hideUnavailable([w],[row],[],now).hidden,[]);assert.deepEqual(hideUnavailable([w],[row],[row],now).hidden,['star']);assert.deepEqual(hideUnavailable([{...w,automationLocked:true}],[row],[row],now).hidden,['star']);assert.deepEqual(hideUnavailable([w],[{...row,reason:'외부 재생 제한'}],[row],now).hidden,[])});

test('capacity guard preserves existing catalogue and sends new episode to review',()=>{const large={...w,description:'가'.repeat(200001)};const p=carePlan([large],w.id,m,[b]);assert.equal(p.added,0);assert.equal(p.reason,'catalog-capacity');assert.deepEqual(p.items,[large]);assert.equal(p.review.length,1)});

test('batch covers ongoing works even without tracking flag',()=>{const list=Array.from({length:28},(_,i)=>({...w,id:'w-'+i,status:'연재 중'}));assert.equal(careSchedule(list,{},now).length,28);assert.equal(careSchedule(list,Object.fromEntries(list.map(x=>[x.id,{at:now-7*3600000}])),now).length,28)});
test('truncated upload coverage requires a recent registered anchor',()=>{const info=inspectSeed(w,m);assert.equal(uploadCoverage(info,{verified:true,truncated:false,items:[]}),true);assert.equal(uploadCoverage(info,{verified:true,truncated:true,items:[a]}),true);assert.equal(uploadCoverage(info,{verified:true,truncated:true,items:[b]}),false);assert.equal(uploadCoverage(info,{verified:false,items:[]}),false)});
test('verified AI series can add exact next episode missing individual AI label; retain safety checks',()=>{const seed={...a,aiEvidence:true},meta=new Map([[seed.videoId,seed]]);assert.equal(carePlan([w],w.id,meta,[{...b,aiEvidence:false}]).added,1);assert.equal(carePlan([w],w.id,meta,[{...b,nonOriginal:true}]).added,0);assert.equal(carePlan([w],w.id,meta,[{...b,koreanEvidence:false}]).added,0);assert.equal(carePlan([w],w.id,m,[{...b,aiEvidence:false}]).reason,'candidate-rejected');assert.equal(carePlan([w],w.id,m,[a]).reason,'no-new-episode')});

test('administrator confirmed finale prevents automatic extension',()=>{const final={...w,finalEpisode:1,status:'완결'};assert.equal(careSchedule([final],{},now).length,0);assert.equal(carePlan([final],final.id,m,[b]).added,0);assert.equal(carePlan([{...final,finalEpisode:undefined}],final.id,m,[b]).added,1);});

test('production tracking requires admin review and explicit automatic publication',()=>{assert.equal(carePlan([w],w.id,m,[b],{requireAdminReview:true}).reason,'review-only');const approved={...w,adminReviewed:true,tracking:{enabled:true,autoPublish:true,matchTitle:w.title}};assert.equal(carePlan([approved],w.id,m,[b],{requireAdminReview:true}).added,1);});

test('a work hidden for missing originals reopens by itself, and only then',()=>{
 const gone={videoId:a.videoId,available:false,reason:'영상 없음',checkedAt:new Date(now-6*3600000).toISOString()},back={videoId:a.videoId,available:true},two={...w,sourceChannelId:a.channelId,episodes:[...w.episodes,{number:2,title:b.title,videoId:b.videoId,start:0}]};
 const hidden=hideUnavailable([two],[gone,{...gone,videoId:b.videoId}],[gone,{...gone,videoId:b.videoId}],now),held=keepUnavailableHeld(hidden.items,{},hidden.hidden,now);
 assert.deepEqual(Object.keys(held),['star']);assert.equal(unavailableHeld(hidden.items,held).length,1);
 const run=(rows,options,items=hidden.items,record=held)=>restoreAvailable(items,rows,record,options).restored;
 assert.deepEqual(run([gone,{...gone,videoId:b.videoId}]),[],'still missing');
 assert.deepEqual(run([]),[],'no check result');
 assert.deepEqual(run([back,{...gone,videoId:b.videoId}]),['star'],'one episode is enough');
 assert.deepEqual(run([back,{videoId:b.videoId,available:false,reason:'연령 제한'}]),[],'other restrictions stay hidden');
 const all=[back,{...back,videoId:b.videoId}];
 assert.deepEqual(restoreAvailable(hidden.items,all,held).items,[two],'nothing else changes');
 assert.deepEqual(run(all,{blocked:[b.videoId]}),[]);assert.deepEqual(run(all,{reports:[{videoId:a.videoId}]}),[]);assert.deepEqual(run(all,{reports:[{channelId:a.channelId}]}),[]);
 assert.deepEqual(run(all,{reports:[{videoId:d.videoId}]}),['star']);
 assert.deepEqual(run(all,{},hidden.items,{}),[],'hidden by the administrator');
 assert.deepEqual(run(all,{},[{...hidden.items[0],episodes:[w.episodes[0]]}]),[],'edited afterwards');
 assert.deepEqual(keepUnavailableHeld([two],held),{},'published again');
});
test('a sudden mass disappearance is treated as a faulty check',()=>{
 const items=Array.from({length:12},(_,i)=>({...w,id:'w-'+i,episodes:[{number:1,title:'1화',videoId:'mass'+String(i).padStart(7,'0'),start:0}]})),rows=n=>items.slice(0,n).map(x=>({videoId:x.episodes[0].videoId,available:false,reason:'영상 없음',checkedAt:new Date(now-6*3600000).toISOString()}));
 assert.equal(hideUnavailable(items,rows(5),rows(5),now).hidden.length,5);
 const many=hideUnavailable(items,rows(6),rows(6),now);assert.deepEqual(many.hidden,[]);assert.equal(many.skipped,6);assert.equal(many.items,items);
});
