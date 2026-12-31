// A short test that names a taste and picks three registered works for it.
import {quizPool,ranked} from './flix-quiz-core.mjs';
import {duration} from '../public/flix/binge-core.js';
export const tastes={
 action:{name:'직진 액션파',text:'돌려 말하는 이야기는 답답해요. 시원하게 부딪치고 끝까지 달려가는 이야기에 끌려요.',genres:['액션','무협','전쟁','첩보','재난','스포츠','모험']},
 fantasy:{name:'상상력 폭발 판타지파',text:'현실에 없는 세계일수록 눈이 반짝여요. 마법도 우주도 전부 환영이에요.',genres:['판타지','SF','모험','애니메이션','퇴마']},
 history:{name:'시간 여행 사극파',text:'옛날 사람들의 사랑과 다툼이 더 진하게 느껴져요. 한복과 궁궐만 나와도 채널 고정이에요.',genres:['사극','시대극','무협']},
 thrill:{name:'심장 쫄깃 스릴러파',text:'범인이 누구인지 먼저 맞히고 싶어요. 불을 끄고 봐야 제맛이라고 생각해요.',genres:['스릴러','공포','호러','오컬트','미스터리','범죄','수사','수사극','법정','퇴마']},
 heart:{name:'감성 충전 드라마파',text:'사람 사이의 마음을 오래 들여다봐요. 엔딩이 끝나도 여운을 즐기는 편이에요.',genres:['로맨스','코믹로맨스','드라마','청춘드라마','가족','감동','힐링']},
 laugh:{name:'웃음 사냥 코미디파',text:'하루의 마무리는 역시 웃음이에요. 엉뚱한 장면일수록 더 좋아해요.',genres:['코미디','코메디','시트콤','코믹로맨스']}
};
const hour=3600;
export const questions=[
 {ask:'쉬는 날 밤, 무엇을 틀까요?',answers:[['속이 뻥 뚫리는 한판 승부',{action:2}],['이불을 꼭 쥐게 되는 무서운 이야기',{thrill:2}],['마음이 몽글몽글해지는 이야기',{heart:2}],['아무 생각 없이 웃긴 이야기',{laugh:2}]]},
 {ask:'하루만 다른 곳에서 산다면?',answers:[['용이 날아다니는 마법 왕국',{fantasy:2}],['달빛이 내린 조선의 궁궐',{history:2}],['비밀을 숨긴 외딴 저택',{thrill:2}],['추격전이 벌어지는 미래 도시',{action:1,fantasy:1}]]},
 {ask:'이야기 속 누가 되어 볼까요?',answers:[['아무도 못 이기는 싸움꾼',{action:2}],['숨은 능력을 깨운 사람',{fantasy:2}],['나라를 뒤흔드는 왕',{history:2}],['첫사랑을 다시 만난 사람',{heart:2}]]},
 {ask:'다 보고 나서 어떤 기분이면 좋을까요?',answers:[['통쾌하다!',{action:1,history:1}],['소름 돋는다',{thrill:2}],['여운이 남는다',{heart:2}],['한참 웃었다',{laugh:2}]]},
 {ask:'지금 시간은 얼마나 있나요?',answers:[['30분 정도',{},{to:hour*.7}],['한두 시간',{},{from:hour*.5,to:hour*2.2}],['오늘은 끝까지 정주행',{},{from:hour*1.5}]]},
 {ask:'어떤 작품이 더 좋나요?',answers:[['완결까지 한 번에 볼 수 있는 작품',{},{status:'완결'}],['다음 화를 기다리는 연재 작품',{},{status:'연재 중'}],['상관없어요',{}]]}
];
export const validAnswers=value=>Array.isArray(value)&&value.length<=questions.length&&value.every((n,i)=>Number.isInteger(n)&&n>=0&&n<questions[i].answers.length);
/** Tastes in order; on a tie the later answer decides. */
export function tasteOrder(answers){
 const score={},last={};
 answers.forEach((n,i)=>{for(const [key,points] of Object.entries(questions[i].answers[n][1])){score[key]=(score[key]||0)+points;last[key]=i}});
 return Object.keys(score).sort((a,b)=>score[b]-score[a]||last[b]-last[a]);
}
/** Three works by different creators where possible; the order among equals changes with the day. */
export function tasteWorks(works,answers,day,size=3){
 const order=tasteOrder(answers),wish=Object.assign({},...answers.map((n,i)=>questions[i].answers[n][2]||{}));
 const points=w=>{
  // Time and status together never outweigh the taste itself; among fitting works the purer genre leads.
  const labels=String(w.genre||'').split(/[·,/\s]+/).filter(Boolean),length=w.episodes.reduce((sum,e)=>sum+(duration(e)||0),0),share=key=>key?labels.filter(label=>tastes[key].genres.includes(label)).length/labels.length:0,main=share(order[0]);
  return (main?4+main:0)+(share(order[1])?1:0)+(length&&length>=(wish.from||0)&&length<=(wish.to||Infinity)?1.5:0)+(wish.status&&w.status===wish.status?1:0);
 };
 const rows=ranked(quizPool(works),'taste'+day+':').map(w=>({w,points:points(w)})).sort((a,b)=>b.points-a.points).map(row=>row.w),creators=new Set(),picks=[];
 for(const w of rows)if(picks.length<size&&!creators.has(w.creator)){creators.add(w.creator);picks.push(w)}
 for(const w of rows)if(picks.length<size&&!picks.includes(w))picks.push(w);
 return picks;
}
