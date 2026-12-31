import {cupSizes,cupState,drawCup,pickCup,resumeCup,roundName,undoCup} from './flix-cup-core.mjs';
import {workName} from './flix-plaza-core.mjs';
import {genreDisplayText} from '../public/flix/classification.js';
const CUP='sosoking.plaza.cup.v1';
/** Two works at a time until one is left. The bracket stays in this browser. */
export function cupSection({all,el,button,thumb,watchUrl,load,save,send,crown,king}){
 const sizes=cupSizes(all);if(!sizes.length)return null;
 let cup=resumeCup(load(CUP,null),all);
 const byId=id=>all.find(w=>w.id===id),section=el('section','plaza-game'),body=el('div','game-box');section.id='cup';
 const keep=next=>{cup=next;save(CUP,cup);paint();body.querySelector('[tabindex="-1"]')?.focus({preventScroll:true});if(section.getBoundingClientRect().top<0)section.scrollIntoView()};
 const heading=(cls,text)=>{const p=el('p',cls,text);p.tabIndex=-1;return p};
 const starts=again=>{const bar=el('div','plaza-actions');bar.append(...sizes.map((size,i)=>button(size+'강'+(again?' 다시 하기':' 시작'),()=>keep(drawCup(all,size)),!again&&i===sizes.length-1?'primary':'')));return bar};
 function side(id){
  const work=byId(id),card=button('',()=>keep(pickCup(cup,id)),'cup-card'),text=el('span','cup-name');
  text.append(el('strong','',workName(work)),el('small','',work.creator+' · '+genreDisplayText(work)));card.append(thumb(work),text);card.setAttribute('aria-label',workName(work)+' 고르기');return card;
 }
 function paint(){
  const state=cup&&cupState(cup);section.dataset.open=String(!!cup);body.replaceChildren();
  if(!cup){body.append(el('p','plaza-help','둘 중 더 끌리는 작품을 고르다 보면 내 우승작이 나와요.'),starts());return}
  if(state.pair){
   const pair=el('div','cup-pair'),bar=el('div','plaza-actions'),undo=button('이전으로',()=>keep(undoCup(cup)));undo.disabled=!cup.picks.length;
   pair.append(side(state.pair[0]),el('span','cup-versus','VS'),side(state.pair[1]));bar.append(undo,button('그만하기',()=>keep(null)));
   body.append(heading('quiz-ask',roundName(state.round)+(state.matches>1?' '+state.match+' / '+state.matches:'')+' · 어떤 작품이 더 끌리나요?'),pair,bar);return;
  }
  const winner=byId(state.champion),box=el('div','cup-result'),info=el('div'),head=heading('quiz-result','나의 우승작'),go=el('a','quiz-go','지금 보러 가기'),bar=el('div','plaza-actions');
  head.dataset.won='true';head.prepend(crown());go.href=watchUrl(winner);
  bar.append(go,button('결과 공유하기',()=>send({title:'소소킹 AI 영상 월드컵',text:'소소킹 AI 영상 월드컵 '+cup.start.length+'강, 나의 우승작은 ‘'+workName(winner)+'’!\n너의 우승작은?',path:'/plaza/#cup',copied:'결과를 복사했습니다. 카톡에 붙여 보내 보세요.'})),king(winner));
  info.append(head,el('strong','quiz-title',workName(winner)),el('small','',winner.creator+' · '+genreDisplayText(winner)),el('p','plaza-help','준우승 '+workName(byId(state.second))+' · 4강 '+state.third.map(id=>workName(byId(id))).join(', ')),bar);
  box.append(thumb(winner),info);body.append(box,starts(true));
 }
 section.append(el('h2','','AI 영상 월드컵'),body);paint();return section;
}
