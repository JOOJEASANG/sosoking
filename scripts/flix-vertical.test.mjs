import {test} from 'node:test';import assert from 'node:assert/strict';
import {lookupLinks} from './flix-link-lookup.mjs';
import {youtubeSnapshot,verticalVideos,verticalVideoIds} from '../public/flix/youtube-counts.js';
const ids=['aaaaaaaaaaa','bbbbbbbbbbb','ccccccccccc'],sizes=[[563,1000],[1000,563],[]];
test('one YouTube request reports counts and upright originals together',async()=>{
 let calls=0;
 const {items}=await lookupLinks(ids.join(' '),{key:'mock',fetcher:async u=>{calls++;assert.equal(u.searchParams.get('part'),'snippet,status,contentDetails,statistics,player');assert.equal(u.searchParams.get('maxHeight'),'1000');
  return {ok:true,json:async()=>({items:ids.map((id,i)=>({id,snippet:{title:'1화',channelTitle:'c',channelId:'UC'+'a'.repeat(22),publishedAt:'2026-12-01T00:00:00Z'},status:{privacyStatus:'public',embeddable:true},contentDetails:{duration:'PT3M'},statistics:{viewCount:'7'},player:{embedWidth:sizes[i][0]&&String(sizes[i][0]),embedHeight:sizes[i][1]&&String(sizes[i][1])}}))})}}});
 assert.equal(calls,1);assert.deepEqual(items.map(x=>x.vertical),[true,undefined,undefined]);
 const works=[{id:'w',episodes:ids.map((videoId,i)=>({number:i+1,videoId}))}],metadata=new Map(items.map(x=>[x.videoId,x]));
 assert.deepEqual(verticalVideos(works,metadata),[ids[0]]);
 // A video that could not be checked keeps its known shape; removed works drop out.
 assert.deepEqual(verticalVideos(works,new Map(),[ids[0],'zzzzzzzzzzz']),[ids[0]]);assert.deepEqual(verticalVideos(works,metadata,[ids[1]]),[ids[0]]);
 assert.deepEqual(verticalVideoIds(['bad',ids[1],ids[1],null]),[ids[1]]);assert.deepEqual(verticalVideoIds(undefined),[]);
 // The saved count format must stay exactly as the database rules expect.
 assert.deepEqual(Object.keys(youtubeSnapshot(works,metadata,Date.now())),['at','rows']);
});
