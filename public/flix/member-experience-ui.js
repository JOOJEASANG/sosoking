import {ratingParts,ratingAverage,ratingTotals,RATING_PUBLIC_MIN} from './experience-core.js';
const $=id=>document.getElementById(id),hints={story:'이야기 흐름',visual:'화면과 연출',art:'메시지와 여운',craft:'편집과 목소리',fun:'보는 즐거움'};
let conn=null,profile=null,accountEpoch=0,work=null,workEpoch=0,rating=null,ratingBusy=false,wanted=null,loadRating=()=>{},totals,readTotals=()=>Promise.reject();
export function setMemberExperience(connection,user){if(conn===connection&&profile===user)return;conn=connection;profile=user;accountEpoch++;rating=null;ratingBusy=false;paintRating();if(wanted&&wanted===work&&profile&&conn?.rateWork){$('memberDialog').close();$('workRating').scrollIntoView({block:'center'});loadRating()}const supported=!!(profile&&conn?.saveLibrary&&conn?.loadLibrary);if($('personalCloud'))$('personalCloud').hidden=!supported;if($('personalName'))$('personalName').textContent=profile?.name?profile.name+'님의 보관함':'나의 보관함';if($('personalStorageMode'))$('personalStorageMode').textContent=supported?'이 기기에 저장 · 설정에서 계정에도 저장할 수 있습니다':'이 기기에 저장';if($('personalAccount'))$('personalAccount').textContent=profile?'내 계정':'로그인';if($('personalCloudStatus'))$('personalCloudStatus').textContent=''}
/** Everyone sees the same public totals; the stars below belong to the member alone. */
function paintRating(){
 const root=$('workRating');if(!root)return;root.hidden=!work;
 const supported=!!(profile&&conn?.rateWork),count=totals?.count||0,open=count>=RATING_PUBLIC_MIN;
 $('ratingLoad').disabled=ratingBusy;$('ratingLoad').textContent=!supported?'로그인하고 평가':rating?'닫기':'평가하기';
 root.dataset.average=String(open);
 $('ratingValue').textContent=open?ratingAverage(totals).toFixed(1)+' / 5 · '+count.toLocaleString('ko-KR')+'명':count?count+'명 참여 · '+RATING_PUBLIC_MIN+'명부터 공개':totals?'첫 평점을 남겨 주세요':totals===null?'다섯 가지 항목별 평가':'평점 불러오는 중';
 const averages=$('ratingParts');averages.hidden=!open;
 averages.replaceChildren(...(open?Object.entries(ratingParts).map(([key,label])=>{
  const value=totals[key]/count,item=document.createElement('li'),name=document.createElement('span'),bar=document.createElement('span'),fill=document.createElement('i'),score=document.createElement('strong');
  name.textContent=label;bar.className='rating-bar';bar.setAttribute('aria-hidden','true');fill.style.width=value/5*100+'%';bar.append(fill);score.textContent=value.toFixed(1);item.append(name,' ',bar,score);return item;
 }):[]));
 $('ratingForm').hidden=!rating||!supported;$('ratingSubmit').disabled=ratingBusy;$('ratingRemove').disabled=ratingBusy||!rating?.mine.art;
}
// Undefined while it is being read, null when it could not be read. Kept for a few minutes, so switching episodes reads nothing.
const TOTALS_TTL=300000,known=new Map(),keepTotals=(id,value)=>{totals=value;known.set(id,{at:Date.now(),value})};
async function loadTotals(){
 const id=work,epoch=workEpoch,kept=known.get(id);totals=undefined;
 if(!id)return;if(kept&&Date.now()-kept.at<TOTALS_TTL){totals=kept.value;return}
 const result=await Promise.resolve().then(()=>readTotals(id)).then(ratingTotals,()=>null);
 // A vote saved meanwhile is newer than this answer.
 if(epoch!==workEpoch||totals!==undefined)return;if(result)keepTotals(id,result);else totals=null;paintRating();
}
// Set once per answer from the server: a repaint must not undo a choice that is not saved yet.
function fillRating(){for(const key of Object.keys(ratingParts)){for(const input of stars(key))input.checked=Number(input.value)===rating?.mine[key];paintStars(key)}}
const stars=key=>[...$('ratingFields').querySelectorAll(`input[name="rating-${key}"]`)],score=key=>Number(stars(key).find(i=>i.checked)?.value||0);
function paintStars(key){stars(key)[0].closest('fieldset').dataset.score=score(key)}
function buildStars(){$('ratingFields').replaceChildren(...Object.entries(ratingParts).map(([key,label])=>{const row=document.createElement('fieldset'),name=document.createElement('legend'),hint=document.createElement('small'),group=document.createElement('div');hint.textContent=hints[key];name.append(label,hint);group.className='rating-stars';for(let n=1;n<=5;n++){const item=document.createElement('label'),input=document.createElement('input'),star=document.createElement('span');input.type='radio';input.name='rating-'+key;input.value=n;input.required=true;input.setAttribute('aria-label',n+'점');input.onchange=()=>paintStars(key);star.textContent='★';star.setAttribute('aria-hidden','true');item.append(input,star);group.append(item)}row.dataset.score=0;row.append(name,group);return row}))}
/** Shows the stars; a visitor without an account logs in first and then finds the stars open. */
export function openRating(){
 if(!work)return;$('workRating').scrollIntoView({block:'center'});
 if(profile&&conn?.rateWork)loadRating();else{wanted=work;$('memberAccount').click()}
}
export function showWorkRating(id){if(work===id)return;work=id;wanted=null;workEpoch++;rating=null;ratingBusy=false;const status=$('ratingStatus');if(status)status.textContent='';void loadTotals();paintRating()}
export function installMemberExperience(getLocal,applyRemote,readPublicTotals){
 if(readPublicTotals)readTotals=readPublicTotals;
 const run=async(action)=>{if(!profile||!conn)return;const stamp=accountEpoch,client=conn,status=$('personalCloudStatus');const buttons=['personalUpload','personalDownload','personalDelete'].map($);buttons.forEach(b=>b.disabled=true);try{if(action==='save'){if(!confirm('현재 기기의 개인 공간 기록을 Google 계정에 저장할까요? 이전 계정 백업을 덮어씁니다.'))return;await client.saveLibrary(getLocal());if(stamp===accountEpoch)status.textContent='계정에 저장했습니다. 다른 기기에서 불러오세요.'}else if(action==='load'){const data=await client.loadLibrary();if(stamp!==accountEpoch)return;if(!data){status.textContent='저장된 계정 기록이 없습니다.';return}if(confirm('현재 기기의 개인 공간 기록을 계정 기록으로 교체할까요?')){if(stamp!==accountEpoch)return;applyRemote(data);status.textContent='계정 기록을 불러왔습니다.'}}else if(confirm('서버에 저장된 개인 공간 백업을 삭제할까요? 기기 기록은 유지합니다.')){await client.deleteLibrary();if(stamp===accountEpoch)status.textContent='계정 백업 삭제 완료'}}catch(e){if(stamp===accountEpoch)status.textContent=e.message||'계정 기록 처리 실패'}finally{buttons.forEach(b=>b.disabled=false)}};
 for(const [id,action] of [['personalUpload','save'],['personalDownload','load'],['personalDelete','delete']])if($(id))$(id).onclick=()=>run(action);$('personalAccount').onclick=()=>$('memberAccount').click();
 const rate=async vote=>{if(!profile||!conn||!work||ratingBusy)return;const a=accountEpoch,w=workEpoch,id=work;ratingBusy=true;paintRating();$('ratingStatus').textContent='';try{const result=vote?await conn.rateWork(id,vote):await conn.readRating(id);if(a===accountEpoch&&w===workEpoch){rating=result;keepTotals(id,result);fillRating();$('ratingStatus').textContent=!vote?'':vote.art?'평점을 저장했습니다.'+(result.count<RATING_PUBLIC_MIN?' '+RATING_PUBLIC_MIN+'명이 참여하면 평균이 공개됩니다.':''):'평점을 취소했습니다.'}}catch(e){if(a===accountEpoch&&w===workEpoch)$('ratingStatus').textContent='평점을 처리하지 못했습니다. 잠시 후 다시 시도하세요.'}finally{if(a===accountEpoch&&w===workEpoch){ratingBusy=false;paintRating()}}};
 const every=read=>Object.fromEntries(Object.keys(ratingParts).map(key=>[key,read(key)]));buildStars();
 loadRating=()=>{wanted=null;rate()};$('ratingLoad').onclick=()=>{if(profile&&rating){rating=null;$('ratingStatus').textContent='';paintRating()}else openRating()};$('ratingForm').onsubmit=e=>{e.preventDefault();rate(every(score))};$('ratingRemove').onclick=()=>rate(every(()=>0));paintRating();
}
