export const outreachStates={ready:'요청 준비',sent:'안내문 발송 완료',waiting:'회신 대기',replied:'회신 확인',declined:'협업 거절',closed:'협업 연락 종료'};
export const outreachMethods={none:'미발송',email:'이메일',channel:'채널에서 직접 연락',other:'기타 공식 연락처'};
export function outreachDraft(name,work='',channelId=''){
 const n=String(name||'제작자').trim().slice(0,120),w=String(work||'').trim().slice(0,200);
 return {subject:'[소소킹] '+n+'님께 AI 영화·드라마 작품 협업 제안',body:[
 n+'님, 안녕하세요.','AI 영화·드라마 전문 큐레이션 사이트 소소킹(SOSOKING) 운영팀입니다.',
 w?'제작자님의 작품 「'+w+'」을 더 많은 시청자에게 소개하고자 협업을 제안드립니다.':'제작자님의 작품을 더 많은 시청자에게 소개하고자 협업을 제안드립니다.',
 '',
 '■ 저작권과 영상 운영','• 작품 저작권은 기존 권리자에게 유지되며 권리를 양도받지 않습니다.','• 원본 영상은 다운로드·재업로드하지 않고 YouTube 공식 플레이어로 재생합니다.','• YouTube의 기준에 따라 유효한 조회로 인정된 재생은 원본 영상 조회수에 반영될 수 있습니다. 실제 YouTube 계정으로 등록된 좋아요와 댓글은 원본 영상에 반영됩니다. 모든 재생이 조회수로 집계되는 것은 아닙니다.','• YouTube 광고 및 수익은 YouTube와 기존 권리자의 정책·계약에 따르며 소소킹이 별도로 수익을 나누거나 보장하지 않습니다.','• 관리자가 공식 원본을 검토해 소개하며 원치 않는 공개는 https://sosoking.co.kr/rights/ 에서 중단을 요청할 수 있습니다.',
 '',
 '■ 제작자에게 무료 제공','• 제작자 전용 공개 홈페이지, 소개, 작품 목록, 제작노트, 제작 과정, 신작·연재 소식','• 공식 YouTube 채널 연결 및 제작자 전용 홍보 주소','• 신규 작품과 후속 회차 등록 신청','• 가입비·스튜디오 이용료 없음',
 '',
 '■ 참여 방법','1. https://sosoking.co.kr/creator-studio/approval/'+(/^UC[A-Za-z0-9_-]{22}$/.test(channelId)?'?channel='+channelId:'')+' 접속 후 Google 계정으로 로그인','2. 본인 공식 YouTube 채널을 확인하고 인증 신청','3. 채널 설명란에 발급된 소유 확인 코드를 임시 표시하고 관리자 확인 후 삭제','4. 공개 작품을 확인하고 원하는 경우 공개 중단 요청','5. 내 스튜디오에서 제작자 소개와 신작 정보를 무료로 관리',
 '',
 '원치 않는 공개는 중단을 요청할 수 있으며 협업은 자율입니다. 원하시는 경우에만 참여해 주세요.','홈페이지: https://sosoking.co.kr','감사합니다. 소소킹 운영팀'
 ].join('\n')};
}
export function officialChannelLink(channelId,url){if(!/^UC[A-Za-z0-9_-]{22}$/.test(channelId||''))throw Error('공식 채널 ID를 확인하세요.');return 'https://www.youtube.com/channel/'+channelId}
export function mailDraft(email,subject,body){const to=String(email||'').trim();if(to&&!/^[^\s@,;<>?&#%]+@[^\s@,;<>?&#%]+\.[^\s@,;<>?&#%]+$/.test(to))throw Error('이메일 주소를 확인하세요.');if(/[\r\n]/.test(subject))throw Error('제목은 한 줄로 작성하세요.');return 'mailto:'+encodeURIComponent(to)+'?subject='+encodeURIComponent(subject)+'&body='+encodeURIComponent(body)}
