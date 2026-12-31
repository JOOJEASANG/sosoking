import {doc,getDocFromServer,runTransaction,setDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
import {cleanLibrary,ratingDelta,ratingParts,ratingTotals,validVote,voteParts} from '../public/flix/experience-core.js';
export function memberExperience(auth,db){
 const user=()=>{const u=auth.currentUser;if(!u||u.isAnonymous||!u.providerData.some(p=>p.providerId==='google.com'))throw Error('Google 로그인이 필요합니다.');return u.uid};
 const library=uid=>doc(db,'flixMemberLibrary',uid);
 const refs=(id,uid)=>{if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id))throw Error('작품 ID 오류');return [doc(db,'flixWorkRatings',id),doc(db,'flixWorkRatings',id,'votes',uid)]};
 return {
 async saveLibrary(value){const uid=user(),json=JSON.stringify(cleanLibrary(value));if(new TextEncoder().encode(json).length>200000)throw Error('기록 저장 한도 초과');await setDoc(library(uid),{json,updatedAt:serverTimestamp()});if(user()!==uid)throw Error('로그인 변경');},
 async loadLibrary(){const uid=user(),snap=await getDocFromServer(library(uid));if(user()!==uid)throw Error('로그인 변경');return snap.exists()?cleanLibrary(JSON.parse(snap.data().json)):null},
 async deleteLibrary(){const uid=user();await deleteDoc(library(uid));if(user()!==uid)throw Error('로그인 변경')},
 async readRating(id){const uid=user(),[a,v]=refs(id,uid),[agg,vote]=await Promise.all([getDocFromServer(a),getDocFromServer(v)]);if(user()!==uid)throw Error('로그인 변경');return {...ratingTotals(agg.data()),mine:voteParts(vote.data())}},
 async rateWork(id,mine){
  const uid=user(),[a,v]=refs(id,uid);if(!validVote(mine))throw Error('평점 선택 오류');
  const result=await runTransaction(db,async tx=>{
   if(user()!==uid)throw Error('로그인 변경');
   const [agg,vote]=await Promise.all([tx.get(a),tx.get(v)]),old=voteParts(vote.data()),next=ratingDelta(ratingTotals(agg.data()),old,mine);
   if(Object.keys(ratingParts).some(k=>old[k]!==mine[k])){tx.set(v,{...voteParts(mine),updatedAt:serverTimestamp()});tx.set(a,{...next,updatedAt:serverTimestamp()})}
   return {...next,mine:voteParts(mine)};
  });
  if(user()!==uid)throw Error('로그인 변경');return result;
 }
 }
}
