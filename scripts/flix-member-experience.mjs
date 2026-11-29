import {doc,getDocFromServer,runTransaction,setDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
import {cleanLibrary,ratingDelta} from '../public/flix/experience-core.js';
export function memberExperience(auth,db){
 const user=()=>{const u=auth.currentUser;if(!u||u.isAnonymous||!u.providerData.some(p=>p.providerId==='google.com'))throw Error('Google 로그인이 필요합니다.');return u.uid};
 const library=uid=>doc(db,'flixMemberLibrary',uid);
 const refs=(id,uid)=>{if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id))throw Error('작품 ID 오류');return [doc(db,'flixWorkRatings',id),doc(db,'flixWorkRatings',id,'votes',uid)]};
 return {
 async saveLibrary(value){const uid=user(),json=JSON.stringify(cleanLibrary(value));if(new TextEncoder().encode(json).length>200000)throw Error('기록 저장 한도 초과');await setDoc(library(uid),{json,updatedAt:serverTimestamp()});if(user()!==uid)throw Error('로그인 변경');},
 async loadLibrary(){const uid=user(),snap=await getDocFromServer(library(uid));if(user()!==uid)throw Error('로그인 변경');return snap.exists()?cleanLibrary(JSON.parse(snap.data().json)):null},
 async deleteLibrary(){const uid=user();await deleteDoc(library(uid));if(user()!==uid)throw Error('로그인 변경')},
 async readRating(id){const uid=user(),[a,v]=refs(id,uid),[agg,vote]=await Promise.all([getDocFromServer(a),getDocFromServer(v)]);if(user()!==uid)throw Error('로그인 변경');return {count:agg.data()?.count||0,total:agg.data()?.total||0,score:vote.data()?.score||0}},
 async rateWork(id,score){const uid=user(),[a,v]=refs(id,uid);if(!Number.isInteger(score)||score<0||score>5)throw Error('평점 선택 오류');const result=await runTransaction(db,async tx=>{if(user()!==uid)throw Error('로그인 변경');const [agg,vote]=await Promise.all([tx.get(a),tx.get(v)]),old=vote.data()?.score||0,next=ratingDelta(agg.data()||{count:0,total:0},old,score);if(old!==score){tx.set(v,{score,updatedAt:serverTimestamp()});tx.set(a,{...next,updatedAt:serverTimestamp()})}return {...next,score}});if(user()!==uid)throw Error('로그인 변경');return result}
 }
}
