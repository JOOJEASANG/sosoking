import {test} from 'node:test';
import assert from 'node:assert/strict';
import {praiseLine,sentToday,socialAccount,socialDraft,socialLine,socialLinks,socialSent} from './flix-social-message.mjs';
test('only an account address on a known service is opened, rebuilt from its parts',()=>{
 for(const [text,url] of [['https://www.instagram.com/maker.ai/?igsh=abc','https://www.instagram.com/maker.ai/'],['instagram.com/maker','https://www.instagram.com/maker/'],['https://twitter.com/maker_1','https://x.com/maker_1'],['https://www.tiktok.com/@maker?lang=ko','https://www.tiktok.com/@maker'],['https://www.threads.com/@maker','https://www.threads.net/@maker']])assert.equal(socialAccount(text)?.url,url,text);
 for(const text of ['','https://www.instagram.com/p/abcdef/','https://www.instagram.com/reel/abc','https://x.com/i/status/1','https://x.com/intent/post','https://instagram.com.evil.com/maker','https://evil.com/instagram.com/maker','https://netflix.com/maker','javascript:alert(1)','https://www.tiktok.com/maker','https://www.instagram.com/제작자','@maker'])assert.equal(socialAccount(text),null,text);
});
test('a description names each account once, Instagram first',()=>{
 const text='문의 a@x.com\n틱톡: https://www.tiktok.com/@maker\n인스타그램 : @maker.ai\nhttps://www.instagram.com/Maker.ai/\n영상 https://www.instagram.com/reel/xyz/ https://www.netflix.com/title.';
 assert.deepEqual(socialLinks(text).map(a=>[a.label,a.name]),[['인스타그램','Maker.ai'],['틱톡','maker']]);assert.deepEqual(socialLinks(''),[]);
});
test('the first message names the work, leaves the praise to the operator and has no address',()=>{
 const text=socialDraft({name:'가나',title:'달빛',published:false});assert.match(text,/^가나님 안녕하세요/);assert.ok(text.includes(praiseLine('달빛')));assert.match(text,/소개해도 될지/);assert.doesNotMatch(text,/https?:|\.co\.kr|www\./);
 assert.match(socialDraft({title:'달빛',published:true}),/소개하고 있는데/);assert.equal(praiseLine('달빛',' 빛이 좋았습니다. '),'「달빛」 잘 봤습니다. 빛이 좋았습니다.');assert.match(praiseLine(''),/^올리신 작품/);
});
test('messages of one Seoul day are counted; an email sent later takes the place of the message',()=>{
 const at=iso=>({toMillis:()=>Date.parse(iso)}),now=Date.parse('2027-01-02T01:00:00Z'),sent=(iso,extra={})=>({state:'sent',method:'other',note:socialLine('인스타그램'),sentAt:at(iso),...extra});
 assert.equal(sentToday([sent('2027-01-01T15:00:00Z'),sent('2027-01-02T00:30:00Z',{state:'declined'}),sent('2027-01-01T14:59:59Z'),sent('2027-01-02T00:30:00Z',{method:'email'}),{state:'agreed',method:'other',note:'x',sentAt:at('2027-01-02T00:30:00Z')},{sentAt:null,note:''}],now),2);
 assert.equal(socialSent({method:'other',note:socialLine('인스타그램')+'\n다시 요청 · '+socialLine('X')}),'X');assert.equal(socialSent(null),'');
});
