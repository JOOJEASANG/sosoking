// One question a day, the same for everyone, chosen from the registered works without any server.
import {publicWorks,workName} from './flix-plaza-core.mjs';
import {episodeTotal,numberFromTitles} from '../public/flix/curation-core.js';
export const TRIES=3,CHOICES=4,CYCLE=30;
function hash(text){let h=2166136261;for(const c of text)h=Math.imul(h^c.codePointAt(0),16777619);h^=h>>>15;h=Math.imul(h,2246822507);h^=h>>>13;h=Math.imul(h,3266489909);return (h^h>>>16)>>>0}
export const ranked=(works,seed)=>works.map(work=>({work,order:hash(seed+work.id)})).sort((a,b)=>a.order-b.order||a.work.id.localeCompare(b.work.id)).map(row=>row.work);
/** Works that can be told apart by name; an unsorted work gives no usable hint. */
export function quizPool(works){
 const names=new Set();
 return [...publicWorks(works)].sort((a,b)=>a.id.localeCompare(b.id)).filter(w=>{const name=workName(w);if(!name||names.has(name)||w.genre==='미분류')return false;names.add(name);return true});
}
/** A work returns only after the 30-day cycle, and registering another work rarely moves today's question. */
export function dailyQuiz(works,day){
 const pool=quizPool(works);if(pool.length<CHOICES)return null;
 const used=new Set();let answer;
 for(let d=day-day%CYCLE;d<=day;d++){
  if(used.size>=pool.length)used.clear();
  answer=ranked(pool.filter(w=>!used.has(w.id)),d+':')[0];used.add(answer.id);
 }
 const others=ranked(pool.filter(w=>w!==answer),day+'?'),creators=new Set([answer.creator]),picks=[];
 for(const w of others)if(picks.length<CHOICES-1&&!creators.has(w.creator)){creators.add(w.creator);picks.push(w)}
 for(const w of others)if(picks.length<CHOICES-1&&!picks.includes(w))picks.push(w);
 return {day,answer:answer.id,choices:ranked([answer,...picks],day+'#').map(w=>w.id),tries:[]};
}
/** Today's question stays as it was started, even when the list of works changes during the day. */
export function resumeQuiz(saved,works,day){
 const ids=new Set(publicWorks(works).map(w=>w.id)),list=v=>Array.isArray(v)&&v.every(id=>typeof id==='string');
 if(saved?.day===day&&list(saved.choices)&&saved.choices.length===CHOICES&&saved.choices.every(id=>ids.has(id))&&saved.choices.includes(saved.answer)&&list(saved.tries)&&saved.tries.length<=TRIES&&saved.tries.every(id=>saved.choices.includes(id)))return {day,answer:saved.answer,choices:saved.choices,tries:saved.tries};
 return dailyQuiz(works,day);
}
export const quizWon=quiz=>quiz.tries.includes(quiz.answer);
export const quizDone=quiz=>quizWon(quiz)||quiz.tries.length>=TRIES;
export function answerQuiz(quiz,id){return quizDone(quiz)||quiz.tries.includes(id)||!quiz.choices.includes(id)?quiz:{...quiz,tries:[...quiz.tries,id]}}
/** Days in a row with a finished question; the same day never counts twice. */
export function quizStreak(saved,day){
 const days=Number.isSafeInteger(saved?.days)&&saved.days>0?saved.days:0;
 return saved?.last===day&&days?{last:day,days}:{last:day,days:saved?.last===day-1?days+1:1};
}
/** The story must not give the name away. */
export function quizStory(work){
 let text=work.sourceSynopsis||'';
 for(const name of new Set([workName(work),work.title]))if(name&&[...name].length>1)text=text.split(name).join('○○○');
 return text;
}
export function quizHints(work){
 const count=episodeTotal(numberFromTitles(work).episodes);
 return [[work.genre,count>1?count+'화':'한 편',work.status==='완결'?'완결':''].filter(Boolean).join(' · '),'제작자 '+work.creator];
}
export function quizResult(quiz){
 const date=new Date(quiz.day*86400000);
 return '소소킹 오늘의 퀴즈 '+(date.getUTCMonth()+1)+'월 '+date.getUTCDate()+'일 '+quiz.tries.map(id=>id===quiz.answer?'🟩':'🟥').join('');
}
