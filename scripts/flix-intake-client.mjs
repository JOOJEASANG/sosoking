import {initializeApp,getApps} from 'firebase/app';
import {getAuth,setPersistence,browserLocalPersistence,signInAnonymously} from 'firebase/auth';
import {getFirestore,doc,runTransaction,serverTimestamp} from 'firebase/firestore';
import {firebaseApp} from './flix-firebase-client.mjs';
import {submissionVideoId} from '../public/flix/intake-core.js';
import {dayOf} from './flix-stats-core.mjs';
export async function submitWork(input,kind){return submitTarget({videoId:submissionVideoId(input)},kind)}
export async function submitRightsChannel(channelId){if(typeof channelId!=='string'||!/^UC[A-Za-z0-9_-]{22}$/.test(channelId))throw Error('대상 채널을 확인하세요.');return submitTarget({channelId},'report_rights')}
async function submitTarget(target,kind){if(!['suggestion','creator','report_missing','report_playback','report_metadata','report_wrong','report_rights'].includes(kind))throw Error('신청 유형 확인 필요');const base=await firebaseApp(),app=getApps().find(a=>a.name==='sosoking-intake')||initializeApp(base.options,'sosoking-intake'),auth=getAuth(app);await setPersistence(auth,browserLocalPersistence);await auth.authStateReady();const user=auth.currentUser?.isAnonymous?auth.currentUser:(await signInAnonymously(auth)).user;const db=getFirestore(app),day=dayOf(),ref=doc(db,'flixSubmissions',user.uid+'_'+day+(kind==='report_rights'?'_rights':''));await runTransaction(db,async tx=>{if((await tx.get(ref)).exists())throw Error(kind==='report_rights'?'권리 신고는 하루 한 번 접수할 수 있습니다. 추가 신고는 운영자에게 문의하세요.':'하루에 한 번만 신청할 수 있습니다.');tx.set(ref,{uid:user.uid,day,kind,...target,status:'pending',createdAt:serverTimestamp()})});return true}
