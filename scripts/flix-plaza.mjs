import {quizSection} from './flix-quiz.mjs';
import {dayOf,LIST_MAX,LISTS_MAX,TITLE_MAX,findWorks,listPath,listTitle,monthName,monthOf,parseList,previousMonth,publicWorks,savedLists,voteBoard,workName} from './flix-plaza-core.mjs';
const LISTS='sosoking.plaza.lists.v1',VOTE='sosoking.plaza.vote.v1';
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
const button=(text,action,cls)=>{const b=el('button',cls,text);b.type='button';b.onclick=action;return b};
// The crown of the 소소킹 logo marks the leading work.
const crown=()=>{const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');path.setAttribute('d','M3 7l4.5 4L12 4l4.5 7L21 7l-2 12H5z');path.setAttribute('fill','currentColor');svg.append(path);return svg};
const watchUrl=w=>'/?work='+encodeURIComponent(w.id);
const load=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}};
const save=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value));return true}catch{return false}};
const message=error=>/[가-힣]/.test(error?.message||'')?error.message:/permission|insufficient/i.test(error?.code+' '+error?.message)?'방금 뽑았습니다. 잠시 후 다시 눌러 주세요.':'연결하지 못했습니다. 잠시 후 다시 시도해 주세요.';

export async function mountPlaza(root,{works,counts,vote,search=location.search,origin=location.origin,now=Date.now}){
 let all=[],tally={},month=monthOf(now()),lists=savedLists(load(LISTS,[])),draft=[],editing=null;
 const shared=parseList(search),toast=el('p','plaza-toast');toast.setAttribute('role','status');toast.hidden=true;
 let timer;const say=text=>{toast.textContent=text;toast.hidden=!text;clearTimeout(timer);if(text)timer=setTimeout(()=>{toast.hidden=true},5000)};
 const byId=id=>all.find(w=>w.id===id),count=w=>w.episodes.length>1?w.episodes.length+'화':'한 편';
 const myVote=()=>{const row=load(VOTE,null);return row?.month===month?row.workId:''};
 function thumb(w){const image=el('img');image.src='https://i.ytimg.com/vi/'+w.episodes[0].videoId+'/hqdefault.jpg';image.alt='';image.width=480;image.height=360;image.loading='lazy';image.decoding='async';return image}
 function searchField(label,choose,action){
  const box=el('div','plaza-search'),input=el('input'),out=el('ul','plaza-found');input.type='search';input.placeholder=label;input.autocomplete='off';input.setAttribute('aria-label',label);
  const paint=()=>{const found=findWorks(all,input.value);out.replaceChildren(...found.map(w=>{const row=el('li'),text=el('span');text.append(el('strong','',workName(w)),el('small','',w.creator+' · '+count(w)));row.append(text,action(w,()=>{input.value='';paint();choose(w)}));return row}));if(input.value.trim()&&!found.length)out.append(el('li','plaza-none','찾는 작품이 없습니다.'))};
  input.oninput=paint;box.append(input,out);return {box,paint};
 }
 async function send({title,text='',path,copied,failed='복사하지 못했습니다. 주소창의 주소를 보내 주세요.'}){
  const url=origin+path;
  if(navigator.share&&matchMedia('(pointer:coarse)').matches)try{await navigator.share({title,...(text?{text}:{}),url});return}catch(error){if(error?.name==='AbortError')return}
  try{await navigator.clipboard.writeText(text?text+'\n'+url:url);say(copied)}catch{say(failed)}
 }
 const share=list=>send({title:list.title+' | 소소킹',path:listPath(list),copied:'주소를 복사했습니다. 카톡에 붙여 보내 보세요.',failed:'주소를 복사하지 못했습니다. 목록을 열고 주소창의 주소를 보내 주세요.'});
 const keep=list=>{const next=[list,...lists.filter(x=>x!==editing&&listPath(x)!==listPath(list))];if(next.length>LISTS_MAX)throw Error('목록은 '+LISTS_MAX+'개까지 보관할 수 있습니다. 안 쓰는 목록을 지워 주세요.');lists=next;if(!save(LISTS,lists))throw Error('이 브라우저에 목록을 보관하지 못했습니다.')};

 function sharedSection(){
  const section=el('section','plaza-shared'),items=shared.ids.map(byId).filter(Boolean);
  section.append(el('span','seo-eyebrow','시청자가 만든 정주행 목록'),el('h1','',shared.title));
  if(!items.length){section.append(el('p','plaza-empty','지금 볼 수 있는 작품이 없는 목록입니다.'));return section}
  const rows=el('ol','plaza-watch');rows.append(...items.map((w,i)=>{const row=el('li'),a=el('a'),text=el('span');a.href=watchUrl(w);text.append(el('strong','',workName(w)),el('small','',w.creator+' · '+count(w)));a.append(el('b','',String(i+1)),thumb(w),text);row.append(a);return row}));
  section.append(rows);
  if(items.length<shared.ids.length)section.append(el('p','plaza-help','공개가 끝난 작품 '+(shared.ids.length-items.length)+'편은 뺐습니다.'));
  const bar=el('div','plaza-actions'),mine=()=>lists.some(x=>listPath(x)===listPath(shared));
  const add=button(mine()?'내 목록에 있음':'내 목록에 담기',()=>{try{editing=null;keep(shared);add.textContent='내 목록에 있음';add.disabled=true;paintLists();say('내 목록에 담았습니다.')}catch(error){say(message(error))}});add.disabled=mine();
  bar.append(button('공유하기',()=>share(shared),'primary'),add);section.append(bar);return section;
 }

 const voteOut=el('div'),lastWinner=el('p','plaza-past');lastWinner.hidden=true;
 const paintVotes=()=>{
  const mine=myVote(),grid=el('ul','plaza-grid');
  grid.append(...voteBoard(all,tally,month).map(({work,votes,rank})=>{
   const card=el('li','plaza-card'),a=el('a'),body=el('div'),chosen=work.id===mine;card.dataset.work=work.id;
   a.href=watchUrl(work);a.append(thumb(work));if(rank){const badge=el('b',rank===1?'plaza-king':'',rank+'위');if(rank===1)badge.prepend(crown());a.append(badge)}
   const title=el('a','plaza-title',workName(work));title.href=a.href;a.tabIndex=-1;a.setAttribute('aria-hidden','true');
   const press=button(chosen?'내가 뽑은 킹':'킹으로 뽑기',()=>choose(work,press));press.setAttribute('aria-pressed',String(chosen));press.setAttribute('aria-label',workName(work)+(chosen?' · 내가 뽑은 킹':' 킹으로 뽑기'));
   body.append(title,el('small','',work.creator+(votes?' · '+votes+'표':'')),press);card.append(a,body);return card;
  }));voteOut.replaceChildren(grid);
 };
 let voting=false;
 async function choose(work,press){
  if(voting||work.id===myVote())return;voting=true;if(press)press.disabled=true;say('');
  try{const saved=await vote(work.id);month=saved.month;tally=saved.counts;save(VOTE,{month,workId:work.id});paintVotes();say('내가 뽑은 킹: ‘'+workName(work)+'’. 이번 달 안에 바꿀 수 있습니다.')}catch(error){say(message(error))}finally{voting=false;if(press)press.disabled=false}
 }
 function voteSection(){
  const section=el('section');section.id='vote';
  const find=searchField('다른 작품 찾아 킹으로 뽑기',w=>void choose(w),(w,done)=>{const b=button('뽑기',done);b.setAttribute('aria-label',workName(w)+' 뽑기');return b});
  const rule=el('p','plaza-help','한 달에 한 표입니다. 마음이 바뀌면 다른 작품을 누르면 됩니다. 이름 없이 익명 번호로만 셉니다. '),policy=el('a','','개인정보 안내');policy.href='/privacy/';rule.append(policy);
  section.append(el('h2','',monthName(month)+'의 킹'),rule,lastWinner,voteOut,find.box);paintVotes();return section;
 }

 const listOut=el('div'),pickOut=el('ol','plaza-picks'),title=el('input');title.maxLength=TITLE_MAX;title.placeholder='예: 주말에 몰아볼 사극';title.autocomplete='off';
 const paintDraft=()=>{pickOut.replaceChildren(...draft.map((w,i)=>{
  const row=el('li'),up=button('위로',()=>{draft.splice(i-1,0,draft.splice(i,1)[0]);paintDraft()},'quiet'),out=button('빼기',()=>{draft.splice(i,1);paintDraft()},'quiet');up.hidden=!i;up.setAttribute('aria-label',workName(w)+' 위로');out.setAttribute('aria-label',workName(w)+' 빼기');
  row.append(el('b','',String(i+1)),el('strong','',workName(w)),up,out);return row}))};
 function paintLists(){
  listOut.replaceChildren();if(!lists.length)return;
  const rows=el('ul','plaza-lists');rows.append(...lists.map(list=>{
   const row=el('li'),a=el('a','',list.title),bar=el('div','plaza-actions');a.href=listPath(list);a.append(el('small','',list.ids.length+'작품'));
   const change=button('고치기',()=>{editing=list;draft=list.ids.map(byId).filter(Boolean);title.value=list.title;paintDraft();title.focus();title.scrollIntoView({block:'center'})},'quiet'),remove=button('삭제',()=>{if(!confirm('‘'+list.title+'’ 목록을 지울까요?'))return;lists=lists.filter(x=>x!==list);if(editing===list)editing=null;save(LISTS,lists);paintLists()},'quiet');
   bar.append(button('공유',()=>share(list)),change,remove);row.append(a,bar);return row}));
  listOut.append(el('h3','','내 목록'),rows,el('p','plaza-help','목록은 이 브라우저에만 보관됩니다.'));
 }
 function listSection(){
  const section=el('section'),form=el('form','plaza-form'),label=el('label','','목록 이름'),send=el('button','primary','저장하고 공유하기');section.id='make';send.type='submit';label.append(title);
  const find=searchField('작품 이름으로 찾아 담기',w=>{if(draft.includes(w))return say('이미 담은 작품입니다.');if(draft.length>=LIST_MAX)return say('한 목록에는 '+LIST_MAX+'작품까지 담을 수 있습니다.');draft.push(w);paintDraft()},(w,done)=>{const b=button('담기',done);b.setAttribute('aria-label',workName(w)+' 담기');return b});
  form.append(label,find.box,pickOut,send);
  // Enter in the search box must not submit a half-made list.
  form.onkeydown=event=>{if(event.key==='Enter'&&event.target.type==='search')event.preventDefault()};
  form.onsubmit=async event=>{event.preventDefault();try{const list={title:listTitle(title.value),ids:draft.map(w=>w.id)};if(!list.ids.length)throw Error('작품을 하나 이상 담아 주세요.');keep(list);editing=null;draft=[];title.value='';paintDraft();paintLists();say('목록을 저장했습니다.');await share(list)}catch(error){say(message(error))}};
  section.append(el('h2','','나만의 정주행 목록'),el('p','plaza-help','보고 싶은 순서대로 담아 친구에게 보내 보세요. 받은 사람은 가입 없이 바로 볼 수 있습니다.'),form,listOut);paintLists();return section;
 }

 try{
  all=publicWorks(await works());
  // Results are optional: the plaza still opens when they cannot be read.
  tally=await counts(month).catch(()=>({}));
  const parts=[];
  if(shared)parts.push(sharedSection());
  const quiz=quizSection({all,day:dayOf(now()),el,button,watchUrl,load,save,send});if(quiz)parts.push(quiz);
  if(all.length)parts.push(voteSection(),listSection());else parts.push(el('p','plaza-empty','곧 새로운 작품으로 찾아뵙겠습니다.'));
  if(shared)root.closest('main')?.querySelector('.plaza-intro')?.remove();
  root.replaceChildren(...parts,toast);
  const past=previousMonth(month),old=await counts(past).catch(()=>({})),kings=voteBoard(all,old,past,all.length).filter(row=>row.rank===1);
  if(kings.length){lastWinner.append(crown(),el('strong','',monthName(past)+'의 킹'),...kings.map(({work})=>{const a=el('a','',workName(work));a.href=watchUrl(work);return a}));lastWinner.hidden=false}
 }catch(error){root.replaceChildren(el('p','plaza-empty',message(error)),button('다시 시도',()=>void location.reload()))}
}
