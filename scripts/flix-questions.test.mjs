import {test} from 'node:test';import assert from 'node:assert/strict';
import {questionInput,questionId,voteChange} from './flix-question-core.mjs';
test('question text rejects links, contacts, insults and official-looking names',()=>{
 assert.deepEqual(questionInput({nick:' 별이 ',text:'다음  화는 언제 나오나요?'}),{nick:'별이',text:'다음 화는 언제 나오나요?'});
 for(const text of ['짧아','https://spam.test 보세요','abc.com 구경 오세요','a@b 로 연락 주세요','이 병신 같은 작품','가'.repeat(201)])assert.throws(()=>questionInput({nick:'별이',text}));
 for(const nick of ['가','제작자','소소킹 운영자','가'.repeat(13)])assert.throws(()=>questionInput({nick,text:'다음 화는 언제 나오나요?'}));
});
test('newer questions sort first by identifier',()=>{assert.ok(questionId(2000,'a')<questionId(1000,'a'));assert.match(questionId(Date.now(),'A'.repeat(20)),/^\d{13}-[A-Za-z0-9]{20}$/)});
test('likes toggle and the third report hides a question until review',()=>{
 const q={likes:1,reports:2,visible:true,review:true,cleared:false};
 assert.equal(voteChange(q,null,'like').question.likes,2);assert.equal(voteChange(q,{like:true,report:false},'like').question.likes,0);
 assert.deepEqual(voteChange(q,null,'report').question,{likes:1,reports:3,visible:false,review:true});
 assert.deepEqual(voteChange({...q,cleared:true,review:false},null,'report').question,{likes:1,reports:3,visible:true,review:false});
 assert.throws(()=>voteChange(q,{like:false,report:true},'report'),/이미 신고/);
});
