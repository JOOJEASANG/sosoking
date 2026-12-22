import {searchRightsChannels,validRightsChannel} from './rights-channel-search.js';
const $=id=>document.getElementById(id),form=$('rightsForm'),button=$('rightsSend'),status=$('rightsStatus'),find=$('rightsFind'),input=$('rightsSearch'),results=$('rightsResults'),searchStatus=$('rightsSearchStatus'),videoMode=$('rightsVideoMode'),link=$('rightsLink');
let sequence=0,selected='';
const channelParam=new URLSearchParams(location.search).get('channel');
const consentLink=$('rightsToConsent');if(consentLink&&validRightsChannel(channelParam))consentLink.href='/creator-studio/approval/?tab=consent&channel='+encodeURIComponent(channelParam);
const video=new URLSearchParams(location.search).get('video');if(/^[A-Za-z0-9_-]{11}$/.test(video||'')){videoMode.open=true;link.value='https://www.youtube.com/watch?v='+video}
function clear(){sequence++;selected='';if(consentLink)consentLink.href='/creator-studio/approval/?tab=consent'+(validRightsChannel(channelParam)?'&channel='+encodeURIComponent(channelParam):'');results.replaceChildren();searchStatus.textContent='';}
input.addEventListener('input',clear);
link.addEventListener('input',()=>{if(link.value){selected='';for(const r of results.querySelectorAll('input'))r.checked=false}});
async function search(){
 clear();const q=input.value.trim(),token=sequence;if(!q){searchStatus.textContent='제작자 채널명을 입력하세요.';return}find.disabled=true;searchStatus.textContent='채널 조회 중…';
 try{const {readPublicCatalog}=await import('/cloud-catalog.js');const items=await readPublicCatalog();if(token!==sequence)return;if(!Array.isArray(items))throw Error('catalog missing');const rows=searchRightsChannels(items,q);
 for(const row of rows){const label=document.createElement('label'),radio=document.createElement('input'),body=document.createElement('span'),title=document.createElement('strong'),meta=document.createElement('small'),example=document.createElement('small');radio.type='radio';radio.name='rightsChannel';radio.value=row.id;title.textContent=row.name+' · 등록 작품 '+row.works.length+'개';meta.textContent=row.id;example.textContent=row.works.slice(0,3).join(' / ');body.append(title,meta,example);label.append(radio,body);radio.onchange=()=>{selected=row.id;link.value='';videoMode.open=false;if(consentLink)consentLink.href='/creator-studio/approval/?tab=consent&channel='+encodeURIComponent(row.id)};results.append(label)}
 searchStatus.textContent=rows.length?'신고 대상 채널을 선택하세요. 채널명과 작품을 확인해 주세요. 이 조회는 소유권 인증이 아닙니다.':'등록 작품에서 일치하는 채널을 찾지 못했습니다. 다른 이름으로 검색하거나 아래 개별 영상 신고를 이용하세요.';
 }catch{if(token===sequence)searchStatus.textContent='채널 목록을 불러오지 못했습니다. 다시 조회해주세요.'}finally{find.disabled=false}
}
find.onclick=search;if(!video&&validRightsChannel(channelParam)){input.value=channelParam;void search()}input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();if(!find.disabled)void search()}});
form.onsubmit=async e=>{e.preventDefault();if(!$('rightsConsent').checked)return;if(!validRightsChannel(selected)&&!link.value.trim()){status.textContent='대상 채널을 조회하여 선택하세요.';return}button.disabled=true;find.disabled=true;try{const {submitWork,submitRightsChannel}=await import('/intake-client.js');if(validRightsChannel(selected))await submitRightsChannel(selected);else await submitWork(link.value,'report_rights');status.textContent='권리 신고 접수 완료 (본인 미인증). 대상 작품은 보통 30분 안에 임시로 숨기고 관리자가 확인합니다. 소개 동의가 확인된 채널 등 일부는 관리자 확인 후 처리합니다.';form.reset();clear();videoMode.open=false}catch(e){status.textContent=/하루|주소|링크|채널/.test(e.message||'')?e.message:'접수하지 못했습니다. 잠시 후 다시 시도해주세요.'}finally{button.disabled=false;find.disabled=false}};
