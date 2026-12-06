import {consentTerms,consentStatement} from './channel-consent.js';
const readScope='https://www.googleapis.com/auth/youtube.readonly';
const validChannel=id=>/^UC[A-Za-z0-9_-]{22}$/.test(id||'');
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node};
const link=(text,href)=>{const a=el('a',text);a.href=href;return a};
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b};
export function quickConsentConfig(data){
 try{const url=new URL(data?.endpoint);if(url.protocol!=='https:'||!url.hostname.endsWith('.run.app')||url.username||url.password||url.port||url.pathname!=='/api/creator-consent'||url.search||url.hash||!/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(data.clientId))return null;return {endpoint:url.href,clientId:data.clientId}}catch{return null}
}
export async function readQuickConsentConfig(){try{const r=await fetch('/creator-consent-config.json',{cache:'no-store'});return r.ok?quickConsentConfig(await r.json()):null}catch{return null}}
function loadGoogle(){if(window.google?.accounts?.oauth2)return Promise.resolve();return new Promise((resolve,reject)=>{const script=el('script');script.src='https://accounts.google.com/gsi/client';script.async=true;const timer=setTimeout(()=>{script.remove();reject(Error('Google 인증 연결 시간 초과'))},15000);script.onload=()=>{clearTimeout(timer);resolve()};script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('Google 인증을 불러오지 못했습니다.'))};document.head.append(script)})}
export function mountQuickConsent(root,{config,channelId='',request=fetch,googleReady=loadGoogle,googleApi=()=>window.google?.accounts?.oauth2}={}){
 const scope=validChannel(channelId)?channelId:'',suffix=scope?'&channel='+encodeURIComponent(scope):'',rights='/rights/'+(scope?'?channel='+encodeURIComponent(scope):'');
 let generation=0,token='',action='',choices=[];
 const wrap=el('section');wrap.id='quickConsent';wrap.className='channel-consent quick-consent';
 const message=el('p');message.setAttribute('role','status');message.setAttribute('aria-live','polite');
 const content=el('div');wrap.append(content,message);root.replaceChildren(wrap);root.hidden=false;
 const say=text=>message.textContent=text;
 const reset=()=>{generation++;token='';choices=[];action='';showChoice()};
 async function api(input,access){const response=await request(config.endpoint,{method:'POST',headers:{Authorization:'Bearer '+access,'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(25000)});const data=await response.json();if(!response.ok)throw Error(typeof data.error==='string'?data.error:'인증 연결을 확인하세요.');return data}
 function showChoice(){
  content.replaceChildren(el('h2','작품 소개 동의·철회'),el('p','별도 회원가입은 필요하지 않습니다. 기존 YouTube 계정으로 채널을 확인하고 의사를 선택해 주세요.'));
  if(scope)content.append(el('p','안내받은 대상 채널: '+scope));
  const agree=button('작품 소개 동의하기',()=>prepare('agreed')),withdraw=button('작품 소개 거부·철회하기',()=>prepare('withdrawn'));agree.className='consent-agree';withdraw.className='consent-withdraw';content.append(agree,withdraw,el('p','제작자 공간 이용은 선택입니다. 동의 후 사이트에 로그인 상태로 남지 않으며 작품 소개만 유지할 수 있습니다.'),link('자동 인증이 어려운 경우 · 기존 채널 인증','/creator-studio/approval/?tab=consent&manual=1'+suffix),link('로그인 없이 권리 신고 (본인 미인증 · 관리자 확인)',rights));say('');
 }
 async function prepare(next){
  const g=++generation;token='';action=next;choices=[];content.replaceChildren(el('h2',action==='agreed'?'작품 소개 동의':'작품 소개 거부·철회'),el('p','Google에서 해당 YouTube 채널을 선택해 주세요. 채널 ID 확인에 필요한 읽기 전용 권한만 요청합니다. 영상·댓글·채널은 수정하지 않습니다.'));
  const auth=button('Google 계정으로 채널 인증',()=>{});auth.className='consent-agree';auth.disabled=true;content.append(auth,button('이전으로',reset));say('Google 인증 연결 준비 중');
  try{await googleReady();if(g!==generation)return;const oauth=googleApi();if(!oauth)throw Error('Google 인증 연결을 확인하세요.');
   const client=oauth.initTokenClient({client_id:config.clientId,scope:readScope,include_granted_scopes:false,callback:async response=>{
    if(g!==generation)return;
    if(response.error||!response.access_token||!oauth.hasGrantedAllScopes(response,readScope)){say('YouTube 읽기 권한을 승인하고 다시 인증해 주세요.');auth.disabled=false;return}
    token=response.access_token;auth.disabled=true;say('YouTube 채널 확인 중');
    try{const data=await api({action:'inspect',channelId:scope},token);if(g!==generation)return;choices=(data.channels||[]).filter(row=>validChannel(row.id)&&(!scope||row.id===scope));if(!choices.length)throw Error('일치하는 채널이 없습니다.');showDecision()}catch(e){if(g===generation){token='';say(e.message);auth.disabled=false}}
   },error_callback:()=>{if(g===generation){token='';say('인증 창을 닫았거나 팝업이 차단되었습니다.');auth.disabled=false}}});
   auth.onclick=()=>{if(g!==generation||auth.disabled)return;auth.disabled=true;try{client.requestAccessToken({prompt:'select_account'})}catch{auth.disabled=false;say('인증 창을 열 수 없습니다.')}};
   auth.disabled=false;say('');
  }catch(e){if(g===generation)say(e.message+' · 기존 인증 또는 공식 회신을 이용해 주세요.')}
 }
 function showDecision(){
  const g=generation;
  const select=el('select');select.setAttribute('aria-label','인증된 제작자 채널');
  for(const row of choices){const option=el('option',row.name+' ('+row.id+')');option.value=row.id;select.append(option)}
  const state=el('p'),terms=el('ul');
  for(const term of consentTerms)terms.append(el('li',term));
  const label=el('label');label.className='channel-consent-check';const check=el('input');check.type='checkbox';label.append(check,el('span',action==='agreed'?consentStatement:'본인 채널의 작품 소개를 거부하거나 기존 동의를 철회하고, 소소킹의 채널 전체 공개 중단을 요청합니다.'));
  const submit=button(action==='agreed'?'확인 및 동의하기':'확인 및 철회하기',async()=>{
   if(g!==generation||!check.checked||!token||submit.disabled)return;submit.disabled=true;check.disabled=true;select.disabled=true;
   try{const result=await api({action,channelId:select.value,termsVersion:1,confirmed:true},token);if(g!==generation)return;token='';choices=[];const row=result.channel;content.replaceChildren(el('h2',row.state==='agreed'?'작품 소개 동의 완료':'공개 중단 요청 접수 완료'),el('p',row.name+' · '+(row.state==='agreed'?'별도 가입 없이 동의가 기록되었습니다. 제작자 공간은 이용하지 않아도 됩니다.':row.processed?'공개 중단 처리 완료':'자동 공개 중단 처리 대기 중입니다.')),link('홈으로 이동','/'),link('제작자 공간 이용 (선택)','/creator-studio/approval/?channel='+encodeURIComponent(row.id)),button('다른 의사 선택',reset));say('인증 세션을 종료했습니다. Google 권한은 Google 계정의 연결된 앱에서 관리할 수 있습니다.')}catch(e){if(g===generation){say(e.message);check.disabled=false;select.disabled=false;update()}}
  });
  submit.className=action==='agreed'?'consent-agree':'consent-withdraw';
  const update=()=>{const row=choices.find(x=>x.id===select.value),blocked=action==='agreed'&&row?.state==='withdrawn'&&!row.processed;state.textContent='현재 상태: '+(row?.state==='agreed'?'동의 완료':row?.state==='withdrawn'?row.processed?'공개 중단 완료':'공개 중단 처리 대기':'미동의')+(blocked?' · 처리 후 다시 동의할 수 있습니다.':'');submit.disabled=blocked||!check.checked};
  select.onchange=()=>{check.checked=false;update()};check.onchange=update;
  content.replaceChildren(el('h2','인증된 채널 확인'),select,state,terms,label,submit,button('취소',reset));update();say('채널과 내용을 확인한 후 선택을 완료해 주세요.');
 }
 window.addEventListener('pagehide',()=>{token='';generation++},{once:true});showChoice();return wrap
}
