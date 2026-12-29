import {rememberedClassificationOptions,rememberClassificationOption,forgetClassificationOption} from './curation-core.js';
import {classificationFields,classificationName,managedGenreOptions,genreSettingsRows,classifications,distinctLabels,newClassification,MAX_SELECTED_CLASSES,formOptions,workFormType,secondaryGenreLabels,secondaryGenreOptions,secondaryFields,releaseFilmType} from './classification.js';

export const savedLabels=()=>distinctLabels([...rememberedClassificationOptions('type'),...rememberedClassificationOptions('genre')]);
const same=(a,b)=>classificationName(a).toLocaleLowerCase('ko')===classificationName(b).toLocaleLowerCase('ko');
export const forgetLabel=label=>forgetClassificationOption(t=>same(t,label));
export function installClassificationPicker(root,getWorks,{bulk=false}={}){
 root.classList.add('class-picker');
 root.innerHTML=`
  <div class="class-header"><strong>1차 · 작품 유형</strong></div><div class="class-form-buttons" role="group" aria-label="작품 유형"></div>
  <div class="class-header"><strong>2차 · 장르</strong><span class="class-count"></span></div>
  <div class="class-selected" aria-label="선택한 분류"></div>
  <div class="class-fields">
    <select aria-label="기존 분류 선택"></select>
    <div class="class-new"><input type="text" maxlength="24" aria-label="새 분류 이름" placeholder="새 분류 이름"><button type="button">추가</button></div>
  </div>
  <div class="class-suggestions" aria-label="자주 쓰는 분류"></div>
  <small class="class-help"></small><small class="class-error" role="status"></small>`;
 const find=s=>root.querySelector(s);
 const select=find('select'),input=find('input'),chosen=find('.class-selected'),popular=find('.class-suggestions'),error=find('.class-error');
 find('.class-help').textContent=bulk?'한 번에 최대 3개 분류를 일괄 적용합니다.':'최대 3개 선택 · 기존 분류가 3개를 넘으면 그대로 유지할 수 있습니다. 같은 시리즈는 첫 분류를 맞춰 주세요.';
 let labels=[],original,formType='';
 function chip(t,action,remove=false){
  const b=document.createElement('button');
  b.type='button';b.textContent=remove?t+' ×':t;
  b.dataset.label=t;b.setAttribute('aria-label',t+(remove?' 제거':' 추가'));b.onclick=()=>action(t);
  return b;
 }
 function refresh(){
  const forms=find('.class-form-buttons'),inferred=original?.episodes?workFormType(original):'';
  const choices=formOptions(getWorks());
  forms.replaceChildren(...[{label:'',name:bulk?'유형 유지':'자동 판정'+(inferred?' · '+(choices.find(r=>r.label===inferred)?.name||inferred):'')},...choices,...(formType&&!choices.some(r=>r.label===formType)?[{label:formType,name:formType}]:[])].map(({label,name})=>{const b=document.createElement('button');b.type='button';b.textContent=name||label;b.dataset.formType=label;b.setAttribute('aria-pressed',String(formType===label));b.onclick=()=>{formType=label;refresh();root.dispatchEvent(new Event('input',{bubbles:true}))};return b}));
  const available=secondaryGenreOptions(getWorks(),{includePresets:true,extra:savedLabels()}).filter(({label})=>!labels.some(t=>same(t,label)));
  select.replaceChildren(new Option('기존 분류 선택',''),...available.map(({label,name})=>new Option(name||label,label)));
  chosen.replaceChildren(...labels.map(t=>chip(t,remove,true)));
  if(!labels.length)chosen.textContent=bulk?'선택한 분류 없음':'미분류';
  find('.class-count').textContent=labels.length+' / '+MAX_SELECTED_CLASSES+'개 선택';
  popular.replaceChildren(...available.slice(0,8).map(({label,name})=>{const b=chip(label,add);if(name){b.textContent=name;b.setAttribute('aria-label',name+' 추가')}return b}));
 }
 function change(next){
  labels=next;error.textContent='';refresh();
  root.dispatchEvent(new Event('input',{bubbles:true}));
 }
 function add(value,custom=false){
  try{
   const name=custom?newClassification(value):value;
   if(['단편','시리즈','기타','영화'].includes(name))throw Error('작품 유형은 1차에서 선택하세요.');
   const existing=secondaryGenreOptions(getWorks(),{includePresets:true,extra:savedLabels()}).find(x=>same(x.label,name)||same(x.name||x.label,name));
   const hidden=genreSettingsRows(getWorks(),savedLabels()).find(r=>same(r.label,name)||same(r.name,name));
   if(hidden&&hidden.state!=='active')throw Error('관리자가 사용 중지한 분류입니다.');
   const t=existing?.label||name;
   if(!custom&&!existing)throw Error('사용할 수 없는 분류입니다.');
   if(labels.some(x=>same(x,t)))throw Error('이미 선택한 분류입니다.');
   if(labels.length>=MAX_SELECTED_CLASSES)throw Error('최대 3개까지 선택할 수 있습니다. 기존 분류를 먼저 제거하세요.');
   if(t==='기타'&&labels.length)throw Error('다른 분류를 선택하지 않았을 때만 기타를 선택할 수 있습니다.');
   const next=[...labels,t];
   secondaryFields(next,original);
   if(custom&&!existing)rememberClassificationOption('type',t);
   if(custom)input.value='';
   change(next);
  }catch(e){error.textContent=e.message;select.value=''}
 }
 function remove(t){change(labels.filter(x=>x!==t));select.focus({preventScroll:true})}
 select.onchange=()=>{if(select.value)add(select.value)};
 find('.class-new button').onclick=()=>add(input.value,true);
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();add(input.value,true)}};

 function set(w){
  original=w;labels=secondaryGenreLabels(w);formType=w?.workForm||'';input.value='';error.textContent='';refresh();
 }
 set();
 return {set,refresh,values:()=>[...labels],form:()=>formType,fields:()=>releaseFilmType({...secondaryFields(labels,original),...(formType?{workForm:formType}:original?.workForm?{workForm:null}:{})})};
}
