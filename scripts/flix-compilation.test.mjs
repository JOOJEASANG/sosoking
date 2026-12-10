import {test} from 'node:test';
import assert from 'node:assert/strict';
import {compilationIdentity,matchingCompilationWorks,addCompilation,quickCompilationPlan,originalIds,reorganizeWorks,manualVideoBlock,manualVideoWarnings} from '../public/flix/curation-core.js';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {validateCatalog as localValidate} from './flix-catalog-review.mjs';
import {autoPublishWorks,hideAgeRestricted} from './flix-auto-publish.mjs';
import {removedVideoIds} from './flix-moderation.mjs';
import {youtubeSnapshot} from '../public/flix/youtube-counts.js';
import {quickReviewPlan} from '../public/flix/quick-review.js';
const channel='UC'+'a'.repeat(22),now=Date.now();
const work={id:'star',title:'별빛',creator:'제작자',sourceChannelId:channel,genre:'SF',language:'한국어',description:'소개',type:'드라마',status:'연재 중',episodes:[{number:1,title:'별빛 1화',videoId:'aaaaaaaaaaa'},{number:2,title:'별빛 2화',videoId:'bbbbbbbbbbb'}]};
const c={title:'AI 드라마 별빛 1~2화 몰아보기',videoId:'ccccccccccc',creator:'제작자',channelId:channel,verifiedPublic:true,aiEvidence:true,koreanEvidence:true,autoKind:'드라마',typeHint:'compilation',discoveryKind:'series-compilation',duration:'PT25M',publishedAt:new Date(now-3600000).toISOString(),checkedAt:new Date(now).toISOString(),viewCount:5000,likeCount:120};
test('explicit full and partial ranges and channel matching',()=>{assert.deepEqual(compilationIdentity(c.title),{key:'별빛',from:1,to:2});assert.deepEqual(compilationIdentity('별빛 3~5화 통합본'),{key:'별빛',from:3,to:5});assert.equal(matchingCompilationWorks([work],c).length,1);assert.equal(matchingCompilationWorks([work],{...c,channelId:'UC'+'b'.repeat(22)}).length,0);assert.equal(matchingCompilationWorks([{...work,title:'별빛 시즌 2',episodes:[{...work.episodes[0],title:'별빛 시즌 2 1화'}]}],c).length,0)});
test('trusted automatic and reviewed alternatives preserve ID, episodes and original metrics',()=>{const r=autoPublishWorks([work],[c],{trusted:[channel]},now);assert.equal(r.published.length,0);assert.equal(r.linked.length,1);assert.deepEqual(r.items[0].episodes,work.episodes);assert.equal(r.items[0].id,work.id);assert.equal(r.items[0].compilations[0].videoId,c.videoId);assert.equal(autoPublishWorks(r.items,[c],{trusted:[channel]},now).linked.length,0);assert.equal(autoPublishWorks([work],[c],{},now).linked.length,0);assert.equal(quickReviewPlan([work],[{items:[c]}],{},now).items[0].compilations.length,1);assert.equal(youtubeSnapshot(r.items,new Map([[c.videoId,c]]),now).rows[0][1],5000);assert.deepEqual(removedVideoIds(r.items,[work]),[c.videoId]);});
test('duplicate originals rejected by both catalog validators and age restriction hides only compilation',()=>{const items=addCompilation([work],work.id,c);for(const validate of [validateCatalog,localValidate]){assert.doesNotThrow(()=>validate(items));assert.throws(()=>validate([{...items[0],compilations:[{...items[0].compilations[0],videoId:work.episodes[0].videoId}]}]),/compilation/)}const hidden=hideAgeRestricted(items,[{available:false,reason:'연령 제한',videoId:c.videoId}]).items;assert.equal(hidden[0].hidden,undefined);assert.equal(hidden[0].compilations[0].hidden,true);assert.deepEqual(hidden[0].episodes,work.episodes);assert.equal(originalIds(hidden[0]).length,3);});
test('ambiguous or missing channel identity stays in review',()=>{const legacy={...work};delete legacy.sourceChannelId;assert.equal(autoPublishWorks([legacy],[c],{trusted:[channel]},now).published.length,0);assert.throws(()=>addCompilation([work],work.id,{...c,channelId:'UC'+'b'.repeat(22)},{manual:true}));assert.equal(autoPublishWorks([{...work,automationLocked:true}],[c],{trusted:[channel]},now).linked.length,0);});

test('moving episodes cannot silently drop attached compilation',()=>{const items=addCompilation([work],work.id,c);assert.throws(()=>reorganizeWorks(items,{sourceId:work.id,numbers:[1],newTitle:'새 작품',newId:'split-new'}),/몰아보기/);});

test('manual short compilations pass validation while automatic minimum remains unchanged',()=>{const short={...c,duration:'PT90S'};assert.throws(()=>addCompilation([work],work.id,short),/10분/);const items=addCompilation([work],work.id,short,{manual:true});assert.equal(items[0].compilations[0].duration,90);assert.doesNotThrow(()=>validateCatalog(items));assert.equal(manualVideoBlock(short),'');assert.match(manualVideoBlock({...short,verifiedPublic:false}),/API/);assert.match(manualVideoBlock({...short,adultLabel:true}),/성인/);assert.match(manualVideoBlock(short,{excluded:[short.videoId]}),/제외/);assert.match(manualVideoBlock(short,{held:[short.videoId]}),/보류/);assert.match(manualVideoBlock(short,{registered:[short.videoId]}),/등록/);assert.ok(manualVideoWarnings({...short,nonOriginal:true,typeHint:'trailer'}).length>=2)});

test('selected work compilation flow validates official channel, preserves episodes, and records publication evidence',()=>{
 const legacy={...work};delete legacy.sourceChannelId;
 const seed={...c,videoId:work.episodes[0].videoId};
 const result=quickCompilationPlan([legacy],legacy.id,c.videoId,[seed,c]);
 assert.deepEqual(result[0].episodes,legacy.episodes);
 assert.equal(result[0].sourceChannelId,channel);assert.equal(result[0].adminReviewed,true);
 assert.equal(result[0].compilations[0].videoId,c.videoId);validateCatalog(result);
 assert.throws(()=>quickCompilationPlan([legacy],legacy.id,c.videoId,[c]));
 assert.throws(()=>quickCompilationPlan([work],work.id,c.videoId,[{...c,channelId:'UC'+'b'.repeat(22)}]));
 assert.throws(()=>quickCompilationPlan([work],work.id,c.videoId,[c],{excluded:[c.videoId]}));
 assert.throws(()=>quickCompilationPlan(result,work.id,c.videoId,[c]));
 assert.throws(()=>quickCompilationPlan([work],work.id,c.videoId,[{...c,externalOnly:true}]));
});
