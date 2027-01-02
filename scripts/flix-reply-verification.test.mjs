import {test} from 'node:test';
import assert from 'node:assert/strict';
import {accountNumber,verificationNumber,ownerComment,findOwnerNumber,findContacts,findPublicEmails,findSocialLinks,resolveClaimChannel,resolveApplicationVideos,resolveCreatorLink} from './flix-reply-verification.mjs';
const id='UC'+'a'.repeat(22),json=(data,ok=true)=>({ok,json:async()=>data});
const api=(items,calls=[],ok=true)=>async url=>{calls.push(String(url));return String(url)==='/youtube-config.json'?json({publicApiKey:'public'}):json({items},ok)};
const uid='creator-account',number=await accountNumber(uid);
test('the number belongs to the account and not to an application code',async()=>{
 assert.match(number,/^[0-9A-F]{6}$/);assert.equal(await accountNumber(uid),number);assert.notEqual(await accountNumber('someone-else'),number);
 for(const bad of ['',undefined,null])await assert.rejects(accountNumber(bad));
 assert.equal(verificationNumber('a1b2c3d4-0000-4000-8000-000000000000'),'A1B2C3');
 for(const bad of ['',undefined,'<script>'])assert.throws(()=>verificationNumber(bad));
});
test('the creator copies one short text without links; the consent stands in a sentence of its own',()=>{
 const text=ownerComment(number);assert.match(text,new RegExp('^소소킹 확인 '+number+' · .*동의합니다$'));assert.doesNotMatch(text,/https?:|sosoking\.co\.kr/);
});
const code='a1b2c3d4-0000-4000-8000-000000000000',since=Date.parse('2026-12-30T00:00:00Z'),claim={code,uid,since};
const said=(text,{by=id,at='2026-12-30T01:00:00Z',video='aaaaaaaaaaa'}={})=>({snippet:{videoId:video,topLevelComment:{id:'comment-0001',snippet:{authorChannelId:{value:by},textDisplay:text,publishedAt:at}}}});
const youtube=({comments=[],description='',calls=[]})=>async url=>{calls.push(String(url));return String(url)==='/youtube-config.json'?json({publicApiKey:'public'}):json({items:String(url).includes('/channels?')?[{snippet:{description}}]:comments})};
test('only a newer comment by the channel itself proves the number',async()=>{
 for(const shown of [number.toLowerCase(),'a1b2c3']){
  const calls=[],text='소소킹 확인 '+shown+' · 소개하는 데 동의합니다',found=await findOwnerNumber(id,claim,{fetcher:youtube({comments:[said(text)],calls})});
  assert.deepEqual(found,{place:'comment',text,agreed:true,url:'https://www.youtube.com/watch?v=aaaaaaaaaaa&lc=comment-0001'},'the number shown now and the one shown before 2027');
  const asked=calls.filter(c=>c.includes('/commentThreads?')).map(c=>new URL(c).searchParams);assert.ok(asked.every(x=>x.get('allThreadsRelatedToChannelId')===id));assert.deepEqual(asked.map(x=>x.get('searchTerms')),[number,'A1B2C3']);
 }
 assert.equal((await findOwnerNumber(id,claim,{fetcher:youtube({comments:[said('A1B2C3')]})})).agreed,false);
 for(const [why,item] of Object.entries({stranger:said('A1B2C3',{by:'UC'+'b'.repeat(22)}),'copied from an older comment':said('A1B2C3',{at:'2026-12-29T23:59:59Z'}),'part of a longer word':said('XA1B2C39'),other:said('안녕하세요')}))assert.equal(await findOwnerNumber(id,claim,{fetcher:youtube({comments:[item]})}),null,why);
 assert.equal(await findOwnerNumber(id,{...claim,since:0},{fetcher:youtube({comments:[said('A1B2C3')]})}),null,'without the time of the application nothing is proved');
 assert.equal(await findOwnerNumber(id,claim,{fetcher:api([],[],false)}),null);assert.equal(await findOwnerNumber(id,claim,{fetcher:async()=>{throw Error('offline')}}),null);
});
test('the channel description proves only the account the number belongs to',async()=>{
 const description='AI 영화를 만듭니다\n'+ownerComment(number)+'\n문의 a@example.com',find=(about,who=claim)=>findOwnerNumber(id,who,{fetcher:youtube({description:about})});
 assert.deepEqual(await find(description),{place:'description',text:ownerComment(number),agreed:true,url:'https://www.youtube.com/channel/'+id+'/about'});
 assert.equal((await find('확인 '+number)).agreed,false);
 // Everyone can read the description, and an application may carry any code.
 const copied=number.toLowerCase()+'d4-0000-4000-8000-000000000000';assert.equal(verificationNumber(copied),number);
 assert.equal(await find(description,{code:copied,uid:'impostor',since}),null,'a copied number never proves another account');
 assert.equal(await find('A1B2C3'),null);assert.equal(await find('X'+number+'9'),null);
});
test('published social accounts are found next to the email and never include posts',async()=>{
 assert.deepEqual((await findSocialLinks(id,{fetcher:api([{snippet:{description:'X https://x.com/maker 그리고 instagram.com/maker.ai?igsh=1'}}])})).map(a=>a.url),['https://www.instagram.com/maker.ai/','https://x.com/maker']);
 assert.deepEqual(await findSocialLinks(id,{fetcher:api([],[],false)}),[]);
});
test('contacts of many creators cost one channel request, and a failure is not a missing address',async()=>{
 const other='UC'+'b'.repeat(22),calls=[],fetcher=async url=>{const u=String(url);calls.push(u);if(u==='/youtube-config.json')return json({publicApiKey:'public'});
  if(u.includes('/channels?'))return json({items:[{id,snippet:{description:'a@example.com'}},{id:other,snippet:{description:'인스타 @other.ai'}}]});return json({items:[{snippet:{description:u.includes('UUb')?'b@example.com':''}}]})};
 const found=await findContacts([id,other,id,'bad'],{fetcher});assert.deepEqual([found.get(id).emails,found.get(id).links,found.get(other).emails,found.get(other).links.map(l=>l.name)],[['a@example.com'],[],['b@example.com'],['other.ai']]);
 assert.equal(calls.filter(c=>c.includes('/channels?')).length,1);assert.equal(calls.filter(c=>c.includes('/playlistItems?')).length,2);assert.equal((await findContacts([id],{fetcher:api([],[],false)})).size,0);
 // Half an answer without an address says nothing; an address that was found is shown either way.
 const half=(lost,description)=>async url=>{const u=String(url);return u==='/youtube-config.json'?json({publicApiKey:'public'}):json({items:[{id,snippet:{description}}]},!u.includes(lost))};
 for(const lost of ['/channels?','/playlistItems?']){assert.equal((await findContacts([id],{fetcher:half(lost,'')})).size,0);assert.deepEqual((await findContacts([id],{fetcher:half(lost,'a@example.com')})).get(id).emails,['a@example.com'])}
});
test('published contact addresses are read once each and never the operator’s own',async()=>{
 const calls=[],text='문의: Studio.A@example.com / studio.a@example.com, sosoday1976@gmail.com 그리고 b@mail.example.co.kr.';
 assert.deepEqual(await findPublicEmails(id,{fetcher:api([{id,snippet:{description:text}}],calls)}),['studio.a@example.com','b@mail.example.co.kr']);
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
