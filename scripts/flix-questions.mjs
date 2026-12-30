import {channelPattern} from './flix-question-core.mjs';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
const button=(text,action,cls)=>{const b=el('button',text,cls);b.type='button';b.onclick=action;return b};
const link=(text,href)=>{const a=el('a',text);a.href=href;return a};
const day=value=>value?.toMillis?new Date(value.toMillis()).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul',month:'long',day:'numeric'}):'';
const message=error=>/permission|insufficient/i.test(error?.code+' '+error?.message)?'처리하지 못했습니다. 새로고침한 뒤 다시 시도해 주세요.':error?.code==='auth/popup-closed-by-user'?'로그인을 취소했습니다.':/[가-힣]/.test(error?.message||'')?error.message:'연결하지 못했습니다. 잠시 후 다시 시도해 주세요.';
export function mountQuestions(root,{store,signIn,signOut,works=async()=>[],channel='',review=false,origin=location.origin}){
 let user=null,role=null,admin=false,mine=new Set(),board=null,items=[],more=false,run=0;
 const status=el('p','','talk-status'),account=el('div',undefined,'talk-account'),body=el('div');
 status.setAttribute('role','status');root.append(account,status,body);
 const say=text=>{status.textContent=text};
 async function act(control,work,done){
  if(control.disabled)return;control.disabled=true;say('');
  try{const result=await work();if(done)say(done);return result}catch(error){say(message(error))}finally{control.disabled=false}
 }
 async function needUser(){if(!user){await signIn();if(!user)throw Error('로그인을 확인한 뒤 다시 눌러 주세요.')}}
 function paintAccount(){
  account.replaceChildren();
  if(user){const out=button('로그아웃',()=>act(out,signOut));account.append(el('span',role?'제작자 '+role.name+' · 로그인 중':'로그인했습니다.'),out);if(role&&role.channelId!==channel)account.append(link('내 질문 페이지','/talk/?c='+role.channelId))}
 }
 function creatorPanel(){
  const box=el('section',undefined,'talk-card'),open=board?.open===true;
  box.append(el('h2',open?'질문을 받고 있습니다':'시청자 질문을 받아 보세요'),el('p',open?'질문 아래 칸에 답변을 쓰면 바로 공개됩니다. 답하기 곤란한 질문은 숨길 수 있습니다.':'켜면 시청자가 이 페이지에서 질문할 수 있습니다. 답변은 편할 때 하시면 되고, 언제든 끌 수 있습니다.'));
  const row=el('div',undefined,'talk-row'),toggle=button(open?'그만 받기':'질문 받기 시작',()=>act(toggle,async()=>{await store.setBoard(channel,role.name,!open);await load()},open?'새 질문을 받지 않습니다. 이미 공개된 질문과 답변은 남습니다.':'이제 질문을 받을 수 있습니다.'),open?'':'primary');
  row.append(toggle);
  if(open){const copy=button('내 질문 페이지 주소 복사',()=>act(copy,()=>navigator.clipboard.writeText(origin+'/talk/?c='+channel),'주소를 복사했습니다. 유튜브 설명란이나 댓글에 붙여 보세요.'));row.append(copy)}
  box.append(row);return box;
 }
 function askForm(list){
  const form=el('form',undefined,'talk-card talk-form'),nick=el('input'),text=el('textarea'),select=el('select'),send=el('button','질문 남기기','primary'),count=el('small','0/200');
  nick.maxLength=12;nick.required=true;nick.autocomplete='off';nick.placeholder='2~12자';text.maxLength=200;text.required=true;text.rows=3;text.placeholder='작품을 보면서 궁금했던 점을 적어 주세요.';
  try{nick.value=localStorage.getItem('sosoking.talk.nick')||''}catch{}
  const field=(label,input)=>{const wrap=el('label',label);wrap.append(input);return wrap};
  form.append(el('h2','질문하기'));
  if(list.length){select.append(new Option('작품 전체',''),...list.map(w=>new Option(w.displayTitle||w.title,w.id)));form.append(field('어떤 작품인가요?',select))}
  form.append(field('별명',nick),field('질문',text),count,el('p','별명과 질문은 누구나 볼 수 있습니다. 링크와 연락처는 넣을 수 없습니다. 하루 5개까지, 만 14세 이상만 남길 수 있습니다.','talk-help'),send);
  if(!user)send.textContent='Google 로그인하고 질문 남기기';
  text.oninput=()=>{count.textContent=text.value.length+'/200'};
  form.onsubmit=async event=>{
   event.preventDefault();const draft={nick:nick.value,text:text.value},work=select.value;
   await act(send,async()=>{await needUser();mine.add(await store.ask(channel,work,draft));try{localStorage.setItem('sosoking.talk.nick',draft.nick.trim())}catch{}await load()},'질문을 남겼습니다.');
  };
  return form;
 }
 function questionCard(q,titles){
  const card=el('article',undefined,'talk-card'),head=el('div',undefined,'talk-meta');card.dataset.id=q.id;
  head.append(el('strong',q.nick),el('span',day(q.createdAt)));if(q.answer)head.append(el('span','답변 완료','talk-badge'));
  card.append(head);
  const work=titles.get(q.workId);if(work)card.append(link(work,'/works/'+q.workId+'/'));
  card.append(el('p',q.text,'talk-text'));
  if(q.answer){const reply=el('div',undefined,'talk-answer');reply.append(el('strong','제작자 '+(board?.name||'')),el('p',q.answer));card.append(reply)}
  const row=el('div',undefined,'talk-row'),like=button('나도 궁금해요 '+q.likes,()=>act(like,async()=>{const fresh=!user;await needUser();const next=await store.vote(q.id,'like');if(fresh){await load();return}q.likes=next.likes;like.textContent='나도 궁금해요 '+q.likes;like.setAttribute('aria-pressed',String(next.like))}));
  row.append(like);
  if(role?.channelId===channel){
   const form=el('form',undefined,'talk-form'),area=el('textarea'),save=el('button',q.answer?'고친 답변 공개':'답변 공개','primary');
   area.maxLength=500;area.rows=3;area.required=true;area.value=q.answer;area.setAttribute('aria-label','답변');form.append(area,save);
   form.onsubmit=async event=>{event.preventDefault();const saved=await act(save,()=>store.answer(q.id,area.value),'답변을 공개했습니다.');if(saved!==undefined){q.answer=saved;card.replaceWith(questionCard(q,titles))}};
   const hide=button('숨기기',()=>{if(confirm('이 질문을 숨길까요? 제작자 화면에서는 다시 꺼낼 수 없습니다.'))void act(hide,async()=>{await store.hide(q.id);items=items.filter(x=>x!==q);card.remove()},'질문을 숨겼습니다.')});
   if(q.answer){const edit=el('details');edit.append(el('summary','답변 고치기'),form);card.append(edit)}else card.append(form);row.append(hide);
  }
  if(mine.has(q.id)){const remove=button('삭제',()=>{if(confirm('이 질문을 삭제할까요?'))void act(remove,async()=>{await store.remove(q.id);items=items.filter(x=>x!==q);card.remove()},'질문을 삭제했습니다.')});row.append(remove)}
  else if(role?.channelId!==channel){const report=button('신고',()=>{if(confirm('이 질문을 신고할까요? 운영자가 확인합니다.'))void act(report,async()=>{const fresh=!user;await needUser();const next=await store.vote(q.id,'report');if(fresh){await load();return}if(!next.visible)card.remove()},'신고를 접수했습니다.')},'quiet');row.append(report)}
  card.append(row);return card;
 }
 async function showBoard(token){
  const [found,page,catalog]=await Promise.all([store.board(channel),store.list(channel),works().catch(()=>[])]);if(token!==run)return;
  board=found;items=page.items;more=page.more;
  const list=(catalog||[]).filter(w=>!w.hidden&&w.sourceChannelId===channel),titles=new Map(list.map(w=>[w.id,w.displayTitle||w.title]));
  const name=board?.name||role?.channelId===channel&&role.name||'';
  body.replaceChildren(link('다른 제작자 보기','/talk/'),el('h1',name?name+'에게 물어보기':'제작자에게 물어보기'));
  if(role?.channelId===channel)body.append(creatorPanel());
  else if(board?.open)body.append(askForm(list));
  else body.append(el('p','지금은 새 질문을 받지 않습니다.','talk-empty'));
  const section=el('section');section.append(el('h2','질문과 답변'));
  if(!items.length)section.append(el('p',board?.open?'아직 질문이 없습니다. 첫 질문을 남겨 보세요.':'공개된 질문이 없습니다.','talk-empty'));
  const cards=el('div');cards.append(...items.map(q=>questionCard(q,titles)));section.append(cards);
  const next=button('질문 더 보기',()=>act(next,async()=>{const page=await store.list(channel,items.at(-1).id);items.push(...page.items);cards.append(...page.items.map(q=>questionCard(q,titles)));next.hidden=!page.more}));next.hidden=!more;section.append(next);body.append(section);
 }
 async function showHome(token){
  const boards=await store.boards();if(token!==run)return;
  body.replaceChildren(el('h1','제작자에게 물어보기'),el('p','작품을 보면서 궁금했던 점을 만든 사람에게 직접 물어보세요.'));
  if(boards.length){const grid=el('div',undefined,'talk-boards');grid.append(...boards.sort((a,b)=>a.name.localeCompare(b.name,'ko')).map(b=>link(b.name,'/talk/?c='+b.id)));body.append(el('h2','질문을 받는 제작자'),grid)}
  else body.append(el('p','아직 질문을 받는 제작자가 없습니다. 곧 만나 보실 수 있습니다.','talk-empty'));
  const box=el('section',undefined,'talk-card');box.append(el('h2','제작자이신가요?'));
  if(role)box.append(el('p','내 질문 페이지에서 질문 받기를 켤 수 있습니다.'),link('내 질문 페이지 열기','/talk/?c='+role.channelId));
  else if(user)box.append(el('p','제작자 공간에서 채널을 인증하면 질문을 받을 수 있습니다.'),link('제작자 공간','/creator-studio/approval/'));
  else{const login=button('Google 로그인',()=>act(login,needUser));box.append(el('p','인증한 계정으로 로그인하면 질문 받기를 켤 수 있습니다.'),login)}
  body.append(box);
 }
 async function showReview(token){
  body.replaceChildren(link('관리자 할 일로','/admin/'),el('h1','신고된 질문'));
  if(!admin){body.append(el('p',user?'관리자 권한이 필요합니다.':'관리자 계정으로 로그인해 주세요.','talk-empty'));if(!user){const login=button('Google 로그인',()=>act(login,needUser),'primary');body.append(login)}return}
  const [found,boards]=await Promise.all([store.reported(),store.boards()]);if(token!==run)return;
  if(!found.length)body.append(el('p','확인할 신고가 없습니다.','talk-empty'));
  for(const q of found){
   const card=el('article',undefined,'talk-card'),row=el('div',undefined,'talk-row');
   const finish=(control,work,done)=>act(control,async()=>{await work();card.remove()},done);
   const keep=button('문제없음 · 계속 공개',()=>finish(keep,()=>store.review(q.id,true),'계속 공개합니다.')),hide=button('숨기기',()=>finish(hide,()=>store.review(q.id,false),'질문을 숨겼습니다.')),remove=button('완전 삭제',()=>{if(confirm('이 질문과 답변을 완전히 삭제할까요?'))void finish(remove,()=>store.remove(q.id),'질문을 삭제했습니다.')},'quiet');
   row.append(keep,hide,remove);card.append(el('p',q.nick+' · 신고 '+q.reports+'건 · '+(q.visible?'공개 중':'자동 숨김'),'talk-help'),el('p',q.text,'talk-text'));if(q.answer)card.append(el('p','답변: '+q.answer));card.append(row);body.append(card);
  }
  const fold=el('details');fold.append(el('summary','질문을 받는 제작자 '+boards.length+'명'));
  for(const b of boards){const row=el('div',undefined,'talk-row'),close=button('질문 받기 중지',()=>{if(confirm(b.name+'의 질문 받기를 중지할까요?'))void act(close,async()=>{await store.setBoard(b.id,b.name,false);row.remove()},'질문 받기를 중지했습니다.')});row.append(link(b.name,'/talk/?c='+b.id),close);fold.append(row)}
  body.append(fold);
 }
 async function load(){
  const token=++run;paintAccount();
  try{await (review?showReview(token):channelPattern.test(channel)?showBoard(token):showHome(token))}catch(error){if(token===run){body.replaceChildren(el('p',message(error),'talk-empty'),button('다시 시도',()=>load()))}}
 }
 // The caller reports account changes; a draft typed before signing in is sent by the same press.
 return {async setUser(next){
  user=next;role=null;admin=next?.admin===true;mine=new Set();
  if(next)[role,mine]=await Promise.all([store.role().catch(()=>null),store.mine().catch(()=>new Set())]);
  if(next===user&&!body.querySelector('.talk-form textarea')?.value)await load();else paintAccount();
 },load};
}
