export const outreachStates={ready:'초대 준비',sent:'초대 안내 발송 완료',waiting:'회신 대기',replied:'회신 확인',declined:'참여 의사 없음',closed:'연락 종료'};
export const outreachMethods={none:'미발송',email:'이메일',channel:'채널에서 직접 연락',other:'기타 공식 연락처'};
export function outreachDraft(name,work='',channelId=''){
 const n=String(name||'제작자').trim().slice(0,120),w=String(work||'').trim().slice(0,200);
 return {subject:'[소소킹] '+n+'님, AI 영상 제작자 공간에 초대합니다',body:[
 n+'님, 안녕하세요.','AI 영화·드라마·애니메이션을 한곳에서 만나는 영상 큐레이션 플랫폼 소소킹(SOSOKING)입니다.',
 w?'제작자님의 작품 「'+w+'」을 더 많은 시청자에게 소개하고, 제작자님만의 작품 공간을 함께 만들어 가고 싶어 연락드렸습니다.':'제작자님의 작품을 더 많은 시청자에게 소개하고, 제작자님만의 작품 공간을 함께 만들어 가고 싶어 연락드렸습니다.',
 '',
 '■ 소소킹에서 제공하는 무료 제작자 공간','• 제작자별 공개 페이지와 작품 목록','• 제작자 소개, 제작노트, 제작 과정 및 신작 소식','• 공식 YouTube 채널 연결과 제작자 페이지 공유','• 신규 작품 및 후속 회차 등록 신청','가입비 및 제작자 공간 이용료 없음',
 '',
 '■ 원본 영상과 제작자 권리를 존중합니다','작품의 권리는 기존 권리자에게 있으며 소소킹은 권리 양도를 요구하지 않습니다. 원본 영상은 다운로드하거나 재업로드하지 않습니다. 외부 재생이 허용된 영상은 YouTube 공식 플레이어로, 외부 재생이 제한된 공개 영상은 YouTube 원본 링크로 안내합니다.',
 '유효한 재생은 YouTube 기준에 따라 원본 조회수에 반영될 수 있지만, 모든 재생이 조회수로 집계되는 것은 아닙니다. YouTube 계정으로 실제 등록한 좋아요와 댓글은 원본에 반영됩니다. 광고 및 수익은 YouTube와 기존 권리자의 정책·계약에 따르며 별도 수익이나 홍보 성과를 보장하지 않습니다.',
 '',
 '■ 제작자 공간 이용 방법','1. 아래 제작자 공간에 접속하여 Google 계정으로 로그인합니다.',
 'https://sosoking.co.kr/creator-studio/approval/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+channelId:''),
 '2. 공식 YouTube 채널 인증을 신청하고 발급된 확인 코드를 채널 설명란에 임시 표시합니다.',
 '3. 관리자 확인 후 코드를 삭제하고, 제작자 소개와 작품 정보를 관리합니다. 소개와 신규 작품은 검토 후 공개됩니다.',
 '',
 '참여는 자유이며, 소개를 원하지 않는 작품은 인증이나 회원가입 없이 https://sosoking.co.kr/rights/ 에서 공개 중단 요청을 하실 수 있습니다.',
 'AI 콘텐츠를 만드는 제작자와 시청자가 더 쉽게 만날 수 있는 공간을 만들어 가겠습니다.',
 '',
 '소소킹 홈페이지: https://sosoking.co.kr','감사합니다.','소소킹 운영팀'
 ].join('\n')};
}
export function officialChannelLink(channelId,url){if(!/^UC[A-Za-z0-9_-]{22}$/.test(channelId||''))throw Error('공식 채널 ID를 확인하세요.');return 'https://www.youtube.com/channel/'+channelId}
export function mailDraft(email,subject,body){const to=String(email||'').trim();if(to&&!/^[^\s@,;<>?&#%]+@[^\s@,;<>?&#%]+\.[^\s@,;<>?&#%]+$/.test(to))throw Error('이메일 주소를 확인하세요.');if(/[\r\n]/.test(subject))throw Error('제목은 한 줄로 작성하세요.');return 'mailto:'+encodeURIComponent(to)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}
