export const consentTermsVersion=1;
export const consentTerms=[
 '공식 유튜브 플레이어와 원본 링크를 이용합니다. 원본 권리는 그대로 유지되며 복제·재업로드하지 않습니다.',
 '작품 등록과 관리는 운영자가 담당합니다. 무료 제작자 공간 이용은 자유입니다.',
 '언제든 소개를 거부하거나 동의를 철회할 수 있습니다. 채널 전체 공개 중단은 자동 처리되며 개별 영상도 해제 요청할 수 있습니다.'
];
export const consentStatement='위 운영 내용을 확인하였으며, 본인 채널의 현재 및 향후 공개 작품을 소소킹에서 소개하고 시청할 수 있도록 제공하는 것에 동의합니다.';
export function consentStatus(record){return record?.state==='agreed'?'동의 완료':record?.state==='withdrawn'?(record.processedAt?'동의 철회 · 공개 중단 처리 완료':'동의 철회 · 공개 중단 처리 대기'):'미확인 · 동의하지 않은 상태'}
export function channelSuspension(items,channel){return items.map(w=>w.sourceChannelId===channel&&!w.hidden?{...w,hidden:true}:w)}
// Detect new visible originals and any restoration, including an alternate compilation.
export function newVisibleChannels(before,after){
 const visible=w=>new Set(w&&!w.hidden?[...(w.episodes||[]).filter(e=>!e.hidden),...(w.compilations||[]).filter(e=>!e.hidden)].map(e=>e.videoId):[]);
 const old=new Map(before.map(w=>[w.id,w]));
 return [...new Set(after.filter(w=>!w.hidden&&/^UC[A-Za-z0-9_-]{22}$/.test(w.sourceChannelId||'')&&[...visible(w)].some(id=>old.get(w.id)?.sourceChannelId!==w.sourceChannelId||!visible(old.get(w.id)).has(id))).map(w=>w.sourceChannelId))];
}
// Metadata repair must not accidentally expose a previously withdrawn channel when a missing channel ID is filled in.
export async function hideNewlyIdentifiedWithdrawnChannels(before,after,readConsent){const ids=newVisibleChannels(before,after);const states=await Promise.all(ids.map(readConsent));const blocked=new Set(ids.filter((_,i)=>states[i]?.state==='withdrawn'));return blocked.size?after.map(w=>blocked.has(w.sourceChannelId)&&!w.hidden?{...w,hidden:true}:w):after;}
// Read consent in the same transaction as each admin publication.
export async function assertChannelPublicationAllowed(before,after,readConsent){
 const channels=newVisibleChannels(before,after);
 if(channels.length>20)throw Error('한 번에 20개 이하의 채널을 공개하세요.');
 const records=await Promise.all(channels.map(readConsent));
 if(records.some(record=>record?.state==='withdrawn'))throw Error('소개 동의를 철회한 채널의 영상은 다시 공개할 수 없습니다.');
}
const el=(tag,content)=>{const e=document.createElement(tag);if(content!==undefined)e.textContent=content;return e};
// Site-facing version of the existing operator invitation. No outreach, API or extra reads.
export function mountCreatorNotice(section){
 const article=el('article');article.className='creator-consent-notice';article.id='creatorConsentNotice';article.append(el('h3','소소킹 운영자 안내문'));
 const greeting=el('p','제작자님 안녕하세요. '),brand=el('a','소소킹AI플레이');brand.href='/';greeting.append(brand,document.createTextNode(' 운영자입니다. 좋은 AI 작품을 더 많은 시청자에게 소개하고 있습니다.'));article.append(greeting);
 const benefits=el('ul');for(const text of [
 '유튜브 집계 기준에 따른 조회수와 정상 등록된 좋아요·댓글은 원본 영상에 반영됩니다.',
 '무료 제작자 공간에서 내 작품, 통계, 요청사항, 채널 소개를 관리할 수 있습니다.'
 ])benefits.append(el('li',text));article.append(benefits,el('p','소개 여부는 자유롭게 결정해 주세요. 미응답은 동의로 간주하지 않으며, 원하지 않으면 아래에서 언제든 거부·철회할 수 있습니다.'));
 section.append(article);return article;
}
export function mountConsentEntry(root,{channelId='',signedIn=false,pending=false,login,retry=false}={}){
 const section=el('section');section.className='channel-consent consent-entry';section.id='consentEntry';section.append(el('h2','작품 소개 동의하기'),el('p',signedIn?(pending?'채널 인증 신청을 확인 중입니다. 인증 완료 후 이 페이지에서 동의할 수 있습니다.':'본인 유튜브 채널을 인증하면 작품 소개 동의 버튼을 사용할 수 있습니다.'):'제작자님의 현재 및 향후 공개 작품을 소소킹에서 소개하는 데 동의하실 수 있습니다.'));
 const steps=el('ol');for(const label of ['Google 로그인','유튜브 채널 소유 확인','운영 내용 확인 및 동의하기'])steps.append(el('li',label));section.append(steps);
 if(!signedIn){const b=el('button',retry?'연결 재시도 · 작품 소개 동의':'Google 로그인 후 동의하기');b.id='consentLogin';b.type='button';b.dataset.tone='primary';b.onclick=()=>login?.();section.append(b)}
 section.append(el('p','로그인·채널 인증 없이 동의하려면 받은 안내문에 공식 이메일 또는 댓글 답글로 직접 회신해 주세요. 미응답은 동의가 아닙니다.'));
 const rights=el('a','로그인 없이 권리 신고 (관리자 확인)');rights.href='/rights/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+encodeURIComponent(channelId):'');rights.className='consent-rights-link';section.append(rights);root.append(section);return section;
}
export function mountChannelConsent(root,{record=null,preview=false,channelName='',channelId='',save,withdraw}={}){
 const section=el('section');section.className='channel-consent';section.id='channelConsent';
 const h=el('h2','작품 소개 및 시청 제공 동의');section.append(h,el('p',channelName+' · '+(preview?'예시 화면':consentStatus(record))));const rights=el('a','로그인 없이 권리 신고 (본인 미인증 · 관리자 확인)');rights.href='/rights/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+encodeURIComponent(channelId):'');rights.className='consent-rights-link';mountCreatorNotice(section);
 const list=el('ul');for(const term of consentTerms)list.append(el('li',term));section.append(list);
 const msg=el('p');msg.setAttribute('role','status');
 if(record?.state==='agreed'&&!preview){
  if(record.agreedAt?.toDate)section.append(el('p','동의 일시: '+record.agreedAt.toDate().toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})));
  const b=el('button','동의 철회 · 전체 공개 중단');b.type='button';b.className='consent-withdraw';b.onclick=async()=>{if(b.disabled||!confirm('채널 전체 소개 동의를 철회하고 공개 중단을 요청할까요?'))return;b.disabled=true;try{await withdraw()}catch(e){msg.textContent=e.message||'철회 요청 실패';b.disabled=false}};section.append(b);
 }else{
  const label=el('label');label.className='channel-consent-check';const check=el('input');check.type='checkbox';check.disabled=preview;label.append(check,el('span',consentStatement));
  section.append(el('p',preview?'실제 동의는 로그인·채널 인증 후 가능합니다.':'아래 동의 내용을 체크한 후 동의하기 버튼을 누르세요.'));const b=el('button','동의하기');b.type='button';b.className='consent-agree';b.disabled=true;b.dataset.tone='primary';check.onchange=()=>{b.disabled=preview||!check.checked};
  b.onclick=async()=>{if(preview||b.disabled||!check.checked)return;b.disabled=true;check.disabled=true;try{await save()}catch(e){msg.textContent=e.message||'동의 저장 실패';check.disabled=false;b.disabled=!check.checked}};section.append(label,b);
  if(preview){const refuse=el('button','작품 소개 및 시청 제공 거부');refuse.type='button';refuse.className='consent-withdraw';refuse.disabled=true;section.append(refuse,el('p','미리보기입니다. 실제 동의·철회는 Google 로그인 및 채널 인증 후 가능합니다. 로그인 없이 권리 신고도 접수할 수 있습니다. 신고된 작품은 임시로 숨긴 뒤 관리자가 확인합니다.'));}
  if(record?.state==='withdrawn'){section.append(el('p','다시 동의해도 이전에 중단한 작품은 자동 공개되지 않습니다. 운영자가 확인 후 반영합니다.'));if(!record.processedAt){check.disabled=true;section.append(el('p','공개 중단 자동 처리 후 다시 동의할 수 있습니다.'));}}else if(!preview){const refuse=el('button','작품 소개 및 시청 제공 거부');refuse.type='button';refuse.className='consent-withdraw';refuse.onclick=async()=>{if(refuse.disabled||!confirm('채널 전체 작품의 소개를 거부하고 공개 중단을 요청할까요?'))return;refuse.disabled=true;try{await withdraw()}catch(e){msg.textContent=e.message||'공개 중단 요청 실패';refuse.disabled=false}};section.append(refuse);}
 }
 section.append(msg,rights);root.append(section);return section;
}
