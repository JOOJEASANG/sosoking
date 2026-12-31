// A knockout of registered works. The bracket is the drawn works plus the choices so far, so undo and reload need nothing else.
import {quizPool} from './flix-quiz-core.mjs';
export const CUP_SIZES=[8,16];
export const cupSizes=works=>{const count=quizPool(works).length;return CUP_SIZES.filter(size=>size<=count)};
export function drawCup(works,size,random=Math.random){
 const pool=quizPool(works).map(w=>w.id);if(!CUP_SIZES.includes(size)||pool.length<size)return null;
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
 return {start:pool.slice(0,size),picks:[]};
}
/** Where the choices lead: the open match, or the champion with the runner-up and the other semifinalists. */
export function cupState(cup){
 let round=cup.start,at=0,semifinal=[];
 while(round.length>1){
  if(round.length===4)semifinal=round;
  const next=[];
  for(let i=0;i<round.length;i+=2){
   const pair=[round[i],round[i+1]],pick=cup.picks[at];
   if(!pair.includes(pick))return {round:round.length,match:i/2+1,matches:round.length/2,pair};
   next.push(pick);at++;
  }
  if(round.length===2)return {champion:next[0],second:round.find(id=>id!==next[0]),third:semifinal.filter(id=>!round.includes(id))};
  round=next;
 }
 return null;
}
export function pickCup(cup,id){return cupState(cup).pair?.includes(id)?{...cup,picks:[...cup.picks,id]}:cup}
export const undoCup=cup=>({...cup,picks:cup.picks.slice(0,-1)});
/** A saved bracket continues only while each of its works is still public. */
export function resumeCup(saved,works){
 const ids=new Set(quizPool(works).map(w=>w.id)),{start,picks}=saved||{};
 if(!Array.isArray(start)||!Array.isArray(picks)||!CUP_SIZES.includes(start.length)||new Set(start).size!==start.length||!start.every(id=>ids.has(id))||picks.length>=start.length)return null;
 let cup={start,picks:[]};for(const id of picks){const next=pickCup(cup,id);if(next===cup)return null;cup=next}
 return cup;
}
export const roundName=size=>size===2?'결승':size===4?'준결승':size+'강';
