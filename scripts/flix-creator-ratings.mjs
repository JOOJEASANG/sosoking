// What viewers thought of the creator's works: the public totals only, never a single vote.
import {doc,getDocFromServer} from 'firebase/firestore';
import {ratingAverage,ratingParts,ratingTotals,RATING_PUBLIC_MIN} from '../public/flix/experience-core.js';
import {node} from '../public/flix/creator-studio/promotion.js';
const name=w=>w.displayTitle||w.title;
/** Rated works first, the most rated on top. A work that could not be read is not shown as unrated. */
export async function workRatings(works,read){
 const rows=await Promise.all(works.map(async work=>{try{return {work,totals:ratingTotals(await read(work.id))}}catch{return {work,totals:null}}}));
 return rows.sort((a,b)=>(b.totals?.count||0)-(a.totals?.count||0));
}
const sample=()=>({count:12,story:54,visual:57,art:50,craft:48,fun:55});
export async function mountRatings(parent,works,{db,preview=false,live=()=>true}){
 if(!works.length)return;
 const s=node('section',undefined,'studio-week creator-ratings'),note=node('p','평점을 불러오는 중입니다.');s.append(node('h2','시청자 평점'),note);parent.append(s);
 const rows=await workRatings(works,preview?async()=>sample():async id=>(await getDocFromServer(doc(db,'flixWorkRatings',id))).data());
 if(!live())return;
 const rated=rows.filter(r=>r.totals?.count),unrated=rows.filter(r=>r.totals&&!r.totals.count),failed=rows.filter(r=>!r.totals);
 note.textContent=(preview?'예시 데이터 · ':'')+(rated.length?'로그인한 시청자가 준 평균 점수입니다. 누가 몇 점을 주었는지는 볼 수 없습니다. 시청자에게는 '+RATING_PUBLIC_MIN+'명이 참여한 작품부터 점수가 보입니다.':failed.length?'':'아직 평점을 받은 작품이 없습니다. 시청자가 평가하면 여기에 표시됩니다.');note.hidden=!note.textContent;
 for(const {work,totals} of rated){
  const card=node('article'),score=node('p',undefined,'rating-score');score.append(node('strong','★ '+ratingAverage(totals).toFixed(1)),' / 5 · '+totals.count.toLocaleString('ko-KR')+'명 참여');card.append(node('h3',name(work)),score);
  for(const [key,label] of Object.entries(ratingParts)){
   const value=totals[key]/totals.count,row=node('div',undefined,'studio-bar'),meter=node('meter');meter.min=0;meter.max=5;meter.value=value;meter.setAttribute('aria-label',label);
   row.append(node('span',label),meter,node('span',value.toFixed(1)));card.append(row);
  }
  s.append(card);
 }
 if(rated.length&&unrated.length)s.append(node('p','아직 평점이 없는 작품: '+unrated.map(r=>name(r.work)).join(', ')));
 if(failed.length)s.append(node('p','평점을 불러오지 못한 작품: '+failed.map(r=>name(r.work)).join(', ')+'. 잠시 후 새로고침해 주세요.'));
}
