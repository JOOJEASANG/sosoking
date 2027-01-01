const KEY='sosoking.flix.policyConsent',VERSION='2026-11-30-v1';
const dialog=document.getElementById('viewerConsent');
const accept=document.getElementById('viewerConsentAccept');
const allow=document.getElementById('viewerConsentAllow');
const status=document.getElementById('viewerConsentStatus');
// Listed by scripts/build.mjs: every module the viewer needs.
const MODULES=[];
let agreed=false;
try{agreed=localStorage.getItem(KEY)===VERSION}catch{}
let started=false;

// After consent, open the connections and fetch all modules together instead of one import level at a time.
function prepare(){
 const add=(rel,href,cors)=>{const link=document.createElement('link');link.rel=rel;link.href=href;if(cors)link.crossOrigin='';document.head.append(link)};
 add('preconnect','https://firestore.googleapis.com',true);add('preconnect','https://i.ytimg.com');
 for(const href of MODULES)add('modulepreload',href);
 void import('/first-data.js').catch(()=>{});
}

async function start(){
 if(started)return;
 started=true;
 prepare();
 try{
  await import('/flix.js?v=reviewadmin20261211');
 }catch{
  status.textContent='서비스를 시작하지 못했습니다. 새로고침 후 다시 시도하세요.';
  // Failed module imports can be retained for this document. A user-requested
  // reload starts a new document and allows a failed module to be fetched again.
  allow.hidden=true;
  accept.textContent='새로고침 후 다시 시도';
  accept.disabled=false;
  accept.onclick=()=>location.reload();
  if(!dialog.open)dialog.showModal();
  return;
 }
 if(dialog.open)dialog.close();
 document.removeEventListener('click',keepPress,true);
 pressed?.click();
 // Optional member UI must never prevent guest playback from starting.
 void import('/member-profile.js?v=reviewadmin20261211').catch(()=>{
  const account=document.getElementById('memberAccount');
  document.getElementById('memberLabel').textContent='로그인 다시 연결';
  account.setAttribute('aria-label','새로고침하여 로그인 다시 연결');
  account.title='로그인을 다시 연결하려면 새로고침하세요. 영상은 계속 시청할 수 있습니다.';
  account.onclick=()=>location.reload();
 });
}
const choose=statistics=>{
 try{
  localStorage.setItem(KEY,VERSION);
  // Statistics run only for a visitor who pressed the button that allows them.
  if(statistics){localStorage.setItem('sosoking.flix.analyticsConsent','true');localStorage.setItem('sosoking.flix.analyticsScope','"visits1"')}
  else{localStorage.removeItem('sosoking.flix.analyticsConsent');localStorage.removeItem('sosoking.flix.analyticsScope')}
 }catch{}
 accept.disabled=allow.disabled=true;
 status.textContent='서비스 연결 중…';
 void start();
};
allow.onclick=()=>choose(true);
accept.onclick=()=>choose(false);
dialog.addEventListener('cancel',event=>event.preventDefault());
// A menu pressed while the page is still loading opens as soon as it is ready.
let pressed=null;
const keepPress=event=>{pressed=event.target.closest('[data-tab]')||pressed};
document.addEventListener('click',keepPress,true);
if(agreed)void start();else dialog.showModal();
