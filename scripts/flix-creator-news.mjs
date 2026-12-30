import {collection,query,where,orderBy,documentId,limit,startAfter,doc,getDocsFromServer,getDocFromServer,setDoc,deleteDoc,serverTimestamp} from 'firebase/firestore';
import {creatorNews} from './flix-creator-news-core.mjs';
import {ownSubmissions} from './flix-creator-works-store.mjs';
const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
const key=uid=>'sosoking.creator.seenNews.'+uid,recent=30*86400000,fresh=5*60000;
let cache=null;
const seen=uid=>{try{return Number(localStorage.getItem(key(uid)))||0}catch{return 0}};
export function markCreatorNews(uid,at){try{localStorage.setItem(key(uid),String(Math.max(at,seen(uid))))}catch{}}
async function records(db,uid,channel){
 // Requests are stored newest first, but an old one can be answered last, so every page is checked.
 const rows=async(field,value)=>{
  const list=[];let page,last;
  do{
   page=await getDocsFromServer(query(collection(db,'flixStudioRequests'),where(field,'==',value),orderBy(documentId()),...(last?[startAfter(last)]:[]),limit(30)));
   list.push(...page.docs.map(d=>d.data()));last=page.docs.at(-1);
  }while(page.size===30&&list.length<300);
  return list;
 };
 const one=async name=>(await getDocFromServer(doc(db,name,uid))).data();
 const [claim,requests,inbox,works,review,feedback]=await Promise.all([one('flixCreatorClaims'),rows('uid',uid),rows('inbox',channel),ownSubmissions(db,uid),one('flixCreatorReviews'),one('flixCreatorFeedback')]);
 return {claim,requests,inbox,works,review,feedback};
}
/** The studio reads its own answers at most once in five minutes, whichever tab is opened. */
export async function loadCreatorNews(db,uid,channel,now=Date.now()){
 if(cache?.uid!==uid||cache.channel!==channel||now-cache.at>fresh){const entry={uid,channel,at:now,data:records(db,uid,channel)};cache=entry;entry.data.catch(()=>{if(cache===entry)cache=null})}
 return creatorNews(await cache.data,seen(uid)||now-recent);
}
export function forgetCreatorNews(){cache=null}
export function showCreatorNews(root,nav,items,{href,onSeen,example=false}){
 document.getElementById('creatorNews')?.remove();nav.querySelector('.creator-news-count')?.remove();
 if(!items.length)return;
 const tabOf=address=>new URL(address,location.href).searchParams.get('tab')||'works',tab=[...nav.querySelectorAll('a')].find(a=>tabOf(a.href)===tabOf(href));
 if(tab){const n=el('b',items.length>9?'9+':String(items.length));n.className='creator-news-count';n.setAttribute('aria-label','새 답변 '+items.length+'건');tab.append(n)}
 const box=el('section');box.id='creatorNews';box.className='creator-news';
 const list=el('ul');for(const x of items.slice(0,5))list.append(el('li',new Date(x.at).toLocaleDateString('ko-KR',{month:'long',day:'numeric',timeZone:'Asia/Seoul'})+' · '+x.text));
 if(items.length>5)list.append(el('li','외 '+(items.length-5)+'건'));
 const open=el('a','답변 확인하기');open.href=href;
 const done=el('button','확인 완료');done.type='button';done.onclick=()=>{onSeen();showCreatorNews(root,nav,[],{})};
 const actions=el('div');actions.className='studio-actions';actions.append(open,done);
 box.append(el('h2',(example?'예시 · ':'')+'새 답변 '+items.length+'건'),list,actions);root.prepend(box);
}
/** Rendered only after the operator has configured web push for the site. */
export async function mountCreatorPush(parent,{db,app,uid,active}){
 let config=null;try{const r=await fetch('/push-config.json',{cache:'no-cache'});config=r.ok?await r.json():null}catch{}
 if(!active()||!config?.enabled||!config.vapidKey||!('Notification'in window)||!('serviceWorker'in navigator))return;
 const {isSupported,getMessaging,getToken}=await import('firebase/messaging');
 if(!await isSupported().catch(()=>false)||!active())return;
 const ref=doc(db,'flixCreatorPushSubscriptions',uid),registered=await getDocFromServer(ref).then(s=>s.exists()).catch(()=>null);
 if(!active()||registered===null)return;
 const box=el('section');box.className='creator-news creator-push';
 const message=el('p',registered?'답변 알림을 받고 있습니다. 마지막으로 등록한 기기 한 대로 보냅니다.':'신청이 승인되거나 답변이 달리면 이 기기로 알려드립니다. 확인 주기에 따라 몇 시간 늦을 수 있습니다.');message.setAttribute('role','status');
 const on=el('button','이 기기로 답변 알림 받기'),off=el('button','알림 끄기');on.type=off.type='button';off.hidden=!registered;
 const run=(b,work)=>async()=>{if(!active())return;on.disabled=off.disabled=true;try{message.textContent=await work()}catch(e){message.textContent=e?.name==='FirebaseError'||!e?.message?'알림 설정을 저장하지 못했습니다. 다시 시도해 주세요.':e.message}finally{on.disabled=off.disabled=false}};
 on.onclick=run(on,async()=>{
  if(await Notification.requestPermission()!=='granted')throw Error('브라우저 설정에서 알림을 허용해 주세요. 아이폰은 홈 화면에 추가한 뒤 이용할 수 있습니다.');
  await navigator.serviceWorker.register('/sw.js');
  const serviceWorkerRegistration=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('알림 서비스 준비 시간이 초과되었습니다.')),12000))]);
  const token=await getToken(getMessaging(app),{vapidKey:config.vapidKey,serviceWorkerRegistration});
  if(!active())return '';if(!token)throw Error('알림을 등록하지 못했습니다.');
  await setDoc(ref,{token,updatedAt:serverTimestamp()});off.hidden=false;return '이 기기로 답변을 알려드립니다.';
 });
 off.onclick=run(off,async()=>{await deleteDoc(ref);off.hidden=true;return '답변 알림을 껐습니다.'});
 const actions=el('div');actions.className='studio-actions';actions.append(on,off);
 box.append(el('h2','답변 알림'),message,actions);parent.append(box);
}
