import {test} from 'node:test';import assert from 'node:assert/strict';
import {applySubmission,checkVideos,freeSlot,openSeries,orderVideos,reviewNotes,submissionFields,submissionLinks,suggestedTitle,SUBMISSION_VIDEOS} from './flix-creator-works-core.mjs';
import {adminPublicationWorks} from './flix-approval-plan.mjs';
import {episodeUpdateEligible} from '../public/flix/curation-core.js';
import {classifications,workFormType} from '../public/flix/classification.js';
import {creatorRows} from './flix-creator-rows.mjs';import {creatorNews} from './flix-creator-news-core.mjs';
const own='UC'+'a'.repeat(22),other='UC'+'b'.repeat(22),now=Date.UTC(2026,11,30);
const video=(id,title,extra={})=>({videoId:id.padEnd(11,'0'),title,creator:'가 제작자',channelId:own,verifiedPublic:true,aiEvidence:true,typeHint:'review',duration:'PT10M',publishedAt:'2026-12-0'+(1+id.length%8)+'T00:00:00Z',...extra});
const ep=(n,extra)=>video('ep'+n,'달빛 여관 '+n+'화',extra);
const work=(extra={})=>({id:'moon',title:'달빛 여관',creator:'가 제작자',sourceChannelId:own,type:'드라마',genre:'판타지',language:'한국어',description:'소개',status:'연재 중',adminReviewed:true,automationLocked:true,addedAt:'2026-12-01',episodes:[{number:1,title:'달빛 여관 1화',videoId:'ep1'.padEnd(11,'0'),start:0}],...extra});
const ids=rows=>rows.map(c=>c.videoId).join(' ');
const apply=(rows,extra={},items=[])=>applySubmission(items,{kind:'new',channelId:own,title:'달빛 여관',form:'ongoing',genre:'판타지·사극',description:'여관 이야기',videos:ids(rows),workId:'',...extra},rows,{now});
test('only video addresses are taken and three applications a day fit',()=>{
 assert.deepEqual(submissionLinks('https://youtu.be/abcdefghijk\nhttps://www.youtube.com/watch?v=abcdefghijk https://www.youtube.com/shorts/bbbbbbbbbbb'),['abcdefghijk','bbbbbbbbbbb']);
 assert.throws(()=>submissionLinks('https://www.youtube.com/@studio'),/영상 주소/);assert.throws(()=>submissionLinks(''),/유튜브/);
 assert.throws(()=>submissionLinks(Array.from({length:SUBMISSION_VIDEOS+1},(_,i)=>String(i).padStart(11,'a')).join(' ')),/30개/);
 assert.equal(freeSlot('me',5,[]),'me_5_1');assert.equal(freeSlot('me',5,['me_5_1','me_5_3','me_4_2']),'me_5_2');assert.throws(()=>freeSlot('me',5,['me_5_1','me_5_2','me_5_3']),/하루 3건/);
});
test('every refused video says what to do',()=>{
 const rows=[ep(1),ep(2),video('else','다른 채널',{channelId:other}),video('adult','성인',{adultLabel:true}),video('teaser','예고편',{typeHint:'trailer'})],ask=['ep1','ep2','else','adult','teaser','closed','gone'].map(x=>x.padEnd(11,'0'));
 const {ready,problems}=checkVideos(ask,{items:rows,rejected:[{videoId:'closed00000',reason:'외부 재생 제한'}]},{channelId:own,items:[work()]});
 assert.deepEqual(ready.map(c=>c.videoId),['ep200000000']);assert.deepEqual(problems.map(p=>p.reason.split(' ')[0]),['이미','인증한','성인','예고편은','다른','유튜브에서']);
 assert.deepEqual(checkVideos(['ep100000000'],{items:[ep(1)]},{channelId:own,items:[work()],workId:'moon'}).already,['ep100000000']);
 assert.match(checkVideos(['ep100000000'],{items:[ep(1)]},{channelId:own,items:[work({hidden:true})]}).problems[0].reason,/숨긴/);
});
test('videos follow the episode numbers, otherwise the publication date',()=>{
 assert.deepEqual(orderVideos([ep(3),ep(1),ep(2)]).map(c=>c.title.slice(-2)),['1화','2화','3화']);assert.equal(suggestedTitle([ep(1)]),'달빛 여관');
 assert.deepEqual(orderVideos([video('b','둘째',{publishedAt:'2026-12-09'}),video('a','첫째',{publishedAt:'2026-12-02'})]).map(c=>c.title),['첫째','둘째']);
});
test('a new series keeps the creator text and passes the ordinary publication check',()=>{
 const rows=[ep(1),ep(2),ep(4)],{items,workId,added}=apply(rows),w=items[0];
 assert.equal(added,3);assert.equal(w.id,workId);assert.equal(w.title,'달빛 여관');assert.equal(w.description,'여관 이야기');assert.deepEqual(classifications(w),['판타지','사극']);assert.equal(workFormType(w),'시리즈');assert.equal(w.status,'연재 중');
 assert.deepEqual(w.episodes.map(e=>[e.number,e.sourceNumber]),[[1,undefined],[2,undefined],[3,4]]);assert.equal(adminPublicationWorks([],items,rows).length,1);assert.ok(episodeUpdateEligible(w),'later episodes are still looked for');
 assert.throws(()=>adminPublicationWorks([],items,rows,{excluded:[rows[0].videoId]}),/제외/);
});
test('one video becomes a finished short film and nothing is left to edit',()=>{
 const rows=[video('film','마지막 등대')],w=apply(rows,{form:'single',title:'마지막 등대',genre:'드라마·감동'}).items[0];
 assert.equal(w.status,'완결');assert.equal(workFormType(w),'단편');assert.equal(w.episodes.length,1);assert.deepEqual(classifications(w).slice(1),['드라마','감동']);assert.equal(openSeries([w]).length,0);
 assert.throws(()=>apply([ep(1),ep(2)],{form:'single'}),/하나만/);
});
test('episodes are added once, in order, and only to an open series of the same channel',()=>{
 const items=[work()],add=(rows,extra,list=items)=>applySubmission(list,{kind:'episodes',channelId:own,workId:'moon',form:'ongoing',videos:ids(rows),...extra},rows);
 const next=add([ep(2),ep(3)]);assert.equal(next.added,2);assert.deepEqual(next.items[0].episodes.map(e=>e.title),['달빛 여관 1화','달빛 여관 2화','달빛 여관 3화']);assert.equal(items[0].episodes.length,1);
 assert.equal(add([ep(2)],{form:'finished'}).items[0].status,'완결');
 // The scheduled check may have added the same episode while the application waited.
 const again=add([ep(1),ep(2)]);assert.equal(again.added,1);const same=add([ep(1)]);assert.equal(same.added,0);assert.equal(same.items,items);
 const closed=add([ep(1)],{form:'finished'});assert.equal(closed.added,0);assert.equal(closed.items[0].status,'완결');assert.equal(closed.items[0].episodes.length,1);assert.equal(closed.items[0].tracking.enabled,false);assert.doesNotThrow(()=>adminPublicationWorks(items,closed.items,[ep(1)]));assert.equal(add([ep(1)],{form:'finished'},closed.items).items,closed.items);
 assert.throws(()=>add([ep(2)],{channelId:other}),/찾지 못했/);assert.throws(()=>add([ep(2)],{},[work({status:'완결'})]),/연재 중/);assert.throws(()=>add([ep(2,{channelId:other})]),/인증한 채널/);
});
test('an incomplete or forged application is never published',()=>{
 for(const [extra,text] of [[{title:' '},/작품 이름/],[{description:''},/소개/],[{genre:''},/장르/],[{genre:'가·나·다·라'},/장르/],[{form:'x'},/형태/],[{kind:'x'},/신청 내용/],[{videos:''},/영상이 없/]])assert.throws(()=>apply([ep(1)],extra),text);
 assert.throws(()=>applySubmission([],{kind:'new',channelId:own,title:'a',form:'single',genre:'SF',description:'a',videos:'ep100000000'},[],{now}),/확인하지 못한/);
 assert.throws(()=>apply([ep(1)],{},[work({id:'yt-ep100000000',episodes:[{number:1,title:'x',videoId:'zzzzzzzzzzz'}]})]),/이미 있습니다/);
 assert.equal(submissionFields({title:' 가  나 ',description:'다',genres:['호러','공포'],form:'single'}).genre,'공포');
});
test('the operator is told what deserves a look',()=>{
 const s={kind:'new',channelId:own,title:'달빛 여관'};assert.deepEqual(reviewNotes(s,[ep(1)],[]),[]);
 assert.match(reviewNotes(s,[ep(1,{aiEvidence:false,vertical:true})],[work()]).join(),/AI 제작.*세로.*같은 이름/s);
 const e={kind:'episodes',channelId:own,workId:'moon'};assert.deepEqual(reviewNotes(e,[ep(2)],[work()]),[]);assert.match(reviewNotes(e,[ep(4)],[work()]).join(),/다음 회차는 2화.*4화부터/);
});
test('the application is its own row while the finished creator stays in the list',()=>{
 const {rows}=creatorRows({items:[work()],channels:[{id:own,name:'가 제작자',ownerUid:'me'}],online:new Map([[own,{state:'agreed'}]]),submissions:[{id:'me_5_1',channelId:own,kind:'new',title:'새 작품',count:2,at:9}]});
 assert.deepEqual(rows.map(r=>[r.key,r.step.group,r.step.next,r.step.turn]),[['submit:me_5_1','applied','review','me'],[own,'done','','none']]);
 const at=n=>({toMillis:()=>n});assert.deepEqual(creatorNews({works:[{state:'approved',kind:'new',title:'새 작품',updatedAt:at(5)},{state:'pending',kind:'new',title:'x',updatedAt:at(6)}]}),[{at:5,text:'새 작품 등록 · 공개됨 · 새 작품',tab:'works'}]);
});
