// The page behind the private link in the first mail: the creator agrees or declines with one button.
import {doc,getDocFromServer,serverTimestamp,setDoc,writeBatch} from 'firebase/firestore';
import {consentTerms,consentTermsVersion} from '../public/flix/creator-studio/channel-consent.js';
export const INVITES='flixCreatorInvites';
const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n};
/** Null when the link was mailed before answers could be given here; such a link still applies the earlier way. */
export async function readInvitation(db,code){const snap=await getDocFromServer(doc(db,INVITES,code));return snap.exists()?snap.data():null}
export const declineInvitation=(db,code)=>setDoc(doc(db,INVITES,code),{state:'declined',updatedAt:serverTimestamp()},{merge:true});
/** The consent, the account of the channel and the used link are saved together or not at all. */
export async function acceptInvitation(db,uid,code,{channelId,name}){
 const batch=writeBatch(db),at=(col,id)=>doc(db,col,id),now=serverTimestamp();
 batch.set(at(INVITES,code),{state:'accepted',updatedAt:now},{merge:true});
 batch.set(at('flixCreatorClaims',uid),{key:channelId,url:'https://www.youtube.com/channel/'+channelId,code,state:'approved',updatedAt:now});
 batch.set(at('flixCreatorRoles',uid),{channelId,name,enabled:true,updatedAt:now});
 batch.set(at('flixCreatorChannels',channelId),{ownerUid:uid,updatedAt:now},{merge:true});
 batch.set(at('flixCreatorConsent',channelId),{channelId,uid,name,state:'agreed',termsVersion:consentTermsVersion,agreedAt:now,updatedAt:now,processedAt:null});
 await batch.commit();
}
const failed=e=>e?.code==='permission-denied'?'이 링크로 처리하지 못했습니다. 이미 사용했거나 이 계정이 다른 채널에 연결되어 있을 수 있습니다. 받은 메일에 답장해 주시면 바로 도와드리겠습니다.':'처리하지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.';
export function mountInvitation(root,{db,code,invitation,works=[],user=null,otherChannel=false,login,live=()=>true,onAccepted}){
 const section=el('section',undefined,'channel-consent creator-invite'),message=el('p',undefined,'invite-message');message.setAttribute('role','alert');section.id='creatorInvite';root.append(section);
 const button=(text,cls,run)=>{const b=el('button',text,cls);b.type='button';b.onclick=run;return b};
 const press=async(run)=>{const all=[...section.querySelectorAll('button')];for(const b of all)b.disabled=true;message.textContent='';try{await run()}catch(e){if(live())message.textContent=failed(e)}finally{for(const b of all)b.disabled=false}};
 const title=text=>{const h=el('h2',text);h.tabIndex=-1;return h};
 function draw(state,moved=false){
  const heading=title(state==='accepted'?'이미 사용한 링크입니다':state==='closed'?'답변을 반영했습니다':state==='declined'?'알려 주셔서 감사합니다':'작품을 소소킹에서 소개해도 될까요?');
  section.replaceChildren(heading);
  if(state==='accepted'){section.append(el('p',user?'제작자 공간은 동의할 때 쓴 Google 계정으로만 열립니다. 그 계정으로 다시 로그인해 주세요.':'동의할 때 쓴 Google 계정으로 로그인하면 제작자 공간이 열립니다.'),...(user?[]:[button('Google 로그인','consent-agree',login)]))}
  else if(state==='closed')section.append(el('p','소개를 원하지 않는다는 답변을 처리했습니다. 마음이 바뀌셨으면 받은 메일에 답장해 주세요.'));
  else if(state==='declined')section.append(el('p',(works.length?'운영자가 확인하는 대로 작품을 내리겠습니다.':'작품을 소개하지 않겠습니다.')+' 더 하실 일은 없습니다.'),button('마음이 바뀌었어요','',()=>draw('open',true)));
  else{
   section.append(el('p',works.length?'지금 소개하고 있는 작품입니다. 유튜브 원본을 공식 플레이어로 보여 드리며, 조회수는 유튜브 기준에 따라 원본에 반영됩니다.':'아직 공개하지 않았습니다. 동의하시면 유튜브 원본을 공식 플레이어로 소개합니다.'));
   if(works.length){const list=el('ul',undefined,'invite-works');for(const w of works.slice(0,5)){const row=el('li'),a=el('a',w.displayTitle||w.title);a.href='/?work='+encodeURIComponent(w.id);a.target='_blank';a.rel='noopener';row.append(a);list.append(row)}if(works.length>5)list.append(el('li','외 '+(works.length-5)+'개'));section.append(list)}
   const terms=el('ul');for(const term of consentTerms)terms.append(el('li',term));
   section.append(el('h3','동의하시면'),el('p','버튼을 누르시면 현재와 앞으로 공개할 작품을 소소킹에서 소개하는 데 동의합니다. 작품 등록, 시청 통계, 홍보 카드를 쓸 수 있는 무료 제작자 공간도 바로 열립니다.'),terms);
   // One account holds one channel, so this one could only refuse.
   if(user&&otherChannel)section.append(el('p','로그인한 계정'+(user.email?'('+user.email+')':'')+'은 이미 다른 채널의 제작자 계정입니다. 이 채널에 동의하시려면 다른 Google 계정으로 로그인해 주세요.','invite-account'),button('다른 Google 계정으로 동의하기','consent-agree',login));
   else if(user){
    section.append(el('p','로그인한 계정: '+(user.email||'Google 계정')+' · 앞으로 이 계정으로 제작자 공간을 씁니다.','invite-account'),button('동의하고 제작자 공간 열기','consent-agree',()=>press(async()=>{await acceptInvitation(db,user.uid,code,invitation);if(live())await onAccepted()})));
   }else section.append(button('Google 로그인하고 동의하기','consent-agree',login),el('small','로그인 창이 열리지 않으면 크롬이나 사파리에서 이 링크를 열어 주세요. 만 14세 이상만 동의할 수 있습니다.'));
   section.append(button('소개를 원하지 않아요','invite-decline',()=>{
    if(!confirm('소개를 원하지 않는다고 알릴까요?'+(works.length?' 운영자가 확인하고 작품을 내립니다.':'')))return;
    void press(async()=>{if(invitation.state!=='declined')await declineInvitation(db,code);invitation.state='declined';if(live())draw('declined',true)});
   }),el('small','거절은 로그인 없이 할 수 있고 불이익이 없습니다. 답하지 않으시면 동의로 보지 않습니다.'));
   const policy=el('a','개인정보 안내');policy.href='/privacy/';policy.target='_blank';policy.rel='noopener';section.append(policy);
  }
  section.append(message);if(moved)heading.focus();
 }
 draw(invitation.state);return section;
}
