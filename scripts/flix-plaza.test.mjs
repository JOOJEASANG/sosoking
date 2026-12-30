import {test} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';
import {castVote,findWorks,monthOf,previousMonth,publicWorks,voteBoard} from './flix-plaza-core.mjs';
import {checkRules} from './flix-rules-guard.mjs';
const works=Array.from({length:12},(_,i)=>({id:'w'+i,title:'작품 '+i,creator:'제작자',episodes:[{number:1}]}));
test('the vote month follows Korean time',()=>{assert.equal(monthOf(Date.UTC(2026,11,31,14,59)),'2026-12');assert.equal(monthOf(Date.UTC(2026,11,31,15)),'2027-01');assert.equal(previousMonth('2027-01'),'2026-12');assert.equal(previousMonth('2026-10'),'2026-09')});
test('one ballot moves between works without leaving empty rows',()=>{
 const one=castVote({},'','w1');assert.deepEqual(one,{w1:1});assert.deepEqual(castVote(one,'w1','w2'),{w2:1});assert.deepEqual(castVote({w1:3,w2:1},'w1','w2'),{w1:2,w2:2});
 assert.throws(()=>castVote(one,'w1','w1'),/이미/);assert.throws(()=>castVote(one,'','../x'),/확인/);
});
test('voted works lead, ties share a rank and the monthly pick is stable',()=>{
 const board=voteBoard(works,{w3:2,w7:5,w9:2,gone:99,w1:-4},'2026-12');
 assert.equal(board.length,8);assert.equal(board[0].work.id,'w7');assert.deepEqual(board.slice(0,4).map(r=>[r.votes,r.rank]),[[5,1],[2,2],[2,2],[0,0]]);
 const ids=month=>voteBoard(works,{},month).map(r=>r.work.id);assert.deepEqual(ids('2026-12'),voteBoard([...works].reverse(),{},'2026-12').map(r=>r.work.id));assert.notDeepEqual(ids('2026-12'),ids('2027-01'));
});
test('hidden works never appear and search ignores spacing',()=>{assert.deepEqual(publicWorks([{...works[0],hidden:true},works[1],{...works[2],episodes:[]}]).map(w=>w.id),['w1']);assert.deepEqual(findWorks(works,'작품11').map(w=>w.id),['w11']);assert.deepEqual(findWorks(works,' '),[])});
test('viewer plaza adds one exact section and preserves unrelated live rules',()=>{const next=fs.readFileSync('firestore.rules','utf8'),section=fs.readFileSync('scripts/flix-plaza.rules','utf8'),old=next.replace(section,()=>'');assert.notEqual(next,old);assert.equal(checkRules(next,old),'apply');assert.equal(checkRules(next,next),'unchanged');assert.throws(()=>checkRules(next,old+'\n// unrelated'),/differ/);assert.throws(()=>checkRules(next.replace("+ 1\n     && (old == ''","+ 2\n     && (old == ''"),old))});
