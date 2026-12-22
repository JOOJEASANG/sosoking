import {test} from 'node:test';import assert from 'node:assert/strict';
import {lookupLinks} from './flix-link-lookup.mjs';
import {youtubeSnapshot,youtubeStatsIndex,chooseYoutubeSnapshot} from '../public/flix/youtube-counts.js';
const ids=['aaaaaaaaaaa','bbbbbbbbbbb','ccccccccccc'],sizes=[[563,1000],[1000,563],[]];
test('one YouTube request reports counts and upright originals together',async()=>{
 let calls=0;
 const {items}=await lookupLinks(ids.join(' '),{key:'mock',fetcher:async u=>{calls++;assert.equal(u.searchParams.get('part'),'snippet,status,contentDetails,statistics,player');assert.equal(u.searchParams.get('maxHeight'),'1000');
  return {ok:true,json:async()=>({items:ids.map((id,i)=>({id,snippet:{title:'1화',channelTitle:'c',channelId:'UC'+'a'.repeat(22),publishedAt:'2026-12-01T00:00:00Z'},status:{privacyStatus:'public',embeddable:true},contentDetails:{duration:'PT3M'},statistics:{viewCount:'7'},player:{embedWidth:sizes[i][0]&&String(sizes[i][0]),embedHeight:sizes[i][1]&&String(sizes[i][1])}}))})}}});
 assert.equal(calls,1);assert.deepEqual(items.map(x=>x.vertical),[true,undefined,undefined]);
 const now=Date.now(),works=[{id:'w',episodes:ids.map((videoId,i)=>({number:i+1,videoId}))}],next=youtubeSnapshot(works,new Map(items.map(x=>[x.videoId,x])),now);
 assert.deepEqual(next.vertical,[ids[0]]);assert.ok(youtubeStatsIndex(JSON.stringify(next),now).vertical.has(ids[0]));
 // A snapshot saved before this field existed is upgraded once, then the normal cadence applies.
 const {vertical,...old}={...next,at:now-60000};assert.equal(chooseYoutubeSnapshot(old,next,now).at,now);
 assert.equal(chooseYoutubeSnapshot({...old,vertical},next,now).at,now-60000);
 assert.equal(youtubeStatsIndex({...next,vertical:['bad',ids[1],ids[1]]},now).vertical.size,1);assert.equal(youtubeStatsIndex(null).vertical.size,0);
});
