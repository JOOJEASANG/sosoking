// The part of the creator studio where a creator registers own videos.
import {GENRE_CHOICES,MAX_SELECTED_CLASSES} from '../public/flix/classification.js';
import {consentStatement,consentTerms} from '../public/flix/creator-studio/channel-consent.js';
import {node,button,field,select,announce} from '../public/flix/creator-studio/promotion.js';
import {originalIds} from '../public/flix/curation-core.js';
import {runtimeLabel} from '../public/flix/work-information.js';
import {checkVideos,openSeries,orderVideos,uploadChoices,SUBMISSION_VIDEOS,submissionForms,submissionKinds,submissionLinks,submissionStates,suggestedTitle,videoIds} from './flix-creator-works-core.mjs';
import {cancelSubmission,channelConsent,channelUploads,lookupVideos,ownSubmissions,sendSubmission} from './flix-creator-works-store.mjs';
const shown=w=>w.displayTitle||w.title;
const day=time=>time?.toDate?.().toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric'})||'';
const problemText=e=>e?.code==='permission-denied'?'저장하지 못했습니다. 다시 로그인한 뒤 시도해 주세요.':/[가-힣]/.test(e?.message||'')?e.message:'처리하지 못했습니다. 잠시 후 다시 시도해 주세요.';
export function videoRow(c,...tools){
 const row=node('li',undefined,'register-video'),image=node('img'),link=node('a');
 image.src='https://i.ytimg.com/vi/'+c.videoId+'/hqdefault.jpg';image.alt='';image.loading='lazy';
 link.href='https://www.youtube.com/watch?v='+c.videoId;link.target='_blank';link.rel='noopener noreferrer';
 link.append(image,node('span',c.title));row.append(link,...tools);return row;
}
const length=value=>{const m=String(value||'').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);return m?runtimeLabel(Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0)):''};
const sampleUploads=[['aaaaaaaaaa1','새로 올린 영상 3화'],['aaaaaaaaaa2','새로 올린 영상 2화']].map(([videoId,title])=>({videoId,title,publishedAt:'2026-12-10T00:00:00Z',duration:'PT8M'}));
const samples=[{id:'sample',kind:'new',title:'예시 신청 작품',form:'single',videos:'aaaaaaaaaaa',state:'pending',reply:''}];

/** `works` are the creator's public works, `items` the whole public list for finding duplicates. */
export function mountWorkRegister(parent,{ctx,works,items,preview=false,notify=()=>{}}){
 const section=node('section',undefined,'creator-register'),start=node('div',undefined,'studio-actions'),area=node('div'),history=node('div',undefined,'register-history'),live=()=>preview||ctx.active();
 section.id='creatorRegister';
 let rows=null,busy=false,loaded=null;const uploads={items:[],next:'',blocked:0,read:false,work:null};
 const open=kind=>{for(const b of start.children)b.setAttribute('aria-pressed',String(b.dataset.kind===kind));area.replaceChildren(form(kind));area.querySelector('textarea,select')?.focus({preventScroll:true})};
 for(const kind of ['new','episodes']){const b=button(submissionKinds[kind],()=>open(kind));b.dataset.kind=kind;b.setAttribute('aria-pressed','false');start.append(b)}
 section.append(node('h2','작품 등록'),node('p','유튜브에 올린 내 작품을 직접 등록하세요. 운영자가 확인하면 소소킹에 공개되고, 결과는 여기에서 볼 수 있습니다.'),start,area,history);parent.append(section);

 async function run(b,message,work){
  if(busy||preview)return;
  busy=true;b.disabled=true;message.textContent='확인하는 중입니다.';
  try{const text=await work();if(live())message.textContent=text||''}catch(e){if(live())message.textContent=problemText(e)}finally{busy=false;b.disabled=false}
 }
 const waitingIds=()=>new Set((rows||[]).filter(r=>r.state==='pending').flatMap(videoIds));
 /** Read once when a form is opened; both forms share it. */
 function readUploads(more=false){
  if(uploads.work)return uploads.work;
  if(preview||(more?!uploads.next:uploads.read))return Promise.resolve();
  return uploads.work=channelUploads(ctx.role.channelId,{page:more?uploads.next:'',registered:items.flatMap(originalIds)}).then(found=>{
   const known=new Set(uploads.items.map(c=>c.videoId));uploads.items.push(...found.items.filter(c=>!known.has(c.videoId)));uploads.next=found.next;uploads.blocked+=found.blocked;uploads.read=true;
  }).finally(()=>{uploads.work=null});
 }
 /** The creator's own recent videos to tick. Without them, an address can still be typed. */
 function picker(box,{work,onChange,onFail}){
  const part=node('div',undefined,'register-uploads'),note=node('p','내 채널의 영상을 불러오는 중입니다.'),list=node('ul'),more=button('영상 더 보기'),picked=new Set();let shown=6,choices=[];
  note.setAttribute('role','status');more.hidden=true;part.append(node('h3','내 채널의 영상에서 고르기'),note,list,more);box.append(part);
  const paint=()=>{
   list.replaceChildren(...choices.slice(0,shown).map(({video:c,next})=>{
    const row=node('li'),label=node('label'),input=node('input'),text=node('span'),meta=[next?'다음 회차로 보임':'',new Date(c.publishedAt).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}),length(c.duration)].filter(Boolean).join(' · ');
    input.type='checkbox';input.value=c.videoId;input.checked=picked.has(c.videoId);input.disabled=preview;input.onchange=()=>{if(input.checked)picked.add(c.videoId);else picked.delete(c.videoId);onChange(picked)};
    text.append(node('strong',c.title),node('small',meta));label.append(input);
    if(!preview){const image=node('img');image.src='https://i.ytimg.com/vi/'+c.videoId+'/hqdefault.jpg';image.alt='';image.loading='lazy';label.append(image)}
    label.append(text);row.append(label);return row;
   }));
   more.hidden=preview||choices.length<=shown&&!uploads.next;more.textContent=choices.length>shown?'영상 더 보기 · '+(choices.length-shown)+'개':'이전 영상 더 불러오기';
   note.textContent=(choices.length?'아직 등록하지 않은 영상만 보입니다. 등록할 영상을 고르세요.':uploads.next?'최근 영상에는 새로 등록할 영상이 없습니다.':'새로 등록할 영상이 없습니다.')+(uploads.blocked?' 퍼가기가 꺼진 영상 '+uploads.blocked+'개는 뺐습니다. 유튜브 스튜디오에서 ‘퍼가기 허용’을 켜면 보입니다.':'');
  };
  /** A new choice of work starts from the videos that continue it. */
  const refresh=(fresh=true)=>{
   choices=preview?sampleUploads.map(video=>({video,next:!!work()})):uploadChoices(uploads.items,{channelId:ctx.role.channelId,items,work:work(),waiting:waitingIds()});
   if(fresh){picked.clear();for(const {video,next} of choices)if(next&&picked.size<SUBMISSION_VIDEOS)picked.add(video.videoId)}
   paint();onChange(picked);
  };
  const show=(promise,fresh)=>promise.then(()=>{if(live()&&part.isConnected)refresh(fresh)}).catch(()=>{
   if(!live()||!part.isConnected)return;
   note.textContent='내 채널의 영상을 불러오지 못했습니다. 아래에 주소를 직접 넣어 주세요.';more.hidden=false;more.textContent='다시 불러오기';onFail();
  });
  more.onclick=async()=>{if(choices.length>shown){shown+=12;paint();return}more.disabled=true;await show(readUploads(uploads.read),!uploads.read);shown+=12;if(part.isConnected&&choices.length)paint();more.disabled=false};
  void show(Promise.all([readUploads(),loaded]),true);
  return {picked,refresh:()=>{if(uploads.read||preview)refresh()}};
 }
 function form(kind){
  const box=node('form',undefined,'register-form'),series=openSeries(works);box.setAttribute('aria-label',submissionKinds[kind]);box.onsubmit=e=>e.preventDefault();
  if(kind==='episodes'&&!series.length){box.append(node('p','회차를 추가할 수 있는 연재 중 작품이 없습니다. 완결된 작품은 요청사항으로 알려 주세요.'));return box}
  const target=kind==='episodes'?select(box,'회차를 추가할 작품',Object.fromEntries(series.map(w=>[w.id,shown(w)+' · 현재 '+w.episodes.length+'회']))):null;
  const chosen=()=>series.find(w=>w.id===target?.value)||null,use=button('고른 영상 확인'),typed=node('details',undefined,'register-typed'),rest=node('div',undefined,'register-rest');
  typed.append(node('summary','유튜브 주소로 직접 넣기'));
  const links=field(typed,'유튜브 영상 주소',4000,'','https://youtu.be/… 한 줄에 하나씩 넣어 주세요',3),check=button('영상 확인');
  links.after(node('small',kind==='new'?'내 채널의 공개 영상만 됩니다. 여러 회차는 주소를 한꺼번에 넣으세요.':'추가할 회차의 주소만 넣으세요.'));typed.append(check);
  const reset=()=>{rest.replaceChildren();message.textContent=''};let message;
  const pick=picker(box,{work:chosen,onFail:()=>{typed.open=true},onChange:picked=>{use.disabled=preview||!picked.size;use.textContent=picked.size?'고른 영상 '+picked.size+'개 확인':'고른 영상 확인';if(message)reset()}});
  check.disabled=preview;use.disabled=true;use.dataset.tone='primary';box.append(use,typed);message=announce(box);box.append(rest);
  links.addEventListener('input',reset);target?.addEventListener('change',()=>{reset();pick.refresh()});
  /** `same` tells whether the creator changed the question while the answer was on its way. */
  const inspect=async(ids,lookup,same)=>{
   rest.replaceChildren();const workId=target?.value||'',[found,consent]=await Promise.all([lookup(),channelConsent(ctx.db,ctx.role.channelId)]);
   if(!live()||!same()||(target?.value||'')!==workId)return '';
   if(consent?.state==='withdrawn')throw Error('작품 소개 동의를 철회한 상태입니다. 작품 소개 동의·철회에서 다시 동의한 뒤 신청해 주세요.');
   const waiting=waitingIds(),{ready,problems,already}=checkVideos(ids,found,{channelId:ctx.role.channelId,items,workId});
   for(const id of already)problems.push({videoId:id,title:'',reason:'이 작품에 이미 있는 회차입니다.'});
   const usable=ready.filter(c=>!waiting.has(c.videoId)||(problems.push({videoId:c.videoId,title:c.title,reason:'이미 신청해서 확인 중인 영상입니다.'}),false));
   details(rest,kind,orderVideos(usable),problems,{agreed:consent?.state==='agreed',target:series.find(w=>w.id===workId)});
   return usable.length?'등록할 수 있는 영상 '+usable.length+'개를 찾았습니다.':'등록할 수 있는 영상이 없습니다. 아래 이유를 확인해 주세요.';
  };
  check.onclick=()=>run(check,message,async()=>{const asked=links.value,ids=submissionLinks(asked);return inspect(ids,()=>lookupVideos(ids),()=>links.value===asked)});
  use.onclick=()=>run(use,message,async()=>{
   const ids=[...pick.picked];if(ids.length>SUBMISSION_VIDEOS)throw Error('한 번에 영상 '+SUBMISSION_VIDEOS+'개까지 고를 수 있습니다.');
   return inspect(ids,async()=>({items:uploads.items}),()=>[...pick.picked].join()===ids.join());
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
 loaded=load();return loaded;
}
