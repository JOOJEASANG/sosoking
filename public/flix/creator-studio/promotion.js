import {classificationText} from '../classification.js';
import {castList} from '../creator-display.js';
import {makePhoto} from './cast-photo.js';
import {castFields,castMax,castOf,castText,photoData,getStory,joinPremiere,newsText,premiereNote,premiereOf,storyText,storyFields,questions,picks,reactions} from '../creator-stories.js';
export function node(tag,text,cls){
 const el=document.createElement(tag);
 if(text!==undefined)el.textContent=text;
 if(cls)el.className=cls;
 return el;
}
export function button(text,handler){
 const b=node('button',text);b.type='button';b.onclick=handler;return b;
}
export function field(parent,title,limit,value='',placeholder='',rows=1){
 const label=node('label',title),input=node(rows===1?'input':'textarea');
 input.maxLength=limit;input.value=value;input.placeholder=placeholder;
 if(rows>1)input.rows=rows;
 input.setAttribute('aria-label',title);label.append(input);parent.append(label);return input;
}
export function select(parent,title,options){
 const label=node('label',title),input=node('select');
 for(const [key,value] of Object.entries(options))input.add(new Option(value,key));
 input.setAttribute('aria-label',title);label.append(input);parent.append(label);return input;
}
export function announce(parent){
 const area=node('p','','studio-message');area.setAttribute('role','status');parent.append(area);return area;
}
export function saveAction(b,message,run){
 return async()=>{
  if(b.disabled)return;
  b.disabled=true;message.textContent='처리 중…';
  try{message.textContent=await run()||'처리했습니다.'}
  catch(e){message.textContent=e.code?'처리하지 못했습니다. 로그인 상태를 확인하거나 15초 뒤 다시 시도해 주세요.':e.message||'다시 시도해 주세요.'}
  finally{b.disabled=false}
 };
}
function poster(canvas,work,data,preview){
 const g=canvas.getContext('2d'),approved=getStory(work);
 const color=[['#29395b','#644b71'],['#073c46','#28535f'],['#532f48','#79432e']][work.id.length%3];
 const fill=g.createLinearGradient(0,0,1200,675);fill.addColorStop(0,'#0c1427');fill.addColorStop(.62,color[0]);fill.addColorStop(1,color[1]);g.fillStyle=fill;g.fillRect(0,0,1200,675);
 g.save();g.translate(1070,276);g.rotate(-.28);
 for(let i=0;i<5;i++){
  g.lineWidth=3;g.strokeStyle='rgba(214,232,255,.22)';g.beginPath();
  g.ellipse(0,0,145+i*28,220+i*42,0,0,2*Math.PI);g.stroke();
 }
 g.fillStyle='#ffcead';g.beginPath();g.moveTo(-46,-65);g.lineTo(65,0);g.lineTo(-46,65);g.closePath();g.fill();g.restore();
 function line(text,y,size,color,width=1068,weight=600){
  g.font=weight+' '+size+'px "Pretendard","Noto Sans CJK KR","Malgun Gothic",sans-serif';g.fillStyle=color;
  const chars=Array.from(String(text||'').replace(/\s+/g,' '));
  while(chars.length&&g.measureText(chars.join('')).width>width)chars.pop();
  if(chars.length<Array.from(String(text||'').replace(/\s+/g,' ')).length){chars.pop();chars.push('…')}
  g.fillText(chars.join(''),66,y,width);
 }
 line('SOSOKING    /    '+(preview?'미리보기':picks[approved?.pick]||classificationText(work)||'작품 소개'),85,30,'#ffbcab',820,700);
 line(work.displayTitle||work.title,207,66,'#fff6ec',850,800);
 const chars=Array.from(data.hook.replace(/\s+/g,' '));
 for(let i=0;i<3&&chars.length;i++)line(chars.splice(0,20).join(''),292+56*i,38,'#f2f6ff',835,500);
 line(newsText(data.news)||data.entry||work.status,522,32,'#9ae7d6',1030);
 g.fillStyle='#ffffff55';g.fillRect(66,562,1068,2);
 line(work.creator+'   ·   '+classificationText(work)+'   ·   '+work.episodes.length+'회',622,30,'white',730);
 g.textAlign='right';g.fillStyle='#f5c9bb';g.fillText('sosoking.co.kr',1134,622);g.textAlign='left';
}
export function pinnedComment(work,address){
 const count=work.episodes.length,news=newsText(getStory(work)?.news);
 return [count>1?'▶ 1화부터 순서대로 이어보기 (총 '+count+'개 영상)':'▶ 소소킹에서 작품 정보와 함께 보기',address,news?'다음 소식: '+news:''].filter(Boolean).join('\n');
}
// Up to six people, each with a name and, if wanted, a role and one line about them.
export function castInputs(parent,text,{stored=null}={}){
 const box=node('details',undefined,'cast-editor'),list=node('div'),count=node('small'),rows=[];let photosEdited=false,lost=false;
 const add=button('+ 등장인물 추가');
 box.append(node('summary','등장인물 소개 · 선택'),node('p','결말이나 반전은 적지 않는 것이 좋습니다. 최대 '+castMax+'명까지 작품 화면에 표시합니다.\n사진은 직접 만든 AI 인물처럼 사용할 권리가 있는 것만 올려 주세요. 실제 인물은 본인 동의가 필요합니다.'),list,add,count);
 const changed=()=>box.dispatchEvent(new Event('input',{bubbles:true}));
 function refresh(){
  rows.forEach((row,i)=>{
   row.title.textContent='등장인물 '+(i+1);row.remove.setAttribute('aria-label','등장인물 '+(i+1)+' 지우기');
   for(const [key,label] of [['name','이름'],['role','역할'],['about','소개']])row[key].setAttribute('aria-label','등장인물 '+(i+1)+' '+label);
  });
  rows.forEach((row,i)=>{row.pick.setAttribute('aria-label','등장인물 '+(i+1)+' 사진 선택');row.drop.setAttribute('aria-label','등장인물 '+(i+1)+' 사진 빼기')});
  add.hidden=rows.length>=castMax;count.textContent=rows.length+' / '+castMax+'명';
 }
 function append(person={}){
  const card=node('section',undefined,'cast-person'),row={card,title:node('strong'),remove:button('지우기')},head=node('div'),pair=node('div',undefined,'cast-pair');
  head.append(row.title,row.remove);card.append(head,pair);
  row.name=field(pair,'이름',castFields.name,person.name,'예) 윤서');
  row.role=field(pair,'역할 · 선택',castFields.role,person.role,'예) 주인공 · 기억 수사관');
 const photo=node('div',undefined,'cast-photo'),shown=node('img'),empty=node('span','사진 없음'),file=node('input'),problem=node('small');
  file.type='file';file.accept='image/*';file.hidden=true;shown.alt='';problem.setAttribute('role','alert');
  row.pick=button('사진 선택',()=>file.click());row.drop=button('사진 빼기',()=>{row.setPhoto('');photosEdited=true;changed();row.pick.focus()});
  row.setPhoto=data=>{row.photo=data;if(data)shown.src=data;else shown.removeAttribute('src');shown.hidden=row.drop.hidden=!data;empty.hidden=!!data;row.pick.textContent=data?'사진 바꾸기':'사진 선택'};
  file.onchange=async()=>{
   const chosen=file.files[0];file.value='';if(!chosen)return;
   problem.textContent='';row.pick.disabled=true;
   try{row.setPhoto(await makePhoto(chosen));photosEdited=true;changed()}catch(e){problem.textContent=e.message||'다른 사진을 선택하세요.'}finally{row.pick.disabled=false}
  };
  photo.append(shown,empty,row.pick,row.drop,file,problem);card.append(photo);row.setPhoto('');
  row.about=field(card,'한 줄 소개 · 선택',castFields.about,person.about,'예) 잃어버린 기억을 찾아다니는 신입 수사관',2);
  row.remove.onclick=()=>{rows.splice(rows.indexOf(row),1);card.remove();refresh();changed();(rows.at(-1)?.name||add).focus()};
  rows.push(row);list.append(card);refresh();return row;
 }
 add.onclick=()=>append().name.focus();
 const first=castOf(text).map(append);box.open=rows.length>0;refresh();parent.append(box);
 // Photos already approved are sent again with the next request, so they must be here before it goes.
 const ready=Promise.resolve(stored).then(found=>{first.forEach((row,i)=>{const data=photoData(found?.[i]);if(data&&!row.photo&&rows.includes(row))row.setPhoto(data)});if(found?.length)box.dispatchEvent(new Event('castphotos'))}).catch(()=>{lost=true});
 const people=()=>rows.map(r=>({name:r.name.value,role:r.role.value,about:r.about.value}));
 return {
  box,ready,read:()=>castText(people()),edited:()=>photosEdited,
  photos(){const list=rows.filter(r=>castText([{name:r.name.value}])).map(r=>r.photo);return list.some(Boolean)?list:[]},
  // A person with a photo, a role or a line but no name would silently disappear, so ask for the name.
  async check(){await ready;if(lost)throw Error('공개 중인 인물 사진을 불러오지 못했습니다. 새로고침한 뒤 다시 요청해 주세요.');const i=people().findIndex((p,n)=>!castText([p])&&(rows[n].photo||p.role.trim()||p.about.trim()));if(i>=0){box.open=true;rows[i].name.focus();throw Error('등장인물 '+(i+1)+'의 이름을 입력하세요.')}},
 };
}
export function mountPromotion(parent,work,{preview=false,submit,readPhotos}){
 const old=getStory(work),details=node('details',undefined,'studio-promo');
 details.append(node('summary','작품 소개 · 등장인물 · 홍보 카드'));
 parent.append(details);
 let mounted=false;
 details.addEventListener('toggle',()=>{
  if(mounted||!details.open)return;
  mounted=true;
  const grid=node('div',undefined,'studio-editor'),edit=node('div'),view=node('div',undefined,'studio-proof');
  grid.append(edit,view);details.append(grid);
  const kind=select(edit,'신청 유형',{story:'작품 소개·연재 소식',pick:'추천작 심사',interview:'제작자 인터뷰'});
  const fields={},counter=node('small');
  fields.hook=field(edit,'한 줄 소개',storyFields.hook,old?.hook||(preview?'도시가 잠든 시간, 잃어버린 기억을 찾아 떠나는 두 사람.':''),'결말을 밝히지 않는 한 문장',2);
  edit.append(counter);
  fields.point=field(edit,'관전 포인트',150,old?.point,'어떤 장면을 눈여겨보면 좋을까요?',3);
  const cast=castInputs(edit,old?.cast??(preview?'윤서|주인공|잃어버린 기억을 찾아다니는 신입 수사관\n도하|조력자|밤마다 같은 꿈을 꾸는 사진가':''),{stored:old?.photos&&readPhotos?readPhotos(old.photos):null});
  fields.entry=field(edit,'처음 보는 분께 추천하는 순서',60,old?.entry||'1화부터 차례대로');
  const planned=premiereOf(old?.news),today=new Date(Date.now()+32400000).toISOString().slice(0,10);
  const date=field(edit,'다음 공개일 · 선택',10,planned?.date);date.type='date';date.min=today;date.value=planned?.date||'';
  edit.append(node('small','날짜를 정하면 신규 회차 화면의 공개 예정에 표시하고, 날짜가 지나면 자동으로 내립니다.'));
  const news=field(edit,'다음 회차·휴재·신작 예고',120,planned?planned.note:old?.news,'예) 저녁 7시 5화 공개',2);
  const interview=node('details');interview.append(node('summary','제작자 인터뷰 · 선택'));
  edit.append(interview);
  for(const [i,key] of ['answer1','answer2'].entries())fields[key]=field(interview,questions[i],300,old?.[key],'승인하면 작품 화면에 공개됩니다.',3);
  kind.onchange=()=>{if(kind.value==='interview')interview.open=true};
  const privateNote=field(edit,'운영자에게만 보낼 메모',1000,'','작품 소개에 표시하지 않습니다.',2);
  const send=button('소개 검토 요청');send.dataset.tone='primary';send.disabled=preview;
  edit.append(node('p','공개할 내용만 입력해 주세요. 운영자가 채널과 내용을 확인한 뒤 반영합니다. 추천작 신청은 선정을 보장하지 않습니다.'),send);
  const jump=button('홍보 카드 미리보기 ↓',()=>view.scrollIntoView({block:'start'}));
  jump.className='studio-jump';edit.prepend(jump);
  const message=announce(edit);
  const read=()=>storyText({...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value])),news:joinPremiere(date.value,news.value.trim()),cast:cast.read()});
  send.onclick=saveAction(send,message,async()=>{
   const data=read();
   if(!data.hook){fields.hook.focus();throw Error('한 줄 소개를 입력하세요.')}
   await cast.check();
   if(date.value&&date.value<today){date.focus();throw Error('다음 공개일은 오늘 이후로 정해 주세요.')}
   if(date.value&&news.value.trim().length>premiereNote){news.focus();throw Error('공개일을 정하면 예고는 '+premiereNote+'자까지 쓸 수 있습니다.')}
   if(kind.value==='interview'&&!data.answer1&&!data.answer2){interview.open=true;fields.answer1.focus();throw Error('인터뷰에 한 가지 이상 답변해 주세요.')}
   if(!confirm('공개할 소개와 소식을 검토 요청할까요? 승인 전에는 기존 소개가 유지됩니다.'))return '검토 요청을 취소했습니다.';
   await submit({...data,photos:cast.photos(),body:privateNote.value.trim(),kind:kind.value,workId:work.id});
   delete details.dataset.dirty;return '접수했습니다. 요청사항에서 진행 상태와 답변을 확인하세요.';
  });
  const canvas=node('canvas'),quote=node('p'),order=node('p'),people=node('div'),share=node('div',undefined,'studio-actions');
  canvas.width=1200;canvas.height=675;canvas.setAttribute('role','img');
  view.append(node('h3','공유용 홍보 카드'),canvas,quote,order,people,share);
  const back=button('소개 문구 수정 ↑',()=>{fields.hook.focus();fields.hook.scrollIntoView({block:'center'})});
  back.className='studio-jump';view.append(back);
  const notice=announce(view);
  function draw(){
   const info=read(),draft=preview||!old||cast.edited()||Object.keys(info).some(k=>info[k]!==old[k]);
   poster(canvas,work,info,draft);canvas.setAttribute('aria-label',work.title+' · '+info.hook);
   counter.textContent=fields.hook.value.length+' / 60자';
   quote.textContent=info.point;order.textContent=[info.entry,newsText(info.news)].filter(Boolean).join(' · ');
   const shown=castList(info.cast,cast.photos());people.replaceChildren(...(shown?[node('strong','등장인물'),shown]:[]));
   notice.textContent=draft?'검토 전 카드에는 미리보기 표시가 들어갑니다.':'승인된 소개입니다.';
  }
  edit.oninput=draw;cast.box.addEventListener('castphotos',draw);draw();
  if(old?.pick){const note=node('p',picks[old.pick]+' · '+old.reason);view.insertBefore(note,canvas)}
  const address=preview?'':'https://sosoking.co.kr/?work='+encodeURIComponent(work.id);
  const copying=(title,write,done)=>button(title,async()=>{
   const text=write();
   try{await navigator.clipboard.writeText(text);notice.textContent=done}
   catch{const t=node('textarea');t.value=text;t.readOnly=true;t.rows=5;t.setAttribute('aria-label','복사할 문구');notice.replaceChildren('선택한 문구를 복사하세요.',t);t.select()}
  });
  const copy=copying('소개·링크 복사',()=>{const d=read();return [work.displayTitle||work.title,work.creator,d.hook,d.point,d.entry,newsText(d.news),address||'미리보기'].filter(Boolean).join('\n')},'소개와 공유 문구를 복사했습니다.');
  // Only wording already approved goes into the comment, so a draft is never posted by accident.
  const pin=copying('유튜브 고정 댓글 복사',()=>pinnedComment(work,address||'미리보기'),'고정 댓글 문구를 복사했습니다. 유튜브 영상에 댓글로 붙여넣고 고정하세요.');
  const png=button('PNG 저장',()=>{
   const a=node('a');a.href=canvas.toDataURL();a.download=work.id+'-sosoking.png';a.click();
  });
  share.append(png,copy,pin);
  if(navigator.share&&address)share.append(button('공유',async()=>{
   try{await navigator.share({title:work.title,text:read().hook,url:address})}
   catch(e){if(e.name!=='AbortError')notice.textContent='공유할 수 없으면 소개·링크 복사를 이용하세요.'}
  }));
 });
}
export function renderReport(parent,works,report,preview=false){
 const s=node('section',undefined,'studio-week');
 s.append(node('h2','소소킹 주간 리포트'));
 parent.append(s);
 if(report&&!preview&&report.start<Math.floor((Date.now()+32400000)/86400000)-14)report=null;
 if(!report||report.partial){
  s.append(node('p',report?.partial?'집계 범위를 넘겨 불완전한 수치를 표시하지 않습니다.':'아직 공개 가능한 주간 집계가 없습니다. 매주 지난주 기록을 확인해 주세요.'));return;
 }
 s.append(node('p',(preview?'예시 데이터 · ':'')+report.range+' · 한국 시간 기준'));
 const fmt=seconds=>seconds>=3600?Math.floor(seconds/3600)+'시간 '+Math.floor(seconds%3600/60)+'분':seconds>=60?Math.floor(seconds/60)+'분':seconds+'초';
 const diff=(n,b)=>b?' · 전주 대비 '+(n>b?'+':'')+Math.round(100*(n/b-1))+'%':'';
 if(Number.isInteger(report.channelVisits))s.append(node('p','제작자 화면에서 내 유튜브 채널로 이동 · '+report.channelVisits.toLocaleString('ko-KR')+'회'));
 for(const w of works){
  const row=report.rows.find(r=>r.id===w.id),card=node('article');
  card.append(node('h3',w.displayTitle||w.title));s.append(card);
  const moved=Number.isInteger(row?.youtube)?row.youtube.toLocaleString('ko-KR')+'회':'';
  if(!row?.current){card.append(node('p',moved?'소소킹에서 유튜브로 이동 · '+moved:'표시할 시청 기록이 충분하지 않습니다.'));continue}
  const {current:x,previous:y}=row;
  const line=node('div',undefined,'studio-numbers');
  for(const [title,value,change] of [['시청 브라우저',x.count+'개',diff(x.count,y?.count)],['총 시청 시간',fmt(x.seconds),diff(x.seconds,y?.seconds)],['유튜브로 이동',moved||'집계 중',moved?'':'5명 이상일 때 표시']]){
   const stat=node('div');stat.append(node('span',title),node('strong',value),node('small',change.replace(' · ','')));line.append(stat);
  }
  card.append(line);
  const bar=(title,n,max,label)=>{
   const wrap=node('div',undefined,'studio-bar'),meter=node('meter');
   meter.min=0;meter.max=max;meter.value=n;meter.setAttribute('aria-label',title);
   wrap.append(node('span',title),meter,node('span',label));card.append(wrap);
  };
  if(x.days?.length){card.append(node('h4','요일별 시청 시간'));x.days.forEach((n,i)=>bar('월화수목금토일'[i]+'요일',n,Math.max(...x.days),fmt(n)))}
  card.append(node('h4','시청 후 설문'));
  if(row.poll){
   const total=Object.values(row.poll).reduce((n,a)=>n+a,0);
   for(const [key,title] of Object.entries(reactions))bar(title,row.poll[key],total,row.poll[key]+'표 · '+Math.round(100*row.poll[key]/total)+'%');
  }else card.append(node('p','설문 응답이 충분히 모이면 표시합니다.'));
 }
 s.append(node('p','통계에 동의하고 시청한 브라우저 기준입니다. 같은 사람이 여러 기기를 쓰면 중복될 수 있습니다. 유튜브로 이동은 같은 브라우저를 작품마다 하루 한 번만 셉니다. 주간 시청, 이동, 설문은 각각 브라우저 5개 이상, 요일별 시간은 매일 5개 이상일 때 표시합니다.'));
}
