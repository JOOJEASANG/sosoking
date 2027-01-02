import {test} from 'node:test';
import assert from 'node:assert/strict';
import {confirmMail,earlyInviteMail,CONFIRM_NOTE,inviteCode,inviteLine,inviteMail,inviteUrl,joinNote,shownNote,APPLIED_NOTE,REMOVED_NOTE,removedFromList,boardGroups,boardGuides,boardTab,claimAddress,consentOf,creatorRows,matchesCreator,videoOwners} from './flix-creator-rows.mjs';
import {removeCreatorPlan} from './flix-moderation.mjs';
const channel=letter=>'UC'+letter.repeat(22);
const work=(id,letter,extra={})=>({id,title:id+' 원제목',displayTitle:id,creator:letter+' 제작자',sourceChannelId:channel(letter),addedAt:'2026-12-01',episodes:[{videoId:(id+'-episode').padEnd(11,'0').slice(0,11)}],...extra});
const registered=(letter,extra={})=>({id:channel(letter),name:letter+' 제작자',url:'https://www.youtube.com/@'+letter,ownerUid:'',at:1,...extra});
const only=data=>{const {rows}=creatorRows(data);assert.equal(rows.length,1,JSON.stringify(rows.map(r=>r.key)));return rows[0]};
const brief=row=>[row.step.group,row.step.next,row.step.turn];

test('operator first: register, email the creator, record the answer, done',()=>{
 const channels=[registered('a')],items=[work('one','a')],records=state=>new Map([[channel('a'),{state,note:''}]]);
 assert.deepEqual(brief(only({channels})),['mine','ask','me']);
 assert.deepEqual(brief(only({channels,items})),['mine','ask','me']);
 for(const state of ['sent','waiting','replied'])assert.deepEqual(brief(only({channels,items,manual:records(state)})),['mine','answer','them']);
 for(const state of ['agreed','agreedPromo'])assert.deepEqual(brief(only({channels,items,manual:records(state)})),['done','','none']);
 assert.deepEqual(brief(only({channels,items,manual:records('closed')})),['mine','','none']);
 // The old comment is gone, so the answer can only come by email.
 const missing=new Map([['status',{missing:[channel('a')]}]]),row=only({channels,items,manual:records('sent'),replies:missing});assert.deepEqual(brief(row),['mine','ask','me']);assert.deepEqual([row.step.label,row.consent],['소개를 알릴 차례','none']);assert.equal(only({channels,items,manual:records('waiting'),replies:missing}).step.label,'답장 기다리는 중','whoever answered once is not reset');
});
test('creator first: look at the video, register it, done',()=>{
 const application={id:'app',videoId:'newvideo001',status:'pending',at:5},videos=new Map([['newvideo001',{channelId:channel('b'),name:'b 제작자',title:'새 영상'}]]);
 const asked=only({applications:[application],videos});
 assert.deepEqual(brief(asked),['applied','video','me']);assert.equal(asked.channelId,channel('b'));assert.equal(asked.registered,false);assert.equal(asked.application.title,'새 영상');
 // The application stays until its own video is public.
 const agreed={channels:[registered('b')],manual:new Map([[channel('b'),{state:'agreed',note:APPLIED_NOTE+' · 답글'}]]),applications:[application],videos};
 assert.deepEqual(brief(only(agreed)),['applied','video','me']);
 const open=creatorRows({channels:[registered('b')],applications:[application],videos,items:[work('two','b',{episodes:[{videoId:'newvideo001'}]})]});
 assert.deepEqual(open.finished,['app'],'a public video ends the application without any answer');
 const no=only({channels:[registered('b')],manual:new Map([[channel('b'),{state:'declined',note:'x'}]]),applications:[application],videos});assert.deepEqual(brief(no),['applied','drop','me'],'a refusal is never offered for registration');
 const published=creatorRows({...agreed,items:[work('two','b',{episodes:[{videoId:'newvideo001'}]})]});
 assert.deepEqual(published.finished,['app']);assert.deepEqual(brief(published.rows[0]),['done','','none']);assert.equal(published.rows[0].applied,true);
});
test('a creator who applied is never listed as registered by the operator first',()=>{
 const items=[work('one','a')],videoId=items[0].episodes[0].videoId,channels=[registered('a')];
 const pending=creatorRows({items,channels,applications:[{id:'app',videoId,status:'pending',at:1}]});assert.deepEqual(pending.finished,['app']);
 const row=only({items,channels,applications:[{id:'app',videoId,status:'reviewed',at:1}]});assert.deepEqual(brief(row),['applied','invite','them']);assert.match(row.step.label,/공개 중.*선택/);
 assert.equal(only({items,channels,applications:[{id:'app',videoId,status:'declined',at:1}]}).step.group,'mine');
 assert.equal(only({items,channels:[registered('a',{ownerUid:'member'})]}).step.group,'applied');
 assert.equal(only({items,channels,manual:new Map([[channel('a'),{state:'agreed',note:APPLIED_NOTE+' · 답글'}]])}).applied,true);
});
test('one creator may have a new application while the rest is done',()=>{
 const items=[work('one','a')],manual=new Map([[channel('a'),{state:'agreed'}]]),videos=new Map([['secondwork1',{channelId:channel('a'),name:'a 제작자',title:'두 번째'}]]);
 const row=only({items,channels:[registered('a')],manual,videos,applications:[{id:'app',videoId:'secondwork1',status:'pending',at:1}]});
 assert.deepEqual(brief(row),['applied','video','me']);assert.equal(row.works.length,1);
});
test('studio applications wait for the number the creator leaves and keep the creator row',()=>{
 const claim={id:'member',key:'@a',url:'https://www.youtube.com/@a',code:'x',at:Date.parse('2026-12-20')},items=[work('one','a')],channels=[registered('a')];
 const {rows}=creatorRows({items,channels,claims:[claim]});
 assert.deepEqual(rows.map(r=>r.key),[channel('a'),'studio:member']);assert.equal(rows[1].name,'a 제작자');assert.deepEqual(brief(rows[1]),['applied','verify','them']);
 assert.deepEqual(brief(only({claims:[claim],proofs:new Map([['member',{text:'x'}]])})),['applied','verify','me']);
 const unknown=only({claims:[{...claim,key:'@제작',url:'https://www.youtube.com/@%EC%A0%9C%EC%9E%91'}]});assert.equal(unknown.name,'@제작');assert.equal(unknown.channelId,'');
 assert.equal(only({claims:[{...claim,key:channel('a'),url:'https://www.youtube.com/channel/'+channel('a')}]}).channelId,channel('a'));
});
test('a work and the creator space applied for together are one row with one approval',()=>{
 const claim={id:'member',key:channel('a'),url:'https://www.youtube.com/channel/'+channel('a'),code:'x',at:5},app=(id,videoId,status='pending')=>({id,videoId,status,at:1});
 const videos=new Map([['newvideo001',{channelId:channel('a'),name:'a',title:'새 작품'}],['othervideo1',{channelId:channel('b'),name:'b',title:'다른 작품'}]]);
 const {rows}=creatorRows({claims:[claim],videos,applications:[app('one','newvideo001'),app('two','othervideo1')]});
 assert.deepEqual(rows.map(r=>r.key).sort(),['studio:member','work:two']);const row=rows.find(r=>r.key==='studio:member');
 assert.equal(row.name,'a');assert.deepEqual([row.application.videoId,row.application.title,row.application.videos.length,...brief(row)],['newvideo001','새 작품',1,'applied','verify','them']);
 // A creator who refused keeps the separate row that can only be removed.
 const refused=creatorRows({claims:[claim],videos,applications:[app('one','newvideo001')],channels:[registered('a')],manual:new Map([[channel('a'),{state:'declined',note:'거절'}]])});
 assert.ok(refused.rows.some(r=>r.key==='work:one'&&r.step.next==='drop'));
});
test('a private invitation replaces the number only for the creator it was made for',()=>{
 const code='0a1b2c3d-0000-4000-8000-000000000001',claim={id:'member',key:channel('a'),url:'https://www.youtube.com/channel/'+channel('a'),code,at:5},record=(state,note=inviteLine(code))=>new Map([[channel('a'),{state,note}]]),channels=[registered('a')];
 const studio=extra=>creatorRows({claims:[claim],channels,...extra}).rows.find(r=>r.key==='studio:member');
 assert.deepEqual(brief(studio({manual:record('agreed')})),['applied','verify','me']);assert.equal(studio({manual:record('agreed')}).step.label,'초대한 제작자 · 승인할 차례');
 // A letter sent before any answer works the same way; the page asks for the consent.
 for(const state of ['ready','sent','waiting','replied'])assert.equal(studio({manual:record(state)}).application.invited,true,state);
 assert.equal(studio({manual:record('agreed'),online:new Map([[channel('a'),{state:'withdrawn',processedAt:1}]])}).application.invited,false);
 for(const manual of [record('declined'),record('agreed','다른 기록'),record('agreed',inviteLine(code.replace(/1$/,'2'))),new Map([[channel('b'),{state:'agreed',note:inviteLine(code)}]])])assert.equal(studio({manual}).application.invited,false);
 const mail=inviteMail('가나',channel('a'),code);assert.ok(mail.body.includes(inviteUrl(channel('a'),code)));assert.ok(new URL(inviteUrl(channel('a'),code)).hash.endsWith(code),'the secret never reaches a server log');
 const long=joinNote(inviteLine(code),'가'.repeat(300),'나'.repeat(350));assert.ok(long.length<=500);assert.equal(inviteCode({note:long}),code);assert.ok(long.endsWith('나'.repeat(350)));assert.doesNotMatch(shownNote(long),/0a1b2c3d/);
 assert.equal(joinNote('','가'.repeat(600)).length,500);
});
test('a letter that only confirms an application is not one more creator to contact',()=>{
 const code='0a1b2c3d-0000-4000-8000-000000000001',claim={id:'member',key:'@a',url:'https://www.youtube.com/@a',code:'0a1b2c3d-0000-4000-8000-000000000009',at:5},note=joinNote(CONFIRM_NOTE,inviteLine(code)),channels=[registered('a',{url:'https://www.youtube.com/channel/'+channel('a')})],manual=state=>new Map([[channel('a'),{state,method:'email',note}]]),resolved=new Map([['member',channel('a')]]);
 const waiting=only({claims:[claim],channels,manual:manual('sent'),resolved});assert.deepEqual([waiting.key,waiting.step.label,...brief(waiting)],['studio:member','확인 메일의 답을 기다리는 중','applied','verify','them']);
 // The link applies again with the channel ID and its own code.
 const back=only({claims:[{...claim,key:channel('a'),url:'https://www.youtube.com/channel/'+channel('a'),code}],channels,manual:manual('sent')});assert.deepEqual(brief(back),['applied','verify','me']);assert.equal(back.application.invited,true);
 assert.deepEqual(creatorRows({channels,manual:manual('sent')}).rows,[],'a removed application leaves nothing behind');
 assert.equal(only({channels,manual:manual('sent'),items:[work('one','a')]}).name,'a 제작자');assert.equal(only({channels,manual:manual('declined')}).step.group,'stopped');
 for(const mail of [confirmMail,earlyInviteMail]){const {subject,body}=mail('가나',channel('a'),code);assert.match(subject,/^\[소소킹\]/);assert.ok(body.includes(inviteUrl(channel('a'),code)));assert.match(body,/동의하신 것으로 기록합니다/);assert.match(body,/답장해 주세요/)}
});
test('a message on a social service is not mistaken for a comment that disappeared',()=>{
 const missing=new Map([['status',{missing:[channel('a')],failed:[channel('a')]}]]),record=extra=>new Map([[channel('a'),{state:'sent',method:'other',note:'인스타그램 메시지 보냄',...extra}]]),row=manual=>only({channels:[registered('a')],items:[work('one','a')],manual,replies:missing});
 assert.equal(row(record()).step.label,'답장 기다리는 중');assert.equal(row(record({note:''})).consent,'none');
});
test('an address that is not the applied channel is neither opened nor approved, and never breaks the list',()=>{
 const claim={id:'member',key:'@a',url:'https://www.youtube.com/@a',code:'x',at:1};assert.equal(claimAddress(claim),claim.url);
 for(const url of ['https://www.youtube.com/@b','https://example.com/@a','javascript:alert(1)','https://www.youtube.com/@%E0%A4%A','',undefined]){
  const row=only({claims:[{...claim,url}]});assert.deepEqual([row.application.url,row.channelId,row.name,...brief(row)],['','','','applied','drop','me'],String(url));
 }
});
test('a refusal on either record wins and is never offered for publication',()=>{
 const pending={state:'withdrawn',processedAt:null},settled={state:'withdrawn',processedAt:{}};
 assert.equal(consentOf({state:'agreed'},pending),'withdrawing');assert.equal(consentOf({state:'agreed'},settled),'stopped');
 assert.equal(consentOf({state:'declined'},{state:'agreed'}),'stopped');assert.equal(consentOf({state:'withdrawn'}),'stopped');
 assert.equal(consentOf(undefined,{state:'agreed'}),'agreed');assert.equal(consentOf(undefined,undefined),'none');assert.equal(consentOf({state:'ready'}),'none');
 const channels=[registered('a')],items=[work('one','a')],id=channel('a');
 assert.deepEqual(brief(only({channels,items,online:new Map([[id,pending]])})),['stopped','stop','me']);
 assert.deepEqual(brief(only({channels,items:[work('one','a',{hidden:true})],manual:new Map([[id,{state:'declined',note:'x'}]])})),['stopped','','none']);
});
test('hidden works are not called public and can be reopened only after an agreement',()=>{
 const channels=[registered('a')],items=[work('one','a',{hidden:true})],id=channel('a');
 const row=only({channels,items});assert.deepEqual(brief(row),['mine','','none']);assert.equal(row.step.label,'공개 작품 없음');
 const manual=new Map([[id,{state:'agreed'}]]),applied=new Map([[id,{state:'agreed',note:APPLIED_NOTE}]]);
 assert.deepEqual(brief(only({channels,items,manual})),['mine','work','me']);assert.deepEqual(brief(only({channels,items,manual:applied})),['applied','work','me']);
 assert.deepEqual(brief(only({channels,manual})),['mine','video','me']);assert.deepEqual(brief(only({channels,manual:applied})),['applied','video','me']);
 assert.equal(videoOwners(items).get(items[0].episodes[0].videoId).live,false);
});
test('works without a registered channel are listed too, and the operator’s turn comes first',()=>{
 const items=[work('old','a',{addedAt:'2026-01-01'}),work('new','b',{addedAt:'2026-12-20'}),work('sent','c',{addedAt:'2026-12-24'}),{...work('lost','d'),sourceChannelId:''}];
 const {rows}=creatorRows({items,manual:new Map([[channel('c'),{state:'sent'}]])});
 assert.deepEqual(rows.map(r=>r.name),['b 제작자','a 제작자','c 제작자']);assert.ok(rows.every(r=>!r.registered));
 assert.deepEqual(creatorRows(),{rows:[],finished:[]});
});
test('old addresses open the matching group and every group explains its order',()=>{
 assert.deepEqual(['applied','mine','done','stopped','claims','consent','channels','constructor','',null].map(boardTab),['applied','mine','done','stopped','applied','stopped','','','','']);
 assert.deepEqual(Object.keys(boardGuides),Object.keys(boardGroups));
});
test('a creator is found by name, work or applied video',()=>{
 const row=only({items:[work('북부의 작은 태양','a',{creator:'리엘온'})]});
 for(const word of ['리엘','작은태양','북부의 작은','',' '])assert.ok(matchesCreator(row,word),word);
 assert.ok(!matchesCreator(row,'없는 이름'));
});
test('a removed creator leaves the list and returns only with a work or an application',()=>{
 const channels=[registered('a')],record={state:'closed',note:'답글 확인\n'+REMOVED_NOTE+' · 작품 2개 삭제'},manual=new Map([[channel('a'),record]]);
 assert.equal(removedFromList(record),true);assert.equal(removedFromList({...record,state:'sent'}),false);assert.equal(removedFromList({...record,note:record.note+'\n연락 종료'}),false);
 assert.deepEqual(creatorRows({channels,manual}).rows,[]);
 assert.deepEqual(brief(only({channels,manual,items:[work('new','a')]})),['mine','ask','me']);assert.equal(only({channels,manual,items:[work('kept','a',{hidden:true})]}).step.group,'mine');
 assert.equal(creatorRows({channels:[registered('a',{ownerUid:'me'})],manual}).rows.length,1,'a creator with a studio stays');
 assert.equal(only({channels,manual,applications:[{id:'app',videoId:'newvideo001',status:'pending',at:5}],videos:new Map([['newvideo001',{channelId:channel('a'),name:'a',title:'새 영상'}]])}).step.group,'applied');
 assert.equal(only({channels,manual,online:new Map([[channel('a'),{state:'withdrawn',processedAt:1}]])}).step.group,'stopped','a refusal stays on record');
});
test('removal takes every work of one channel and blocks only what is gone',()=>{
 const video=id=>id.padEnd(11,'0'),items=[work('one','a',{episodes:[{videoId:video('a1')},{videoId:video('a2')}]}),work('two','a',{hidden:true,episodes:[{videoId:video('a3')}]}),work('other','b',{episodes:[{videoId:video('b1')}]})],settings={excluded:[video('old')],trusted:[channel('a'),channel('b')],held:[video('a3')]};
 const plan=removeCreatorPlan(items,channel('a'),settings);assert.deepEqual(plan.items.map(w=>w.id),['other']);assert.deepEqual(plan.works.map(w=>w.id),['one','two']);
 assert.deepEqual(plan.settings,{excluded:[video('old'),video('a1'),video('a2'),video('a3')],held:[],trusted:[channel('b')]});assert.equal(plan.settingsChanged,true);
 const none=removeCreatorPlan(items,channel('c'),settings);assert.equal(none.items,items);assert.equal(none.settingsChanged,false);assert.equal(removeCreatorPlan([],channel('a'),undefined).settingsChanged,false);
 assert.throws(()=>removeCreatorPlan(items,channel('a'),{excluded:Array.from({length:499},(_,i)=>String(i).padStart(11,'x'))}),/500/);
});
test('a creator asked before any registration: notice, answer, then the videos',()=>{
 const channels=[{id:'UC'+'z'.repeat(22),name:'새 제작자',url:'',ownerUid:'',at:1}],id=channels[0].id,at=state=>only({channels,...(state?{manual:new Map([[id,{state,note:''}]])}:{})}).step;
 assert.deepEqual([at().group,at().next],['mine','ask']);assert.equal(at('ready').next,'ask');
 assert.equal(at('sent').turn,'them');assert.deepEqual([at('agreed').group,at('agreed').next],['mine','video']);assert.equal(at('declined').group,'stopped');
});

test('a refusal through the mailed link waits for the operator, until a later agreement is recorded',()=>{
 const time=ms=>({toMillis:()=>ms}),no=new Map([[channel('a'),{id:'x',at:100}]]),channels=[registered('a')],works=[work('a 작품','a')],row=(state,at,items=works)=>only({items,channels,declines:no,manual:state?new Map([[channel('a'),{state,note:'기록',updatedAt:time(at)}]]):new Map()});
 assert.deepEqual(brief(row('sent',50)),['stopped','refuse','me']);assert.match(row('sent',50).step.label,/작품 내릴 차례/);assert.match(row('',0,[]).step.label,/기록할 차례/);assert.deepEqual(brief(row('agreed',50)),['stopped','refuse','me']);
 assert.equal(row('agreed',200).declined,null);assert.equal(row('declined',200).declined,null);assert.equal(boardTab('declines'),'stopped');
});

test('a refusal through the confirmation mail stays visible beside the pending application',()=>{
 const code='0a1b2c3d-0000-4000-8000-000000000000',claim={id:'member',key:'@a',url:'https://www.youtube.com/@a',code:'1a1b2c3d-0000-4000-8000-000000000000',at:1},declines=new Map([[channel('a'),{id:code,at:100}]]);
 for(const state of ['ready','sent']){
  const data={channels:[registered('a')],claims:[claim],manual:new Map([[channel('a'),{state,note:joinNote(CONFIRM_NOTE,inviteLine(code))}]])};
  assert.equal(creatorRows(data).rows.length,1,'nothing but the application while no answer came');
  assert.deepEqual(creatorRows({...data,declines}).rows.map(brief).sort(),[['applied','drop','me'],['stopped','refuse','me']]);
 }
});
