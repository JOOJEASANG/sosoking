// Only fields explicitly reviewed for publication belong to a catalog story.
export const picks={recommend:'소소킹 추천작',month:'이달의 제작자',hidden:'숨은 명작',new:'주목할 만한 신작',award:'소소킹 선정 우수작'};
export const questions=['처음 떠올린 장면은 무엇인가요?','첫 회에서 놓치기 아쉬운 장면은요?'];
export const reactions={story:'이야기와 반전',character:'인물의 매력',mood:'분위기와 음악',next:'다음 회차 기대'};
export const requestKinds={story:'작품 소개·홍보',update:'휴재·완결·공개 일정',episode:'회차 누락·순서',fix:'작품 정보 정정',pick:'추천작 심사',interview:'제작자 인터뷰',remove:'소개 내리기',other:'기타 문의',partner:'협업·제휴 제안'};
export const requestStates={pending:'접수',reviewing:'검토 중',completed:'처리 완료',published:'소개 공개',declined:'반려',forwarded:'제작자 검토 중',accepted:'제안 수락',passed:'제안 거절'};
export const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';
export const storyFields={hook:60,point:150,entry:60,news:120,answer1:300,answer2:300};
// Characters are kept as one text with a line per person: "이름|역할|소개".
export const castFields={name:20,role:20,about:60},castMax=6;
const castPart=(value,max)=>typeof value==='string'?value.replace(/[|\s]+/g,' ').trim().slice(0,max).trim():'';
const castPerson=p=>Object.fromEntries(Object.entries(castFields).map(([k,n])=>[k,castPart(p[k],n)]));
const castPeople=rows=>rows.map(castPerson).filter(p=>p.name).slice(0,castMax);
export const castText=rows=>castPeople(rows).map(p=>[p.name,p.role,p.about].join('|')).join('\n');
export const castOf=text=>typeof text==='string'?castPeople(text.split('\n').map(line=>{const [name,role,about]=line.split('|');return {name,role,about}})):[];
export const photoId=value=>/^[0-9]{13}-[A-Za-z0-9]{20}$/.test(value||'')?value:'';
export const photoData=value=>typeof value==='string'&&/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(value)?value:'';
export const storyText=d=>({...Object.fromEntries(Object.entries(storyFields).map(([k,n])=>[k,clean(d?.[k],n)])),cast:castText(castOf(d?.cast))});
export const monthOf=(time=Date.now())=>new Date(time+32400000).toISOString().slice(0,7);
// A dated notice is kept inside the reviewed news text as "2027-01-15 공개 예정 · 설명".
const premiereForm=/^(\d{4}-\d{2}-\d{2}) 공개 예정(?: · (.*))?$/s,koreanDay=now=>new Date(now+32400000).toISOString().slice(0,10);
export const premiereNote=100;
export const joinPremiere=(date,note)=>date?date+' 공개 예정'+(note?' · '+note:''):note;
export function premiereOf(news){
 const m=premiereForm.exec(news||'');if(!m)return null;
 const at=new Date(m[1]+'T00:00:00Z');
 return Number.isFinite(at.getTime())&&at.toISOString().slice(0,10)===m[1]?{date:m[1],note:m[2]||''}:null;
}
export const premiereDay=date=>{const d=new Date(date+'T00:00:00Z');return d.getUTCMonth()+1+'월 '+d.getUTCDate()+'일('+'일월화수목금토'[d.getUTCDay()]+')'};
export const newsText=news=>{const p=premiereOf(news);return p?premiereDay(p.date)+' 공개 예정'+(p.note?' · '+p.note:''):news};
export const upcomingWorks=(works,now=Date.now())=>works.flatMap(w=>{const p=premiereOf(getStory(w,now)?.news);return p?[{w,...p}]:[]}).sort((a,b)=>a.date.localeCompare(b.date)||a.w.title.localeCompare(b.w.title));
export function getStory(work,now=Date.now()){
 const s=work?.creatorStory;
 if(!s||work.hidden||!work.sourceChannelId||work.sourceChannelId!==s.channelId)return null;
 const pick=Object.hasOwn(picks,s.pick)&&(s.pick!=='month'||s.month===monthOf(now))?s.pick:'';
 const text=storyText(s),dated=premiereOf(text.news);
 if(dated&&dated.date<koreanDay(now))text.news='';
 return {...text,photos:text.cast?photoId(s.photos):'',pick,reason:pick?clean(s.reason,180):'',profile:/^[a-f0-9-]{36}$/.test(s.profile||'')?s.profile:''};
}
export function reviewedStory(work,request,selection,profile='',now=Date.now()){
 if(!work||work.hidden||!request.channelId||work.sourceChannelId!==request.channelId||work.id!==request.workId)throw Error('공개 작품과 인증 채널을 다시 확인하세요.');
 if(!['story','pick','interview'].includes(request.kind))throw Error('공개할 수 없는 요청입니다.');
 const s=storyText(request);
 if(!s.hook)throw Error('한 줄 소개가 필요합니다.');
 if(selection.pick&&!Object.hasOwn(picks,selection.pick))throw Error('선정 항목을 확인하세요.');
 if(selection.pick&&!clean(selection.reason,180))throw Error('선정 이유를 입력하세요.');
 return {...s,photos:s.cast?photoId(selection.photos):'',channelId:work.sourceChannelId,profile,
  pick:selection.pick||'',reason:selection.pick?clean(selection.reason,180):'',
  month:selection.pick==='month'?monthOf(now):''};
}
export function socialUrl(value){
 if(!value)return '';
 try{const u=new URL(value);
 if(u.protocol!=='https:'||u.port||u.username||u.password||!['instagram.com','x.com','threads.net','threads.com','facebook.com','tiktok.com','blog.naver.com','youtube.com'].includes(u.hostname.replace(/^www\./,'')))return '';
 if(!/^\/@?[\w.\-]+\/?$/.test(u.pathname))return '';
 if(u.hostname.endsWith('youtube.com')&&!u.pathname.startsWith('/@'))return '';
 return u.origin+u.pathname;
 }catch{return ''}
}
