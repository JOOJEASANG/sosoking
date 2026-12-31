import {questions,tasteOrder,tastes,tasteWorks,validAnswers} from './flix-taste-core.mjs';
import {quizPool} from './flix-quiz-core.mjs';
import {workName} from './flix-plaza-core.mjs';
import {genreDisplayText} from '../public/flix/classification.js';
const TASTE='sosoking.plaza.taste.v1';
/** Six questions, one taste and three works. The answers stay in this browser. */
export function tasteSection({all,day,el,button,thumb,watchUrl,load,save,send}){
 if(quizPool(all).length<3)return null;
 const saved=load(TASTE,null);let answers=validAnswers(saved)?saved:null;
 const section=el('section','plaza-game'),body=el('div','game-box');section.id='taste';
 const keep=next=>{answers=next;save(TASTE,answers);paint();body.querySelector('[tabindex="-1"]')?.focus({preventScroll:true});if(section.getBoundingClientRect().top<0)section.scrollIntoView()};
 const heading=(cls,text)=>{const p=el('p',cls,text);p.tabIndex=-1;return p};
 function paint(){
  section.dataset.open=String(!!answers);body.replaceChildren();
  const bar=el('div','plaza-actions');
  if(!answers){bar.append(button('테스트 시작',()=>keep([]),'primary'));body.append(el('p','plaza-help','여섯 가지 질문에 답하면 내 취향과 어울리는 작품 세 편을 알려 드려요.'),bar);return}
  if(answers.length<questions.length){
   const at=answers.length,question=questions[at],choices=el('ul','quiz-choices'),back=button(at?'이전으로':'그만하기',()=>keep(at?answers.slice(0,-1):null));
   choices.append(...question.answers.map(([text],n)=>{const row=el('li');row.append(button(text,()=>keep([...answers,n])));return row}));bar.append(back);
   body.append(el('small','',(at+1)+' / '+questions.length),heading('quiz-ask',question.ask),choices,bar);return;
  }
  const taste=tastes[tasteOrder(answers)[0]],list=el('ul','plaza-grid taste-works'),head=heading('quiz-result','당신은 ‘'+taste.name+'’');head.dataset.won='true';
  list.append(...tasteWorks(all,answers,day).map(work=>{const row=el('li','plaza-card'),a=el('a'),text=el('div'),title=el('a','plaza-title',workName(work));a.href=title.href=watchUrl(work);a.tabIndex=-1;a.setAttribute('aria-hidden','true');a.append(thumb(work));text.append(title,el('small','',work.creator+' · '+genreDisplayText(work)));row.append(a,text);return row}));
  bar.append(button('결과 공유하기',()=>send({title:'소소킹 취향 테스트',text:'내 AI 영상 취향은 ‘'+taste.name+'’!\n너는 어떤 파야?',path:'/plaza/#taste',copied:'결과를 복사했습니다. 카톡에 붙여 보내 보세요.'}),'primary'),button('다시 하기',()=>keep([])));
  body.append(head,el('p','quiz-story',taste.text),el('h3','','이런 작품은 어때요?'),list,bar);
 }
 section.append(el('h2','','내 취향 테스트'),body);paint();return section;
}
