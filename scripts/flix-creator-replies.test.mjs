import {test} from 'node:test';
import assert from 'node:assert/strict';
import {isNotice,noticeThreads,ownerReplies,replyDue,replyUrl,unread,watched} from './flix-creator-replies-core.mjs';
import {checkCreatorReplies,findReplies} from './flix-creator-replies-worker.mjs';
import {outreachDraft} from './flix-creator-outreach.mjs';
import {readReplyTexts} from './flix-reply-verification.mjs';
import {shouldNotifyCreator} from './flix-admin-alert-core.mjs';
import {creatorRows} from './flix-creator-rows.mjs';
const channel=l=>'UC'+l.repeat(22),HOUR=3600000,DAY=24*HOUR,now=Date.parse('2026-12-30T00:00:00Z'),time=ms=>({toMillis:()=>ms});
const comment=(id,by,text,at='2026-12-29T00:00:00Z')=>({id,snippet:{authorChannelId:{value:by},textDisplay:text,publishedAt:at}});
const notice='안녕하세요, 소소킹 운영자입니다.';
const thread=(c,replies=[],{id='thread-'+c.at(-1).repeat(6),text=notice,by=channel('z'),total=replies.length}={})=>({id,snippet:{channelId:c,videoId:'abcdefghijk',totalReplyCount:total,topLevelComment:comment(id,by,text)},...replies.length?{replies:{comments:replies}}:{}});

test('notices already left as comments are recognised, a viewer mentioning the site is not',()=>{
 for(const text of [outreachDraft('제작자','작품',channel('a')).body,outreachDraft('제작자','작품',channel('a'),{quickConsentAvailable:false}).body,'안녕하세요, 소소킹 운영자입니다. 제작자 공간 신청을 확인하고 있습니다. 이 댓글에 답글로 신청 화면의 확인번호 6자리를 남겨 주세요.'])assert.ok(isNotice(text));
 for(const text of ['소소킹에서 보고 왔어요','운영자님 최고',''])assert.equal(isNotice(text),false);
});
test('only the channel owner answering under somebody else\'s notice counts',()=>{
 const a=channel('a'),t=thread(a,[comment('reply-later1',a,'네 좋아요','2026-12-29T05:00:00Z'),comment('reply-other1',channel('b'),'동의합니다'),comment('reply-first1',a,'동의합니다'),comment('reply-empty1',a,' ')]);
 assert.deepEqual(ownerReplies(t,t.replies.comments,a).map(r=>r.id),['reply-first1','reply-later1']);
 assert.equal(JSON.stringify(ownerReplies(t,t.replies.comments,a)).includes('동의'),false,'the words are never kept');
 assert.equal(noticeThreads([t,thread(a,[],{by:a}),thread(channel('b')),thread(a,[],{text:'소소킹에서 봤어요'})],a).length,1);
 assert.equal(replyUrl({ids:['x','thread.reply-1'],videoId:'abcdefghijk'}),'https://www.youtube.com/watch?v=abcdefghijk&lc=thread.reply-1');
 for(const bad of [{ids:['a"><script>x'],videoId:'abcdefghijk'},{ids:['thread.reply-1'],videoId:'x'},null])assert.equal(replyUrl(bad),'');
});
test('waiting on hides earlier answers, and old notices are checked once a day',()=>{
 assert.equal(unread({state:'sent',updatedAt:time(now)},now-DAY),true);assert.equal(unread({state:'waiting',updatedAt:time(now)},now-1),false);assert.equal(unread({state:'waiting',updatedAt:time(now)},now+1),true);assert.equal(unread({state:'agreed'},now),false);
 const due=(sent,checked)=>replyDue({sentAt:time(now-sent)},checked&&now-checked,now);
 assert.deepEqual([due(DAY,0),due(DAY,HOUR),due(DAY,3*HOUR),due(30*DAY,3*HOUR),due(30*DAY,DAY)],[true,false,true,false,true]);
 assert.equal(watched(channel('a'),{state:'sent',method:'email'}),false);assert.equal(watched('status',{state:'sent',method:'channel'}),false);
});

function store(rows){
 const data=new Map(Object.entries(rows)),writes=[],snap=path=>({id:path.split('/')[1],exists:data.has(path),data:()=>data.get(path)});
 const doc=path=>({get:async()=>snap(path),set:async v=>{writes.push(path);data.set(path,v)},delete:async()=>{writes.push('-'+path);data.delete(path)}});
 const collection=name=>{let keep=()=>true;const q={where:(f,op,values)=>{assert.equal(op,'in');keep=v=>values.includes(v[f]);return q},get:async()=>({docs:[...data.keys()].filter(k=>k.startsWith(name+'/')&&keep(data.get(k))).map(snap)})};return q};
 return {data,writes,doc,collection};
}
const record=(state='sent',extra={})=>({state,method:'channel',sentAt:time(now-2*DAY),updatedAt:time(now-2*DAY),...extra});
const youtube=(answers,calls=[])=>async url=>{
 const u=new URL(url),name=u.pathname.split('/').at(-1),id=u.searchParams.get(name==='comments'?'parentId':'allThreadsRelatedToChannelId'),a=answers[id]||[];calls.push(name+':'+id);
 return a.reason?{ok:false,status:403,json:async()=>({error:{errors:[{reason:a.reason}]}})}:{ok:true,status:200,json:async()=>({items:a})};
};
const run=(db,answers,at=now,calls)=>checkCreatorReplies(db,{key:'k',now:at,timestamp:()=>time(at),fetcher:youtube(answers,calls)});
const reply=(db,l)=>db.data.get('flixCreatorReplies/'+channel(l)),status=db=>db.data.get('flixCreatorReplies/status');

test('a new answer is announced once; the operator still decides',async()=>{
 const a=channel('a'),db=store({['flixCreatorOutreach/'+a]:record(),['flixCreatorOutreach/'+channel('d')]:record('agreed')}),answers={[a]:[thread(a,[comment('reply-first1',a,'동의합니다')])]},calls=[];
 assert.deepEqual(await run(db,answers,now,calls),{waiting:1,checked:1,found:1,missing:0,failed:0,stopped:''});assert.deepEqual(calls,['commentThreads:'+a]);
 assert.deepEqual(reply(db,'a').ids,['reply-first1']);assert.equal(JSON.stringify([...db.data]).includes('동의합니다'),false);assert.equal(db.data.get('flixCreatorOutreach/'+a).state,'sent');
 assert.equal(shouldNotifyCreator('replies',reply(db,'a')),true);
 const announced=reply(db,'a').updatedAt.toMillis();
 assert.equal(await run(db,answers,now+HOUR/2),null,'one round an hour');
 assert.equal((await run(db,answers,now+4*HOUR)).found,0);assert.equal(reply(db,'a').updatedAt.toMillis(),announced);
 // More replies than the thread carries are read separately.
 answers[a]=[thread(a,[comment('reply-first1',a,'동의합니다')],{total:7})];answers['thread-aaaaaa']=[comment('reply-first1',a,'동의합니다'),comment('reply-second',a,'질문이 있어요','2026-12-30T05:00:00Z')];
 assert.equal((await run(db,answers,now+8*HOUR)).found,1);assert.deepEqual(reply(db,'a').ids,['reply-first1','reply-second']);
 db.data.set('flixCreatorOutreach/'+a,record('waiting',{updatedAt:time(now+9*HOUR)}));await run(db,answers,now+12*HOUR);assert.equal(reply(db,'a'),undefined,'set aside by the operator');
 db.data.set('flixCreatorReplies/'+a,{ids:['reply-first1'],at:1});db.data.set('flixCreatorOutreach/'+a,record('agreed'));await run(db,answers,now+16*HOUR);assert.equal(reply(db,'a'),undefined);assert.deepEqual(status(db).checked,{});
});
test('every notice and every page is read before saying there is no answer',async()=>{
 const a=channel('a'),notices=Array.from({length:4},(_,i)=>thread(a,i===3?[comment('reply-fourth',a,'동의합니다')]:[],{id:'thread-'+i}));
 assert.deepEqual((await findReplies(a,{key:'k',fetcher:youtube({[a]:notices})})).replies.map(r=>r.id),['reply-fourth']);
 const tokens=[],paged=async url=>{const u=new URL(url),token=u.searchParams.get('pageToken');tokens.push(u.pathname.split('/').at(-1)+':'+(token||''));
  if(u.pathname.endsWith('/comments'))return {ok:true,json:async()=>token?{items:[comment('reply-page02',a,'좋아요')]}:{items:[comment('viewer-reply',channel('b'),'우와')],nextPageToken:'c2'}};
  return {ok:true,json:async()=>token?{items:[thread(a,[],{id:'thread-late',total:150})]}:{items:[thread(a,[],{id:'thread-first'})],nextPageToken:'t2'}}};
 const r=await findReplies(a,{key:'k',fetcher:paged});assert.deepEqual(r.replies.map(x=>x.id),['reply-page02']);assert.deepEqual(tokens,['commentThreads:','commentThreads:t2','comments:','comments:c2']);
});
test('invisible notices and closed comments are told apart, and an outage keeps what is known',async()=>{
 const [a,b,c]=['a','b','c'].map(channel),db=store({['flixCreatorOutreach/'+a]:record(),['flixCreatorOutreach/'+b]:record('sent',{sentAt:time(now-HOUR)}),['flixCreatorOutreach/'+c]:record()});
 const r=await run(db,{[c]:{reason:'commentsDisabled'}});assert.deepEqual([r.missing,r.failed,r.stopped],[1,1,'']);assert.deepEqual(status(db).missing,[a]);assert.deepEqual(status(db).failed,[c]);
 const kept=store({['flixCreatorOutreach/'+a]:record(),['flixCreatorReplies/'+a]:{ids:['reply-first1'],at:now,seenAt:now,updatedAt:time(now)}}),stopped=await run(kept,{[a]:{reason:'quotaExceeded'}});
 assert.match(stopped.stopped,/quotaExceeded/);assert.ok(reply(kept,'a'));assert.deepEqual(status(kept).checked,{},'tried again next time');
 assert.equal(await checkCreatorReplies(store({}),{key:''}),null);
});
test('an answer puts the creator first in the list',()=>{
 const work=l=>({id:l,title:l,creator:l,sourceChannelId:channel(l),addedAt:'2026-12-0'+(l.charCodeAt(0)-96),episodes:[]}),manual=new Map(['a','b'].map(l=>[channel(l),record()]));
 const replies=new Map([[channel('a'),{ids:['reply-first1'],at:now}],['status',{missing:[channel('a'),channel('b')],failed:[]}]]),{rows}=creatorRows({items:['a','b','c'].map(work),manual,replies});
 assert.deepEqual(rows.map(r=>[r.name,r.step.label,r.noticeMissing]),[['a','답글 도착',false],['c','이메일로 알릴 차례',false],['b','댓글 안내문이 지워짐',true]]);
 manual.set(channel('b'),{...record(),method:'email'});assert.equal(creatorRows({items:[work('b')],manual,replies}).rows[0].step.label,'답장 기다리는 중','an email is not a missing comment');
 manual.set(channel('a'),record('agreed'));assert.equal(creatorRows({items:[work('a')],manual,replies}).rows[0].reply,null);
});
test('the words are read from YouTube only for display',async()=>{
 const calls=[],texts=await readReplyTexts(['reply-first1','reply-first1','<bad>'],{fetcher:async url=>{calls.push(String(url));return {ok:true,json:async()=>String(url).startsWith('/')?{publicApiKey:'k'}:{items:[{id:'reply-first1',snippet:{textDisplay:' 동의합니다 '}},{id:'unasked-id1',snippet:{textDisplay:'x'}}]}}}});
 assert.deepEqual([...texts],[['reply-first1','동의합니다']]);assert.equal(new URL(calls[1]).searchParams.get('id'),'reply-first1');
 assert.equal((await readReplyTexts([],{fetcher:async()=>{throw Error('nothing to read')}})).size,0);
});
