import {getAuth,onIdTokenChanged} from 'firebase/auth';
import {getFirestore} from 'firebase/firestore';
import {firebaseApp} from './flix-firebase-client.mjs';
import {existingMemberAdmin,hasAdminAccess} from './flix-admin-session.mjs';
import {mountPlanner} from '../public/flix/creator-studio/planner-ui.js';
const $=id=>document.getElementById(id), desktop=matchMedia('(min-width:1024px) and (hover:hover) and (pointer:fine)');
const gate=$('plannerGate'),workspace=$('plannerWorkspace'),status=$('gateStatus'),retry=$('gateRetry');
let auth=null,db=null,stop=null,activeUid=null,dispose=null,epoch=0,checking=false;
function lock(message,canRetry=false){activeUid=null;dispose?.();dispose=null;workspace.hidden=true;gate.hidden=false;status.textContent=message;retry.hidden=!canRetry}
async function verify(){
 const version=++epoch;
 if(!desktop.matches){lock('제작 준비 스튜디오는 PC 관리자 전용입니다. PC에서 이용하세요.');return}
 if(!auth){lock('관리자 로그인과 Firebase 연결을 먼저 확인하세요.',true);return}
 const user=auth.currentUser;
 if(!user||user.isAnonymous){lock('관리자 계정으로 로그인한 뒤 이용하세요.');return}
 if(activeUid!==user.uid)lock('관리자 권한을 확인하는 중입니다.');
 try{const token=await user.getIdTokenResult();const allowed=await hasAdminAccess(db,user,token);
 if(version!==epoch)return;
 if(!desktop.matches||auth.currentUser?.uid!==user.uid||!allowed){lock('관리자 권한이 확인되지 않았습니다.',true);return}
 if(activeUid===user.uid&&dispose)return;
 activeUid=user.uid;
 dispose=mountPlanner({uid:user.uid,isAllowed:()=>desktop.matches&&activeUid===user.uid&&auth?.currentUser?.uid===user.uid});
 gate.hidden=true;workspace.hidden=false;
 }catch{if(version===epoch)lock('관리자 권한 또는 연결을 확인할 수 없습니다.',true)}
}
async function start(){
 if(checking)return;
 if(!desktop.matches){++epoch;lock('제작 준비 스튜디오는 PC 관리자 전용입니다. PC에서 이용하세요.');return}
 if(auth){await verify();return}
 checking=true;try{const base=await firebaseApp(),shared=await existingMemberAdmin(base,getFirestore);auth=shared?.auth||getAuth(base);db=getFirestore(shared?.app||base);await auth.authStateReady();stop?.();stop=onIdTokenChanged(auth,()=>void verify());await verify()}
 catch{lock('관리자 로그인 또는 Firebase 연결을 확인하세요.',true)}
 finally{checking=false}
}
desktop.addEventListener('change',()=>{if(!desktop.matches){++epoch;lock('제작 준비 스튜디오는 PC 관리자 전용입니다. PC에서 이용하세요.')}else void start()});
window.addEventListener('focus',()=>{if(desktop.matches)void start()});
retry.onclick=()=>void start();
const full=$('ppFullscreen');if(document.fullscreenEnabled){full.hidden=false;full.onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}catch{ $('saveStatus').textContent='브라우저 전체 화면 전환이 제한되었습니다.'}};document.addEventListener('fullscreenchange',()=>{full.textContent=document.fullscreenElement?'전체 화면 종료':'전체 화면'})}
void start();
