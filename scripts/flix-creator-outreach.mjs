export const outreachStates={ready:'안내 준비',sent:'안내문 발송 완료',waiting:'회신 대기',replied:'회신 확인',declined:'참여 의사 없음',closed:'연락 종료'};
export const outreachMethods={none:'미발송',email:'이메일',channel:'채널에서 직접 연락',other:'기타 공식 연락처'};
export function outreachDraft(name,work='',channelId=''){
 const n=String(name||'제작자').trim().slice(0,120).replace(/[\r\n]+/g,' '),w=String(work||'').trim().slice(0,200).replace(/[\r\n]+/g,' ');
 return {subject:'[소소킹] '+n+'님께 무료 작품 홍보 및 제작자 지원 안내',body:[
 n+'님, 안녕하세요.','AI 영화·드라마·애니메이션 전문 큐레이션 플랫폼 소소킹(SOSOKING)을 개인이 운영하는 사이트 운영자입니다.',
 (w?'제작자님의 작품 「'+w+'」을':'제작자님의 작품을')+' 더 많은 시청자에게 소개하고, 제작자님께 비용 부담 없이 새로운 시청 기회와 공식 채널 유입을 제공하고자 연락드립니다.',
 '',
 '■ 제작자님께 어떤 도움이 될까요?',
 '• AI 영상에 관심 있는 시청자에게 작품을 추가로 소개합니다. 장르별 검색, 시간별 추천, 시리즈별 회차 정리와 이어보기로 작품 발견 및 후속 회차 시청을 돕습니다.',
 '• 소소킹에서도 YouTube 공식 플레이어로 원본 영상을 직접 재생합니다. 유효한 재생은 YouTube 기준에 따라 제작자님의 원본 조회수에 반영될 수 있습니다. 원본 채널과 영상 링크도 제공하여 공식 채널 방문을 돕습니다.',
 '• 원본 영상은 별도로 다운로드하거나 재업로드하지 않습니다. 소소킹은 YouTube 원본 영상의 광고 수익을 나눠 달라고 요청하지 않으며, 광고 및 수익은 YouTube와 기존 권리자의 정책·계약에 따릅니다.',
 '• 작품 소개와 제작자 공간에 가입비 및 이용료 없음. 별도 홍보비나 수수료를 요청하지 않습니다.',
 '',
 '■ 무료 제작자 공간',
 '• 제작자별 공개 페이지, 공식 YouTube 채널 연결 및 작품 목록',
 '• 제작자 소개, 제작노트, 제작 과정 및 신작 소식 공개',
 '• 신규 작품 및 후속 회차 등록 신청, 운영자에게 요청사항 전달',
 '• 제작 일정과 작업 단계 관리(사용 기기 내 저장)',
 '',
 '■ 작품 권리와 제작자님의 선택을 존중합니다',
 '현재 제작자님의 일부 작품을 YouTube 공식 플레이어 및 원본 링크로 사전에 소개하고 있습니다. 외부 재생이 제한된 공개 영상은 YouTube 원본 링크로 안내합니다.',
 '작품의 권리는 기존 권리자에게 있으며 권리 양도를 요구하지 않습니다. 모든 재생이 조회수로 집계되는 것은 아닙니다. 조회수·구독자·수익 증가를 보장하지 않습니다.',
 '참여는 자유이며, 소개를 원하지 않으시면 인증이나 회원가입 없이 공개 중단 요청을 하실 수 있습니다. 요청하신 작품의 공개를 신속하게 중단하겠습니다.',
 'https://sosoking.co.kr/rights/',
 '',
 '■ 제작자 공간 이용 방법',
 '1. 아래 주소에서 Google 계정으로 로그인합니다.',
 'https://sosoking.co.kr/creator-studio/approval/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+channelId:''),
 '2. 공식 YouTube 채널 인증을 신청하고 발급된 확인 코드를 채널 설명란에 임시 표시합니다.',
 '3. 관리자 확인 후 코드를 삭제하고 제작자 공간을 이용합니다. 소개와 신규 작품은 검토 후 공개됩니다.',
 '',
 '먼저 소소킹에서 작품이 어떻게 소개되는지 편하게 확인해 주세요. 불편한 점이나 필요한 기능이 있다면 의견을 남겨주시면 운영에 참고하겠습니다.',
 '소소킹이 제작자님의 작품과 새로운 시청자를 연결하는 공간이 될 수 있도록 노력하겠습니다.',
 '',
 '소소킹 홈페이지: https://sosoking.co.kr','감사합니다.','소소킹 운영자 드림'
 ].join('\n')};
}
export function outreachComment(name,work=''){
 const n=String(name||'제작자').trim().slice(0,120).replace(/[\r\n]+/g,' '),w=String(work||'').trim().slice(0,200).replace(/[\r\n]+/g,' ');
 return [n+'님, 안녕하세요. AI 영상 전문 큐레이션 사이트 소소킹을 운영하고 있습니다.',
 (w?'「'+w+'」을':'제작자님의 작품을')+' 더 많은 분께 소개하고자 유튜브 공식 플레이어와 원본 링크로 소개하고 있습니다.',
 '영상 재업로드 없이 원본 시청과 공식 채널 방문을 돕고, 제작자 소개·작품 관리 공간도 무료로 제공합니다.',
 'https://sosoking.co.kr',
 '참여는 자유이며 소개를 원하지 않으시면 공개 중단을 요청하실 수 있습니다. 좋은 작품 활동을 응원합니다.'].join('\n\n');
}
export function officialChannelLink(channelId,url){if(!/^UC[A-Za-z0-9_-]{22}$/.test(channelId||''))throw Error('공식 채널 ID를 확인하세요.');return 'https://www.youtube.com/channel/'+channelId}
export function mailDraft(email,subject,body){const to=String(email||'').trim();if(to&&!/^[^\s@,;<>?&#%]+@[^\s@,;<>?&#%]+\.[^\s@,;<>?&#%]+$/.test(to))throw Error('이메일 주소를 확인하세요.');if(/[\r\n]/.test(subject))throw Error('제목은 한 줄로 작성하세요.');return 'mailto:'+encodeURIComponent(to)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}

// Reserve a tab during the user gesture; navigate only after successful clipboard write.
export async function copyAndVisit(channelId,text,{openTab,writeText}){
 const url=officialChannelLink(channelId);let tab=null;
 try{tab=openTab();if(tab)tab.opener=null}catch{tab=null}
 try{await writeText(text)}catch(error){try{tab?.close()}catch{}return {copied:false,opened:false}}
 try{if(tab&&!tab.closed){tab.location.replace(url);return {copied:true,opened:true}}}catch{try{tab?.close()}catch{}}
 return {copied:true,opened:false}
}

// Template tokens are rendered once, never evaluated as code or interpreted as HTML.
export function defaultOutreachTemplate(){const d=outreachDraft('{{creator}}');return {subject:d.subject,body:d.body.replace('제작자님의 작품을 더 많은','{{work}}을 더 많은').replace('https://sosoking.co.kr/creator-studio/approval/','{{studioUrl}}')};}
export function validateOutreachTemplate(value){const subject=String(value?.subject||'').trim(),body=String(value?.body||'').trim();if(!subject||subject.length>300||/[\r\n]/.test(subject)||!body||body.length>6000)throw Error('제목 한 줄 300자, 본문 6,000자 이내로 입력하세요.');for(const match of (subject+'\n'+body).matchAll(/\{\{([^{}]+)\}\}/g))if(!['creator','work','studioUrl'].includes(match[1]))throw Error('지원하지 않는 자동 입력 항목: '+match[1]);if(!body.includes('{{studioUrl}}'))throw Error('본문에 제작자 공간 주소 {{studioUrl}}를 유지하세요.');return {subject,body};}
export function renderOutreachTemplate(template,name,work='',channelId=''){if(!template)return outreachDraft(name,work,channelId);const d=validateOutreachTemplate(template),n=String(name||'제작자').trim().slice(0,120),w=String(work||'').trim().slice(0,200),values={creator:n.replace(/[\r\n]+/g,' '),work:w?'제작자님의 작품 「'+w.replace(/[\r\n]+/g,' ')+'」':'제작자님의 작품',studioUrl:'https://sosoking.co.kr/creator-studio/approval/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+channelId:'')};const fill=s=>s.replace(/\{\{(creator|work|studioUrl)\}\}/g,(_,k)=>values[k]);return {subject:fill(d.subject),body:fill(d.body)}}
