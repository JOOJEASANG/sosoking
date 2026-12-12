import {canCatchUp,countCoverage,FALLBACK_DELAY,RETRY_DELAY} from '../../scripts/flix-youtube-refresh.mjs';
import {YOUTUBE_STATS_LIMIT,YOUTUBE_STATS_MAX_AGE} from '../../public/flix/youtube-counts.js';
import {RECOMMENDATIONS_CACHE} from '../../public/flix/data-cache.js';

const dateFormat=new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const time=stamp=>dateFormat.format(stamp);
function el(tag,text){
 const element=document.createElement(tag);
 if(text!==undefined)element.textContent=text;
 return element;
}

export function mountYoutubePanel({root,watch,refresh,getWorks,active}){
 const lifetime=new AbortController(),options={signal:lifetime.signal};
 const live=()=>active()&&!lifetime.signal.aborted;
 const panel=el('section'),head=el('div'),heading=el('h2','YouTube 원본 통계'),badge=el('span');
 panel.id='youtubeMetrics';
 head.append(heading,badge);
 const stats=el('dl'),fields=['마지막 갱신','수집한 원본','미수집'].map(label=>{
  const pair=el('div'),value=el('dd','확인 중');
  pair.append(el('dt',label),value);stats.append(pair);return value;
 });
 const details=el('details'),summary=el('summary'),list=el('ul'),more=el('button','목록 더 보기');
 const foot=el('div'),note=el('p'),button=el('button','지금 갱신'),message=el('p');
 more.type=button.type='button';button.disabled=true;details.hidden=true;
 message.setAttribute('role','status');heading.id='youtubeMetricsTitle';panel.setAttribute('aria-labelledby',heading.id);
 details.append(summary,list,more);foot.append(note,button);panel.append(head,stats,details,foot,message);
 root.append(panel);
 let ready=false,busy=false,failed=false,raw,info,rows=[],retryAt=0,automaticAt=0,timer,stop;
 function nextPage(){
  const start=list.childElementCount;
  for(const {id,name,field} of rows.slice(start,start+25)){
   const li=el('li'),link=el('a',name+' ↗');
   link.href='https://www.youtube.com/watch?v='+encodeURIComponent(id);
   link.target='_blank';link.rel='noopener noreferrer';
   li.append(link,el('span',field?field+' 정보 없음':'미수집'));list.append(li);
  }
  more.hidden=list.childElementCount>=rows.length;
 }
 details.ontoggle=()=>{if(details.open&&!list.childElementCount)nextPage()};
 more.onclick=nextPage;
 function render(){
  clearTimeout(timer);
  if(!live()||!ready)return;
  const now=Date.now(),{at,expired,total,covered,missing,partial,due,requests}=info;
  const delay=now>=due;
  const limited=total>YOUTUBE_STATS_LIMIT;
  badge.textContent=!total?'공개 영상 없음':limited?'한도 확인':!at?'첫 수집 대기':expired?'24시간 경과':
   now>=due+FALLBACK_DELAY?'갱신 지연':delay?'갱신 대기':missing.length?'일부 미수집':'수집 완료';
  badge.dataset.warn=String(!!total&&(delay||missing.length>0||limited));
  fields[0].textContent=at?time(at):'기록 없음';
  fields[1].textContent=covered.toLocaleString('ko-KR')+' / '+total.toLocaleString('ko-KR')+'개';
  fields[2].textContent=missing.length.toLocaleString('ko-KR')+'개';
  note.textContent=limited?'공개 원본이 '+YOUTUBE_STATS_LIMIT+'개를 초과했습니다.':
   !total?'공개한 회차와 몰아보기를 기준으로 표시합니다.':
   (expired?'24시간이 지난 수치는 표시하지 않습니다.':at?(delay?'갱신 기준 시각 ':'다음 갱신 기준 ')+time(due)+' (한국 시간)':'첫 통계 수집을 준비합니다.')+
   '\n조회수·좋아요 · 6시간 간격 · API '+requests+'회 예상';
  button.disabled=busy||!total||limited||now<retryAt;
  button.textContent=busy?'갱신 중…':now<retryAt?Math.ceil((retryAt-now)/60000)+'분 후 갱신 가능':'지금 갱신';
  if(busy||!total||limited)return;
  const when=Math.max(automaticAt,at?due+FALLBACK_DELAY:0);
  if(!document.hidden&&navigator.onLine&&when<=now&&canCatchUp(info,now)){
   void update(true);return;
  }
  const future=[due,when,retryAt,at?at+YOUTUBE_STATS_MAX_AGE:0].filter(t=>t>now);
  if(retryAt>now)future.push(now+60000);
  if(future.length)timer=setTimeout(recompute,Math.max(1000,Math.min(...future)-now+100));
 }
 function recompute(){
  if(!live()||!ready)return;
  info=countCoverage(getWorks(),raw);
  rows=[...info.missing,...info.partial];
  summary.textContent='미수집 '+info.missing.length+'개 · 일부 수치 없음 '+info.partial.length+'개';
  details.hidden=!rows.length;list.replaceChildren();
  if(details.open)nextPage();
  render();
 }
 async function update(automatic){
  if(!live()||busy||!ready)return;
  busy=true;render();
  message.textContent=automatic?'예약 갱신이 늦어져 통계를 확인하고 있습니다.':'최신 통계를 확인하고 있습니다.';
  automaticAt=Date.now()+RETRY_DELAY;
  try{
   const result=await refresh(automatic,(n,total)=>{
    if(live())message.textContent='원본 '+n+' / '+total+'개 확인 중…';
   });
   if(!live())return;
   if(result.skipped){
    if(result.retryAt&&!automatic)retryAt=result.retryAt;
    message.textContent=result.retryAt?'다른 갱신 요청이 있어 중복 조회를 건너뛰었습니다.':'최신 통계가 이미 반영됐습니다.';
   }else{
    retryAt=result.retryAt;
    raw=result.json;
    try{localStorage.removeItem(RECOMMENDATIONS_CACHE)}catch{}
    message.textContent='조회수와 좋아요를 저장했습니다. 방문자 화면은 저장된 정보가 갱신되면 반영됩니다.';
   }
  }catch(e){
   if(!live())return;
   message.textContent=e.code==='permission-denied'?'관리자 권한이나 공개 목록 변경 여부를 확인하고 화면을 다시 열어 주세요.':
    e.httpStatus===403?'YouTube API 사용 한도와 키 설정을 확인해 주세요. 기존 수치는 유지됩니다.':
    e.code||e.name==='AbortError'?'연결을 확인한 뒤 다시 시도해 주세요. 기존 수치는 유지됩니다.':e.message;
  }finally{
   busy=false;recompute();
  }
 }
 function connect(){
  stop?.();button.disabled=true;failed=false;
  stop=watch(value=>{
   if(!live())return;
   if(!ready||(!busy&&raw!==value))message.textContent='';
   ready=true;raw=value;recompute();
  },()=>{
   if(!live())return;
   ready=false;failed=true;clearTimeout(timer);button.disabled=false;button.textContent='다시 연결';
   badge.textContent='연결 확인';message.textContent='통계 연결을 확인할 수 없습니다. 다시 연결해 주세요.';
  });
 }
 button.onclick=()=>failed?connect():update(false);
 document.addEventListener('visibilitychange',recompute,options);
 document.addEventListener('operator-published',recompute,options);
 window.addEventListener('online',recompute,options);
 connect();
 return ()=>{lifetime.abort();clearTimeout(timer);stop?.();panel.remove()};
}
