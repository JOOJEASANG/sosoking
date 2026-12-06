// Consent-only Google social sign-in. No additional member profile or OAuth token is persisted.
export const readScope='https://www.googleapis.com/auth/youtube.readonly';
export const validChannel=id=>typeof id==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(id);
export class ConsentError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new ConsentError(status,message)};
const registeredName=row=>typeof row?.name==='string'?row.name.slice(0,120):'';
export async function verifiedChannels(token,clientId,request=fetch,googleSubjects){
 if(typeof token!=='string'||token.length<20||token.length>4096||!/^[A-Za-z0-9._~+/-]+=*$/.test(token))fail(401,'YouTube 인증을 다시 진행하세요.');
 if(!clientId)fail(503,'자동 인증 설정이 필요합니다.');
 const headers={Authorization:'Bearer '+token};
 // Google's token introspection verifies that the token belongs to this OAuth client.
 const info=await request('https://oauth2.googleapis.com/tokeninfo',{method:'POST',headers,signal:AbortSignal.timeout(10000)});
 if(!info.ok)fail(401,'YouTube 인증이 만료되었습니다.');
 const data=await info.json();
 if(data.aud!==clientId||(data.azp&&data.azp!==clientId)||Number(data.expires_in)<=0||!Number.isFinite(Number(data.expires_in))||!String(data.scope||'').split(/\s+/).includes(readScope))fail(403,'소소킹의 YouTube 읽기 전용 권한을 확인하세요.');
 if(!Array.isArray(googleSubjects)||!googleSubjects.length)fail(401,'Google 소셜 로그인이 필요합니다.');
 const identity=await request('https://openidconnect.googleapis.com/v1/userinfo',{headers,signal:AbortSignal.timeout(10000)});
 if(!identity.ok)fail(403,'Google 로그인 계정을 확인할 수 없습니다.');
 const subject=(await identity.json()).sub;
 if(typeof subject!=='string'||!googleSubjects.includes(subject))fail(403,'로그인 계정과 YouTube 인증 계정이 다릅니다.');
 const result=await request('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true&maxResults=50',{headers,signal:AbortSignal.timeout(10000)});
 if(!result.ok)fail(403,'YouTube 채널을 확인할 수 없습니다. 해당 채널 계정으로 다시 인증하세요.');
 const channels=await result.json();
 return [...new Set((Array.isArray(channels.items)?channels.items:[]).map(row=>row.id).filter(validChannel))];
}
export function validateDecision(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||!['inspect','agreed','withdrawn'].includes(input.action)||Object.keys(input).some(k=>!['action','channelId','termsVersion','confirmed'].includes(k)))fail(400,'요청을 확인하세요.');
 if(input.channelId!==undefined&&input.channelId!==''&&!validChannel(input.channelId))fail(400,'채널 ID를 확인하세요.');
 if(input.action!=='inspect'&&(!validChannel(input.channelId)||input.termsVersion!==1||input.confirmed!==true))fail(400,'대상 채널과 동의 내용을 직접 확인하세요.');
 return input;
}
export function nextConsent(old,channel,id,action,timestamp){
 if(old?.state===action)return null; // repeated explicit actions are idempotent
 if(action==='agreed'&&old?.state==='withdrawn'&&!old.processedAt)fail(409,'이전 공개 중단 처리 완료 후 다시 동의할 수 있습니다.');
 // Preserve legacy creator identity when present. A channel-only decision is
 // not a studio membership and never grants a studio role.
 const uid=old?.uid||channel.ownerUid||'channel:'+id;
 return {channelId:id,uid,name:registeredName(channel),state:action,termsVersion:1,agreedAt:action==='agreed'?timestamp():old?.agreedAt||null,updatedAt:timestamp(),processedAt:null};
}
const summary=(id,channel,old)=>({id,name:registeredName(channel),state:old?.state||'unconfirmed',processed:!!old?.processedAt});
export async function processCreatorDecision({input,token,firebaseToken,verifyFirebase,clientId,db,timestamp,request=fetch,now=()=>Date.now()}){
 const {action,channelId}=validateDecision(input);
 if(typeof firebaseToken!=='string'||firebaseToken.length<20||firebaseToken.length>8192||typeof verifyFirebase!=='function')fail(401,'Google 소셜 로그인이 필요합니다.');
 let identity;try{identity=await verifyFirebase(firebaseToken)}catch{fail(401,'Google 로그인 인증을 다시 진행하세요.')}
 const subjects=identity?.firebase?.identities?.['google.com'],age=now()/1000-identity?.auth_time;
 if(identity?.firebase?.sign_in_provider!=='google.com'||identity.email_verified!==true||!identity.uid||!Array.isArray(subjects)||!subjects.length||!Number.isFinite(age)||age< -60||age>600)fail(401,'최근 Google 로그인 인증이 필요합니다. 다시 로그인하세요.');
 const verified=await verifiedChannels(token,clientId,request,subjects);
 if(channelId&&!verified.includes(channelId))fail(403,'안내받은 채널과 인증한 YouTube 채널이 다릅니다. 해당 채널 계정으로 다시 인증하세요.');
 const ids=channelId?[channelId]:verified.slice(0,50);
 if(!ids.length)fail(403,'인증한 YouTube 계정에서 채널을 확인할 수 없습니다.');
 if(action==='inspect'){
  const rows=await Promise.all(ids.map(async id=>{
   const channel=await db.doc('flixCreatorChannels/'+id).get();
   if(!channel.exists)return null;
   const old=await db.doc('flixCreatorConsent/'+id).get();
   return summary(id,channel.data(),old.data());
  }));
  const channels=rows.filter(Boolean);if(!channels.length)fail(404,'소소킹에 등록된 채널을 찾지 못했습니다. 운영자에게 문의해 주세요.');
  return {channels};
 }
 return db.runTransaction(async tx=>{
  const channelRef=db.doc('flixCreatorChannels/'+channelId),consentRef=db.doc('flixCreatorConsent/'+channelId);
  const [channel,consent]=await Promise.all([tx.get(channelRef),tx.get(consentRef)]);
  if(!channel.exists)fail(404,'등록된 채널이 아닙니다.');
  const row=nextConsent(consent.data(),channel.data(),channelId,action,timestamp);
  if(row)tx.set(consentRef,row);
  return {channel:summary(channelId,channel.data(),row||consent.data())};
 });
}
