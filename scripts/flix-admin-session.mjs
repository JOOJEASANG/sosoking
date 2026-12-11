import {initializeApp,getApps} from 'firebase/app';
import {getAuth,setPersistence,browserLocalPersistence,signOut} from 'firebase/auth';
import {doc,getDocFromServer} from 'firebase/firestore';
export function memberApp(base){return getApps().find(a=>a.name==='sosoking-member')||initializeApp(base.options,'sosoking-member')}
export async function hasAdminAccess(db,user,token){
 if(!user||user.isAnonymous)return false;
 const refs=[doc(db,'admins',user.uid),doc(db,'flixAdmins',user.uid)];
 const email=token.claims.email;
 if(token.claims.email_verified===true&&typeof email==='string'&&email&&!email.includes('/'))refs.push(doc(db,'admins',email));
 const markers=await Promise.all(refs.map(ref=>getDocFromServer(ref)));
 return markers.some(s=>s.exists()&&s.data().enabled!==false);
}
// Use one persisted interactive account on viewer and both administrator pages.
export async function sharedSiteSession(base){
 const app=memberApp(base),auth=getAuth(app),legacy=getAuth(base);
 await Promise.all([auth.authStateReady(),legacy.authStateReady()]);
 // Retain the previous administrator session in this tab until logout.
 // New sign-ins always use the named account; anonymous service auth is never selected.
 if(!auth.currentUser&&legacy.currentUser&&!legacy.currentUser.isAnonymous)return {app:base,auth:legacy};
 await setPersistence(auth,browserLocalPersistence);
 return {app,auth};
}
export async function signOutSiteSessions(base){
 const accounts=[getAuth(memberApp(base)),getAuth(base)];
 await Promise.all(accounts.map(a=>a.authStateReady()));
 await Promise.all(accounts.filter(a=>a.currentUser&&!a.currentUser.isAnonymous).map(a=>signOut(a)));
}
