import {test} from 'node:test';import assert from 'node:assert/strict';
import {cupSizes,cupState,drawCup,pickCup,resumeCup,undoCup} from './flix-cup-core.mjs';
import {questions,tasteOrder,tastes,tasteWorks,validAnswers} from './flix-taste-core.mjs';
const works=Array.from({length:18},(_,i)=>({id:'w'+i,title:'작품 '+i,creator:'제작자 '+i%6,genre:['액션','판타지','사극','공포','로맨스','코미디'][i%6],status:i%2?'완결':'연재 중',episodes:[{number:1,duration:i<9?600:9000}]}));
const play=cup=>{while(cupState(cup).pair)cup=pickCup(cup,cupState(cup).pair[0]);return cup};
test('a knockout meets every drawn work once and names one winner',()=>{
 const cup=drawCup(works,16);assert.equal(new Set(cup.start).size,16);assert.deepEqual(cupState(cup),{round:16,match:1,matches:8,pair:cup.start.slice(0,2)});
 const done=play(cup),end=cupState(done);assert.equal(done.picks.length,15);assert.equal(end.champion,cup.start[0]);assert.equal(end.second,cup.start[8]);assert.deepEqual(end.third,[cup.start[4],cup.start[12]]);
 assert.equal(pickCup(done,cup.start[0]),done);assert.equal(pickCup(cup,cup.start[5]),cup,'only the open pair counts');assert.equal(cupState(undoCup(done)).round,2);
 assert.deepEqual(cupSizes(works.slice(0,9)),[8]);assert.deepEqual(cupSizes(works.slice(0,7)),[]);assert.equal(drawCup(works.slice(0,7),8),null);
});
test('a saved bracket resumes only with valid choices and public works',()=>{
 let cup=drawCup(works,8);cup=pickCup(cup,cup.start[1]);assert.deepEqual(resumeCup(JSON.parse(JSON.stringify(cup)),works),cup);assert.deepEqual(resumeCup(play(cup),works),play(cup));
 assert.equal(resumeCup(cup,works.map(w=>w.id===cup.start[3]?{...w,hidden:true}:w)),null);
 for(const bad of [null,{},{start:['w1'],picks:[]},{...cup,picks:['w99']},{start:Array(8).fill('w1'),picks:[]}])assert.equal(resumeCup(bad,works),null);
});
test('every taste can be reached and every set of answers names one',()=>{
 const reached={};let all=[[]];for(const q of questions)all=all.flatMap(a=>q.answers.map((_,n)=>[...a,n]));
 for(const answers of all){const key=tasteOrder(answers)[0];assert.ok(tastes[key]);reached[key]=(reached[key]||0)+1}
 assert.deepEqual(Object.keys(reached).sort(),Object.keys(tastes).sort());for(const n of Object.values(reached))assert.ok(n/all.length>.05,JSON.stringify(reached));
 assert.equal(tasteOrder([3,0,1,3,0,2])[0],'laugh','a tie follows the later answer');assert.ok(validAnswers([0,1]));for(const bad of [null,[9],[0,'1'],[0,0,0,0,0,0,0]])assert.ok(!validAnswers(bad));
});
test('recommendations follow the taste, the time and the status',()=>{
 assert.equal(tasteOrder([1,2,0,1,0,0])[0],'thrill');const picks=tasteWorks(works,[1,2,0,1,2,0],20800);assert.equal(picks.length,3);assert.equal(picks[0].genre,'공포');assert.equal(picks[0].status,'완결');assert.ok(picks[0].episodes[0].duration>5000);
 assert.equal(new Set(picks.map(w=>w.creator)).size,3);assert.deepEqual(tasteWorks(works,[1,2,0,1,2,0],20800),picks);
 assert.ok(!tasteWorks([...works,{...works[3],id:'hid',title:'숨김',hidden:true}],[1,2,0,1,2,0],1).some(w=>w.hidden));
});
