import {initializeApp,getApps} from 'firebase/app';
import {getAuth} from 'firebase/auth';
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
export async function existingMemberAdmin(base,dbFor){
 const app=memberApp(base),auth=getAuth(app);
 await auth.authStateReady();
 const user=auth.currentUser;if(!user||user.isAnonymous)return null;
 try{const token=await user.getIdTokenResult();if(token.signInProvider!=='google.com'||!await hasAdminAccess(dbFor(app),user,token)||auth.currentUser?.uid!==user.uid)return null;return {app,auth}}catch{return null}
}
