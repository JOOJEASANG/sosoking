import {cleanCuration,originalIds} from '../public/flix/curation-core.js';

// Exclude only originals no longer present in any remaining episode/chapter.
export function removedVideoIds(before, after) {
 const remaining=new Set(after.flatMap(originalIds));
 return [...new Set(before.flatMap(originalIds))].filter(id=>!remaining.has(id));
}
export function excludeOriginals(settings,ids) {
 const next=cleanCuration(settings);
 const excluded=new Set([...next.excluded,...ids]);
 if(excluded.size>500)throw Error('제외 목록 500개 한도에 도달했습니다. 제외 목록을 관리한 뒤 다시 시도하세요.');
 return {...next,excluded:[...excluded],held:next.held.filter(id=>!excluded.has(id))};
}
export function deleteWorksPlan(items,ids,settings) {
 const wanted=new Set(ids);
 if(!wanted.size||[...wanted].some(id=>!items.some(w=>w.id===id)))throw Error('작품이 변경되었습니다. 최신 목록을 불러오세요.');
 const next=items.filter(w=>!wanted.has(w.id)),removed=removedVideoIds(items,next);
 return {items:next,removed,settings:excludeOriginals(settings,removed)};
}

/** Takes one creator off the site: every work goes, its originals stay excluded and the channel is no longer trusted. */
export function removeCreatorPlan(items,channelId,settings) {
 const works=items.filter(w=>w.sourceChannelId===channelId),clean=cleanCuration(settings),plan=works.length?deleteWorksPlan(items,works.map(w=>w.id),clean):{items,removed:[],settings:clean},trusted=plan.settings.trusted.filter(id=>id!==channelId);
 return {...plan,works,settings:{...plan.settings,trusted},settingsChanged:!!plan.removed.length||trusted.length!==clean.trusted.length};
}

// Rights notices are not treated as proof of infringement. An authenticated owner
// may promptly suspend access while verifying the notice, without erasing history.
export function suspendRightsVideo(items,videoId,settings={},{whole=false}={}){
 if(!/^[A-Za-z0-9_-]{11}$/.test(videoId||''))throw Error('원본 영상 ID 오류');
 const affected=[],blocked=new Set([videoId]);const next=items.map(w=>{const episode=w.episodes.some(e=>e.videoId===videoId),alternate=(w.compilations||[]).some(c=>c.videoId===videoId);if(!episode&&!alternate)return w;affected.push(w.id);if(whole){for(const id of originalIds(w))blocked.add(id);return {...w,hidden:true}}return episode?{...w,hidden:true}:{...w,compilations:w.compilations.map(c=>c.videoId===videoId?{...c,hidden:true}:c)}});
 return {items:next,affected,settings:excludeOriginals(settings,[...blocked])};
}
// A confirmed exclusion must be explicitly removed before an excluded original
// can be re-exposed via any ordinary catalog publication or quick edit.
export function assertNoNewExcludedPublication(before,after,settings={}){
 const visible=items=>new Set(items.filter(w=>!w.hidden).flatMap(w=>[...w.episodes,...(w.compilations||[]).filter(c=>!c.hidden)].map(e=>e.videoId)));
 const prior=visible(before),next=visible(after),blocked=new Set(cleanCuration(settings).excluded);
 if([...next].some(id=>blocked.has(id)&&!prior.has(id)))throw Error('등록 제외된 원본이 포함되어 있습니다. 권리 확인 후 제외 설정을 먼저 해제하세요.');
}

// A channel request is reviewed by an administrator; anonymous intake alone only allows a limited, reversible hold (flix-rights-hold.mjs).
export function suspendRightsChannel(items,channelId,settings={}){
 if(typeof channelId!=='string'||!/^UC[A-Za-z0-9_-]{22}$/.test(channelId))throw Error('채널 ID 오류');
 const matched=items.filter(w=>w.sourceChannelId===channelId);
 if(!matched.length)throw Error('등록 작품에서 요청 채널을 찾을 수 없습니다.');
 const affected=matched.map(w=>w.id),ids=[...new Set(matched.flatMap(originalIds))];
 return {items:items.map(w=>w.sourceChannelId===channelId?{...w,hidden:true}:w),affected,settings:excludeOriginals(settings,ids)};
}

// Every intake submission is anonymous; a channel ID is a target, never an identity proof.
export function rightsIntakePolicy(row){
 if(row?.kind!=='report_rights')return null;
 const channel=typeof row.channelId==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(row.channelId)&&row.videoId===undefined;
 const video=typeof row.videoId==='string'&&/^[A-Za-z0-9_-]{11}$/.test(row.videoId)&&row.channelId===undefined;
 if(!channel&&!video)throw Error('권리 신고 대상 오류');
 return {verification:'unverified',target:channel?'channel':'video',canSuspendFromIntake:video};
}
// Channel-wide withdrawal requires the separate authenticated consent or recorded official-reply workflow.
export function suspendReportedVideo(items,row,settings={},options={}){
 if(!rightsIntakePolicy(row)?.canSuspendFromIntake)throw Error('미인증 채널 신고는 직접 공개 중단할 수 없습니다. 공식 제작자 의사를 별도로 확인하세요.');
 if(options.verifiedByAdmin!==true)throw Error('관리자의 독립적인 권리 검토가 필요합니다.');
 return suspendRightsVideo(items,row.videoId,settings,{whole:options.whole===true});
}
