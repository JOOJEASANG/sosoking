import {UNCLASSIFIED,episodeSpan,genreTags,workTypeValue} from './curation-core.js';

// Map exact labels only. Titles, descriptions and the source catalog stay untouched.
export const MAX_SELECTED_CLASSES=3;
export const GENRE_CHOICES=Object.freeze(['드라마','애니메이션','로맨스','액션','코미디','판타지','SF','스릴러','미스터리','공포','범죄','수사','사극','무협','모험','가족','감동','힐링','일상','청춘','성장','학교','직장','의학','법정','전쟁','재난','스포츠','음악','역사','다큐멘터리']);
export const FORM_CHOICES=Object.freeze(['단편','시리즈','기타']);
const aliases=new Map([['코메디','코미디'],['호러','공포'],['sf','SF']]);
export function classificationName(value){
 const name=String(value??'').normalize('NFKC').trim().replace(/\s+/gu,' ');
 return aliases.get(name.toLocaleLowerCase('ko'))??name;
}
const key=value=>classificationName(value).toLocaleLowerCase('ko');
export function distinctLabels(values){
 const seen=new Map();
 for(const value of values){
  const label=classificationName(value);
  if(label&&label!==UNCLASSIFIED&&!seen.has(key(label)))seen.set(key(label),label);
 }
 return [...seen.values()];
}
export function classifications(w){
 // A legacy primary label such as 교양·정보 is a single choice.
 const labels=distinctLabels([w?.type,...genreTags(w?.genre)]);
 return labels.length>1&&w?.type!=='기타'?labels.filter(t=>t!=='기타'):labels;
}
export const classificationText=w=>classifications(w).join(' · ')||UNCLASSIFIED;
export const hasClassification=(w,label)=>classifications(w).some(t=>key(t)===key(label));
export function matchesClassifications(w,selected){
 if(!selected.length)return true;
 const names=classifications(w).map(key);
 return selected.every(t=>names.includes(key(t)));
}
export function limitedClassifications(values){
 return distinctLabels(Array.isArray(values)?values.filter(v=>typeof v==='string'):[]).slice(0,MAX_SELECTED_CLASSES);
}
export function matchesAnyClassification(w,selected){
 return !selected.length||selected.some(t=>hasClassification(w,t));
}
export function genreFirstOptions(works,{includePresets=false,extra=[]}={}){
 const opts=classificationOptions(works,[...(includePresets?GENRE_CHOICES:[]),...extra]);
 const order=new Map(GENRE_CHOICES.map((t,i)=>[key(t),i]));
 return opts.sort((a,b)=>(order.get(key(a.label))??Infinity)-(order.get(key(b.label))??Infinity)||b.count-a.count||a.label.localeCompare(b.label,'ko'));
}
// Shared option policy; immutable work tags remain the matching keys.
let managedSettings=null;
export function validateGenreSettings(value){
 if(value===null)return null;
 if(!Array.isArray(value)||value.length>250)throw Error('장르 설정은 최대 250개입니다.');
 const ids=new Set(),names=new Set();
 return value.map(row=>{
  if(!row||typeof row.label!=='string'||typeof row.name!=='string'||!['active','disabled','deleted'].includes(row.state))throw Error('잘못된 장르 설정입니다.');
  const label=classificationName(row.label),name=classificationName(row.name),group=row.group==='format'?'format':'genre';
  if(row.group!==undefined&&!['format','genre'].includes(row.group))throw Error('잘못된 분류 단계입니다.');
  if(!label||label.length>24||label===UNCLASSIFIED||label==='전체'||label==='뮤직비디오')throw Error('잘못된 장르 이름입니다.');
  workTypeValue(label);workTypeValue(name);
  if(name===UNCLASSIFIED||name==='전체'||name==='뮤직비디오'||ids.has(group+':'+key(label))||(row.state==='active'&&names.has(group+':'+key(name))))throw Error('중복되거나 사용할 수 없는 장르 이름입니다.');
  ids.add(group+':'+key(label));if(row.state==='active')names.add(group+':'+key(name));
  return {label,name,state:row.state,...(group==='format'?{group}: {})};
 });
}
export function setGenreSettings(rows){managedSettings=validateGenreSettings(rows)}
export function genreSettingsRows(works,extra=[],settings=managedSettings){
 const configured=(settings||[]).filter(r=>r.group!=='format'),keys=new Set(configured.map(r=>key(r.label)));
 const defaults=genreFirstOptions(works,{includePresets:true,extra});
 return [...configured,...defaults.filter(r=>!keys.has(key(r.label))).map(r=>({label:r.label,name:r.label,state:'active'}))];
}
export function managedGenreOptions(works,{includePresets=false,extra=[],settings=managedSettings}={}){
 if(settings===null)return genreFirstOptions(works,{includePresets,extra});
 const counts=new Map(classificationOptions(works).map(r=>[key(r.label),r.count]));
 const names=new Set();
 return genreSettingsRows(works,extra,settings).filter(r=>r.state==='active'&&(includePresets||counts.has(key(r.label)))).filter(r=>{const k=key(r.name);if(names.has(k))return false;names.add(k);return true}).map(r=>({label:r.label,name:r.name,count:counts.get(key(r.label))||0}));
}
export function effectivePreferredGenres(values){
 if(managedSettings===null)return values;
 const hidden=new Set(managedSettings.filter(r=>r.group!=='format'&&r.state!=='active').map(r=>key(r.label)));
 return values.filter(v=>!hidden.has(key(v)));
}
export function classificationOptions(works,extra=[]){
 const entries=new Map();
 function count(label,n){
  const k=key(label);
  if(!entries.has(k))entries.set(k,{label,count:0});
  entries.get(k).count+=n;
 }
 for(const w of works)for(const t of classifications(w))count(t,1);
 for(const t of distinctLabels(extra))count(t,0);
 return [...entries.values()].filter(x=>x.label!=='뮤직비디오')
  .sort((a,b)=>b.count-a.count||a.label.localeCompare(b.label,'ko'));
}
export function newClassification(value){
 const label=classificationName(value);
 if(!label||[UNCLASSIFIED,'전체','뮤직비디오'].includes(label)||genreTags(label).length!==1||/[·,、/;|\n]/u.test(label))throw Error('사용할 분류 이름 한 개를 입력하세요.');
 try{return workTypeValue(label)}catch{throw Error('분류는 문자 또는 숫자로 시작하는 1~24자로 입력하세요.')}
}

// The first selection keeps the primary field used by seasons, tracking and film rules.
// An untouched work must round-trip verbatim, including old spellings and duplicates.
export function classificationFields(values,original){
 const labels=distinctLabels(values);
 if(original&&JSON.stringify(labels)===JSON.stringify(classifications(original)))return {type:original.type,genre:original.genre};
 if(!labels.length)return {type:UNCLASSIFIED,genre:UNCLASSIFIED};
 const [first,...others]=labels;
 let type;
 try{type=workTypeValue(first)}catch{throw Error('첫 번째 분류는 문자 또는 숫자로 시작하는 1~24자로 입력하세요.')}
 if(others.length>8||others.some(t=>t.length>24)||others.join('·').length>80)throw Error('첫 분류 외에 최대 8개, 합계 80자까지 추가할 수 있습니다.');
 if(others.some(t=>genreTags(t).length!==1))throw Error('구분 기호가 들어간 기존 분류는 첫 번째로 선택하세요.');
 return {type,genre:others.join('·')||UNCLASSIFIED};
}
export function editClassifications(w,values,mode){
 const old=classifications(w),chosen=distinctLabels(values),keys=new Set(chosen.map(key));
 if(!chosen.length)throw Error('작품 분류를 선택하세요.');
 let labels;
 if(mode==='add'){
  if(old.length&&chosen.includes('기타')&&!old.includes('기타'))throw Error('이미 분류가 있는 작품에는 기타를 추가할 수 없습니다.');
  labels=distinctLabels([...old,...chosen]);
 }
 else if(mode==='remove')labels=old.filter(t=>!keys.has(key(t)));
 else if(mode==='replace')labels=chosen;
 else throw Error('분류 변경 방식을 선택하세요.');
 return {...w,...classificationFields(labels,w)};
}
export function renameClassification(works,from,to){
 const next=newClassification(to);
 if(!from||classificationName(from)===next)throw Error('변경할 분류와 새 이름을 확인하세요.');
 let count=0;
 const items=works.map(w=>{
  if(!hasClassification(w,from))return w;
  const labels=classifications(w).map(t=>key(t)===key(from)?next:t);
  count++;
  return {...w,...classificationFields(labels,w)};
 });
 return {items,count};
}

/** Atomic catalogue + option plan. Deleting a tag never deletes a work. */
export function planGenreChange(works,settings,action){
 if(action.group==='format')return planFormChange(works,settings,action);
 const rows=genreSettingsRows(works,[],settings).map(r=>({...r}));
 const label=classificationName(action.label),index=rows.findIndex(r=>key(r.label)===key(label));
 let items=works,count=0;
 if(action.kind==='add'){
  const next=newClassification(action.name);
  if(isLegacyForm(next))throw Error('작품 유형은 1차 분류에서 관리하세요.');
  const old=rows.find(r=>key(r.label)===key(next));
  if(old){if(old.state==='active')throw Error('이미 등록된 장르입니다.');old.state='active';old.name=old.label}
  else rows.push({label:next,name:next,state:'active'});
 }else{
  if(index<0)throw Error('관리할 장르를 선택하세요.');
  const row=rows[index];
  if(action.kind==='disable')row.state='disabled';
  else if(action.kind==='restore')row.state='active';
  else if(action.kind==='up'||action.kind==='down'){
   const target=index+(action.kind==='up'?-1:1);if(target>=0&&target<rows.length)[rows[index],rows[target]]=[rows[target],rows[index]];
  }else if(action.kind==='delete'||action.kind==='rename'){
   const next=action.kind==='rename'?newClassification(action.name):null;
   if(next&&isLegacyForm(next))throw Error('작품 유형은 1차 분류에서 관리하세요.');
   if(next&&key(next)===key(row.label))throw Error('다른 이름을 입력하세요.');
   row.state='deleted';
   if(next){
    const existing=rows.find(r=>key(r.label)===key(next));
    if(existing){existing.state='active';existing.name=existing.label}
    else rows.splice(index,0,{label:next,name:next,state:'active'});
   }
   items=works.map(w=>{
    const primary=key(w.type)===key(label),tags=genreTags(w.genre),secondary=tags.some(t=>key(t)===key(label));
    if(!primary&&!secondary)return w;
    count++;
    const type=primary?(next||UNCLASSIFIED):w.type;
    const genre=secondary?(distinctLabels(tags.flatMap(t=>key(t)===key(label)?(next?[next]:[]):[t])).filter(t=>key(t)!==key(type)).join('·')||UNCLASSIFIED):w.genre;
    return {...w,type,genre};
   });
  }else throw Error('지원하지 않는 작업입니다.');
 }
 return {rows:validateGenreSettings([...rows,...(settings||[]).filter(r=>r.group==='format')]),items,count};
}

// First-level form is independent of the legacy type/genre fields used by season linking.
export function workFormType(w){
 if(typeof w?.workForm==='string')return w.workForm;
 if(!w)return '';
 if(w.type==='기타')return '기타';
 return w.episodes?.length>1||w.status==='연재 중'||w.tracking?.enabled===true||Number(w.season)>0?'시리즈':'단편';
}
// One video that is the whole work: there is no episode to number. A video that bundles episodes keeps its range.
export const isSingleFilm=w=>workFormType(w)==='단편'&&w.episodes?.length===1&&!episodeSpan(w.episodes[0].title);
export function formSettingsRows(works,settings=managedSettings){
 const configured=(settings||[]).filter(r=>r.group==='format'),keys=new Set(configured.map(r=>key(r.label)));
 return [...configured,...distinctLabels([...FORM_CHOICES,...works.map(workFormType)]).filter(t=>!keys.has(key(t))).map(label=>({label,name:label==='단편'?'단편영화':label,state:'active',group:'format'}))];
}
export function formOptions(works,settings=managedSettings){
 return formSettingsRows(works,settings).filter(r=>r.state==='active').map(r=>({...r,count:works.filter(w=>key(workFormType(w))===key(r.label)).length}));
}
const isLegacyForm=t=>['단편','시리즈','기타','영화'].includes(t);
export function secondaryGenreLabels(w){return classifications(w).filter(t=>!isLegacyForm(t))}
export function secondaryGenreOptions(works,options={}){return managedGenreOptions(works,options).filter(r=>!isLegacyForm(r.label))}
export function secondaryFields(labels,original){
 if(original&&JSON.stringify(labels)===JSON.stringify(secondaryGenreLabels(original)))return {type:original.type,genre:original.genre};
 if(original&&isLegacyForm(original.type)){
  const result=classificationFields(labels);
  const tags=distinctLabels([result.type,...genreTags(result.genre)]);
  if(tags.some(t=>genreTags(t).length!==1)||tags.join('·').length>80)throw Error('장르 이름 또는 길이를 확인하세요.');
  return {type:original.type,genre:tags.join('·')||UNCLASSIFIED};
 }
 return classificationFields(labels,original);
}
// A film filed as a series is no longer a film: the stored film type would keep seasons and binge videos out.
export function releaseFilmType(w){
 return w.type==='영화'&&w.workForm==='시리즈'?{...w,...classificationFields(secondaryGenreLabels(w))}:w;
}
// Two films joined into one work are a series. Any other chosen form stays.
export function combinedForm(items,id){
 return items.map(w=>w.id===id&&w.workForm==='단편'&&w.episodes.length>1?releaseFilmType({...w,workForm:'시리즈'}):w);
}
export function planFormChange(works,settings,action){
 const rows=formSettingsRows(works,settings).map(r=>({...r}));
 const label=classificationName(action.label),i=rows.findIndex(r=>key(r.label)===key(label));
 let items=works,count=0;
 const add=name=>{
  const t=newClassification(name),existing=rows.find(r=>key(r.label)===key(t));
  if(existing){existing.state='active';return existing.label}
  rows.push({label:t,name:t,state:'active',group:'format'});return t;
 };
 if(action.kind==='add'){const t=newClassification(action.name);if(rows.some(r=>key(r.label)===key(t)&&r.state==='active'))throw Error('이미 등록된 유형입니다.');add(t)}
 else{
  if(i<0)throw Error('관리할 유형을 선택하세요.');
  const row=rows[i];
  if(action.kind==='disable')row.state='disabled';
  else if(action.kind==='restore')row.state='active';
  else if(action.kind==='up'||action.kind==='down'){const target=i+(action.kind==='up'?-1:1);if(target>=0&&target<rows.length)[rows[i],rows[target]]=[rows[target],rows[i]]}
  else if(action.kind==='rename'||action.kind==='delete'){
   const next=action.kind==='rename'?newClassification(action.name):UNCLASSIFIED;
   if(key(next)===key(label))throw Error('다른 이름을 입력하세요.');
   row.state='deleted';if(next!==UNCLASSIFIED)add(next);
   items=works.map(w=>{if(key(workFormType(w))!==key(label))return w;count++;return {...w,workForm:next}});
  }else throw Error('지원하지 않는 작업입니다.');
 }
 return {rows:validateGenreSettings([...(settings||[]).filter(r=>r.group!=='format'),...rows]),items,count};
}

export function twoLevelText(w){return [workFormType(w),...secondaryGenreLabels(w)].filter(Boolean).join(' · ')||UNCLASSIFIED}

// Viewer labels intentionally omit first-level work form and legacy form labels.
export const genreDisplayText=w=>secondaryGenreLabels(w).join(' · ')||UNCLASSIFIED;
