// Reads and writes of the works creators register themselves.
import {collection,doc,getDocFromServer,getDocsFromServer,query,where,orderBy,documentId,startAfter,limit,runTransaction,serverTimestamp,deleteDoc} from 'firebase/firestore';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {lookupLinks} from './flix-link-lookup.mjs';
import {adminPublicationWorks,newWorkRegistrationBudget} from './flix-approval-plan.mjs';
import {readChannelApprovalRecords,registeredLookupIds} from './flix-admin-lookup.mjs';
import {assertChannelPublicationAllowed,consentTermsVersion} from '../public/flix/creator-studio/channel-consent.js';
import {saveCatalog} from './flix-studio-requests.mjs';
import {WORKS,applySubmission,freeSlot,submissionFields} from './flix-creator-works-core.mjs';
import {dayOf} from './flix-stats-core.mjs';

/** The restricted public key of the site; one request answers up to fifty videos. */
async function youtubeKey(){
 const config=await fetch('/youtube-config.json',{cache:'no-store'}).then(r=>r.ok?r.json():null).catch(()=>null);
 if(!config?.publicApiKey?.trim())throw Error('유튜브 확인 설정을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.');
 return config.publicApiKey;
}
export const lookupVideos=async ids=>lookupLinks(ids.join(' '),{key:await youtubeKey()});
/** Fifty uploads of the creator's channel at a time, newest first. Registered ones are not looked up again. */
export async function channelUploads(channelId,{page='',registered=[]}={}){
 const found=await lookupLinks('https://www.youtube.com/channel/'+channelId+(page?'?sosokingPage='+encodeURIComponent(page):''),{key:await youtubeKey(),skipVideoIds:registered});
 return {items:found.items,next:found.nextPageToken||'',blocked:found.rejected.filter(r=>r.reason==='외부 재생 제한').length};
}
export async function ownSubmissions(db,uid){
 // The ids run oldest first, so a cap would hide the newest applications and today's used slots.
 const rows=[];let last=null,page;
 do{
  page=await getDocsFromServer(query(collection(db,WORKS),where('uid','==',uid),orderBy(documentId()),...(last?[startAfter(last)]:[]),limit(30)));
  rows.push(...page.docs.map(d=>({...d.data(),id:d.id})));last=page.docs.at(-1);
 }while(page.docs.length===30);
 return rows.sort((a,b)=>(b.createdAt?.toMillis?.()||0)-(a.createdAt?.toMillis?.()||0));
}
export const channelConsent=async(db,channelId)=>(await getDocFromServer(doc(db,'flixCreatorConsent',channelId))).data();
/** The consent the creator confirmed on the same screen is saved together with the first application. */
export async function sendSubmission({db,user,role,active},data,rows){
 if(!active())throw Error('로그인 계정을 확인해 주세요.');
 const id=freeSlot(user.uid,dayOf(),rows.map(r=>r.id)),episodes=data.kind==='episodes',consentRef=doc(db,'flixCreatorConsent',role.channelId);
 const fields=episodes?{title:data.title.slice(0,120),description:'',genre:'',form:data.form}:submissionFields(data);
 await runTransaction(db,async tx=>{
  const consent=(await tx.get(consentRef)).data();
  if(!active())throw Error('로그인 계정을 확인해 주세요.');
  if(consent?.state==='withdrawn')throw Error('작품 소개 동의를 철회한 상태입니다. 작품 소개 동의·철회에서 다시 동의한 뒤 신청해 주세요.');
  if(consent?.state!=='agreed')tx.set(consentRef,{channelId:role.channelId,uid:user.uid,name:role.name,state:'agreed',termsVersion:consentTermsVersion,agreedAt:serverTimestamp(),updatedAt:serverTimestamp(),processedAt:null});
  tx.set(doc(db,WORKS,id),{uid:user.uid,channelId:role.channelId,kind:data.kind,workId:episodes?data.workId:'',...fields,videos:data.ids.join(' '),state:'pending',reply:'',createdAt:serverTimestamp(),updatedAt:serverTimestamp()});
 });
}
export const cancelSubmission=(db,id)=>deleteDoc(doc(db,WORKS,id));

const changed='이미 처리했거나 제작자가 취소한 신청입니다. 목록을 새로고침하세요.';
/** The same checks as every other publication: consent, exclusions, the daily limit and the undo record. */
export async function publishSubmission({db,uid,active},submission,edits,lookup){
 const refused=await readChannelApprovalRecords(submission.channelId,['declined'],async(id,cursor,size)=>getDocsFromServer(query(collection(db,'flixWorkApprovals'),where('channelId','==',id),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(size))));
 const at=(name,id)=>doc(db,name,id),ref=at(WORKS,submission.id),cat=at('flixPublic','catalog'),budgetRef=at('flixAutomation','newWorkBudget');
 return runTransaction(db,async tx=>{
  const [fresh,snap,curation,account,manual,budget]=await Promise.all([ref,cat,at('flixAutomation','curation'),at('flixCreatorConsent',submission.channelId),at('flixCreatorOutreach',submission.channelId),budgetRef].map(r=>tx.get(r)));
  if(!active())throw Error('로그인이 변경되었습니다.');
  if(fresh.data()?.state!=='pending')throw Error(changed);
  if(!snap.exists())throw Error('운영 공개 목록을 확인할 수 없습니다.');
  const data=snap.data(),before=validateCatalog(JSON.parse(data.json)),settings=curation.data()||{},plan=applySubmission(before,{...fresh.data(),...edits},lookup);
  if(plan.items!==before){
   adminPublicationWorks(before,plan.items,lookup,{...settings,excluded:[...new Set([...(settings.excluded||[]),...registeredLookupIds([],refused)])]});
   await assertChannelPublicationAllowed(before,plan.items,async()=>['declined','withdrawn'].includes(manual.data()?.state)?{state:'withdrawn'}:account.data());
   const next=newWorkRegistrationBudget(before,plan.items,budget.data());
   if(next.added)tx.set(budgetRef,{day:next.day,used:next.used,updatedAt:serverTimestamp()});
   saveCatalog(tx,db,uid,cat,data,plan.items);
  }
  tx.set(ref,{state:'approved',workId:plan.workId,reply:'',updatedAt:serverTimestamp()},{merge:true});
  return plan;
 });
}
export async function declineSubmission({db,active},submission,reply){
 const text=reply.trim();if(!text)throw Error('제작자에게 보일 반려 이유를 써 주세요.');
 const ref=doc(db,WORKS,submission.id);
 await runTransaction(db,async tx=>{
  const fresh=await tx.get(ref);
  if(!active())throw Error('로그인이 변경되었습니다.');
  if(fresh.data()?.state!=='pending')throw Error(changed);
  tx.set(ref,{state:'declined',reply:text.slice(0,300),updatedAt:serverTimestamp()},{merge:true});
 });
}
