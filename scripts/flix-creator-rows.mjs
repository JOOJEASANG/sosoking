// Every creator in one list, whichever side moved first: the creator applied, or the operator registered the videos.
import {creatorChannel} from './flix-approval-plan.mjs';
import {unread} from './flix-creator-replies-core.mjs';
const CHANNEL=/^UC[A-Za-z0-9_-]{22}$/;
/** Starts the saved evidence of a creator who applied, so the list still says so after the application is gone. */
export const APPLIED_NOTE='제작자 신청';
/** Last line of the record of a creator the operator took off the list. A later work or application brings the creator back. */
export const REMOVED_NOTE='운영자가 목록에서 제거';
export const removedFromList=record=>record?.state==='closed'&&String(record.note||'').trim().split('\n').at(-1).startsWith(REMOVED_NOTE);
export const boardGroups={applied:'제작자가 먼저 신청',mine:'내가 먼저 등록',done:'완료',stopped:'거절·철회'};
export const boardGuides={
 applied:'확인 댓글 → 동의 확인 → 영상 등록 순서입니다. 제작자 공간에서 온 등록 신청은 내용 확인만 하면 공개됩니다.',
 mine:'영상 등록 → 안내문 → 답변 기록 순서입니다. 유튜브 답글은 자동으로 찾아 맨 위에 보여드립니다.',
 done:'동의도 받고 영상도 공개한 제작자입니다.',
 stopped:'소개를 원하지 않는 제작자입니다. 작품은 숨기고 다시 공개하지 않습니다.'
};
/** Addresses from before the lists were merged still open the matching group. */
const oldTabs=new Map([['claims','applied'],['works','applied'],['consent','stopped']]);
export function boardTab(tab){return Object.hasOwn(boardGroups,tab||'')?tab:oldTabs.get(tab)||''}

/** A refusal on either record wins, exactly like the check that runs before every publication. */
export function consentOf(manual,online){
 if(online?.state==='withdrawn'&&!online.processedAt)return 'withdrawing';
 if(online?.state==='withdrawn'||['declined','withdrawn'].includes(manual?.state))return 'stopped';
 if(online?.state==='agreed'||['agreed','agreedPromo'].includes(manual?.state))return 'agreed';
 if(['sent','waiting','replied'].includes(manual?.state))return 'waiting';
 return manual?.state==='closed'?'closed':'none';
}

/** Which registered work and channel a video belongs to. */
export function videoOwners(items){
 const owners=new Map();
 for(const w of items||[]){
  if(!CHANNEL.test(w.sourceChannelId||''))continue;
  for(const e of [...w.episodes||[],...w.compilations||[]])owners.set(e.videoId,{channelId:w.sourceChannelId,name:w.creator,title:w.displayTitle||w.title,workId:w.id,live:!w.hidden&&!e.hidden});
 }
 return owners;
}

/** The applicant wrote both fields. Only an official channel address that names the same channel may be shown, opened or approved. */
export function claimAddress(claim){
 try{const {key,url}=creatorChannel(claim.url);return key===claim.key?url:''}catch{return ''}
}

/** What is left for one creator: the group, whose turn it is, and the single button to press next. */
export function creatorStep(row){
 const a=row.application,step=(group,label,next='',turn=next?'me':'none')=>({group,label,next,turn});
 if(a?.kind==='submit')return step('applied','등록 신청 확인할 차례','review');
 if(a?.kind==='studio'&&!a.url)return step('applied','주소를 확인할 수 없음','drop');
 if(a?.kind==='studio')return a.asked?step('applied','답변 기다리는 중','verify','them'):step('applied','확인 댓글 남길 차례','ask');
 if(a&&row.consent==='agreed')return step('applied','영상 등록할 차례','video');
 if(a)return a.live?step('applied','동의 확인할 차례','answer'):a.asked?step('applied','답변 기다리는 중','answer','them'):step('applied','확인 댓글 남길 차례','ask');
 if(row.consent==='withdrawing')return step('stopped','공개 중단할 차례','stop');
 if(row.consent==='stopped')return row.works.length?step('stopped','공개 작품 숨길 차례','record'):step('stopped','거절·철회');
 if(row.consent==='agreed'&&row.works.length)return step('done','완료');
 if(row.consent==='agreed')return row.hidden.length?step(row.applied?'applied':'mine','숨긴 작품 공개할 차례','work'):step(row.applied?'applied':'mine','영상 등록할 차례','video');
 if(row.reply)return step(row.applied?'applied':'mine','답글 도착','answer');
 if(row.applied)return step('applied','동의 확인할 차례','answer');
 if(row.consent==='waiting')return step('mine','답변 기다리는 중','answer','them');
 if(row.consent==='closed')return step('mine','연락 종료');
 if(!row.works.length)return row.hidden.length?step('mine','공개 작품 없음'):step('mine','영상 등록할 차례','video');
 return step('mine','안내문 보낼 차례','ask');
}

const blank=(found={})=>({channelId:CHANNEL.test(found.channelId||'')?found.channelId:'',name:found.name||'',url:'',registered:false,studio:false,works:[],hidden:[],record:null,consent:'none',reply:null,noticeMissing:false,replyFailed:false,onlineStop:false,applied:true});
/**
 * Joins the public list with the private records. A pending application is its own row;
 * one whose creator agreed and whose video is public has nothing left and is returned as finished.
 */
export function creatorRows({items=[],channels=[],manual=new Map(),online=new Map(),applications=[],claims=[],submissions=[],videos=new Map(),asked={},replies=new Map()}={}){
 const {missing=[],failed=[]}=replies.get('status')||{};
 const rows=new Map(),owners=videoOwners(items),waiting=[],finished=[],covered=new Set();
 for(const c of channels)rows.set(c.id,{...blank({channelId:c.id,name:c.name}),key:c.id,url:c.url||'',registered:true,studio:!!c.ownerUid,applied:!!c.ownerUid,application:null,at:c.at||0});
 for(const w of items){
  if(!CHANNEL.test(w.sourceChannelId||''))continue;
  if(!rows.has(w.sourceChannelId))rows.set(w.sourceChannelId,{...blank({channelId:w.sourceChannelId,name:w.creator}),key:w.sourceChannelId,applied:false,application:null,at:0});
  const row=rows.get(w.sourceChannelId);
  row[w.hidden?'hidden':'works'].push({id:w.id,title:w.displayTitle||w.title,addedAt:w.addedAt||''});
  row.at=Math.max(row.at,Date.parse(w.addedAt)||0);
 }
 for(const row of rows.values()){
  row.record=manual.get(row.channelId)||null;row.consent=consentOf(row.record,online.get(row.channelId));row.onlineStop=online.get(row.channelId)?.state==='withdrawn';
  if(row.consent==='waiting'){const reply=replies.get(row.channelId);row.reply=reply&&unread(row.record,reply.at)?reply:null;row.noticeMissing=!row.reply&&missing.includes(row.channelId);row.replyFailed=!row.reply&&failed.includes(row.channelId)}
  row.applied||=String(row.record?.note||'').includes(APPLIED_NOTE);
  row.removed=removedFromList(row.record);if(row.removed&&row.consent==='closed'&&row.works.length+row.hidden.length)row.consent='none';
  row.works.sort((a,b)=>b.addedAt.localeCompare(a.addedAt));
 }
 for(const a of applications){
  const own=owners.get(a.videoId),found=own||videos.get(a.videoId),base=rows.get(found?.channelId);
  if(base&&a.status!=='declined')base.applied=true;
  if(a.status!=='pending')continue;
  if(own?.live&&base.consent==='agreed'){finished.push(a.id);continue}
  if(base)covered.add(base.key);
  waiting.push({...base||blank(found),key:'work:'+a.id,at:a.at||0,application:{kind:'work',id:a.id,videoId:a.videoId,title:found?.title||'',workId:own?.workId||'',live:!!own?.live,asked:!!asked[a.id]}});
 }
 for(const c of claims){
  const url=claimAddress(c),base=url&&(rows.get(c.key)||[...rows.values()].find(row=>claimAddress({key:c.key,url:row.url})));
  waiting.push({...base||blank(url?{channelId:c.key,name:url.includes('/@')?decodeURIComponent(url.split('/').pop()):''}:{}),key:'studio:'+c.id,at:c.at||0,application:{kind:'studio',id:c.id,url,code:c.code,asked:!!asked[c.id]}});
 }
 // A verified creator's own registration needs one look, whatever else is going on with the channel.
 for(const s of submissions){const base=rows.get(s.channelId);waiting.push({...base||blank({channelId:s.channelId}),key:'submit:'+s.id,at:s.at||0,application:{kind:'submit',id:s.id,title:s.title,work:s.kind,count:s.count}})}
 const list=[...waiting,...[...rows.values()].filter(row=>!covered.has(row.key)&&!(row.removed&&!row.studio&&!row.works.length&&!row.hidden.length&&!['stopped','withdrawing'].includes(row.consent)))].map(row=>({...row,step:creatorStep(row)}));
 // An answer comes first, then what waits for the operator, then the newest.
 const order=row=>row.reply?-1:['me','them','none'].indexOf(row.step.turn);
 return {rows:list.sort((a,b)=>order(a)-order(b)||b.at-a.at),finished};
}
/** Finds a creator by name, work or applied video, in every group at once. */
export function matchesCreator(row,word){
 const wanted=String(word||'').normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g,'');
 return !wanted||[row.name,row.application?.title,...[...row.works,...row.hidden].map(w=>w.title)].some(text=>String(text||'').normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g,'').includes(wanted));
}
