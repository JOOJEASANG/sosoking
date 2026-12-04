export const consentTermsVersion=1;
export const consentTerms=[
 '유튜브 공식 플레이어 및 원본 링크로 공개 영상을 소개하고 시청할 수 있도록 제공합니다.',
 '작품 등록, 회차 추가 및 영상 관리는 소소킹 운영자가 담당합니다. 제작자가 직접 관리할 의무는 없습니다.',
 '원본 영상의 권리는 기존 권리자에게 있으며, 권리 양도나 영상 재업로드를 하지 않습니다.',
 '제작자 공간은 무료이며 이용은 자유입니다.',
 '언제든지 동의를 철회하거나 작품별 공개 중단을 요청할 수 있습니다. 거부 또는 철회 시 서버가 공개 중단을 자동 처리합니다.'
];
export const consentStatement='위 운영 내용을 확인하였으며, 본인 채널의 현재 및 향후 공개 작품을 소소킹에서 소개하고 시청할 수 있도록 제공하는 것에 동의합니다.';
export function consentStatus(record){return record?.state==='agreed'?'동의 완료':record?.state==='withdrawn'?(record.processedAt?'동의 철회 · 공개 중단 처리 완료':'동의 철회 · 공개 중단 처리 대기'):'미확인 · 동의하지 않은 상태'}
export function channelSuspension(items,channel){return items.map(w=>w.sourceChannelId===channel&&!w.hidden?{...w,hidden:true}:w)}
// Detect new visible originals and any restoration, including an alternate compilation.
export function newVisibleChannels(before,after){
 const visible=w=>new Set(w&&!w.hidden?[...(w.episodes||[]).filter(e=>!e.hidden),...(w.compilations||[]).filter(e=>!e.hidden)].map(e=>e.videoId):[]);
 const old=new Map(before.map(w=>[w.id,w]));
 return [...new Set(after.filter(w=>!w.hidden&&/^UC[A-Za-z0-9_-]{22}$/.test(w.sourceChannelId||'')&&[...visible(w)].some(id=>!visible(old.get(w.id)).has(id))).map(w=>w.sourceChannelId))];
}
// Read consent in the same transaction as each admin publication.
export async function assertChannelPublicationAllowed(before,after,readConsent){
 const channels=newVisibleChannels(before,after);
 if(channels.length>20)throw Error('한 번에 20개 이하의 채널을 공개하세요.');
 const records=await Promise.all(channels.map(readConsent));
 if(records.some(record=>record?.state==='withdrawn'))throw Error('소개 동의를 철회한 채널의 영상은 다시 공개할 수 없습니다.');
}
const el=(tag,content)=>{const e=document.createElement(tag);if(content!==undefined)e.textContent=content;return e};
export function mountChannelConsent(root,{record=null,preview=false,channelName='',save,withdraw}={}){
 const section=el('section');section.className='channel-consent';section.id='channelConsent';
 const h=el('h2','작품 소개 및 시청 제공 동의');section.append(h,el('p',channelName+' · '+(preview?'예시 화면':consentStatus(record))));const rights=el('a','로그인 없이 공개 해제 요청 (채널 또는 개별 영상)');rights.href='/rights/';rights.className='consent-rights-link';section.append(el('p','소개를 원하지 않으면 언제든지 거부하거나 기존 동의를 철회할 수 있습니다.'),rights);
 const list=el('ul');for(const term of consentTerms)list.append(el('li',term));section.append(list);
 const msg=el('p');msg.setAttribute('role','status');
 if(record?.state==='agreed'&&!preview){
  if(record.agreedAt?.toDate)section.append(el('p','동의 일시: '+record.agreedAt.toDate().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})));
  const b=el('button','동의 철회 · 전체 공개 중단');b.type='button';b.className='consent-withdraw';b.onclick=async()=>{if(b.disabled||!confirm('채널 전체 소개 동의를 철회하고 공개 중단을 요청할까요?'))return;b.disabled=true;try{await withdraw()}catch(e){msg.textContent=e.message||'철회 요청 실패';b.disabled=false}};section.append(b);
 }else{
  const label=el('label');label.className='channel-consent-check';const check=el('input');check.type='checkbox';check.disabled=preview;label.append(check,el('span',consentStatement));
  const b=el('button','동의하기');b.type='button';b.disabled=true;b.dataset.tone='primary';check.onchange=()=>{b.disabled=preview||!check.checked};
  b.onclick=async()=>{if(preview||b.disabled||!check.checked)return;b.disabled=true;check.disabled=true;try{await save()}catch(e){msg.textContent=e.message||'동의 저장 실패';check.disabled=false;b.disabled=!check.checked}};section.append(label,b);
  if(preview){const refuse=el('button','작품 소개 및 시청 제공 거부');refuse.type='button';refuse.className='consent-withdraw';refuse.disabled=true;section.append(refuse,el('p','미리보기입니다. 실제 동의·철회는 Google 로그인 및 채널 인증 후 가능합니다. 로그인 없이 공개 해제 요청도 접수할 수 있습니다.'));}
  if(record?.state==='withdrawn'){section.append(el('p','다시 동의해도 이전에 중단한 작품은 자동 공개되지 않습니다. 운영자가 확인 후 반영합니다.'));if(!record.processedAt){check.disabled=true;section.append(el('p','공개 중단 자동 처리 후 다시 동의할 수 있습니다.'));}}else if(!preview){const refuse=el('button','작품 소개 및 시청 제공 거부');refuse.type='button';refuse.className='consent-withdraw';refuse.onclick=async()=>{if(refuse.disabled||!confirm('채널 전체 작품의 소개를 거부하고 공개 중단을 요청할까요?'))return;refuse.disabled=true;try{await withdraw()}catch(e){msg.textContent=e.message||'공개 중단 요청 실패';refuse.disabled=false}};section.append(refuse);}
 }
 section.append(msg);root.append(section);return section;
}
