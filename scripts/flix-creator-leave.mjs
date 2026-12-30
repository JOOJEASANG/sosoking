import {doc,runTransaction,serverTimestamp} from 'firebase/firestore';
import {ownSubmissions} from './flix-creator-works-store.mjs';
import {WORKS} from './flix-creator-works-core.mjs';
import {consentTermsVersion} from '../public/flix/creator-studio/channel-consent.js';

/** Closes the studio and asks for the channel's works to be taken down, all or nothing. Refusal records stay so nothing is published again by mistake. */
export async function leaveStudio(db,uid,live=()=>true){
 const waiting=(await ownSubmissions(db,uid)).filter(r=>r.state==='pending').map(r=>doc(db,WORKS,r.id));
 await runTransaction(db,async tx=>{
  const at=(name,id)=>doc(db,name,id),roleRef=at('flixCreatorRoles',uid),role=(await tx.get(roleRef)).data();
  if(!live())throw Error('로그인이 변경되었습니다.');
  if(!role?.enabled)throw Error('이미 종료된 제작자 공간입니다. 새로고침하세요.');
  const channel=role.channelId,consentRef=at('flixCreatorConsent',channel),claimRef=at('flixCreatorClaims',uid),draftRef=at('flixCreatorDrafts',uid),reviewRef=at('flixCreatorReviews',uid),boardRef=at('flixQuestionBoards',channel);
  const [consent,claim,draft,review,board,...works]=await Promise.all([consentRef,claimRef,draftRef,reviewRef,boardRef,...waiting].map(ref=>tx.get(ref)));
  if(!live())throw Error('로그인이 변경되었습니다.');
  const old=consent.data();
  if(old?.state!=='withdrawn'){
   if(old&&![uid,'channel:'+channel].includes(old.uid))throw Error('이 채널의 동의 기록이 다른 계정에 연결되어 있습니다. 권리 보호 요청으로 접수해 주세요.');
   tx.set(consentRef,{channelId:channel,uid,name:role.name,state:'withdrawn',termsVersion:consentTermsVersion,agreedAt:old?.agreedAt||null,updatedAt:serverTimestamp(),processedAt:null});
  }
  if(board.data()?.open)tx.set(boardRef,{open:false,name:board.data().name,updatedAt:serverTimestamp()});
  if(review.data()?.approved){tx.delete(at('flixCreatorPublic',review.data().publicId));tx.set(reviewRef,{...review.data(),approved:false,reviewedAt:serverTimestamp()})}
  if(draft.exists())tx.delete(draftRef);
  if(claim.exists())tx.delete(claimRef);
  for(const [i,work] of works.entries())if(work.data()?.state==='pending')tx.delete(waiting[i]);
  tx.delete(at('flixCreatorPushSubscriptions',uid));
  tx.set(roleRef,{...role,enabled:false,updatedAt:serverTimestamp()});
 });
}

const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n};
/** Kept closed at the end of the page so it is never pressed on the way to something else. */
export function mountLeave(root,{preview=false,leave}={}){
 const box=el('details');box.className='creator-leave';box.id='creatorLeave';
 const list=el('ul');
 for(const text of ['이 채널의 모든 작품을 소소킹에서 내리도록 요청합니다. 자동 처리에 몇 시간이 걸릴 수 있습니다.','공개 소개 페이지와 질문 받기를 닫고, 채널 인증과 작성 중인 소개, 확인 중인 등록 신청을 삭제합니다.','원본 유튜브 영상과 Google 계정, 찜·이어보기는 그대로입니다.','다시 공개되지 않도록 채널 이름과 철회 기록은 보관합니다. 다시 이용하려면 채널 인증을 새로 신청하세요.'])list.append(el('li',text));
 const message=el('p');message.setAttribute('role','alert');
 const b=el('button','제작자 공간 탈퇴하기');b.type='button';b.className='consent-withdraw';b.disabled=preview;
 b.onclick=async()=>{
  if(b.disabled||!confirm('제작자 공간을 탈퇴하고 이 채널의 모든 작품을 소소킹에서 내릴까요?'))return;
  b.disabled=true;message.textContent='';
  try{await leave()}catch(e){message.textContent=e?.code==='permission-denied'?'탈퇴를 처리하지 못했습니다. 다시 로그인한 뒤 시도하세요.':e?.message||'탈퇴를 처리하지 못했습니다.';b.disabled=false}
 };
 box.append(el('summary','제작자 공간 탈퇴'),list,b,message);
 if(preview)box.append(el('p','미리보기에서는 탈퇴할 수 없습니다.'));
 root.append(box);return box;
}
