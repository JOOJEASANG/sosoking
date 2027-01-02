export const outreachStates={ready:'안내 준비',sent:'안내문 발송 완료',waiting:'회신 대기',replied:'회신 확인 (동의 미확인)',agreed:'작품 소개 동의 확인 (수동)',agreedPromo:'작품 소개 및 홍보 댓글 1회 동의',declined:'소개 거부',withdrawn:'동의 철회',closed:'연락 종료'};
export const outreachMethods={none:'미발송',email:'이메일',channel:'채널에서 직접 연락',other:'기타 공식 연락처'};
export function creatorPreviewUrl(channelId=''){
 const q=new URLSearchParams();if(/^UC[A-Za-z0-9_-]{22}$/.test(channelId))q.set('channel',channelId);q.set('preview','creator');
 return 'https://sosoking.co.kr/creator-studio/approval/?'+q.toString();
}
function legacyConsentUrl(channelId=''){
 const q=new URLSearchParams({tab:'works'});if(/^UC[A-Za-z0-9_-]{22}$/.test(channelId))q.set('channel',channelId);
 return 'https://sosoking.co.kr/creator-studio/approval/?'+q.toString();
}
export function creatorConsentUrl(channelId=''){
 const q=new URLSearchParams({tab:'consent'});if(/^UC[A-Za-z0-9_-]{22}$/.test(channelId))q.set('channel',channelId);
 return 'https://sosoking.co.kr/creator-studio/approval/?'+q.toString();
}
function previousOutreachDraft(name,work='',channelId=''){
 const n=String(name||'제작자').trim().slice(0,120).replace(/[\r\n]+/g,' '),w=String(work||'').trim().slice(0,200).replace(/[\r\n]+/g,' ');
 return {subject:'[소소킹] '+n+'님께 작품 소개 및 참여 안내',body:[
 'https://sosoking.co.kr/',
 n+'님, 안녕하세요.',
 'AI 영화·드라마·애니메이션 전문 큐레이션 사이트 소소킹(SOSOKING)을 운영하고 있습니다.',
 '',
 '스토리와 독창성, 작품 완성도를 기준으로 좋은 AI 작품을 선별하여 소개하고 있습니다.',
 (w?'제작자님의 작품 「'+w+'」을':'제작자님의 작품을')+' 인상 깊게 감상하여 더 많은 시청자에게 소개하고 싶습니다. 유튜브 공식 플레이어와 원본 링크로 소개하고 있으며, 앞으로도 안심하고 소개할 수 있도록 채널의 현재 및 향후 공개 작품에 대한 소개 승인을 부탁드립니다. 별도로 해당 채널 영상에 소소킹 홍보 댓글을 1회만 게시하는 것에 대한 동의도 부탁드립니다. 작품 소개만 동의하셔도 됩니다.',
 '',
 '조회수는 유튜브 집계 기준에 따라 원본 영상에 반영되며, 유튜브 계정 연결 후 정상 등록된 좋아요와 댓글도 제작자님의 원본 영상에 반영됩니다.',
 '',
 '원본 영상의 모든 권리는 제작자님 등 기존 권리자에게 있으며, 별도의 영상 복제나 재업로드는 하지 않습니다.',
 '',
 '홈페이지와 무료 제작자 공간을 편하게 둘러보신 후 소개 및 참여 여부를 자유롭게 결정해 주세요. 동의를 원하시면 이 안내에 ‘현재 및 향후 공개 작품 소개 및 홍보 댓글 1회 게시에 동의합니다’라고 회신해 주세요. 별도 회원가입은 필요하지 않으며, 원하시면 기존 제작자 공간에서 1회 동의하실 수도 있습니다. 동의하지 않으셔도 불이익은 없으며, 언제든 동의를 철회하실 수 있습니다. 제작자님의 결정에 따라 소개를 유지하거나 공개 중단 요청을 반영하겠습니다.',
 '제작자 공간 둘러보기 (로그인 불필요): '+creatorPreviewUrl(channelId),
 '선택: 제작자 공간에서 동의 (로그인·채널 인증): '+legacyConsentUrl(channelId),
 '공개 중단 요청: https://sosoking.co.kr/rights/',
 '',
 '아직 미흡한 부분이 많지만, 제작자분들에게 실질적인 도움이 되는 공간이 될 수 있도록 최선을 다하겠습니다.',
 '감사합니다.','소소킹 운영자 드림'
 ].join('\n')};
}

const workLabel=w=>w?'제작자님의 작품 「'+w+'」':'제작자님의 작품';
const greeting=n=>n+'님 안녕하세요! 소소킹AI플레이(AI 영화·드라마·애니메이션 전문 큐레이션, 1인 운영) 사이트 운영자입니다.';
function introduction(w,published){
 return workLabel(w)+'을 인상 깊게 감상하여 '+(published?'현재 소소킹에서 소개하고 있습니다.':'소소킹에서 소개하고자 안내드립니다.');
}
function legacyOutreachDraft(name,work='',channelId='',{published=true}={}){
 const n=String(name||'제작자').trim().slice(0,120).replace(/[\r\n]+/g,' '),w=String(work||'').trim().slice(0,200).replace(/[\r\n]+/g,' ');
 return {subject:'[소소킹] '+n+'님께 작품 소개 및 참여 안내',body:[
 'https://sosoking.co.kr/',
 greeting(n),
 introduction(w,published),
 '작품 소개를 원하지 않으시면 언제든 거절하실 수 있습니다. 이메일 회신이나 댓글 답글 또는 아래 주소로 공개 해제를 요청해 주세요. 제작자님의 요청을 확인하는 즉시 공개 중단 등 필요한 조치를 하겠습니다.',
 '공개 해제 요청: https://sosoking.co.kr/rights/',
 '',
 '소소킹(SOSOKING)은 AI 영화·드라마·애니메이션 전문 큐레이션 사이트입니다. 스토리와 독창성, 작품 완성도를 기준으로 좋은 작품을 선별하여 더 많은 시청자에게 소개하고 있습니다.',
 '유튜브 공식 플레이어와 원본 링크로 소개하며, 조회수는 유튜브 집계 기준에 따라 원본 영상에 반영됩니다. 유튜브 계정 연결 후 정상 등록된 좋아요와 댓글도 제작자님의 원본 영상에 반영됩니다.',
 '원본 영상의 모든 권리는 제작자님 등 기존 권리자에게 있으며, 영상 복제나 재업로드는 하지 않습니다.',
 '',
 '홈페이지와 무료 제작자 공간을 둘러보시고 소개 여부를 자유롭게 결정해 주세요. 현재 및 향후 공개 작품 소개에 동의하신다면 별도 회원가입 없이 이메일 회신 또는 댓글 답글로 알려주시거나 제작자 공간에서 1회 동의하실 수 있습니다. 작품 소개와 홍보 댓글 1회 게시에 대한 동의는 별도 선택이며, 작품 소개만 동의하셔도 됩니다. 회신하지 않으신 것을 동의로 간주하지 않으며 언제든 철회하실 수 있습니다.',
 '제작자 공간 둘러보기 (로그인 불필요): '+creatorPreviewUrl(channelId),
 '선택: 제작자 공간에서 동의 (로그인·채널 인증): '+legacyConsentUrl(channelId),
 '',
 '아직 미흡한 부분이 많지만 제작자분들에게 도움이 되는 공간이 되도록 최선을 다하겠습니다.',
 '감사합니다.','소소킹 운영자 드림'
 ].join('\n')};
}
function outreachOpening(name,work,published){
 const n=String(name||'제작자').trim().slice(0,120).replace(/[\r\n]+/g,' '),w=String(work||'').trim().slice(0,200).replace(/[\r\n]+/g,' ');
 return {subject:'[소소킹] '+n+'님께 작품 소개 및 참여 안내',lines:[
 'https://sosoking.co.kr/',
 n+'님 안녕하세요! AI 영상 큐레이션 사이트 소소킹AI플레이 운영자입니다. (1인 운영)',
 workLabel(w)+'을 인상 깊게 감상하여 더 많은 시청자에게 소개'+(published?'하고 있습니다.':'하고자 합니다.'),
 '',
 '• 유튜브 공식 플레이어와 원본 링크로 소개합니다. 조회수는 유튜브 집계 기준에 따라 원본 영상에 반영되며, 계정 연결 후 정상 등록된 좋아요와 댓글도 원본에 반영됩니다.',
 '• 영상 복제나 재업로드는 하지 않습니다. 원본 권리는 기존 권리자에게 그대로 있습니다.',
 '• 무료 제작자 공간에서 내 작품, 통계, 요청사항, 채널 소개를 관리할 수 있습니다. 이용은 자유이며 별도 관리 의무는 없습니다.',
 '',
 ]};
}
function priorCompactOutreachDraft(name,work='',channelId='',{published=true}={}){
 const {subject,lines}=outreachOpening(name,work,published);
 return {subject,body:[...lines,
 '현재 및 향후 공개 작품 소개에 동의하시면 별도 회원가입 없이 공식 이메일 회신 또는 댓글 답글로 알려주세요. 홍보 댓글 1회 게시 동의는 별도 선택입니다. 미회신은 동의로 간주하지 않습니다.',
 '소개를 원하지 않거나 동의를 철회하려면 회신 또는 아래 공개 해제 요청을 이용해 주세요. 로그인 없이 신청할 수 있으며 확인 후 공개를 중단하겠습니다.',
 '공개 해제 요청: https://sosoking.co.kr/rights/',
 '제작자 공간 둘러보기: '+creatorPreviewUrl(channelId),
 '온라인 동의·철회: '+creatorConsentUrl(channelId),
 '',
 '감사합니다. 소소킹 운영자 드림'
 ].join('\n')};
}
// Keep saved built-in templates migratable without overwriting custom wording.
function priorConsentOutreachDraft(name,work='',channelId='',options={}){
 const draft=priorCompactOutreachDraft(name,work,channelId,options);
 const lines=draft.body.split('\n'),consent=creatorConsentUrl(channelId),preview=creatorPreviewUrl(channelId);
 const start=lines.findIndex(line=>line.startsWith('현재 및 향후 공개 작품 소개에 동의하시면'));
 lines.splice(start,5,
  '현재 및 향후 공개 작품 소개에 동의하시면 아래 링크에서 Google 로그인·채널 인증 후 동의하기를 눌러주세요. 별도 회원가입 없이 공식 이메일 회신 또는 댓글 답글로 알려주셔도 됩니다. 홍보 댓글 1회 게시 동의는 별도 선택입니다. 미회신은 동의로 간주하지 않습니다.',
  '작품 소개 동의하기 (Google 로그인·채널 인증): '+consent,
  '제작자 공간 둘러보기: '+preview,
  '소개를 원하지 않거나 동의를 철회하려면 회신 또는 공개 해제 요청을 이용해 주세요. 로그인 없이 신청할 수 있으며 확인 후 공개를 중단하겠습니다.',
  '공개 해제 요청: https://sosoking.co.kr/rights/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+channelId:'')
 );
 return {...draft,body:lines.join('\n')};
}
// Default invitations direct the owner to authenticated consent/withdrawal; public reporting is not proof of ownership.
function priorVerifiedOutreachDraft(name,work='',channelId='',options={}){
 const draft=priorConsentOutreachDraft(name,work,channelId,options);
 const body=draft.body.replace('작품 소개 동의하기 (Google 로그인·채널 인증):','작품 소개 동의하기·거부 및 철회 (Google 로그인·채널 인증):').replace('소개를 원하지 않거나 동의를 철회하려면 회신 또는 공개 해제 요청을 이용해 주세요. 로그인 없이 신청할 수 있으며 확인 후 공개를 중단하겠습니다.','소개를 원하지 않거나 동의를 철회하려면 위 링크에서 본인 채널 인증 후 선택하거나 공식 채널·이메일로 회신해 주세요. 확인 후 공개를 중단하겠습니다. 로그인 없이 신청하는 아래 권리 신고는 본인 미인증 검토 요청입니다.');
 return {...draft,body};
}
const priorReplyInstructions='현재 및 향후 공개 작품의 소개에 동의하시거나 거부·철회를 원하시면 제작자님의 공식 채널에서 이 안내에 답글을 남기시거나 이메일로 회신해 주세요. 소소킹 운영자 이메일은 sosoday1976@gmail.com입니다.';

function priorOutreachDraft(name,work='',channelId='',options={}){
 if(options.quickConsentAvailable===false){
  const {subject,lines}=outreachOpening(name,work,options.published??true);
  const rights='https://sosoking.co.kr/rights/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+channelId:'');
  return {subject,body:[...lines,priorReplyInstructions,
   '홍보 댓글 1회 게시 동의는 별도로 선택하실 수 있습니다. 답변은 자유이며 회신하지 않으시면 동의로 기록하지 않습니다.',
   '제작자 공간 둘러보기: '+creatorPreviewUrl(channelId),
   '로그인 없이 권리 신고 (운영자 확인 후 처리): '+rights,'','감사합니다. 소소킹 운영자 드림'
  ].join('\n')};
 }
 const d=priorVerifiedOutreachDraft(name,work,channelId,options);return {...d,body:d.body.replace('아래 링크에서 Google 로그인·채널 인증 후 동의하기를 눌러주세요.','아래 링크에서 YouTube 계정 연결 및 본인 채널 인증 후 동의해 주세요.').replace('작품 소개 동의하기·거부 및 철회 (Google 로그인·채널 인증):','작품 소개 동의하기·거부 및 철회 (YouTube 계정·채널 인증):')};
}
const replyInstructions='제작자님의 공식 채널에서 이 안내에 답글을 남겨 주시거나, 이메일로 회신해 주세요. (소소킹 운영자: sosoday1976@gmail.com)';
// Built for comments under a video; only kept so that saved copies move to the email wording.
function priorCommentDraft(name,work='',channelId='',options={}){
 const n=String(name||'제작자').trim().slice(0,120).replace(/[\r\n]+/g,' '),w=String(work||'').trim().slice(0,200).replace(/[\r\n]+/g,' ');
 const published=options.published??true,online=options.quickConsentAvailable!==false;
 const rights='https://sosoking.co.kr/rights/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+channelId:'');
 return {subject:'[소소킹] '+n+'님, 작품 소개 동의를 여쭙습니다',body:[
 'https://sosoking.co.kr/',
 n+'님 안녕하세요! AI 영상 큐레이션 사이트 소소킹AI플레이 운영자입니다. (1인 운영)',
 workLabel(w)+'을 인상 깊게 감상하여, 시청자가 회차별로 편하게 이어 볼 수 있도록 소개'+(published?'하고 있습니다. 계속 소개해도 괜찮으실지 여쭙고자 연락드렸습니다.':'하고자 합니다. 소개해도 괜찮으실지 여쭙고자 연락드렸습니다.'),
 '',
 '• 유튜브 공식 플레이어와 원본 링크로만 소개하며, 영상 복제나 재업로드는 하지 않습니다.',
 '• 조회수는 유튜브 집계 기준에 따라 원본 영상에 반영됩니다.'+(online?' 시청자가 계정 연결 후 정상 등록한 좋아요와 댓글도 원본에 반영됩니다.':''),
 '• 원본 권리는 기존 권리자에게 그대로 있으며, 제작자님께 비용이나 관리 의무는 없습니다.',
 '',
 ...(online?[
  '아래 링크에서 YouTube 계정 연결 및 본인 채널 인증 후 선택해 주세요. 답글이나 이메일 회신으로 알려 주셔도 됩니다.',
  '작품 소개 동의하기·거부 및 철회 (YouTube 계정·채널 인증): '+creatorConsentUrl(channelId)
 ]:[replyInstructions]),
 '1) 동의: 현재 및 향후 공개 작품의 소개에 동의합니다.',
 '2) 거부: 소개를 원하지 않습니다. (확인하는 대로 공개를 중단하겠습니다)',
 '3) 별도 선택: 제 영상에 소소킹 홍보 댓글을 1회 남겨도 좋습니다.',
 '',
 '답변은 자유이며, 미회신은 동의로 간주하지 않습니다. 동의하신 뒤에도 언제든 철회하실 수 있습니다.',
 '공개 해제 요청: '+rights,
 '(로그인 없이 신청하실 수 있으며, 접수되면 원칙적으로 먼저 임시로 숨기고 확인합니다)',
 '무료 제작자 공간 둘러보기 (선택): '+creatorPreviewUrl(channelId),
 '',
 '감사합니다. 소소킹 운영자 드림'
 ].join('\n')};
}
/** The private link that answers, and opens the creator space, with one button. */
const inviteReply=url=>['아래 전용 링크에서 버튼 하나로 답하실 수 있습니다. 동의하시면 무료 제작자 공간도 바로 열립니다. 거절은 로그인 없이 됩니다.',url,'이 링크는 제작자님만 사용해 주세요. 이 메일에 답장해 주셔도 됩니다. (소소킹 운영자: sosoday1976@gmail.com)'];
const emailReply='이 메일에 답장해 주시면 됩니다. (소소킹 운영자: sosoday1976@gmail.com)';
/** An email to one creator. It is never meant for comments: the same long text with links is spam there. */
export function outreachDraft(name,work='',channelId='',options={}){
 const n=String(name||'제작자').trim().slice(0,120).replace(/[\r\n]+/g,' '),w=String(work||'').trim().slice(0,200).replace(/[\r\n]+/g,' ');
 const published=options.published??true,online=options.quickConsentAvailable!==false;
 return {subject:'[소소킹] '+n+'님, 작품 소개 동의를 여쭙습니다',body:[
 n+'님 안녕하세요! AI 영상 큐레이션 사이트 소소킹AI플레이 운영자입니다. (1인 운영)',
 workLabel(w)+'을 인상 깊게 감상하여, 시청자가 회차별로 편하게 이어 볼 수 있도록 소개'+(published?'하고 있습니다. 계속 소개해도 괜찮으실지 여쭙고자 연락드렸습니다.':'하고자 합니다. 소개해도 괜찮으실지 여쭙고자 연락드렸습니다.'),
 'https://sosoking.co.kr/',
 '',
 '• 유튜브 공식 플레이어와 원본 링크로만 소개하며, 영상 복제나 재업로드는 하지 않습니다.',
 '• 원본 권리는 기존 권리자에게 그대로 있으며, 제작자님께 비용이나 관리 의무는 없습니다.',
 '',
 ...(options.inviteUrl?inviteReply(options.inviteUrl):[emailReply]),
 '1) 동의: 현재 및 향후 공개 작품의 소개에 동의합니다.',
 '2) 거부: 소개를 원하지 않습니다. (확인하는 대로 공개를 중단하겠습니다)',
 ...(online&&!options.inviteUrl?['작품 소개 동의하기·거부 및 철회 (YouTube 계정·채널 인증): '+creatorConsentUrl(channelId)]:[]),
 '',
 '답변은 자유이며, 미회신은 동의로 간주하지 않습니다. 동의하신 뒤에도 언제든 철회하실 수 있습니다.',
 '공개 해제 요청 (로그인 없이 가능): https://sosoking.co.kr/rights/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+channelId:''),
 '무료 제작자 공간 둘러보기 (선택): '+creatorPreviewUrl(channelId),
 '',
 '감사합니다. 소소킹 운영자 드림'
 ].join('\n')};
}
// Rich-text email copy uses a fixed trusted homepage URL and escapes all editable text.
export function outreachEmailHtml(body){
 const escape=t=>String(t).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
 let linked=false;
 const lines=String(body||'').split(/\r?\n/).map(line=>{
  if(!linked&&line.includes('소소킹AI플레이')){
   linked=true;const at=line.indexOf('소소킹AI플레이');
   return escape(line.slice(0,at))+'<a href="https://sosoking.co.kr/" style="font-weight:bold;color:#1655ad;text-decoration:underline;">소소킹AI플레이</a>'+escape(line.slice(at+'소소킹AI플레이'.length));
  }
  return escape(line);
 });
 return '<div style="font:15px/1.65 sans-serif">'+lines.join('<br>')+'</div>';
}
export function officialChannelLink(channelId,url){if(!/^UC[A-Za-z0-9_-]{22}$/.test(channelId||''))throw Error('공식 채널 ID를 확인하세요.');return 'https://www.youtube.com/channel/'+channelId}
export function mailDraft(email,subject,body){const to=String(email||'').trim();if(to&&!/^[^\s@,;<>?&#%]+@[^\s@,;<>?&#%]+\.[^\s@,;<>?&#%]+$/.test(to))throw Error('이메일 주소를 확인하세요.');if(/[\r\n]/.test(subject))throw Error('제목은 한 줄로 작성하세요.');return 'mailto:'+encodeURIComponent(to)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}

/** Opens a finished message in Gmail on a computer; the mail app link works everywhere else. */
export function gmailDraft(email,subject,body){mailDraft(email,subject,body);return 'https://mail.google.com/mail/?view=cm&fs=1&to='+encodeURIComponent(email)+'&su='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}

// Template tokens are rendered once, never evaluated as code or interpreted as HTML.
function toTemplate(d,consentUrl=creatorConsentUrl()){return {subject:d.subject,body:d.body.replace('제작자님의 작품을 인상 깊게','{{work}}을 인상 깊게').replace(creatorPreviewUrl(),'{{studioUrl}}').replace(consentUrl,'{{consentUrl}}')};}
export function defaultOutreachTemplate({quickConsentAvailable=true}={}){return toTemplate(outreachDraft('{{creator}}','','',{quickConsentAvailable}))}
export function recommendedOutreachTemplate(template,options={}){
 const current=defaultOutreachTemplate(options);
 if(!template)return current;
 const d=validateOutreachTemplate(template),old=[defaultOutreachTemplate(),defaultOutreachTemplate({quickConsentAvailable:false}),...[previousOutreachDraft('{{creator}}'),legacyOutreachDraft('{{creator}}')].map(x=>toTemplate(x,legacyConsentUrl())),toTemplate(priorCompactOutreachDraft('{{creator}}')),toTemplate(priorConsentOutreachDraft('{{creator}}')),toTemplate(priorVerifiedOutreachDraft('{{creator}}')),toTemplate(priorOutreachDraft('{{creator}}')),toTemplate(priorOutreachDraft('{{creator}}','','',{quickConsentAvailable:false})),toTemplate(priorCommentDraft('{{creator}}')),toTemplate(priorCommentDraft('{{creator}}','','',{quickConsentAvailable:false}))];return old.some(x=>d.subject===x.subject&&d.body===x.body)?current:d;
}
export function validateOutreachTemplate(value){const subject=String(value?.subject||'').trim(),body=String(value?.body||'').trim();if(!subject||subject.length>300||/[\r\n]/.test(subject)||!body||body.length>6000)throw Error('제목 한 줄 300자, 본문 6,000자 이내로 입력하세요.');for(const match of (subject+'\n'+body).matchAll(/\{\{([^{}]+)\}\}/g))if(!['creator','work','studioUrl','consentUrl'].includes(match[1]))throw Error('지원하지 않는 자동 입력 항목: '+match[1]);if(!body.includes('{{studioUrl}}'))throw Error('본문에 제작자 공간 주소 {{studioUrl}}를 유지하세요.');return {subject,body};}
export function renderOutreachTemplate(template,name,work='',channelId='',options={}){const d=recommendedOutreachTemplate(template,options),base=defaultOutreachTemplate(options);if(d.subject===base.subject&&d.body===base.body)return outreachDraft(name,work,channelId,options);const n=String(name||'제작자').trim().slice(0,120),w=String(work||'').trim().slice(0,200),values={creator:n.replace(/[\r\n]+/g,' '),work:w?'제작자님의 작품 「'+w.replace(/[\r\n]+/g,' ')+'」':'제작자님의 작품',studioUrl:creatorPreviewUrl(channelId),consentUrl:creatorConsentUrl(channelId)};const fill=s=>s.replace(/\{\{(creator|work|studioUrl|consentUrl)\}\}/g,(_,k)=>values[k]);const body=fill(d.body);
 if(options.inviteUrl)return {subject:fill(d.subject),body:body+'\n\n'+inviteReply(options.inviteUrl).join('\n')};
 const contact=options.quickConsentAvailable===false?emailReply:'작품 소개 동의하기·거부 및 철회 (YouTube 계정·채널 인증): '+values.consentUrl;
 const included=options.quickConsentAvailable===false?[emailReply,replyInstructions,priorReplyInstructions].some(x=>body.includes(x)):body.includes(values.consentUrl);
 return {subject:fill(d.subject),body:included?body:body+'\n\n'+contact};
}

export function validateManualConsent(state,note){if(['agreed','agreedPromo','declined','withdrawn'].includes(state)&&!String(note||'').trim())throw Error('제작자 본인의 회신 내용 또는 확인 가능한 증빙 주소를 기록하세요.');}

/** Render a ready-to-paste notice scoped to one registered official channel.
 * Copying is not sending or recording consent; the caller performs only clipboard I/O.
 */
export function registeredChannelNotice(template,name,channelId,options={}){
 const url=officialChannelLink(channelId),n=String(name||'제작자').trim().slice(0,120).replace(/[\r\n]+/g,' ')||'제작자';
 const draft=renderOutreachTemplate(template,n,'',channelId,options);
 const body=[draft.body,'','대상 채널: '+n+' ('+url+')'].join('\n');
 return {subject:draft.subject,body};
}
