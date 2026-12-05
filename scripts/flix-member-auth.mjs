import {assertChannelPublicationAllowed} from '../public/flix/creator-studio/channel-consent.js';
import {memberExperience} from './flix-member-experience.mjs';
import {memberApp,hasAdminAccess} from './flix-admin-session.mjs';
import {getAuth,GoogleAuthProvider,onAuthStateChanged,signInWithPopup,signOut,setPersistence,browserLocalPersistence} from 'firebase/auth';
import {firebaseApp} from './flix-firebase-client.mjs';
import {getFirestore,doc,getDocFromServer,runTransaction,serverTimestamp} from 'firebase/firestore';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {editWorkPlan} from './flix-viewer-edit.mjs';
import {cachePublicValue,CATALOG_CACHE,RECOMMENDATIONS_CACHE} from '../public/flix/data-cache.js';
export async function connectMember(onChange){
 const base=await firebaseApp();
 // Keep optional member authentication independent of anonymous statistics,
 // submissions and notifications. The administrator page may reuse this verified session.
 const app=memberApp(base);
 const auth=getAuth(app);await setPersistence(auth,browserLocalPersistence);
 let epoch=0,adminUid=null;const db=getFirestore(app);
 let check=null;function canEdit(user,token){if(check?.uid===user.uid)return check.promise;const promise=hasAdminAccess(db,user,token);const row={uid:user.uid,promise};check=row;promise.then(()=>{if(check===row)check=null},()=>{if(check===row)check=null});return promise}
 function requireAdmin(){const u=auth.currentUser;if(!u||u.uid!==adminUid)throw Error('관리자 로그인 필요');return u.uid}
 onAuthStateChanged(auth,async user=>{
  const version=++epoch;adminUid=null;onChange(null);
  if(!user||user.isAnonymous)return;
  try{
   const token=await user.getIdTokenResult(),google=user.providerData.find(p=>p.providerId==='google.com');
   if(version!==epoch)return;
   if(token.signInProvider!=='google.com'||!google){onChange(null);return}
   const profile={name:google.displayName||user.displayName||'Google 회원',photo:google.photoURL||user.photoURL||''};onChange(profile);let allowed=false;try{allowed=await canEdit(user,token)}catch{}if(version!==epoch)return;if(allowed){adminUid=user.uid;onChange({...profile,admin:true})}
  }catch{if(version===epoch)onChange(null)}
 },()=>{epoch++;adminUid=null;onChange(null)});
 return {...memberExperience(auth,db),async signIn(){const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});const {user}=await signInWithPopup(auth,provider);try{const token=await user.getIdTokenResult();return {admin:token.signInProvider==='google.com'&&await canEdit(user,token)&&auth.currentUser?.uid===user.uid}}catch{return {admin:false}}},async signOut(){adminUid=null;await signOut(auth)},async readWork(id){const uid=requireAdmin(),snap=await getDocFromServer(doc(db,'flixPublic','catalog'));if(requireAdmin()!==uid)throw Error('로그인 변경');if(!snap.exists())throw Error('공개 목록을 먼저 관리자 페이지에서 저장해주세요.');const w=validateCatalog(JSON.parse(snap.data().json)).find(x=>x.id===id);if(!w)throw Error('작품이 삭제되었거나 목록이 변경되었습니다.');return w},async editWork(id,baseline,changes){const uid=requireAdmin();const result=await runTransaction(db,async tx=>{if(requireAdmin()!==uid)throw Error('로그인 변경');const ref=doc(db,'flixPublic','catalog'),cur=doc(db,'flixAutomation','curation');const [snap,settings]=await Promise.all([tx.get(ref),tx.get(cur)]);if(!snap.exists())throw Error('공개 목록 없음');const data=snap.data(),before=JSON.parse(data.json),p=editWorkPlan(before,id,baseline,changes,settings.data()),json=JSON.stringify(p.items);await assertChannelPublicationAllowed(before,p.items,async channel=>{const [account,manual]=await Promise.all([tx.get(doc(db,'flixCreatorConsent',channel)),tx.get(doc(db,'flixCreatorOutreach',channel))]);return ['declined','withdrawn'].includes(manual.data()?.state)?{state:'withdrawn'}:account.data()});if(new TextEncoder().encode(json).length>700000)throw Error('목록 저장 한도 초과');const revision=data.revision+1;tx.set(ref,{json,revision,updatedAt:serverTimestamp()});if(p.removed.length)tx.set(cur,{...p.settings,updatedAt:serverTimestamp()});tx.set(doc(db,'flixAutomation','catalogSignal'),{revision,updatedAt:serverTimestamp()});return p.items});if(requireAdmin()!==uid)throw Error('로그인 변경');cachePublicValue(CATALOG_CACHE,result);try{localStorage.removeItem(RECOMMENDATIONS_CACHE)}catch{}return result}};
}
