import {getMessaging} from 'firebase-admin/messaging';
import {FieldPath} from 'firebase-admin/firestore';
import {alertKinds,shouldNotifyCreator} from './flix-admin-alert-core.mjs';
// Rights reports gain updatedAt only when the worker has processed them. Replies are written by the worker itself.
const workerKinds={...alertKinds,rights:['flixSubmissions'],replies:['flixCreatorReplies']};
// Read only new/changed records since this device enrolled; cap batches and resume.
export async function dispatchAdminAlerts(db,authorizedOwner,{send=x=>getMessaging().send(x)}={}){
 if(process.env.FLIX_PUSH_ENABLED!=='true')return;
 const subscribers=await db.collection('flixAdminPushSubscriptions').limit(10).get();
 for(const sub of subscribers.docs){try{
 const data=sub.data();if(typeof data.token!=='string'||data.token.length<20||data.token.length>4096||!data.updatedAt?.toMillis)continue;
 if(!await authorizedOwner(sub.id))continue;
 const stateRef=db.doc('flixAdminPushState/'+sub.id),prior=(await stateRef.get()).data(),cursors=prior?.registeredAt?.isEqual(data.updatedAt)?prior.cursors||{}:{};let changed=false,count=0;const next={...cursors};
 for(const [kind,[name]] of Object.entries(workerKinds)){const cursor=cursors[kind];let q=db.collection(name).orderBy('updatedAt').orderBy(FieldPath.documentId());q=cursor?q.startAfter(cursor.at,cursor.id):q.where('updatedAt','>',data.updatedAt);const rows=await q.limit(30).get();for(const d of rows.docs){const row=d.data(),review=kind==='profiles'?(await db.doc('flixCreatorReviews/'+d.id).get()).data():null;if(shouldNotifyCreator(kind,row,review)||(kind==='consent'&&row.state==='withdrawn'&&row.processedAt))count++;next[kind]={at:row.updatedAt,id:d.id};changed=true}}
 if(!changed)continue;
 // Recheck enrollment and access before sending; no personal data in the push payload.
 const fresh=await sub.ref.get();if(!fresh.exists||!fresh.data().updatedAt.isEqual(data.updatedAt)||fresh.data().token!==data.token||!await authorizedOwner(sub.id))continue;
 if(count)await send({token:data.token,data:{kind:'sosoking-admin-creator',count:String(Math.min(count,999))},webpush:{headers:{TTL:'3600',Urgency:'normal'}}});
 await db.runTransaction(async tx=>{const current=await tx.get(sub.ref);if(current.exists&&current.data().updatedAt.isEqual(data.updatedAt)&&current.data().token===data.token)tx.set(stateRef,{registeredAt:data.updatedAt,cursors:next})});
 }catch(e){console.log('Creator notification skipped:',String(e.code||'delivery failed').slice(0,100));if(['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(e.code))await db.runTransaction(async tx=>{const current=await tx.get(sub.ref);if(current.exists&&current.data().updatedAt.isEqual(sub.data().updatedAt))tx.delete(sub.ref)})}}
}
