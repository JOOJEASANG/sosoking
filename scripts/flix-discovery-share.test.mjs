import {test} from 'node:test';import assert from 'node:assert/strict';import {clock,matchesInitials,sceneTime,shareUrl,sharedEpisodeIndex,entrySource,carriedEntrySource} from '../public/flix/discovery-core.js';
const origin='https://sosoking-481e6.web.app',w={id:'star'};
test('indexed work gets shareable canonical path, unpublished SEO snapshot uses live query fallback',()=>{assert.equal(shareUrl(origin,w,{number:2},['star']),origin+'/works/star/?ep=2');assert.equal(shareUrl(origin,w,{number:2},[]),origin+'/?work=star&ep=2');assert.throws(()=>shareUrl(origin,{id:'../admin'},null,[]))});
test('source classification keeps only a fixed category, never URL, path or tracking parameters',()=>{assert.equal(entrySource('https://m.search.naver.com/search?query=private',origin),'naver');assert.equal(entrySource('https://www.google.co.kr/search?q=private',origin),'google');assert.equal(entrySource('https://google.com.evil.example/',origin),'other_referral');assert.equal(entrySource(origin+'/works/star/',origin),'internal');assert.equal(entrySource('',origin),'direct_or_unknown')});

test('only recent consented handoff of fixed categories is accepted',()=>{assert.equal(carriedEntrySource('internal',{source:'naver',at:1000},2000),'naver');assert.equal(carriedEntrySource('internal',{source:'https://private.example/',at:1000},2000),'internal');assert.equal(carriedEntrySource('internal',{source:'naver',at:1000},1900000),'internal');assert.equal(carriedEntrySource('google',{source:'naver',at:1000},2000),'google')});
test('shared links find the original chapter after insertion and never select its replacement',()=>{
 const original={number:2,videoId:'aaaaaaaaaaa',start:60,end:120};
 const moved=[{...original,number:1,start:0,end:30},{...original,start:30,end:60},{...original,number:3,sourceNumber:5}];
 for(const known of [[],[w.id]]){
  const {searchParams}=new URL(shareUrl(origin,w,original,known));
  assert.equal(sharedEpisodeIndex(moved,searchParams),2);
  assert.equal(sharedEpisodeIndex(moved.slice(0,2),searchParams),-1);
  assert.equal(sharedEpisodeIndex([{...original,videoId:'bbbbbbbbbbb'}],searchParams),-1);
 }
 assert.equal(sharedEpisodeIndex(moved,new URLSearchParams('ep=2')),1);
 assert.equal(sharedEpisodeIndex(moved,new URLSearchParams('ep=2&source=')),-1);
});

test('first consonants find names from the start of a word, including joined keys and mixed typing',()=>{
 const names=['서초동 24시','기억의 저편: 두 번째 밤',undefined,'Star 별빛'];
 for(const q of ['ㅅㅊㄷ','ㅅㅊㄷ 24ㅅ','서초ㄷ','ㄷㅂㅉ','ㄱㅇㅇ ㅈㅍ','starㅂㅂ','ㅂㅂ'])assert.ok(matchesInitials(q,names),q);
 // Mid-word consonants, plain words and empty input are left to the ordinary search.
 for(const q of ['ㅊㄷ','ㅅㅊㅅ','서초동','','  ','star','ㅅㅊㄷ24ㅅㄱㄴㄷㄹㅁㅂ'])assert.equal(matchesInitials(q,names),false,q);
 assert.ok(matchesInitials('ㄳ',['가사']));assert.ok(matchesInitials('ㄲ',['까치']));assert.equal(matchesInitials('ㅅ',[]),false);
});
test('scene links carry whole seconds and are honoured only inside the shared episode',()=>{
 const episode={number:2,start:60,end:120};
 assert.equal(new URL(shareUrl(origin,w,episode,['star'],75)).searchParams.get('t'),'75');
 for(const t of [0,-1,1.5,NaN])assert.equal(new URL(shareUrl(origin,w,episode,[],t)).searchParams.get('t'),null);
 assert.equal(sceneTime('75',episode),75);assert.equal(sceneTime('75',{duration:200}),75);assert.equal(sceneTime('75',{}),75);
 for(const t of ['59','119','120','1e1','-5','075','abc','',null,'100000'])assert.equal(sceneTime(t,episode),null,String(t));
 assert.equal(sceneTime('300',{duration:200}),null);
 assert.deepEqual([5,75,3725].map(clock),['0:05','1:15','1:02:05']);
});
