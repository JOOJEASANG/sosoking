// Every creator in one list, whichever side moved first: the creator applied, or the operator registered the videos.
import {creatorChannel} from './flix-approval-plan.mjs';
import {unread} from './flix-creator-replies-core.mjs';
import {socialSent} from './flix-social-message.mjs';
const CHANNEL=/^UC[A-Za-z0-9_-]{22}$/;
/** Starts the saved evidence of a creator who applied, so the list still says so after the application is gone. */
export const APPLIED_NOTE='제작자 신청';
/** Last line of the record of a creator the operator took off the list. A later work or application brings the creator back. */
export const REMOVED_NOTE='운영자가 목록에서 제거';
export const removedFromList=record=>record?.state==='closed'&&String(record.note||'').trim().split('\n').at(-1).startsWith(REMOVED_NOTE);
/** First line of a record that exists only because an unknown applicant was asked to confirm by mail. It is not a creator to contact. */
export const CONFIRM_NOTE='신청자 확인용 기록';
/**
 * A private link to the creator space, mailed to an address the channel published. Its secret is kept in the operator-only
 * record, so an application that carries it came from whoever received that mail and needs no number on YouTube.
 */
const INVITE=/제작자 공간 초대 ([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})/g;
export const inviteLine=code=>'제작자 공간 초대 '+code;
export const inviteCode=record=>[...String(record?.note||'').matchAll(INVITE)].at(-1)?.[1]||'';
export const shownNote=note=>String(note||'').replace(INVITE,'제작자 공간 초대함');
/** Joins evidence within the 500 characters a record holds; the newest lines and a working invitation stay. */
export function joinNote(...lines){
 const full=lines.map(x=>String(x||'').trim()).filter(Boolean).join('\n'),code=inviteCode({note:full}),tail=full.slice(-500);
 return !code||inviteCode({note:tail})===code?tail:inviteLine(code)+'\n'+full.slice(-(499-inviteLine(code).length));
}
export const inviteUrl=(channelId,code)=>'https://sosoking.co.kr/creator-studio/approval/?apply=1&channel='+encodeURIComponent(channelId)+'#invite='+code;
export const inviteMail=(name,channelId,code)=>({subject:'[소소킹] 무료 제작자 공간을 열어 드립니다',body:[
 name+'님 안녕하세요. 소소킹 운영자입니다.','작품 소개에 동의해 주셔서 감사합니다. 무료 제작자 공간도 함께 열어 드립니다.','',
 '아래 전용 링크에서 Google 계정으로 로그인한 뒤 버튼을 한 번 누르시면 바로 열립니다.',inviteUrl(channelId,code),'',
 '제작자 공간에서 할 수 있는 일','- 내 작품과 새 회차 등록 신청','- 등장인물, 관전 포인트, 다음 공개일 소개','- 홍보 카드 만들기, 주간 시청 통계 보기','자세한 안내: https://sosoking.co.kr/for-creators/','',
 '이 링크는 제작자님만 사용해 주세요. 제작자 공간을 쓰지 않으셔도 작품 소개는 그대로입니다.'].join('\n')});
const CONSENT='버튼을 누르시면 현재와 앞으로 공개할 작품을 소소킹에서 소개하는 데 동의하신 것으로 기록합니다. 동의는 제작자 공간이나 답장으로 언제든 거두실 수 있습니다.';
/** For a creator who applied before the creator space existed: the works are public, the consent and the space come together. */
export const earlyInviteMail=(name,channelId,code)=>({subject:'[소소킹] 신청하신 작품과 무료 제작자 공간 안내',body:[
 name+'님 안녕하세요. 소소킹 운영자입니다.','소소킹에 신청된 작품을 소개하고 있습니다. 이제 제작자님이 직접 작품을 관리하실 수 있는 무료 제작자 공간도 열어 드립니다.','',
 '아래 전용 링크에서 Google 계정으로 로그인한 뒤 버튼을 한 번 누르시면 바로 열립니다. 소개를 원하지 않으시면 같은 링크에서 로그인 없이 거절하실 수 있습니다.',inviteUrl(channelId,code),'',CONSENT,'',
 '제작자 공간에서 할 수 있는 일','- 내 작품과 새 회차 등록 신청','- 등장인물, 관전 포인트, 다음 공개일 소개','- 홍보 카드 만들기, 주간 시청 통계 보기','자세한 안내: https://sosoking.co.kr/for-creators/','',
 '직접 신청하지 않으셨다면 이 메일에 답장해 주세요. 바로 내려 드리겠습니다. 이 링크는 제작자님만 사용해 주세요.'].join('\n')});
/** For a waiting application: whoever reads the mail of the channel confirms with one button instead of the number. */
export const confirmMail=(name,channelId,code)=>({subject:'[소소킹] 제작자 신청 본인 확인',body:[
 name+'님 안녕하세요. 소소킹 운영자입니다.','이 채널 이름으로 소소킹 제작자 공간 신청이 들어와, 채널에 공개하신 이메일로 본인 확인을 부탁드립니다.','',
 '직접 신청하셨다면 아래 전용 링크에서 신청할 때 쓴 Google 계정으로 로그인한 뒤 버튼을 한 번 누르시면 제작자 공간이 바로 열립니다. 유튜브에 확인번호를 남기지 않으셔도 됩니다.',inviteUrl(channelId,code),'',CONSENT,'',
 '신청하신 적이 없다면 링크를 누르지 말고 이 메일에 답장해 주세요. 다른 사람이 채널 이름을 쓰지 못하게 막겠습니다. 이 링크는 다른 사람에게 보내지 마세요.'].join('\n')});
export const boardGroups={applied:'제작자가 먼저 신청',mine:'내가 먼저 등록',done:'완료',stopped:'거절·철회'};
export const boardGuides={
 applied:'신청한 영상을 확인하고 등록하면 끝납니다. 제작자 공간도 함께 신청했으면 번호를 자동으로 찾아, 승인 뒤 바로 영상 등록으로 이어집니다.',
 mine:'이메일이나 인스타그램으로 소개를 알리고 답변을 기록합니다. 필수는 아니니 연락할 곳이 없으면 건너뛰세요. 유튜브 댓글로는 보내지 마세요.',
 done:'동의도 받고 영상도 공개한 제작자입니다.',
 stopped:'소개를 원하지 않는 제작자입니다. 작품은 숨기고 다시 공개하지 않습니다.'
};
/** Addresses from before the lists were merged still open the matching group. */
const oldTabs=new Map([['claims','applied'],['works','applied'],['consent','stopped'],['declines','stopped']]);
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
 if(row.declined&&!a)return step('stopped',row.works.length?'거절함 · 작품 내릴 차례':'거절함 · 기록할 차례','refuse');
 if(a?.kind==='submit')return step('applied','등록 신청 확인할 차례','review');
 // The refusal itself is the creator's own row; an application beside it only needs to go.
 if(row.declined&&a)return step('applied','거절한 제작자의 신청','drop');
 if(a?.kind==='studio'&&!a.url)return step('applied','주소를 확인할 수 없음','drop');
 if(a?.kind==='studio'&&a.invited)return step('applied','초대한 제작자 · 승인할 차례','verify');
 if(a?.kind==='studio')return a.proved?step('applied','번호 확인됨 · 승인할 차례','verify'):a.mailed?step('applied','확인 메일의 답을 기다리는 중','verify','them'):step('applied','제작자가 번호를 남기길 기다리는 중','verify','them');
 if(a&&row.consent==='stopped')return step('applied','거절한 제작자의 신청','drop');
 if(a&&row.consent!=='withdrawing')return step('applied','영상 확인하고 등록할 차례','video');
 if(row.consent==='withdrawing')return step('stopped','공개 중단할 차례','stop');
 if(row.consent==='stopped')return row.works.length?step('stopped','공개 작품 숨길 차례','record'):step('stopped','거절·철회');
 if(row.consent==='agreed'&&row.works.length)return step('done','완료');
 if(row.consent==='agreed')return row.hidden.length?step(row.applied?'applied':'mine','숨긴 작품 공개할 차례','work'):step(row.applied?'applied':'mine','영상 등록할 차례','video');
 if(row.reply)return step(row.applied?'applied':'mine','답글 도착','answer');
 if(row.consent==='waiting')return step(row.applied?'applied':'mine','답장 기다리는 중','answer','them');
 if(row.consent==='closed')return step(row.applied?'applied':'mine','연락 안 함');
 if(row.studio)return step('applied','제작자 공간에서 동의 기다리는 중','answer','them');
 if(row.applied&&row.works.length)return step('applied','공개 중 · 공간 초대는 선택','invite','them');
 if(row.applied)return row.hidden.length?step('applied','공개 작품 없음'):step('applied','영상 등록할 차례','video');
 if(!row.works.length&&row.hidden.length)return step('mine','공개 작품 없음');
 return step('mine','소개를 알릴 차례','ask');
}

// A refusal always stops the link, whenever it was sent.
function invitation(base,claim){
 const code=base&&!['stopped','withdrawing'].includes(base.consent)?inviteCode(base.record):'',invited=!!code&&code===claim.code;
 return {invited,mailed:!!code&&!invited&&base.consent==='waiting'};
}
const onlyConfirming=row=>String(row.record?.note||'').startsWith(CONFIRM_NOTE)&&['none','waiting'].includes(row.consent)&&!row.studio&&!row.works.length&&!row.hidden.length;
const blank=(found={})=>({channelId:CHANNEL.test(found.channelId||'')?found.channelId:'',name:found.name||'',url:'',registered:false,studio:false,works:[],hidden:[],record:null,consent:'none',reply:null,onlineStop:false,declined:null,applied:true});
/**
 * Joins the public list with the private records. A pending application is its own row;
 * one whose video is public has nothing left and is returned as finished.
 */
export function creatorRows({items=[],channels=[],manual=new Map(),online=new Map(),applications=[],claims=[],submissions=[],videos=new Map(),proofs=new Map(),resolved=new Map(),replies=new Map(),declines=new Map()}={}){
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
  if(row.consent==='waiting'){const reply=replies.get(row.channelId);row.reply=reply&&unread(row.record,reply.at)?reply:null;
   // A notice that was only a comment and is no longer on YouTube was never really delivered: the creator is asked anew. The record itself stays.
   if(!row.reply&&row.record?.state==='sent'&&row.record.method!=='email'&&!socialSent(row.record)&&[...missing,...failed].includes(row.channelId))row.consent='none';
  }
  // Declined through the mailed link; an agreement that was recorded later counts instead.
  const no=declines.get(row.channelId);row.declined=no&&!['stopped','withdrawing'].includes(row.consent)&&!(row.consent==='agreed'&&(row.record?.updatedAt?.toMillis?.()||0)>no.at)?no:null;
  row.applied||=String(row.record?.note||'').includes(APPLIED_NOTE);
  row.removed=removedFromList(row.record);if(row.removed&&row.consent==='closed'&&row.works.length+row.hidden.length)row.consent='none';
  row.works.sort((a,b)=>b.addedAt.localeCompare(a.addedAt));
 }
 // The video and the creator space of one application share a row, and with it one approval.
 const claimed=c=>{const url=claimAddress(c),base=url&&(rows.get(c.key)||rows.get(resolved.get(c.id))||[...rows.values()].find(row=>claimAddress({key:c.key,url:row.url})));return {url,base}},joined=new Map();
 for(const c of claims){const {url,base}=claimed(c),id=base?.channelId||(url&&CHANNEL.test(c.key)?c.key:'');if(id&&!joined.has(id)&&!['stopped','withdrawing'].includes(base?.consent))joined.set(id,{claim:c.id,videos:[]})}
 for(const a of applications){
  const own=owners.get(a.videoId),found=own||videos.get(a.videoId),base=rows.get(found?.channelId);
  if(base&&a.status!=='declined')base.applied=true;
  if(a.status!=='pending')continue;
  if(own?.live&&!['stopped','withdrawing'].includes(base.consent)){finished.push(a.id);continue}
  if(base&&!base.declined)covered.add(base.key);
  const together=joined.get(found?.channelId);if(together){together.videos.push({id:a.id,videoId:a.videoId,title:found.title||'',name:found.name||''});continue}
  waiting.push({...base||blank(found),key:'work:'+a.id,at:a.at||0,application:{kind:'work',id:a.id,videoId:a.videoId,title:found?.title||'',workId:own?.workId||'',live:!!own?.live}});
 }
 for(const c of claims){
  const {url,base}=claimed(c),videos=[...joined.values()].find(x=>x.claim===c.id)?.videos||[];
  waiting.push({...base||blank(url?{channelId:c.key,name:url.includes('/@')?decodeURIComponent(url.split('/').pop()):videos[0]?.name||''}:{}),key:'studio:'+c.id,at:c.at||0,application:{kind:'studio',id:c.id,url,code:c.code,proved:proofs.has(c.id),...invitation(base,c),...(videos.length?{videos,videoId:videos[0].videoId,title:videos[0].title}:{})}});
 }
 // A verified creator's own registration needs one look, whatever else is going on with the channel.
 for(const s of submissions){const base=rows.get(s.channelId);waiting.push({...base||blank({channelId:s.channelId}),key:'submit:'+s.id,at:s.at||0,application:{kind:'submit',id:s.id,title:s.title,work:s.kind,count:s.count}})}
 const list=[...waiting,...[...rows.values()].filter(row=>!covered.has(row.key)&&(row.declined||!onlyConfirming(row))&&!(row.removed&&!row.declined&&!row.studio&&!row.works.length&&!row.hidden.length&&!['stopped','withdrawing'].includes(row.consent)))].map(row=>({...row,step:creatorStep(row)}));
 // An answer comes first, then what waits for the operator, then the newest.
 const order=row=>row.reply?-1:['me','them','none'].indexOf(row.step.turn);
 return {rows:list.sort((a,b)=>order(a)-order(b)||b.at-a.at),finished};
}
/** Finds a creator by name, work or applied video, in every group at once. */
export function matchesCreator(row,word){
 const wanted=String(word||'').normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g,'');
 return !wanted||[row.name,row.application?.title,...[...row.works,...row.hidden].map(w=>w.title)].some(text=>String(text||'').normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g,'').includes(wanted));
}
