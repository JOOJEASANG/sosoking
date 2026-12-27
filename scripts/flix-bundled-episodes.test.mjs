import {test} from 'node:test';import assert from 'node:assert/strict';
import {creatorNumberedEpisodes,episodeEnd,episodeGapNumbers,episodeLabel,episodeSpan,episodeTimeline,episodeTotal,followupMatch,insertMiddleVideo,numberFromTitles,quickEpisodePlan,sourceEpisode} from '../public/flix/curation-core.js';
import {episodeCoverage} from '../public/flix/binge-core.js';import {episodeOverview} from '../public/flix/work-information.js';import {validateCatalog} from './flix-catalog-validation.mjs';import {workPageDescription} from './flix-seo.mjs';import {quizHints} from './flix-quiz-core.mjs';
const channel='UC'+'a'.repeat(22);
const titles=['[별빛서원 EP.01] 대문 | 비 오는 골목','[별빛서원 EP.02] 첫 수업','[별빛서원 EP.03-04] 휘연 · 격구전','[별빛서원 EP.05-07] 휘연 · 누명'];
const work=(extra={})=>({id:'star',title:'별빛서원',creator:'제작자',sourceChannelId:channel,genre:'기타',type:'드라마',status:'연재 중',language:'한국어',description:'소개',tracking:{enabled:false,autoPublish:false,matchTitle:'[별빛서원  ] 대문 | 비 오는 골목'},episodes:titles.map((title,i)=>({number:i+1,title,videoId:'video00000'+i,start:0,duration:300})),...extra});
const found=(title,id='finalvideo1')=>({videoId:id,title,creator:'제작자',channelId:channel,verifiedPublic:true,typeHint:'review',duration:'PT10M',publishedAt:'2026-12-20T00:00:00Z'});

test('a title that names two or more episodes is read as a range; other numbers are not',()=>{
 for(const [title,from,to] of [['[별빛서원 EP.28-30] 하람 | 끝',28,30],['별빛 28~30화',28,30],['별빛 28화~30화',28,30],['별빛 1,2화',1,2],['EP.05~06 별빛',5,6]]){const s=episodeSpan(title);assert.deepEqual([s.from,s.to],[from,to],title);assert.equal(sourceEpisode(title).number,from);assert.equal(sourceEpisode(title).to,to)}
 for(const title of ['별빛 3화','별빛 1~12화 몰아보기','EP.3 - 10년 후','별빛 2 - 3화','낙하 707-3화','별빛 시즌1-2화','별빛 EP.3 | 5-6명의 용사'])assert.equal(episodeSpan(title),null,title);
 assert.equal(sourceEpisode('[별빛서원 EP.03] 휘연').key,sourceEpisode('별빛서원 7화').key,'a subtitle after the brackets is not the work name');
 assert.notEqual(sourceEpisode('[별빛 EP.1] 시즌2 시작').key,sourceEpisode('별빛 1화').key,'a season stays part of the name');
});
test('videos counted 1, 2, 3 take the numbers of the creator only when every title agrees',()=>{
 const w=numberFromTitles(work());assert.deepEqual(w.episodes.map(episodeLabel),['1','2','3~4','5~7']);assert.equal(episodeTotal(w.episodes),7);assert.deepEqual(episodeGapNumbers(w.episodes),[]);assert.deepEqual(episodeCoverage(w).gaps,[]);
 assert.deepEqual(w.episodes.map(e=>e.number),[1,2,3,4],'playback and history numbers stay');assert.equal(numberFromTitles(w),w);validateCatalog([w]);
 const mixed=work();mixed.episodes[3]={...mixed.episodes[3],title:'다른 작품 EP.05-07'};assert.equal(numberFromTitles(mixed),mixed);
 const plain={...work(),episodes:work().episodes.slice(0,2)};assert.equal(numberFromTitles(plain),plain);
 const missing=work();missing.episodes.splice(2,1);missing.episodes[2].number=3;assert.deepEqual(episodeGapNumbers(numberFromTitles(missing).episodes),[3,4]);
 const rows=episodeTimeline({...w,compilations:[{title:'1~4화 몰아보기',videoId:'binge000001',duration:900,from:1,to:4}]});assert.deepEqual(rows.map(r=>r.kind==='compilation'?'몰':episodeLabel(r.episode)),['몰','1','2','3~4','5~7']);
});
test('the last bundled video is added in every way with its real numbers',()=>{
 const last=found('[별빛서원 EP.08-10] 하람 · 결전 | 끝'),labels=w=>w.episodes.map(episodeLabel);
 const board=creatorNumberedEpisodes([last],work());assert.deepEqual(board.map(episodeLabel),['1','2','3~4','5~7','8~10']);validateCatalog([{...work(),status:'완결',finalEpisode:board.length,episodes:board}]);
 const quick=quickEpisodePlan([work()],'star',[last.videoId],[found(titles[0],'video000000'),last]);assert.deepEqual(labels(quick[0]),['1','2','3~4','5~7','8~10']);validateCatalog(quick);
 const middle=insertMiddleVideo([work()],'star',5,last.videoId,[last]);assert.equal(middle.compilation,false);assert.deepEqual(labels(middle.items[0]),['1','2','3~4','5~7','8~10']);validateCatalog(middle.items);
 assert.equal(followupMatch(work(),sourceEpisode(last.title)),'exact');assert.equal(followupMatch(work(),sourceEpisode('[별빛서원 EP.06] 다시')),'','an episode inside a bundle is already there');
 assert.throws(()=>quickEpisodePlan([work()],'star',[last.videoId],[{...last,title:'[별빛서원 EP.09-10] 결전'}]),/연속되지/);
 assert.throws(()=>creatorNumberedEpisodes([found('[별빛서원 EP.07-08] 겹침')],work()),/중복되거나/);
 const two=creatorNumberedEpisodes([found('별빛 1~2화','aaaaaaaaaaa'),found('별빛 3~4화','bbbbbbbbbbb')]);assert.deepEqual(two.map(episodeLabel),['1~2','3~4']);assert.equal(episodeEnd(two[1]),4);
});
test('pages say the real episode numbers',()=>{
 const w=numberFromTitles(work());assert.match(episodeOverview(w,w.episodes[2]),/^별빛서원 3~4화 · /);assert.match(workPageDescription(w),/연재 중 7개 회차를 1화부터/);assert.match(quizHints({...work(),episodes:work().episodes})[0],/7화/);
});
