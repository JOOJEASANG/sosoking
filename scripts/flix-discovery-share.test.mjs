import {test} from 'node:test';import assert from 'node:assert/strict';import {shareUrl,sharedEpisodeIndex,entrySource,carriedEntrySource} from '../public/flix/discovery-core.js';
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
