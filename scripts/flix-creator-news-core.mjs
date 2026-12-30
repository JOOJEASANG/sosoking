import {requestKinds,requestStates} from '../public/flix/creator-stories.js';
import {submissionKinds,submissionStates} from './flix-creator-works-core.mjs';
const ms=t=>typeof t?.toMillis==='function'?t.toMillis():0;
/** Operator decisions and received proposals newer than `since`, newest first. Shared by the studio screen and the push worker. */
export function creatorNews({claim,requests=[],inbox=[],works=[],review,feedback}={},since=0){
 const list=[],add=(at,text,tab)=>{if(ms(at)>since)list.push({at:ms(at),text,...(tab?{tab}:{})})};
 if(claim?.state==='approved')add(claim.updatedAt,'채널 인증 승인');
 if(claim?.state==='declined')add(claim.updatedAt,'채널 인증 반려');
 for(const d of requests)if(d.state!=='pending'&&(d.state!=='reviewing'||d.reply))add(d.updatedAt,(requestKinds[d.kind]||'요청')+' · '+(requestStates[d.state]||'답변'));
 for(const d of inbox)if(d.state==='forwarded')add(d.updatedAt,'새 협업 제안');
 for(const d of works)if(d.state!=='pending')add(d.updatedAt,(submissionKinds[d.kind]||'등록')+' · '+(submissionStates[d.state]||'답변')+' · '+d.title,'works');
 if(review)add(review.reviewedAt,review.approved?'내 소개 공개 승인':'내 소개 검토 결과');
 if(feedback&&feedback.state!=='pending'&&(feedback.state!=='reviewing'||feedback.reply))add(feedback.updatedAt,'이전 요청 · '+(requestStates[feedback.state]||'답변'));
 return list.sort((a,b)=>b.at-a.at);
}
