import {collection,doc,documentId,getDocFromServer,getDocsFromServer,limit,orderBy,query,runTransaction,serverTimestamp,setDoc,startAfter,updateDoc,where,writeBatch} from 'firebase/firestore';
import {channelPattern,dayOf,DAILY,PAGE,questionId,questionInput,voteChange} from './flix-question-core.mjs';
const rows=snap=>snap.docs.map(d=>({id:d.id,...d.data()}));
const chars='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
const randomPart=()=>[...crypto.getRandomValues(new Uint8Array(20))].map(n=>chars[n%chars.length]).join('');
// getUid returns the signed-in Google account, or null for a visitor.
export function questionStore(db,getUid){
 const ref=(name,id)=>doc(db,name,id),questions=collection(db,'flixQuestions');
 const member=()=>{const uid=getUid();if(!uid)throw Error('Google 로그인이 필요합니다.');return uid};
 return {
  async boards(){return rows(await getDocsFromServer(query(collection(db,'flixQuestionBoards'),where('open','==',true),limit(50))))},
  async board(channelId){if(!channelPattern.test(channelId))return null;const snap=await getDocFromServer(ref('flixQuestionBoards',channelId));return snap.exists()?{id:snap.id,...snap.data()}:null},
  async list(channelId,after){
   const found=rows(await getDocsFromServer(query(questions,where('channelId','==',channelId),where('visible','==',true),orderBy(documentId()),...(after?[startAfter(after)]:[]),limit(PAGE+1))));
   return {items:found.slice(0,PAGE),more:found.length>PAGE};
  },
  async mine(){return new Set((await getDocsFromServer(query(collection(db,'flixQuestionOwners'),where('uid','==',member()),limit(50)))).docs.map(d=>d.id))},
  async role(){const snap=await getDocFromServer(ref('flixCreatorRoles',member())),d=snap.data();return d?.enabled?{channelId:d.channelId,name:d.name}:null},
  async setBoard(channelId,name,open){await setDoc(ref('flixQuestionBoards',channelId),{open,name,updatedAt:serverTimestamp()})},
  async ask(channelId,workId,input){
   const uid=member(),{nick,text}=questionInput(input),now=Date.now(),id=questionId(now,randomPart()),slot=ref('flixQuestionSlots',uid);
   await runTransaction(db,async tx=>{
    const old=(await tx.get(slot)).data(),day=dayOf(now),count=old?.day===day?old.count+1:1;
    if(count>DAILY)throw Error('질문은 하루에 '+DAILY+'개까지 남길 수 있습니다.');
    if(old&&now-old.at.toMillis()<30000)throw Error('잠시 후 다시 남겨 주세요.');
    tx.set(slot,{id,day,count,at:serverTimestamp()});
    tx.set(ref('flixQuestionOwners',id),{uid,createdAt:serverTimestamp()});
    tx.set(ref('flixQuestions',id),{channelId,workId,nick,text,answer:'',answeredAt:null,visible:true,review:false,cleared:false,likes:0,reports:0,createdAt:serverTimestamp()});
   });
   return id;
  },
  async vote(id,kind){
   const uid=member(),target=ref('flixQuestions',id),own=ref('flixQuestionVotes',id+'_'+uid);
   return runTransaction(db,async tx=>{
    const [question,vote]=await Promise.all([tx.get(target),tx.get(own)]);
    if(!question.exists())throw Error('삭제된 질문입니다.');
    const next=voteChange(question.data(),vote.data(),kind);
    tx.set(own,{...next.vote,day:dayOf(Date.now()),updatedAt:serverTimestamp()});tx.update(target,next.question);
    return {...next.question,like:next.vote.like};
   });
  },
  async answer(id,text){const answer=String(text).trim();if(answer.length>500)throw Error('답변은 500자까지 쓸 수 있습니다.');await updateDoc(ref('flixQuestions',id),{answer,answeredAt:answer?serverTimestamp():null});return answer},
  async hide(id){await updateDoc(ref('flixQuestions',id),{visible:false})},
  async remove(id){const batch=writeBatch(db);batch.delete(ref('flixQuestions',id));batch.delete(ref('flixQuestionOwners',id));await batch.commit()},
  async reported(){return rows(await getDocsFromServer(query(questions,where('review','==',true),limit(50))))},
  async review(id,visible){await updateDoc(ref('flixQuestions',id),{visible,review:false,cleared:visible})}
 };
}
