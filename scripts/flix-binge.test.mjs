import {test} from 'node:test';import assert from 'node:assert/strict';import {dayKey,surpriseWork,timePicks,calendarEntries,episodeCoverage,newSavedEpisodes,episodeFingerprint,preferencePicks,reconcileHistory} from '../public/flix/binge-core.js';
const e=(n,d=600,extra={})=>({number:n,title:n+'화',videoId:'video'+n,duration:d,...extra}),w=(id,episodes,extra={})=>({id,title:id,genre:'사극',episodes,...extra});
test('time picks account for remaining playback and omit unknown and finished',()=>{const works=[w('a',[e(1,1200)]),w('b',[e(1,undefined,{duration:undefined})]),w('c',[e(1)])];assert.deepEqual(timePicks(works,{'a:1':{time:700},'c:1':{done:true}},10).map(x=>x.w.id),['a'])});
test('calendar only confirmed dates, optional favorites',()=>{const works=[w('a',[e(1,600,{publishedAt:'2026-11-10'}),e(2)]),w('b',[e(1,600,{publishedAt:'2026-11-12'})])];assert.equal(calendarEntries(works,'2026-11').length,2);assert.equal(calendarEntries(works,'2026-11',['a'],true).length,1)});
test('coverage uses source labels not catalog ordinal; unknown is not claimed complete',()=>{assert.deepEqual(episodeCoverage(w('a',[e(1,600,{title:'1~3화 몰아보기'}),e(2,600,{title:'5화'})])).gaps,[4]);assert.equal(episodeCoverage(w('b',[e(1,600,{title:'본편'})])).known,false)});
test('favorites only notify after a baseline and distinguish same-video chapters',()=>{const a=e(1),b=e(2,600,{videoId:a.videoId,start:600});const works=[w('a',[a,b])];assert.equal(newSavedEpisodes(works,['a'],{}).length,0);assert.equal(newSavedEpisodes(works,['a'],{a:[episodeFingerprint(a)]}).length,1)});
test('days follow Korean time and preferred genres produce picks',()=>{const now=Date.parse('2026-11-25T16:00:00Z');assert.equal(dayKey(now),'2026-11-26');assert.equal(preferencePicks([w('a',[e(1)])],{},[],['사극']).length,1)});

test('progress is remapped by playback fingerprint, not mutable ordinal',()=>{const a=e(1,600,{videoId:'aaaaaaaaaaa'}),b=e(2,600,{videoId:'bbbbbbbbbbb'});const first=reconcileHistory([w('a',[a,b])],{'a:1':{time:300,done:false,updated:1}});assert.equal(first['a:1'].fingerprint,'aaaaaaaaaaa:0:');const reordered=reconcileHistory([w('a',[{...b,number:1},{...a,number:2}])],first);assert.equal(reordered['a:2'].time,300);assert.equal(reordered['a:1'],undefined);const removed=reconcileHistory([w('a',[{...b,number:1}])],reordered);assert.equal(removed['a:@aaaaaaaaaaa:0:'].time,300);assert.equal(reconcileHistory([w('a',[a,b])],removed)['a:1'].time,300)});test('a surprise is an unopened first season, then an unfinished work, without repeating recent picks',()=>{
 const one=w('one',[e(1),e(2)]),s2=w('s2',[e(1)],{season:2}),s1=w('s1',[e(1)],{season:1}),off=w('off',[e(1,600,{externalOnly:true})]),all=[one,s2,s1,off];
 const members=x=>['s1','s2'].includes(x.id)?[s2,s1]:[x],pick=(history,avoid=[],r=0)=>surpriseWork(all,members,history,avoid,()=>r)?.id;
 assert.deepEqual([pick({},[],0),pick({},[],.99)],['one','s1']);assert.equal(pick({},['one']),'s1');assert.equal(pick({},['one','s1']),'one');
 assert.equal(pick({'s2:1':{time:5}},[],.99),'one');
 assert.equal(pick({'one:1':{done:true},'s2:1':{done:true},'s1:1':{done:true}}),'one');
 assert.ok(['one','s1'].includes(pick({'one:1':{done:true},'one:2':{done:true},'s2:1':{done:true},'s1:1':{done:true}})));
 assert.equal(surpriseWork([],members,{}),null);assert.equal(surpriseWork([off],members,{}),null);
});
