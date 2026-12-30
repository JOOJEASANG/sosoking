import {consentTerms,consentStatement} from './channel-consent.js';
const readScope='https://www.googleapis.com/auth/youtube.readonly';
const validChannel=id=>/^UC[A-Za-z0-9_-]{22}$/.test(id||'');
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node};
const link=(text,href)=>{const a=el('a',text);a.href=href;return a};
const button=(text,fn)=>{const b=el('button',text);b.type='button';b.onclick=fn;return b};
export function quickConsentConfig(data){
 try{const url=new URL(data?.endpoint);if(url.protocol!=='https:'||!url.hostname.endsWith('.run.app')||url.username||url.password||url.port||url.pathname!=='/api/creator-consent'||url.search||url.hash||!/^\d+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(data.clientId))return null;return {endpoint:url.href,clientId:data.clientId}}catch{return null}
}
export async function readQuickConsentConfig(){try{const r=await fetch('/creator-consent-config.json',{cache:'no-store',signal:AbortSignal.timeout(5000)});return r.ok?quickConsentConfig(await r.json()):null}catch{return null}}
function loadGoogle(){if(window.google?.accounts?.oauth2)return Promise.resolve();return new Promise((resolve,reject)=>{const script=el('script');script.src='https://accounts.google.com/gsi/client';script.async=true;const timer=setTimeout(()=>{script.remove();reject(Error('Google 인증 연결 시간 초과'))},15000);script.onload=()=>{clearTimeout(timer);resolve()};script.onerror=()=>{clearTimeout(timer);script.remove();reject(Error('Google 인증을 불러오지 못했습니다.'))};document.head.append(script)})}
export function mountQuickConsent(root,{config,channelId='',request=fetch,googleReady=loadGoogle,googleApi=()=>window.google?.accounts?.oauth2}={}){

 const scope=validChannel(channelId)?channelId:'',suffix=scope?'&channel='+encodeURIComponent(scope):'',rights='/rights/'+(scope?'?channel='+encodeURIComponent(scope):'');
 let generation=0,accessToken='',choices=[],oauth=null,busy=false;
 const wrap=el('section');wrap.id='quickConsent';wrap.className='channel-consent quick-consent';
 const message=el('p');message.setAttribute('role','status');message.setAttribute('aria-live','polite');
 const content=el('div');wrap.append(content,message);root.replaceChildren(wrap);root.hidden=false;
 const say=text=>message.textContent=text;
 function endSession(){accessToken='';choices=[]}
 async function api(input){if(!accessToken)throw Error('YouTube 채널 인증이 필요합니다.');const response=await request(config.endpoint,{method:'POST',headers:{Authorization:'Bearer '+accessToken,'Content-Type':'application/json'},body:JSON.stringify(input),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(25000)});const data=await response.json();if(!response.ok)throw Error(typeof data.error==='string'?data.error:'인증 연결을 확인하세요.');return data}
 async function reset(){if(busy)return;generation++;await endSession();showLogin()}
 function showLogin(){
  if(!config){
   content.replaceChildren(el('h2','공식 채널 답글 또는 이메일로 회신해 주세요'),el('p','안내받은 작품명과 채널 주소를 적고 소개 동의, 거절, 철회 중 원하시는 내용을 알려주세요.'));
   if(scope)content.append(el('p','안내받은 채널 · '+scope));
   content.append(link('공개 해제 및 권리 신고',rights),link('기존 인증 제작자 로그인','/creator-studio/approval/?tab=consent&manual=1'+suffix));
   say('운영자 이메일  sosoday1976@gmail.com');
   return;
  }
  content.replaceChildren(el('h2','제작자 본인 인증 · 동의 및 철회'),el('p','YouTube 계정을 선택하고 본인 채널을 확인한 후 작품 소개에 동의하거나 거부·철회할 수 있습니다.'));
  if(scope)content.append(el('p','안내받은 대상 채널: '+scope));
  content.append(el('p','별도 회원가입이나 제작자 등급 신청은 필요하지 않습니다. YouTube 읽기 전용 권한만 요청하며 영상이나 댓글을 수정하지 않습니다. 만 14세 이상만 이용할 수 있습니다.'),link('개인정보처리 안내','/privacy/'));
  const auth=button('YouTube 계정 연결 · 채널 인증',()=>{
   if(busy||!oauth||!config)return;const g=++generation;busy=true;auth.disabled=true;say('YouTube 계정을 선택하세요.');
   const fail=message=>{if(g!==generation)return;endSession();busy=false;auth.disabled=false;say(message+' · 본인 채널 계정으로 다시 시도하세요.')};
   try{
    const client=oauth.initTokenClient({client_id:config.clientId,scope:readScope,include_granted_scopes:false,callback:async response=>{
     if(g!==generation||!busy)return;
     if(response.error||!response.access_token||!oauth.hasGrantedAllScopes(response,readScope)){fail('YouTube 읽기 권한을 승인하지 않았습니다.');return}
     accessToken=response.access_token;say('본인 YouTube 채널 확인 중');
     try{const data=await api({action:'inspect',channelId:scope});if(g!==generation)return;choices=(data.channels||[]).filter(row=>validChannel(row.id)&&(!scope||row.id===scope));if(!choices.length)throw Error('안내받은 채널과 일치하는 채널이 없습니다.');busy=false;showDecision()}
     catch(e){fail(e.message||'채널 인증 실패')}
    },error_callback:()=>fail('Google 계정 선택 창을 닫았거나 팝업이 차단되었습니다.')});
    client.requestAccessToken({prompt:'select_account'});
   }catch(e){fail(e.message||'YouTube 계정 연결 실패')}
  });auth.className='consent-agree';auth.disabled=!oauth||!config;
  content.append(auth,link('기존 인증 제작자 공간 (선택)','/creator-studio/approval/?tab=consent&manual=1'+suffix),link('로그인 없이 권리 신고 (본인 미인증 · 관리자 확인)',rights),link('운영자 문의','mailto:sosoday1976@gmail.com'));

  say(oauth?'':'YouTube 인증 연결 준비 중');
  if(!oauth){Promise.resolve().then(()=>googleReady()).then(()=>{oauth=googleApi();if(!oauth)throw Error('Google 인증 연결 실패');if(content.contains(auth)){auth.disabled=false;say('')}}).catch(()=>say('YouTube 인증 연결을 준비하지 못했습니다. 새로고침하거나 공식 회신을 이용하세요.'))}

 }
 function showDecision(){
  const g=generation,select=el('select');select.setAttribute('aria-label','인증된 제작자 채널');
  for(const row of choices){const option=el('option',row.name+' ('+row.id+')');option.value=row.id;select.append(option)}
  const state=el('p'),terms=el('ul');for(const term of consentTerms)terms.append(el('li',term));
  const decision=el('div');let action='';
  const label=el('label');label.className='channel-consent-check';const check=el('input');check.type='checkbox';const statement=el('span','');label.append(check,statement);
  const submit=button('선택 확인',async()=>{
   if(g!==generation||!check.checked||!accessToken||busy||!action||submit.disabled)return;busy=true;submit.disabled=true;check.disabled=true;select.disabled=true;agree.disabled=true;withdraw.disabled=true;cancel.disabled=true;
   try{const result=await api({action,channelId:select.value,termsVersion:1,confirmed:true});if(g!==generation)return;const row=result.channel;await endSession();content.replaceChildren(el('h2',row.state==='agreed'?'작품 소개 동의 완료':'공개 중단 요청 접수 완료'),el('p',row.name+' · '+(row.state==='agreed'?'동의가 기록되었습니다. 제작자 공간 이용은 선택입니다.':row.processed?'공개 중단 처리 완료':'자동 공개 중단 처리 대기 중입니다.')),link('홈으로 이동','/'),link('제작자 공간 이용 (선택)','/creator-studio/approval/?channel='+encodeURIComponent(row.id)),button('다시 인증하기',reset));say('동의·철회용 인증 정보를 메모리에서 지웠습니다. Google 권한은 연결된 앱에서 관리할 수 있습니다.')}
   catch(e){if(g===generation){say(e.message||'저장 실패');check.disabled=false;select.disabled=false;agree.disabled=false;withdraw.disabled=false;cancel.disabled=false;update()}}finally{busy=false}
  });
  const choose=next=>{if(busy)return;action=next;check.checked=false;decision.hidden=false;statement.textContent=action==='agreed'?consentStatement:'본인 채널의 작품 소개를 거부하거나 기존 동의를 철회하고, 소소킹의 채널 전체 공개 중단을 요청합니다.';submit.textContent=action==='agreed'?'확인 및 동의하기':'확인 및 철회하기';submit.className=action==='agreed'?'consent-agree':'consent-withdraw';agree.setAttribute('aria-pressed',String(action==='agreed'));withdraw.setAttribute('aria-pressed',String(action==='withdrawn'));update()};
  const agree=button('작품 소개 동의하기',()=>choose('agreed')),withdraw=button('작품 소개 거부·철회하기',()=>choose('withdrawn')),cancel=button('취소 · 연결 종료',reset);agree.className='consent-agree';withdraw.className='consent-withdraw';decision.hidden=true;decision.append(label,submit);
  const update=()=>{const row=choices.find(x=>x.id===select.value),blocked=action==='agreed'&&row?.state==='withdrawn'&&!row.processed;state.textContent='현재 상태: '+(row?.state==='agreed'?'동의 완료':row?.state==='withdrawn'?row.processed?'공개 중단 완료':'공개 중단 처리 대기':'미동의')+(blocked?' · 처리 후 다시 동의할 수 있습니다.':'');submit.disabled=blocked||!action||!check.checked};
  select.onchange=()=>{check.checked=false;action='';decision.hidden=true;agree.setAttribute('aria-pressed','false');withdraw.setAttribute('aria-pressed','false');update()};check.onchange=update;
  content.replaceChildren(el('h2','인증된 채널 확인'),select,state,terms,agree,withdraw,decision,cancel);update();say('인증된 본인 채널의 동의 또는 철회를 선택하세요.');
 }
 window.addEventListener('pagehide',()=>{generation++;busy=false;endSession()});window.addEventListener('pageshow',event=>{if(event.persisted&&wrap.isConnected){generation++;busy=false;endSession();showLogin()}});showLogin();return wrap
}
