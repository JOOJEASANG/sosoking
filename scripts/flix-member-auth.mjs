import {memberExperience} from './flix-member-experience.mjs';
import {sharedSiteSession,signOutSiteSessions,hasAdminAccess} from './flix-admin-session.mjs';
import {GoogleAuthProvider,onAuthStateChanged,signInWithPopup} from 'firebase/auth';
import {firebaseApp} from './flix-firebase-client.mjs';
import {doc,getDocFromServer,getFirestore} from 'firebase/firestore';
import {creatorBadge} from './flix-creator-badge.mjs';
export async function connectMember(onChange){
 const base=await firebaseApp();
 // Keep optional member authentication independent of anonymous statistics,
 // submissions and notifications. The administrator page may reuse this verified session.
 const {app,auth}=await sharedSiteSession(base);
 let epoch=0;const db=getFirestore(app);
 let check=null;function canEdit(user,token){if(check?.uid===user.uid)return check.promise;const promise=hasAdminAccess(db,user,token);const row={uid:user.uid,promise};check=row;promise.then(()=>{if(check===row)check=null},()=>{if(check===row)check=null});return promise}
 onAuthStateChanged(auth,async user=>{
  const version=++epoch;onChange(null);
  if(!user||user.isAnonymous)return;
  try{
   const token=await user.getIdTokenResult(),google=user.providerData.find(p=>p.providerId==='google.com');
   if(version!==epoch)return;
   const isGoogle=token.signInProvider==='google.com'&&!!google;
   const profile={name:google?.displayName||user.displayName||user.email||'회원',photo:google?.photoURL||user.photoURL||''};if(isGoogle)onChange(profile);
   // Only an approval recorded by the administrator makes someone a creator; the member cannot choose it.
   const [allowed,creator]=await Promise.all([canEdit(user,token).catch(()=>false),isGoogle?getDocFromServer(doc(db,'flixCreatorRoles',user.uid)).then(s=>creatorBadge(s.data())).catch(()=>null):null]);
   if(version!==epoch)return;if(allowed||creator)onChange({...profile,...(allowed?{admin:true}:{}),...(creator?{creator}:{})})
  }catch{if(version===epoch)onChange(null)}
 },()=>{epoch++;onChange(null)});
 return {...memberExperience(auth,db),async signIn(){const provider=new GoogleAuthProvider();provider.setCustomParameters({prompt:'select_account'});const {user}=await signInWithPopup(auth,provider);try{const token=await user.getIdTokenResult();return {admin:token.signInProvider==='google.com'&&await canEdit(user,token)&&auth.currentUser?.uid===user.uid}}catch{return {admin:false}}},async signOut(){await signOutSiteSessions(base)}};
}
