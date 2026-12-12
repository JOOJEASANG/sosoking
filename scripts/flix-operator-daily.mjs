import {FieldValue,Timestamp} from 'firebase-admin/firestore';
import {getMessaging} from 'firebase-admin/messaging';
import {healthSummary} from './flix-operations-core.mjs';

const DAY=86400000;
export function dailyPlan(now,last={}){
 const kst=new Date(now+9*3600000),day=kst.toISOString().slice(0,10);
 return {day,due:kst.getUTCHours()>=9&&last.day!==day,cutoff:now-30*DAY};
}
export function digest(items,report,pending){
 const episodes=JSON.parse(report?.episodeUpdates||'[]');
 const health=healthSummary(items,JSON.parse(report?.health||'[]'));
 const limited=health.reduce((n,w)=>n+w.limited.length,0);
 return {kind:'sosoking-admin-daily',episodes:String(episodes.length),limited:String(limited),pending:String(pending)};
}
export async function runDaily(db,authorized,now=Date.now()){
 const status=db.doc('flixAutomation/operationsDaily');
 if(!dailyPlan(now).due)return;
 const prior=(await status.get()).data()||{};
 const {day,due,cutoff}=dailyPlan(now,prior);
 if(!due)return true;
 const archive=db.collection('flixOperations');
 const old=await archive.where('createdAt','<',Timestamp.fromMillis(cutoff)).limit(100).get();
 if(old.size){
  const batch=db.batch();for(const d of old.docs)batch.delete(d.ref);
  await batch.commit();
  if(old.size===100)return;
 }
 const data=(await db.doc('flixPublic/catalog').get()).data();
 if(!data?.revision||!data.json)return;
 const items=JSON.parse(data.json);
 const stamp=()=>FieldValue.serverTimestamp();
 const claimed=await db.runTransaction(async tx=>{
  const last=(await tx.get(status)).data()||{};
  if(last.day===day)return false;
  if(last.revision!==data.revision)tx.set(archive.doc('day-'+day),{kind:'daily',revision:data.revision,json:data.json,createdAt:stamp()});
  tx.set(status,{day,revision:data.revision,checkedAt:stamp()});return true;
 });
 if(!claimed||process.env.FLIX_PUSH_ENABLED!=='true')return true;
 const users=await db.collection('flixAdminPushSubscriptions').limit(10).get();
 let payload;
 for(const user of users.docs){
  if(!await authorized(user.id))continue;
  const pref=db.doc('flixDailyOptIn/'+user.id);
  if(!(await pref.get()).data()?.enabled)continue;
  if(!payload){
   const [report,waiting]=await Promise.all([db.doc('flixAutomation/report').get(),db.collection('flixSubmissions').where('status','==','pending').count().get()]);
   payload=digest(items,report.data(),waiting.data().count);
  }
  const current=(await user.ref.get()).data();
  if(!current?.token||current.token!==user.data().token||!(await pref.get()).data()?.enabled||!await authorized(user.id))continue;
  try{await getMessaging().send({token:current.token,data:payload,webpush:{headers:{TTL:'14400'}}})}
  catch(e){console.warn('Daily summary delivery failed',e.code||'error')}
 }
 return true;
}
