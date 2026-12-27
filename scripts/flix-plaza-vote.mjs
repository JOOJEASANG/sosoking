// Loaded only when a visitor votes, so reading the plaza stays light.
import {initializeApp,getApps} from 'firebase/app';
import {getAuth,setPersistence,browserLocalPersistence,signInAnonymously} from 'firebase/auth';
import {getFirestore,doc,runTransaction,serverTimestamp} from 'firebase/firestore';
import {firebaseApp} from './flix-firebase-client.mjs';
import {castVote,dayOf,monthOf} from './flix-plaza-core.mjs';

export async function saveVote(db,uid,workId,now=Date.now()){
 const month=monthOf(now),tally=doc(db,'flixPublic','plaza-'+month),ballot=doc(db,'flixPlazaVotes',month+'_'+uid);
 return runTransaction(db,async tx=>{
  const [total,mine]=await Promise.all([tx.get(tally),tx.get(ballot)]),before=mine.data()?.workId||'',counts=total.data()?.counts||{};
  // The same choice from another tab is already counted.
  if(before===workId)return {month,counts};
  const next=castVote(counts,before,workId),updatedAt=serverTimestamp();
  tx.set(tally,{counts:next,updatedAt});tx.set(ballot,{workId,day:dayOf(now),updatedAt});
  return {month,counts:next};
 });
}
export async function vote(workId){
 // The same anonymous identity as recommendations; no profile is created.
 const base=await firebaseApp(),app=getApps().find(a=>a.name==='sosoking-intake')||initializeApp(base.options,'sosoking-intake'),auth=getAuth(app);
 await setPersistence(auth,browserLocalPersistence);await auth.authStateReady();
 const user=auth.currentUser?.isAnonymous?auth.currentUser:(await signInAnonymously(auth)).user;
 return saveVote(getFirestore(app),user.uid,workId);
}
