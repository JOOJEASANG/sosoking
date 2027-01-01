import {castOf,getStory,newsText,photoData,picks,questions,reactions} from './creator-stories.js';
const el=(tag,text)=>{const n=document.createElement(tag);n.textContent=text||'';return n};
export function studioLink(profile){
 const a=el('a','제작자 공식 소개');a.href='/creator-studio/?id='+encodeURIComponent(profile);return a;
}
export function appendInterview(parent,s,title='제작자 인터뷰'){
 if(!s?.answer1&&!s?.answer2)return;
 const interview=el('details');
 interview.append(el('summary',title));
 for(const [i,text] of [s.answer1,s.answer2].entries()){
  if(text)interview.append(el('h3',questions[i]),el('p',text));
 }
 parent.append(interview);
}
// Photos arrive later, or not at all; names and lines never wait for them.
export function castList(text,photos=[]){
 const people=castOf(text);if(!people.length)return null;
 const list=el('ul');list.className='story-cast';
 for(const p of people){
  const item=el('li'),name=el('p');name.append(el('b',p.name));
  if(p.role)name.append(el('span',p.role));
  item.append(name);if(p.about)item.append(el('p',p.about));
  list.append(item);
 }
 Promise.resolve(photos).then(found=>people.forEach((p,i)=>{
  const src=photoData(found?.[i]);if(!src)return;
  const img=el('img');img.src=src;img.alt=p.name;img.width=img.height=72;
  list.children[i].classList.add('has-photo');list.children[i].prepend(img);
 })).catch(()=>{});
 return list;
}
export function showStory(parent,w,readPhotos){
 const s=getStory(w);parent.replaceChildren();parent.hidden=!s;
 if(!s)return;
 if(s.pick){
  parent.append(el('strong',picks[s.pick]),el('p',s.reason));
 }
 const cast=castList(s.cast,s.photos&&readPhotos?readPhotos(s.photos):[]);
 if(cast)parent.append(el('strong','등장인물'),cast);
 for(const [name,value] of [['관전 포인트',s.point],['추천 시청 순서',s.entry],['연재 소식',newsText(s.news)]]){
  if(value)parent.append(el('strong',name),el('p',value));
 }
 appendInterview(parent,s);
 if(s.profile)parent.append(studioLink(s.profile));
 parent.hidden=!parent.childElementCount;
}
export function reactionPanel(parent,w,send){
 parent.replaceChildren();
 const box=el('details');box.className='viewer-poll';
 const question=el('summary','이 작품에서 어떤 점이 좋았나요?');
 const message=el('p','선택 참여 · 제작자에게는 여러 시청자의 응답을 합쳐 보여줍니다. 최근 선택 한 가지만 반영합니다.');
 message.setAttribute('role','status');
 box.append(question,message);
 for(const [key,label] of Object.entries(reactions)){
  const b=el('button',label);b.type='button';
  b.onclick=async()=>{
   const buttons=box.querySelectorAll('button');
   for(const btn of buttons)btn.disabled=true;
   message.textContent='응답을 저장하고 있습니다.';
   try{await send(w.id,key);message.textContent='응답 감사합니다. '+label+' 항목을 선택했습니다.';buttons.forEach(btn=>btn.remove())}
   catch{message.textContent='응답을 저장하지 못했습니다. 통계 연결을 확인하고 1분 뒤 다시 시도해 주세요.';buttons.forEach(btn=>btn.disabled=false)}
  };
  box.append(b);
 }
 parent.append(box);
}
