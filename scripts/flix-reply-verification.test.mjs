import {test} from 'node:test';
import assert from 'node:assert/strict';
import {verificationNumber,ownerComment,findOwnerNumber,findPublicEmails,resolveClaimChannel,resolveApplicationVideos,resolveCreatorLink} from './flix-reply-verification.mjs';
const id='UC'+'a'.repeat(22),json=(data,ok=true)=>({ok,json:async()=>data});
const api=(items,calls=[],ok=true)=>async url=>{calls.push(String(url));return String(url)==='/youtube-config.json'?json({publicApiKey:'public'}):json({items},ok)};
test('verification number is short, stable and only made from a real claim code',()=>{
 assert.equal(verificationNumber('a1b2c3d4-0000-4000-8000-000000000000'),'A1B2C3');
 for(const bad of ['',undefined,'<script>'])assert.throws(()=>verificationNumber(bad));
});
test('the creator copies one short comment without links; the consent stands in a sentence of its own',()=>{
 const text=ownerComment('a1b2c3d4-0000-4000-8000-000000000000');assert.match(text,/^소소킹 확인 A1B2C3 · .*동의합니다$/);assert.doesNotMatch(text,/https?:|sosoking\.co\.kr/);
});
const code='a1b2c3d4-0000-4000-8000-000000000000',since=Date.parse('2026-12-30T00:00:00Z');
const said=(text,{by=id,at='2026-12-30T01:00:00Z',video='aaaaaaaaaaa'}={})=>({snippet:{videoId:video,topLevelComment:{id:'comment-0001',snippet:{authorChannelId:{value:by},textDisplay:text,publishedAt:at}}}});
test('only a newer comment by the channel itself proves the number',async()=>{
 const calls=[],found=await findOwnerNumber(id,code,since,{fetcher:api([said('소소킹 확인 a1b2c3 · 소개하는 데 동의합니다')],calls)});
 assert.deepEqual(found,{text:'소소킹 확인 a1b2c3 · 소개하는 데 동의합니다',agreed:true,url:'https://www.youtube.com/watch?v=aaaaaaaaaaa&lc=comment-0001'});
 const asked=new URL(calls[1]).searchParams;assert.equal(asked.get('allThreadsRelatedToChannelId'),id);assert.equal(asked.get('searchTerms'),'A1B2C3');
 assert.equal((await findOwnerNumber(id,code,since,{fetcher:api([said('A1B2C3')])})).agreed,false);
 for(const [why,item] of Object.entries({stranger:said('A1B2C3',{by:'UC'+'b'.repeat(22)}),'copied from an older comment':said('A1B2C3',{at:'2026-12-29T23:59:59Z'}),'part of a longer word':said('XA1B2C39'),other:said('안녕하세요')}))assert.equal(await findOwnerNumber(id,code,since,{fetcher:api([item])}),null,why);
 assert.equal(await findOwnerNumber(id,code,0,{fetcher:api([said('A1B2C3')])}),null,'without the time of the application nothing is proved');
 assert.equal(await findOwnerNumber(id,code,since,{fetcher:api([],[],false)}),null);assert.equal(await findOwnerNumber(id,code,since,{fetcher:async()=>{throw Error('offline')}}),null);
});
test('published contact addresses are read once each and never the operator’s own',async()=>{
 const calls=[],text='문의: Studio.A@example.com / studio.a@example.com, sosoday1976@gmail.com 그리고 b@mail.example.co.kr.';
 assert.deepEqual(await findPublicEmails(id,{fetcher:api([{snippet:{description:text}}],calls)}),['studio.a@example.com','b@mail.example.co.kr']);
 assert.equal(calls.length,3);assert.equal(new URL(calls[2]).searchParams.get('playlistId'),'UU'+'a'.repeat(22));
 assert.deepEqual(await findPublicEmails(id,{fetcher:api([],[],false)}),[]);assert.deepEqual(await findPublicEmails('bad',{fetcher:api([{snippet:{description:text}}])}),[]);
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
  assert.deepEqual(await resolveCreatorLink(text,{fetcher:api(video)}),{channelId:id,name:'제작자',title:'첫 작품',videoId:'aaaaaaaaaaa'},text);
 for(const text of ['https://www.youtube.com/@studio','https://www.youtube.com/@studio/videos','@studio']){const calls=[];assert.equal((await resolveCreatorLink(text,{fetcher:api([{id,snippet:{title:'A'}}],calls)})).channelId,id);assert.equal(new URL(calls[1]).searchParams.get('forHandle'),'@studio')}
 await assert.rejects(resolveCreatorLink('',{}),/붙여넣으세요/);
 await assert.rejects(resolveCreatorLink('https://example.com/@studio',{fetcher:api([])}),/주소를 확인/);
 await assert.rejects(resolveCreatorLink('https://youtu.be/aaaaaaaaaaa',{fetcher:api([])}),/공개된 영상을 찾지 못했습니다/);
 await assert.rejects(resolveCreatorLink('https://youtu.be/aaaaaaaaaaa',{fetcher:async()=>json({})}),/조회 키/);
});
