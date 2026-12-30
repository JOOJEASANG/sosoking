import {getMessaging} from 'firebase-admin/messaging';
import {creatorNews} from './flix-creator-news-core.mjs';
import {dayOf} from './flix-stats-core.mjs';
/** Tells registered creators that answers arrived. The payload carries a count only. */
export async function dispatchCreatorNews(db,{send=x=>getMessaging().send(x)}={}){
 if(process.env.FLIX_PUSH_ENABLED!=='true')return;
 const cursorRef=db.doc('flixAutomation/creatorPushState'),cursor=(await cursorRef.get()).data()?.cursor||'';
 let q=db.collection('flixCreatorPushSubscriptions').orderBy('__name__').limit(50);if(cursor)q=q.startAfter(cursor);
 const page=await q.get();
 for(const sub of page.docs){try{
  const data=sub.data(),uid=sub.id;
  if(typeof data.token!=='string'||data.token.length<20||data.token.length>4096||!data.updatedAt?.toMillis)continue;
  const stateRef=db.doc('flixCreatorPushState/'+uid),prior=(await stateRef.get()).data(),since=prior?.registeredAt===data.updatedAt.toMillis()?prior.at:data.updatedAt.toMillis();
  const one=async name=>(await db.doc(name+'/'+uid).get()).data();
  const rows=async(field,value)=>(await db.collection('flixStudioRequests').where(field,'==',value).orderBy('__name__').limit(300).get()).docs.map(d=>d.data());
  // Three applications a day at most, so the last hundred days always fit in one page.
  const works=async()=>(await db.collection('flixCreatorWorks').where('uid','==',uid).orderBy('__name__').startAt(uid+'_'+(dayOf()-99)+'_1').limit(300).get()).docs.map(d=>d.data());
  const [role,claim]=await Promise.all([one('flixCreatorRoles'),one('flixCreatorClaims')]);
  // A closed studio still hears about its own channel verification, nothing else.
  const [requests,inbox,registered,review,feedback]=role?.enabled?await Promise.all([rows('uid',uid),rows('inbox',role.channelId),works(),one('flixCreatorReviews'),one('flixCreatorFeedback')]):[];
  const news=creatorNews({claim,requests,inbox,works:registered,review,feedback},since);
  if(!news.length)continue;
  const current=await sub.ref.get();if(!current.exists||current.data().token!==data.token)continue;
  await send({token:data.token,data:{kind:'sosoking-creator-news',count:String(Math.min(news.length,999))},webpush:{headers:{TTL:'86400',Urgency:'normal'}}});
  await stateRef.set({registeredAt:data.updatedAt.toMillis(),at:news[0].at});
 }catch(e){
  console.log('Creator answer notification skipped:',String(e.code||'delivery failed').slice(0,100));
  if(['messaging/registration-token-not-registered','messaging/invalid-registration-token'].includes(e.code))await db.runTransaction(async tx=>{const now=await tx.get(sub.ref);if(now.exists&&now.data().token===sub.data().token)tx.delete(sub.ref)});
 }}
 const next=page.size<50?'':page.docs.at(-1).id;if(next!==cursor)await cursorRef.set({cursor:next});
}
