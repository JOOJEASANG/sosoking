// A private, bounded current request per authenticated creator. No listener or public board.
export const feedbackCategories={feature:'기능 제안',design:'디자인·사용 편의',bug:'오류 신고',other:'기타 의견'};
export const feedbackStates={pending:'접수 완료',reviewing:'검토 중',completed:'처리 완료',declined:'반영 어려움'};
export const feedbackOpen=state=>state==='pending'||state==='reviewing';
export function feedbackInput(category,title,body){
 title=String(title||'').trim();body=String(body||'').trim();
 if(!Object.hasOwn(feedbackCategories,category)||!title||title.length>100||!body||body.length>1500)throw Error('제목 100자, 내용 1,500자 이내로 입력하세요.');
 return {category,title,body};
}
const el=(tag,t)=>{const x=document.createElement(tag);if(t!==undefined)x.textContent=t;return x};
export function mountFeedback(root,{record=null,preview=false,submit,refresh}={}){
 const box=el('section');box.className='creator-feedback';box.append(el('h2','제작자 요청사항'),el('p','필요한 기능, 사용 중 불편한 점, 개선 의견을 운영자에게 전달하세요. 요청은 공개되지 않습니다.'));
 const message=el('p');message.setAttribute('role','status');box.append(message);
 if(record){const card=el('article');card.className='feedback-record';const h=el('div');h.className='feedback-record-head';const badge=el('span',feedbackStates[record.state]||'확인 필요');badge.className='state-label';badge.dataset.state=record.state;h.append(el('h3',record.title),badge);card.append(h,el('p',feedbackCategories[record.category]||'기타 의견'),el('p',record.body));const reply=el('div');reply.className='feedback-reply';reply.append(el('strong','운영자 답변'),el('p',record.reply||'아직 답변이 없습니다.'));card.append(reply);box.append(card)}
 const reload=el('button','상태 새로고침');reload.type='button';reload.disabled=preview;reload.onclick=async()=>{reload.disabled=true;try{await refresh?.()}catch{message.textContent='요청 상태를 확인하지 못했습니다.'}finally{reload.disabled=preview}};box.append(reload);
 if(feedbackOpen(record?.state)){box.append(el('p','현재 요청을 검토 중입니다. 처리 완료 후 새 요청을 제출할 수 있습니다.'));root.append(box);return}
 const form=el('form');form.className='feedback-form';const category=el('select'),title=el('input'),body=el('textarea');for(const [key,label] of Object.entries(feedbackCategories))category.append(new Option(label,key));title.required=true;title.maxLength=100;title.placeholder='예: 작품별 통계 기능이 있으면 좋겠습니다';body.required=true;body.maxLength=1500;body.rows=5;body.placeholder='어떤 기능이 필요하거나 불편한지 알려주세요.';for(const [label,input] of [['요청 유형',category],['제목',title],['요청 내용',body]]){const l=el('label',label);input.setAttribute('aria-label',label);l.append(input);form.append(l)}form.append(el('p','개인정보·비밀번호·API 키는 입력하지 마세요. 최근 요청 한 건만 보관하며 새 요청을 제출하면 이전 요청과 답변을 대체합니다.'));const send=el('button','요청사항 제출');send.type='submit';send.disabled=preview;form.append(send);form.onsubmit=async e=>{e.preventDefault();if(preview||send.disabled)return;send.disabled=true;try{await submit(feedbackInput(category.value,title.value,body.value));message.textContent='요청이 접수되었습니다.'}catch(e){message.textContent=e.message||'요청을 접수하지 못했습니다.'}finally{send.disabled=preview}};box.append(form);root.append(box);
}
