import {test} from 'node:test';import assert from 'node:assert/strict';import {creatorNumberedEpisodes,creatorEpisodeNumbers,episodeGapNumbers,displayedEpisodeNumber,insertExternalEpisode,insertMiddleVideo,episodeTimeline} from '../public/flix/curation-core.js';
import {validateCatalog} from './flix-catalog-validation.mjs';
const row=n=>({title:'별빛 '+n+'화',videoId:String(n).padStart(11,'0'),duration:'PT2M'});
const work=episodes=>({id:'test',title:'별빛',creator:'제작자',genre:'기타',type:'드라마',status:'연재 중',language:'한국어',description:'소개',episodes});
test('missing first and middle episodes do not renumber playable originals',()=>{const e=creatorNumberedEpisodes([row(2),row(4)]);assert.deepEqual(e.map(displayedEpisodeNumber),[2,4]);assert.deepEqual(e.map(x=>x.number),[1,2]);assert.deepEqual(episodeGapNumbers(e),[1,3]);validateCatalog([work(e)]);assert.deepEqual(creatorNumberedEpisodes([row(5)],work(e)).map(displayedEpisodeNumber),[2,4,5])});
test('duplicates and backwards selections require review; old catalog stays valid',()=>{assert.throws(()=>creatorEpisodeNumbers([row(2),row(2)]));assert.throws(()=>creatorEpisodeNumbers([row(3),row(2)]));const e=creatorNumberedEpisodes([row(1),row(2)]);assert.equal(e[0].sourceNumber,undefined);validateCatalog([work(e)]);assert.throws(()=>validateCatalog([work([{...e[0],sourceNumber:2},e[1]])]))});

test('a newly unrestricted official original fills a reserved gap without changing labels of later episodes',()=>{const channel='UC'+'a'.repeat(22),w={...work(creatorNumberedEpisodes([row(2),row(4)])),sourceChannelId:channel};const c={...row(1),channelId:channel,verifiedPublic:true,publishedAt:'2026-12-01'};const next=insertExternalEpisode([w],w.id,1,c.videoId,[c]);assert.deepEqual(next[0].episodes.map(displayedEpisodeNumber),[1,2,4]);assert.deepEqual(episodeGapNumbers(next[0].episodes),[3]);validateCatalog(next);assert.throws(()=>insertExternalEpisode([w],w.id,1,c.videoId,[{...c,verifiedPublic:false}]));assert.throws(()=>insertExternalEpisode([w],w.id,2,c.videoId,[c]));});

test('legacy fifth slot containing sixth original accepts normal fifth without a separate repair',()=>{const channel='UC'+'a'.repeat(22),episodes=[1,2,3,4,6,7].map((n,i)=>({number:i+1,title:row(n).title,videoId:row(n).videoId,start:0})),w={...work(episodes),sourceChannelId:channel},c={...row(5),channelId:channel,verifiedPublic:true,publishedAt:'2026-12-10'};const next=insertExternalEpisode([w],w.id,5,c.videoId,[c]);assert.deepEqual(next[0].episodes.map(displayedEpisodeNumber),[1,2,3,4,5,6,7]);assert.deepEqual(next[0].episodes.map(e=>e.videoId),[1,2,3,4,5,6,7].map(n=>row(n).videoId));validateCatalog(next);assert.throws(()=>insertExternalEpisode([w],w.id,4,c.videoId,[c]));});
test('manual review fills a reserved gap with a differently formatted title, but preserves other gaps and channel checks',()=>{const channel='UC'+'a'.repeat(22),w={...work(creatorNumberedEpisodes([row(1),row(4),row(6)])),sourceChannelId:channel},c={...row(3),title:'특별 제목',channelId:channel,verifiedPublic:true,publishedAt:'2026-12-10'};assert.throws(()=>insertExternalEpisode([w],w.id,2,c.videoId,[c],{}, {allowTitleMismatch:true}));const next=insertExternalEpisode([w],w.id,2,c.videoId,[c],{}, {allowTitleMismatch:true,sourceNumber:3});assert.deepEqual(next[0].episodes.map(displayedEpisodeNumber),[1,3,4,6]);assert.deepEqual(episodeGapNumbers(next[0].episodes),[2,5]);validateCatalog(next);assert.throws(()=>insertExternalEpisode([w],w.id,2,c.videoId,[{...c,channelId:'UC'+'b'.repeat(22)}],{}, {allowTitleMismatch:true,sourceNumber:3}));assert.throws(()=>insertExternalEpisode([w],w.id,2,c.videoId,[c],{excluded:[c.videoId]}, {allowTitleMismatch:true,sourceNumber:3}));});

test('middle compilation with explicit original range covers gaps and preserves every existing video',()=>{
 const channel='UC'+'a'.repeat(22),w={...work(creatorNumberedEpisodes([row(1),row(2),row(3),row(4),row(8)])),sourceChannelId:channel},c={videoId:'comp0000001',title:'별빛 5~7화 몰아보기',creator:w.creator,channelId:channel,verifiedPublic:true,typeHint:'compilation',duration:'PT18M',publishedAt:'2026-12-10'};
 const p=insertMiddleVideo([w],w.id,5,c.videoId,[c]);
 assert.equal(p.compilation,true);assert.deepEqual([p.from,p.to],[5,7]);
 assert.deepEqual(p.items[0].episodes,w.episodes);assert.deepEqual(episodeGapNumbers(p.items[0].episodes),[5,6,7]);validateCatalog(p.items);
 assert.deepEqual(episodeTimeline(p.items[0]).map(x=>[x.kind,x.number]),[['episode',1],['episode',2],['episode',3],['episode',4],['compilation',5],['episode',8]]);
 assert.deepEqual(episodeTimeline(p.items[0],{reverse:true}).map(x=>x.number),[8,5,4,3,2,1]);
 assert.throws(()=>insertMiddleVideo([w],w.id,5,c.videoId,[c],{}, {sourceNumber:6,endNumber:7}));
 assert.throws(()=>insertMiddleVideo([w],w.id,5,c.videoId,[{...c,channelId:'UC'+'b'.repeat(22)}]));
 assert.throws(()=>insertMiddleVideo([w],w.id,5,c.videoId,[c],{excluded:[c.videoId]}));
 assert.throws(()=>insertMiddleVideo(p.items,w.id,5,c.videoId,[c]));
 const hidden={...p.items[0],compilations:p.items[0].compilations.map(x=>({...x,hidden:true}))};assert.deepEqual(episodeTimeline(hidden).filter(x=>x.kind==='gap').map(x=>x.number),[5,6,7]);
});
test('manual combined-video range and ordinary middle insertion share one entry point',()=>{
 const channel='UC'+'a'.repeat(22),w={...work(creatorNumberedEpisodes([row(1),row(4)])),sourceChannelId:channel},c={videoId:'comp0000002',title:'별빛 통합 영상',creator:w.creator,channelId:channel,verifiedPublic:true,typeHint:'compilation',duration:'PT6M',publishedAt:'2026-12-10'};
 assert.throws(()=>insertMiddleVideo([w],w.id,2,c.videoId,[c]));
 const p=insertMiddleVideo([w],w.id,2,c.videoId,[c],{}, {sourceNumber:2,endNumber:3});validateCatalog(p.items);assert.deepEqual(episodeTimeline(p.items[0]).map(x=>x.number),[1,2,4]);
 const single={...row(2),channelId:channel,verifiedPublic:true,publishedAt:'2026-12-10'};
 const q=insertMiddleVideo([w],w.id,2,single.videoId,[single]);assert.equal(q.compilation,false);assert.deepEqual(q.items[0].episodes.map(displayedEpisodeNumber),[1,2,4]);validateCatalog(q.items);
});

test('forced middle insertion uses selected position even with a conflicting source title or combined original',()=>{
 const channel='UC'+'a'.repeat(22),w={...work(creatorNumberedEpisodes([row(1),row(2),row(3)])),sourceChannelId:channel},c={videoId:'forced00001',title:'별빛 99화',creator:w.creator,channelId:channel,verifiedPublic:true,typeHint:'review',duration:'PT8M',publishedAt:'2026-12-10'};
 assert.throws(()=>insertMiddleVideo([w],w.id,2,c.videoId,[c]));
 const p=insertMiddleVideo([w],w.id,2,c.videoId,[c],{}, {force:true});assert.equal(p.compilation,false);validateCatalog(p.items);assert.deepEqual(p.items[0].episodes.map(e=>e.videoId),[row(1).videoId,c.videoId,row(2).videoId,row(3).videoId]);assert.deepEqual(p.items[0].episodes.map(displayedEpisodeNumber),[1,2,3,4]);
 assert.throws(()=>insertMiddleVideo(p.items,w.id,2,c.videoId,[c],{}, {force:true}));assert.throws(()=>insertMiddleVideo([w],w.id,2,c.videoId,[{...c,channelId:'UC'+'b'.repeat(22)}],{}, {force:true}));assert.throws(()=>insertMiddleVideo([w],w.id,2,c.videoId,[c],{excluded:[c.videoId]}, {force:true}));assert.throws(()=>insertMiddleVideo([w],w.id,2,c.videoId,[{...c,typeHint:'trailer'}],{}, {force:true}));
 const combined={...c,title:'별빛 1~5화 몰아보기',typeHint:'compilation'};const q=insertMiddleVideo([w],w.id,2,c.videoId,[combined],{}, {force:true});assert.equal(q.compilation,false);assert.equal(q.items[0].episodes[1].videoId,c.videoId);validateCatalog(q.items);
});
