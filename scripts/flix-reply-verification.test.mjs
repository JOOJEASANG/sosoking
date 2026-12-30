import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verificationNumber,claimComment,submissionComment,copyCommentAndOpen,resolveClaimChannel,resolveApplicationVideos,resolveCreatorLink} from './flix-reply-verification.mjs';
const id='UC'+'a'.repeat(22),json=(data,ok=true)=>({ok,json:async()=>data});
const api=(items,calls=[],ok=true)=>async url=>{calls.push(String(url));return String(url)==='/youtube-config.json'?json({publicApiKey:'public'}):json({items},ok)};
test('verification number is short, stable and only made from a real claim code',()=>{
 assert.equal(verificationNumber('a1b2c3d4-0000-4000-8000-000000000000'),'A1B2C3');
 for(const bad of ['',undefined,'<script>'])assert.throws(()=>verificationNumber(bad));
});
test('operator comments ask for a reply and stay free of links and of the number itself',()=>{
 for(const text of [claimComment,submissionComment]){assert.match(text,/답글/);assert.match(text,/동의합니다/);assert.match(text,/철회/);assert.doesNotMatch(text,/https?:|sosoking\.co\.kr/)}
 assert.match(claimComment,/확인번호 6자리/);assert.doesNotMatch(claimComment,/[A-F0-9]{6}/);
});
test('nothing opens when copying fails',async()=>{
 const opened=[];
 assert.match(await copyCommentAndOpen('x','u',{writeText:async()=>{throw Error('no')},open:u=>opened.push(u)}),/복사하지 못했습니다/);assert.deepEqual(opened,[]);
 assert.match(await copyCommentAndOpen('x','u',{writeText:async()=>{},open:u=>opened.push(u)}),/복사했습니다/);assert.deepEqual(opened,['u']);
});
test('a handle or channel ID resolves once through the official API',async()=>{
 const calls=[];assert.deepEqual(await resolveClaimChannel({key:'@studio'},{fetcher:api([{id,snippet:{title:' 스튜디오 '}}],calls)}),{channelId:id,name:'스튜디오'});
 assert.equal(calls.length,2);assert.equal(new URL(calls[1]).searchParams.get('forHandle'),'@studio');
 assert.equal((await resolveClaimChannel({key:id},{fetcher:api([{id,snippet:{title:'A'}}])})).channelId,id);
});
test('missing key, API failure or a mismatched channel never yields a channel',async()=>{
 await assert.rejects(resolveClaimChannel({key:'@a'},{fetcher:async()=>json({publicApiKey:''})}),/사전 등록/);
 await assert.rejects(resolveClaimChannel({key:'@a'},{fetcher:api([],[],false)}),/사전 등록/);
 await assert.rejects(resolveClaimChannel({key:'@a'},{fetcher:api([])}),/찾을 수 없습니다/);
 await assert.rejects(resolveClaimChannel({key:id},{fetcher:api([{id:'UC'+'b'.repeat(22),snippet:{title:'B'}}])}),/찾을 수 없습니다/);
 await assert.rejects(resolveClaimChannel({key:'javascript:'}),/주소/);
});
test('applied videos are named in one request and unknown ones are left out',async()=>{
 const calls=[],found=await resolveApplicationVideos(['aaaaaaaaaaa','aaaaaaaaaaa','bbbbbbbbbbb','bad id'],{fetcher:api([{id:'aaaaaaaaaaa',snippet:{title:' 첫 작품 ',channelId:id,channelTitle:' 제작자 '}},{id:'zzzzzzzzzzz',snippet:{title:'x',channelId:id}},{id:'bbbbbbbbbbb',snippet:{title:'y',channelId:'wrong'}}],calls)});
 assert.deepEqual([...found],[['aaaaaaaaaaa',{channelId:id,name:'제작자',title:'첫 작품'}]]);
 assert.equal(calls.length,2);assert.equal(new URL(calls[1]).searchParams.get('id'),'aaaaaaaaaaa,bbbbbbbbbbb');
 const none=[];assert.equal((await resolveApplicationVideos([],{fetcher:api([],none)})).size,0);assert.equal(none.length,0);
 assert.equal((await resolveApplicationVideos(['aaaaaaaaaaa'],{fetcher:api([],[],false)})).size,0);
 assert.equal((await resolveApplicationVideos(['aaaaaaaaaaa'],{fetcher:async()=>{throw Error('offline')}})).size,0);
});
test('one pasted video or channel address leads to the creator',async()=>{
 const video=[{id:'aaaaaaaaaaa',snippet:{title:'첫 작품',channelId:id,channelTitle:'제작자'}}];
 for(const text of ['https://youtu.be/aaaaaaaaaaa?si=x','https://www.youtube.com/watch?v=aaaaaaaaaaa&t=3','https://youtube.com/shorts/aaaaaaaaaaa','youtube.com/watch?v=aaaaaaaaaaa','첫 작품 https://youtu.be/aaaaaaaaaaa'])
  assert.deepEqual(await resolveCreatorLink(text,{fetcher:api(video)}),{channelId:id,name:'제작자',title:'첫 작품'},text);
 for(const text of ['https://www.youtube.com/@studio','https://www.youtube.com/@studio/videos','@studio']){const calls=[];assert.equal((await resolveCreatorLink(text,{fetcher:api([{id,snippet:{title:'A'}}],calls)})).channelId,id);assert.equal(new URL(calls[1]).searchParams.get('forHandle'),'@studio')}
 await assert.rejects(resolveCreatorLink('',{}),/붙여넣으세요/);
 await assert.rejects(resolveCreatorLink('https://example.com/@studio',{fetcher:api([])}),/주소를 확인/);
 await assert.rejects(resolveCreatorLink('https://youtu.be/aaaaaaaaaaa',{fetcher:api([])}),/공개된 영상을 찾지 못했습니다/);
 await assert.rejects(resolveCreatorLink('https://youtu.be/aaaaaaaaaaa',{fetcher:async()=>json({})}),/조회 키/);
});
