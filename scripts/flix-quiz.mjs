import {TRIES,answerQuiz,quizDone,quizHints,quizResult,quizStory,quizStreak,quizWon,resumeQuiz} from './flix-quiz-core.mjs';
import {workName} from './flix-plaza-core.mjs';
const QUIZ='sosoking.plaza.quiz.v1',STREAK='sosoking.plaza.quiz.days.v1';
/** Today's question. Nothing is sent anywhere: the answer and the streak stay in this browser. */
export function quizSection({all,day,el,button,watchUrl,load,save,send}){
 let quiz=resumeQuiz(load(QUIZ,null),all,day),streak=load(STREAK,null),lost=false;if(!quiz)return null;
 const byId=id=>all.find(w=>w.id===id),work=byId(quiz.answer),story=quizStory(work),hints=quizHints(work);
 const section=el('section','plaza-quiz'),box=el('div','quiz-box'),frame=el('div','quiz-image'),image=el('img'),side=el('div','quiz-side');section.id='quiz';
 image.src='https://i.ytimg.com/vi/'+work.episodes[0].videoId+'/hqdefault.jpg';image.width=480;image.height=360;image.decoding='async';image.referrerPolicy='no-referrer';
 // Without its picture the question is asked with every hint instead.
 const missing=()=>{lost=true;frame.hidden=true;paint()};
 image.onerror=missing;image.onload=()=>{if(image.naturalWidth<=120)missing()};
 function choose(id){
  quiz=answerQuiz(quiz,id);save(QUIZ,quiz);
  if(quizDone(quiz)){streak=quizStreak(streak,day);save(STREAK,streak)}
  paint();side.querySelector('[tabindex="-1"]')?.focus({preventScroll:true});
 }
 function paint(){
  const wrong=quiz.tries.filter(id=>id!==quiz.answer).length,done=quizDone(quiz),won=quizWon(quiz);
  frame.dataset.step=done?'open':String(wrong);image.alt=done?workName(work):'흐리게 가린 작품 그림';side.replaceChildren();
  if(done){
   const head=el('p','quiz-result',won?(quiz.tries.length===1?'정답! 한 번에 맞혔어요':'정답! '+quiz.tries.length+'번 만에 맞혔어요'):'아쉬워요. 정답은 이 작품이에요');head.tabIndex=-1;head.dataset.won=String(won);
   const go=el('a','quiz-go','지금 보러 가기'),bar=el('div','plaza-actions');go.href=watchUrl(work);
   bar.append(go,button('결과 공유하기',()=>send({title:'소소킹 오늘의 퀴즈',text:quizResult(quiz)+'\n너도 맞혀 봐!',path:'/plaza/',copied:'결과를 복사했습니다. 카톡에 붙여 보내 보세요.'})));
   side.append(head,el('strong','quiz-title',workName(work)),el('small','',work.creator+' · '+hints[0]),bar,el('p','plaza-help',(streak?.last===day&&streak.days>1?streak.days+'일 연속 도전 중! ':'')+'내일 새 문제가 나와요.'));return;
  }
  const ask=el('p','quiz-ask',wrong?'아니에요! '+(TRIES-quiz.tries.length)+'번 더 고를 수 있어요':story?'이 이야기는 어떤 작품일까요?':lost?'어떤 작품일까요?':'이 그림은 어떤 작품일까요?');ask.tabIndex=-1;side.append(ask);
  if(story)side.append(el('p','quiz-story',story));
  const open=lost?hints:hints.slice(0,wrong);if(open.length){const list=el('ul','quiz-hints');list.append(...open.map(text=>el('li','','힌트 · '+text)));side.append(list)}
  const choices=el('ul','quiz-choices');choices.append(...quiz.choices.map(id=>{const row=el('li'),b=button(workName(byId(id)),()=>choose(id));if(quiz.tries.includes(id)){b.disabled=true;b.setAttribute('aria-label',workName(byId(id))+' · 아니에요')}row.append(b);return row}));side.append(choices);
 }
 frame.append(image);box.append(frame,side);section.append(el('h2','','오늘의 퀴즈'),el('p','plaza-help','하루에 한 문제. 틀리면 그림이 조금 더 선명해지고 힌트가 나옵니다.'),box);paint();return section;
}
