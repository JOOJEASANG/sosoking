// The part of the creator studio where a creator registers own videos.
import {GENRE_CHOICES,MAX_SELECTED_CLASSES} from '../public/flix/classification.js';
import {consentStatement,consentTerms} from '../public/flix/creator-studio/channel-consent.js';
import {node,button,field,select,announce} from '../public/flix/creator-studio/promotion.js';
import {checkVideos,openSeries,orderVideos,submissionForms,submissionKinds,submissionLinks,submissionStates,suggestedTitle,videoIds} from './flix-creator-works-core.mjs';
import {cancelSubmission,channelConsent,lookupVideos,ownSubmissions,sendSubmission} from './flix-creator-works-store.mjs';
const shown=w=>w.displayTitle||w.title;
const day=time=>time?.toDate?.().toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric'})||'';
const problemText=e=>e?.code==='permission-denied'?'저장하지 못했습니다. 다시 로그인한 뒤 시도해 주세요.':/[가-힣]/.test(e?.message||'')?e.message:'처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
export function videoRow(c,...tools){
 const row=node('li',undefined,'register-video'),image=node('img'),link=node('a');
 image.src='https://i.ytimg.com/vi/'+c.videoId+'/hqdefault.jpg';image.alt='';image.loading='lazy';
 link.href='https://www.youtube.com/watch?v='+c.videoId;link.target='_blank';link.rel='noopener noreferrer';
 link.append(image,node('span',c.title));row.append(link,...tools);return row;
}
const samples=[{id:'sample',kind:'new',title:'예시 신청 작품',form:'single',videos:'aaaaaaaaaaa',state:'pending',reply:''}];

/** `works` are the creator's public works, `items` the whole public list for finding duplicates. */
export function mountWorkRegister(parent,{ctx,works,items,preview=false,notify=()=>{}}){
 const section=node('section',undefined,'creator-register'),start=node('div',undefined,'studio-actions'),area=node('div'),history=node('div',undefined,'register-history'),live=()=>preview||ctx.active();
 section.id='creatorRegister';
 let rows=null,busy=false;
 const open=kind=>{for(const b of start.children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));area.replaceChildren(form(kind));area.querySelector('textarea,select')?.focus({preventScroll:true})};
 for(const kind of ['new','episodes']){const b=button(submissionKinds[kind],()=>open(kind));b.dataset.kind=kind;b.setAttribute('aria-pressed','false');start.append(b)}
 section.append(node('h2','작품 등록'),node('p','유튜브에 올린 내 작품을 직접 등록하세요. 운영자가 확인하면 소소킹에 공개되고, 결과는 여기에서 볼 수 있습니다.'),start,area,history);parent.append(section);

 async function run(b,message,work){
  if(busy||preview)return;
  busy=true;b.disabled=true;message.textContent='확인하는 중입니다.';
  try{const text=await work();if(live())message.textContent=text||''}catch(e){if(live())message.textContent=problemText(e)}finally{busy=false;b.disabled=false}
 }
 function form(kind){
  const box=node('form',undefined,'register-form'),series=openSeries(works);box.setAttribute('aria-label',submissionKinds[kind]);box.onsubmit=e=>e.preventDefault();
  if(kind==='episodes'&&!series.length){box.append(node('p','회차를 추가할 수 있는 연재 중 작품이 없습니다. 완결된 작품은 요청사항으로 알려 주세요.'));return box}
  const target=kind==='episodes'?select(box,'회차를 추가할 작품',Object.fromEntries(series.map(w=>[w.id,shown(w)+' · 현재 '+w.episodes.length+'회']))):null;
  const links=field(box,'유튜브 영상 주소',4000,'','https://youtu.be/… 한 줄에 하나씩 넣어 주세요',3),check=button('영상 확인'),message=announce(box),rest=node('div',undefined,'register-rest');
  check.disabled=preview;links.after(node('small',kind==='new'?'내 채널의 공개 영상만 됩니다. 여러 회차는 주소를 한꺼번에 넣으세요.':'추가할 회차의 주소만 넣으세요.'));
  message.before(check);box.append(rest);
  const reset=()=>{rest.replaceChildren()};links.addEventListener('input',reset);target?.addEventListener('change',reset);
  check.onclick=()=>run(check,message,async()=>{
   reset();const ids=submissionLinks(links.value),workId=target?.value||'',asked=links.value;
   const [found,consent]=await Promise.all([lookupVideos(ids),channelConsent(ctx.db,ctx.role.channelId)]);
   if(!live()||links.value!==asked||(target?.value||'')!==workId)return '';
   if(consent?.state==='withdrawn')throw Error('작품 소개 동의를 철회한 상태입니다. 작품 소개 동의·철회에서 다시 동의한 뒤 신청해 주세요.');
   const waiting=new Set((rows||[]).filter(r=>r.state==='pending').flatMap(videoIds)),{ready,problems,already}=checkVideos(ids,found,{channelId:ctx.role.channelId,items,workId});
   for(const id of already)problems.push({videoId:id,title:'',reason:'이 작품에 이미 있는 회차입니다.'});
   const usable=ready.filter(c=>!waiting.has(c.videoId)||(problems.push({videoId:c.videoId,title:c.title,reason:'이미 신청해서 확인 중인 영상입니다.'}),false));
   details(rest,kind,orderVideos(usable),problems,{agreed:consent?.state==='agreed',target:series.find(w=>w.id===workId)});
   return usable.length?'등록할 수 있는 영상 '+usable.length+'개를 찾았습니다.':'등록할 수 있는 영상이 없습니다. 아래 이유를 확인해 주세요.';
  });
  return box;
 }
 function details(rest,kind,videos,problems,{agreed,target}){
  if(problems.length){
   const list=node('ul',undefined,'register-problems');list.append(...problems.map(p=>{const row=node('li'),a=node('a',p.title||'youtu.be/'+p.videoId);a.href='https://www.youtube.com/watch?v='+p.videoId;a.target='_blank';a.rel='noopener noreferrer';row.append(a,node('span',p.reason));return row}));
   rest.append(node('h3','등록할 수 없는 영상 '+problems.length+'개'),list);
  }
  if(!videos.length)return;
  const list=node('ol',undefined,'register-videos'),count=node('h3');rest.append(count,list);
  let form=null;
  const paint=()=>{
   count.textContent=videos.length>1?'영상 '+videos.length+'개 · 1화부터 순서대로 놓아 주세요':'등록할 영상';
   list.replaceChildren(...videos.map((c,i)=>{
    const up=button('위로',()=>{videos.splice(i-1,0,videos.splice(i,1)[0]);paint()}),out=button('빼기',()=>{videos.splice(i,1);paint()});
    up.setAttribute('aria-label',c.title+' 위로');out.setAttribute('aria-label',c.title+' 빼기');up.hidden=!i;out.hidden=videos.length<2;return videoRow(c,up,out);
   }));
   if(form){form.options[0].disabled=videos.length>1;if(videos.length>1&&form.value==='single')form.value='ongoing'}
  };
  let read;
  if(kind==='new'){
   const title=field(rest,'작품 이름',100,suggestedTitle(videos));
   form=select(rest,'작품 형태',submissionForms);form.value=videos.length>1?'ongoing':'single';
   const genres=node('fieldset',undefined,'register-genres');genres.append(node('legend','장르 · '+MAX_SELECTED_CLASSES+'개까지'));
   const picks=GENRE_CHOICES.map(name=>{const label=node('label'),input=node('input');input.type='checkbox';input.value=name;label.append(input,node('span',name));genres.append(label);return input});
   genres.onchange=()=>{const full=picks.filter(x=>x.checked).length>=MAX_SELECTED_CLASSES;for(const x of picks)x.disabled=full&&!x.checked};
   rest.append(genres);
   const description=field(rest,'작품 소개',500,'','어떤 이야기인지 시청자에게 알려 주세요. 결말은 적지 마세요.',4);
   read=()=>({title:title.value,form:form.value,genres:picks.filter(x=>x.checked).map(x=>x.value),description:description.value});
  }else{
   const label=node('label',undefined,'register-check'),last=node('input');last.type='checkbox';label.append(last,node('span','이번 회차로 작품이 완결됩니다.'));rest.append(label);
   read=()=>({workId:target.id,title:shown(target),form:last.checked?'finished':'ongoing'});
  }
  const label=node('label',undefined,'register-check'),sure=node('input'),send=button('등록 신청'),message=announce(rest);
  sure.type='checkbox';label.append(sure,node('span','내가 만들었거나 공개할 권리가 있는 AI 영상입니다.'+(agreed?'':' '+consentStatement)));
  if(!agreed){const terms=node('section',undefined,'register-terms'),list=node('ul');list.append(...consentTerms.map(x=>node('li',x)));terms.append(node('h3','작품 소개 운영 내용'),list);message.before(terms,label,send)}else message.before(label,send);
  send.dataset.tone='primary';
  send.onclick=()=>run(send,message,async()=>{
   if(!sure.checked)throw Error('위 내용을 확인하고 체크해 주세요.');
   if(!rows)throw Error('신청 내역을 확인하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.');
   await sendSubmission(ctx,{kind,ids:videos.map(c=>c.videoId),...read()},rows);
   if(!live())return '';
   area.replaceChildren();for(const b of start.children)b.setAttribute('aria-pressed','false');
   notify('등록을 신청했습니다. 운영자가 확인하면 공개됩니다.');await load();section.scrollIntoView({block:'start'});
  });
  paint();
 }
 function card(r){
  const box=node('article'),n=videoIds(r).length,state=node('span',submissionStates[r.state]||r.state,'state-label');state.dataset.state={pending:'pending',approved:'published',declined:'declined'}[r.state]||'';
  box.append(state,node('h3',r.title),node('p',[submissionKinds[r.kind],'영상 '+n+'개',day(r.createdAt)].filter(Boolean).join(' · ')));
  if(r.state==='declined')box.append(node('p','반려 이유: '+r.reply));
  if(r.state==='approved'&&items.some(w=>w.id===r.workId&&!w.hidden)){const a=node('a','작품 보기');a.href='/?work='+encodeURIComponent(r.workId);box.append(a)}
  if(r.state==='pending'){
   const message=announce(box),b=button('신청 취소',()=>{if(!preview&&confirm('‘'+r.title+'’ 신청을 취소할까요?'))void run(b,message,async()=>{await cancelSubmission(ctx.db,r.id);if(live()){notify('신청을 취소했습니다.');await load()}})});
   b.disabled=preview;message.before(b);
  }
  return box;
 }
 async function load(){
  try{rows=preview?samples:await ownSubmissions(ctx.db,ctx.user.uid)}catch{if(live())history.replaceChildren(node('p','신청 내역을 불러오지 못했습니다.'),button('다시 불러오기',()=>void load()));return}
  if(!live())return;
  history.replaceChildren();if(!rows.length)return;
  const list=node('div',undefined,'register-list'),more=rows.length>5?button('지난 신청 더 보기 · '+(rows.length-5)+'건',()=>{list.append(...rows.slice(5).map(card));more.remove()}):null;
  list.append(...rows.slice(0,5).map(card));history.append(node('h3',preview?'예시 · 신청 내역':'신청 내역'),list,...(more?[more]:[]));
 }
 return load();
}
