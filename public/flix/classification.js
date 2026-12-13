import {UNCLASSIFIED,genreTags,workTypeValue} from './curation-core.js';

// Map exact labels only. Titles, descriptions and the source catalog stay untouched.
export const MAX_SELECTED_CLASSES=3;
export const GENRE_CHOICES=Object.freeze(['로맨스','액션','코미디','판타지','SF','스릴러','미스터리','공포','범죄','수사','사극','무협','모험','가족','감동','힐링','일상','청춘','성장','학교','직장','의학','법정','전쟁','재난','스포츠','음악','역사','다큐멘터리']);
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
