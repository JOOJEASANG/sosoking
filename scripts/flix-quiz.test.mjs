import test from 'node:test';
import assert from 'node:assert/strict';
import {CHOICES,CYCLE,TRIES,answerQuiz,dailyQuiz,quizDone,quizHints,quizPool,quizResult,quizStory,quizStreak,quizWon,resumeQuiz} from './flix-quiz-core.mjs';
const work=(i,extra={})=>({id:'work-'+i,title:'작품 이름 '+i,creator:'제작자 '+i%9,genre:'드라마',episodes:[{number:1}],...extra}),works=Array.from({length:40},(_,i)=>work(i));

test('everyone gets the same question and no work returns within a cycle',()=>{
 const start=CYCLE*690,answers=Array.from({length:CYCLE},(_,i)=>dailyQuiz(works,start+i).answer);
 assert.equal(new Set(answers).size,CYCLE);assert.deepEqual(dailyQuiz(works,start+7),dailyQuiz([...works].reverse(),start+7));
 for(let d=start;d<start+90;d++){const q=dailyQuiz(works,d);assert.equal(new Set(q.choices).size,CHOICES);assert.ok(q.choices.includes(q.answer));const creators=q.choices.map(id=>works.find(w=>w.id===id).creator);assert.equal(new Set(creators).size,CHOICES)}
 const places=Array.from({length:90},(_,i)=>{const q=dailyQuiz(works,start+i);return q.choices.indexOf(q.answer)});for(let p=0;p<CHOICES;p++)assert.ok(places.filter(x=>x===p).length>8,'the answer moves between the places');
});
test('hidden, unsorted and same-named works are not asked, and a short list has no question',()=>{
 assert.deepEqual(quizPool([work(1),work(2,{hidden:true}),work(3,{genre:'미분류'}),work(4,{title:'작품 이름 1'}),work(5,{episodes:[]})]).map(w=>w.id),['work-1']);
 assert.equal(dailyQuiz(works.slice(0,3),20000),null);assert.equal(dailyQuiz([],20000),null);
 assert.equal(new Set(dailyQuiz(works.slice(0,4).map(w=>({...w,creator:'한 사람'})),20011).choices).size,4);
});
test('today stays the same when the list changes, and damaged records start over',()=>{
 const day=20815,q=answerQuiz(dailyQuiz(works,day),dailyQuiz(works,day).choices[0]);
 assert.deepEqual(resumeQuiz(q,[work(99),...works],day),q);
 for(const bad of [null,{},{...q,day:day-1},{...q,tries:['work-x']},{...q,tries:'work-1'},{...q,choices:q.choices.slice(1)},{...q,answer:'gone'}])assert.deepEqual(resumeQuiz(bad,works,day),dailyQuiz(works,day));
 assert.equal(resumeQuiz(q,works.filter(w=>w.id!==q.answer),day).choices.includes(q.answer),false);
});
test('three different answers end the question and the result never names the work',()=>{
 let q=dailyQuiz(works,20815);const wrong=q.choices.filter(id=>id!==q.answer);q=answerQuiz(q,wrong[0]);assert.equal(answerQuiz(q,wrong[0]),q);assert.equal(answerQuiz(q,'other'),q);
 const won=answerQuiz(q,q.answer);assert.ok(quizWon(won)&&quizDone(won));assert.equal(answerQuiz(won,wrong[1]),won);assert.equal(quizResult({...won,day:Math.floor(Date.UTC(2026,11,27)/864e5)}),'소소킹 오늘의 퀴즈 12월 27일 🟥🟩');
 const lost=answerQuiz(answerQuiz(q,wrong[1]),wrong[2]);assert.equal(lost.tries.length,TRIES);assert.ok(quizDone(lost)&&!quizWon(lost));
});
test('the streak counts finished days once',()=>{
 assert.deepEqual(quizStreak(null,10),{last:10,days:1});assert.deepEqual(quizStreak({last:9,days:4},10),{last:10,days:5});assert.deepEqual(quizStreak({last:10,days:5},10),{last:10,days:5});assert.deepEqual(quizStreak({last:8,days:5},10),{last:10,days:1});assert.deepEqual(quizStreak({last:9,days:'x'},10),{last:10,days:1});
});
test('hints and the story keep the name back',()=>{
 const w=work(1,{displayTitle:'묵화서원',title:'묵화서원 1화',status:'완결',genre:'사극·판타지',episodes:[{},{}],sourceSynopsis:'묵화서원에 소년이 들어간다.'});
 assert.equal(quizStory(w),'○○○에 소년이 들어간다.');assert.deepEqual(quizHints(w),['사극·판타지 · 2화 · 완결','제작자 제작자 1']);assert.equal(quizStory(work(2)),'');
});
