import {getFirestore} from 'firebase/firestore';
import {GoogleAuthProvider,onAuthStateChanged,signInWithPopup} from 'firebase/auth';
import {firebaseApp} from './flix-firebase-client.mjs';
import {hasAdminAccess,sharedSiteSession,signOutSiteSessions} from './flix-admin-session.mjs';
import {readPublicCatalog} from './flix-public-cloud.mjs';
import {questionStore} from './flix-question-store.mjs';
import {mountQuestions} from './flix-questions.mjs';
const root=document.getElementById('talk'),params=new URLSearchParams(location.search),review=params.get('review')==='1';
try{
 const base=await firebaseApp(),{app,auth}=await sharedSiteSession(base),db=getFirestore(app);
 const google=user=>user&&!user.isAnonymous&&user.providerData.some(p=>p.providerId==='google.com')?user:null;
 // The administrator may use an email account, so review access is checked separately.
 const read=async user=>{
  if(!user||user.isAnonymous)return null;
  const admin=review&&await hasAdminAccess(db,user,await user.getIdTokenResult()).catch(()=>false);
  return google(user)||admin?{uid:user.uid,admin}:null;
 };
 let applied,pending=Promise.resolve();
 const apply=user=>{const key=user?.uid||null;if(key===applied)return pending;applied=key;pending=read(user).then(next=>view.setUser(next));return pending};
 const view=mountQuestions(root,{store:questionStore(db,()=>google(auth.currentUser)?.uid||null),works:readPublicCatalog,channel:params.get('c')||'',review,
  signIn:async()=>{const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});const {user}=await signInWithPopup(auth,provider);await apply(user)},
  signOut:()=>signOutSiteSessions(base)});
 onAuthStateChanged(auth,user=>void apply(user));
}catch{root.textContent='연결하지 못했습니다. 잠시 후 새로고침해 주세요.'}
