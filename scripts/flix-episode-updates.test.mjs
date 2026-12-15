import {test} from 'node:test';import assert from 'node:assert/strict';import {updatePlan,channelCandidates,scanEpisodeUpdates,retainUpdates,DAILY_CHANNEL_LIMIT,CHANNEL_BATCH_LIMIT} from './flix-episode-updates.mjs';const H=3600000,channel='UC'+'a'.repeat(22),now=Date.parse('2026-12-02T03:00:00Z'),w={id:'series',title:'별빛 이야기',status:'연재 중',sourceChannelId:channel,automationLocked:true,episodes:[{number:1,title:'별빛 이야기 1화',videoId:'aaaaaaa0001',start:0}]};const c={videoId:'aaaaaaa0002',title:'별빛 이야기 2화',channelId:channel,verifiedPublic:true,typeHint:'review',duration:'PT90S',publishedAt:'2026-12-01',externalOnly:true};test('review only, exact title/channel and short external episodes',()=>{const out=channelCandidates([w],[w],[c,{...c,videoId:'aaaaaaa0003',title:'별빛 이야기 3화 예고'},{...c,videoId:'aaaaaaa0004',channelId:'UC'+'b'.repeat(22)}],[],now);assert.equal(out.length,1);assert.equal(out[0].episode,2);assert.ok(out[0].externalOnly);assert.equal(retainUpdates([{...w,finalEpisode:1,status:'완결'}],out,[],now).length,0);assert.equal(retainUpdates([w],out,[c.videoId],now).length,0);assert.equal(w.episodes.length,1)});test('daily cap and shared channel lookup with reservation before fetch',async()=>{const works=Array.from({length:12},(_,i)=>({...w,id:'w'+i,sourceChannelId:'UC'+String(i).padStart(22,'0')}));assert.equal(updatePlan(works,{},now).due.length,12);let calls=0,reserved=false;const out=await scanEpisodeUpdates([w,{...w,id:'other',title:'다른 작품',episodes:[{...w.episodes[0],title:'다른 작품 1화',videoId:'bbbbbbb0001'}]}],{},[],{now,reserve:async state=>{reserved=true;assert.equal(state.used,1)},lookup:async id=>{assert.ok(reserved);calls++;return {verified:true,channels:[id],items:[c]}}});assert.equal(calls,1);assert.equal(out.rows.length,1);assert.equal(updatePlan([w],out.state,now+H).due.length,0);assert.equal(updatePlan([w],out.state,now+24*H).due.length,1)});
test('review candidates do not require obsolete automatic tracking toggles',()=>{for(const tracking of [undefined,{enabled:false,autoPublish:false,matchTitle:w.title},{enabled:true,autoPublish:true,matchTitle:w.title}]){const work={...w,tracking};assert.equal(updatePlan([work],{},now).eligible,1);assert.equal(channelCandidates([work],[work],[c],[],now).length,1)}});

test('review-only search keeps conservative similar titles and inconsistent prior episode numbers',()=>{const variant={...c,title:'별빛 이야기 특별편 2화'};const out=channelCandidates([w],[w],[variant],[],now);assert.equal(out.length,1);assert.equal(out[0].match,'review');assert.equal(retainUpdates([w],out,[],now).length,1);const mismatch={...w,episodes:[{...w.episodes[0],title:'별빛 이야기 7화'}]};assert.equal(channelCandidates([mismatch],[mismatch],[c],[],now)[0].match,'review');const other={...w,id:'other',title:'별빛 이야기 특별편',episodes:[{...w.episodes[0],title:'별빛 이야기 특별편 1화',videoId:'bbbbbbb0001'}]};assert.equal(channelCandidates([w,other],[w],[variant],[],now).length,0);assert.equal(channelCandidates([w],[w],[{...variant,title:'완전히 다른 작품 2화'}],[],now).length,0);assert.equal(channelCandidates([w],[w],[{...variant,verifiedPublic:false}],[],now).length,0);});

test('partial channel scans keep unseen candidates for seven days and discard rechecked exclusions',async()=>{
 const episode=n=>({...c,videoId:'episode'+String(n).padStart(4,'0'),title:w.title+' '+n+'화'});
 const old=channelCandidates([w],[w],[2,3,4,5,6].map(episode),[],now-H);
 old.find(row=>row.episode===6).checkedAt=now-8*24*H;
 const page={verified:true,channels:[channel],truncated:true,items:[{...episode(3),title:'예고편'},episode(5),episode(7)],rejected:[{videoId:episode(4).videoId,reason:'비공개 영상'}]};
 const scan=result=>scanEpisodeUpdates([w],{},old,{now,reserve:async()=>{},lookup:async()=>result});
 const partial=await scan(page);
 assert.deepEqual(partial.rows.map(row=>row.episode),[2,5,7]);
 assert.deepEqual(new Set(partial.state.audit[channel].inspected),new Set([3,4,5,7].map(n=>episode(n).videoId)));
 assert.equal(updatePlan([w],partial.state,now+8*24*H).state.audit[channel].inspected,undefined);
 assert.equal(partial.rows[0].checkedAt,now-H);
 assert.equal(partial.rows[1].checkedAt,now);
 assert.deepEqual((await scan({...page,truncated:false})).rows.map(row=>row.episode),[5,7]);
 const failed=await scan({verified:false});
 assert.equal(failed.failed,1);
 assert.equal(failed.state.used,1);
 assert.deepEqual(failed.rows.map(row=>row.episode),[2,3,4,5]);
});

test('expanded quota checks 50 channels per run and 100 per Korean day',()=>{const works=Array.from({length:120},(_,i)=>({...w,id:'w'+i,sourceChannelId:'UC'+String(i).padStart(22,'0')}));assert.equal(updatePlan(works,{},now).due.length,CHANNEL_BATCH_LIMIT);const day=updatePlan(works,{},now).state.day;assert.equal(updatePlan(works,{day,used:95},now).due.length,5);assert.equal(updatePlan(works,{day,used:DAILY_CHANNEL_LIMIT},now).due.length,0);assert.equal(updatePlan(works,{day,used:DAILY_CHANNEL_LIMIT},now+24*H).due.length,CHANNEL_BATCH_LIMIT);});
