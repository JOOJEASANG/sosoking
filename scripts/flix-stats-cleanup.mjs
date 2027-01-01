import {initializeApp,applicationDefault} from 'firebase-admin/app';import {getFirestore} from 'firebase-admin/firestore';import {dayOf} from './flix-stats-core.mjs';
import {removeExpired,pendingRights} from './flix-stats-retention.mjs';
import {removeUnusedPhotos} from './flix-cast-photo-cleanup.mjs';
initializeApp({credential:applicationDefault(),projectId:'sosoking-481e6'});const db=getFirestore(),cutoff=dayOf()-34;
for(const name of ['flixViewerDays','flixViewerWorkDays','flixViewerReactions','flixYoutubeVisits','flixSubmissions','flixPushSubscriptions','flixAutoHistory','flixQuestionSlots','flixQuestionVotes','flixPlazaVotes']){
 const {deleted,kept,more}=await removeExpired(db,name,name==='flixAutoHistory'?dayOf()-28:name==='flixQuestionVotes'?dayOf()-180:name==='flixPlazaVotes'?dayOf()-62:cutoff,name==='flixSubmissions'?{keep:pendingRights}:{});
 console.log(name+': expired rows deleted '+deleted+(more?' (remaining backlog will be handled by future runs)':''));
 if(kept)console.log('::warning::35일이 지난 미처리 권리 신고 '+kept+'건을 보존했습니다. 관리자 검토함에서 처리하세요.');
}
console.log('flixStudioPhotos: unused photos deleted '+await removeUnusedPhotos(db));
