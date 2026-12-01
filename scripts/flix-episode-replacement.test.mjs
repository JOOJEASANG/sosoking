import {test} from 'node:test';
import assert from 'node:assert/strict';
import {episodeReplacementId,episodeReplacement} from '../public/flix/curation-core.js';
import {adminPublicationWorks} from './flix-approval-plan.mjs';
import {removedVideoIds} from './flix-moderation.mjs';
const channel='UC'+'a'.repeat(22),old={number:1,title:'잘못된 원본',displayTitle:'첫 회',videoId:'aaaaaaaaaaa',start:20,end:40,duration:20,publishedAt:'2026-01-01'};
const work={id:'test',title:'작품',creator:'제작자',genre:'기타',language:'한국어',description:'소개',type:'드라마',status:'완결',sourceChannelId:channel,adminReviewed:true,finalEpisode:1,episodes:[old]};
const candidate={videoId:'bbbbbbbbbbb',title:'작품 1화',creator:'제작자',channelId:channel,verifiedPublic:true,duration:'PT2M',publishedAt:'2026-02-01T00:00:00Z'};
test('single YouTube URL or ID, reject foreign domains and multiple links',()=>{
 assert.equal(episodeReplacementId('https://youtu.be/bbbbbbbbbbb?si=x'),'bbbbbbbbbbb');
 assert.equal(episodeReplacementId('https://www.youtube.com/watch?v=bbbbbbbbbbb'),'bbbbbbbbbbb');
 assert.equal(episodeReplacementId('bbbbbbbbbbb'),'bbbbbbbbbbb');
 assert.throws(()=>episodeReplacementId('https://example.com/watch?v=bbbbbbbbbbb'));
 assert.throws(()=>episodeReplacementId('https://youtu.be/bbbbbbbbbbb https://youtu.be/ccccccccccc'));
});
test('replace the selected episode, preserve ordinal, replace metadata and reset old timing',()=>{
 const p=episodeReplacement(work,old,candidate.videoId,[candidate],[work]);
 assert.deepEqual(p.episode,{number:1,title:'작품 1화',videoId:candidate.videoId,start:0,duration:120,publishedAt:'2026-02-01'});
 const next=[{...work,episodes:[p.episode]}];
 assert.equal(adminPublicationWorks([work],next,[candidate]).length,1);
 assert.deepEqual(removedVideoIds([work],next),[old.videoId]);
});
test('reject unverified, different channel, duplicate, restricted and compilation videos',()=>{
 for(const row of [{...candidate,verifiedPublic:false},{...candidate,channelId:'UC'+'b'.repeat(22)},{...candidate,adultLabel:true},{...candidate,typeHint:'compilation'}])
  assert.throws(()=>episodeReplacement(work,old,candidate.videoId,[row],[work]));
 for(const settings of [{excluded:[candidate.videoId]},{held:[candidate.videoId]}])
  assert.throws(()=>episodeReplacement(work,old,candidate.videoId,[candidate],[work],settings));
 assert.throws(()=>episodeReplacement(work,old,candidate.videoId,[candidate],[work,{...work,id:'other',episodes:[{...old,videoId:candidate.videoId}]}]));
 const legacy={...work};delete legacy.sourceChannelId;
 assert.throws(()=>episodeReplacement(legacy,old,candidate.videoId,[candidate],[legacy],{},old.videoId));
 assert.equal(episodeReplacement(legacy,old,candidate.videoId,[candidate,{...candidate,videoId:old.videoId}],[legacy],{},old.videoId).channel,channel);
});

test('same video refresh keeps its intentional chapter range; old display title is opt-in',()=>{
 const refreshed={...candidate,videoId:old.videoId};
 const p=episodeReplacement(work,old,old.videoId,[refreshed],[work]);
 assert.deepEqual(p.episode,{number:1,title:'작품 1화',videoId:old.videoId,start:20,end:40,duration:20,publishedAt:'2026-02-01'});
 assert.equal(episodeReplacement(work,old,candidate.videoId,[candidate],[work],{},undefined,{keepDisplayTitle:true}).episode.displayTitle,'첫 회');
 assert.throws(()=>episodeReplacement(work,old,candidate.videoId,[{...candidate,publishedAt:null}],[work]),/공개일/);
});
