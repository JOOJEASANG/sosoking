import {classifications,classificationName,limitedClassifications} from './classification.js';
// Similarity uses only catalog metadata, not external viewer tracking.
export function relatedWorks(work,catalog,limit=6){
 const labels=new Set(classifications(work).filter(t=>t!=='기타').map(t=>t.toLocaleLowerCase('ko')));
 const score=w=>{
  const overlap=classifications(w).filter(t=>labels.has(t.toLocaleLowerCase('ko'))).length;
  const primary=labels.has(classificationName(work.type).toLocaleLowerCase('ko'))&&classificationName(w.type)===classificationName(work.type);
  return (w.creator===work.creator?4:0)+(primary?2:0)+(overlap>Number(primary)?5:0)+(w.season&&work.season&&w.creator===work.creator?1:0);
 };
 return catalog.filter(w=>w.id!==work.id&&!w.hidden).map(w=>({w,score:score(w)})).filter(x=>x.score>=2).sort((a,b)=>b.score-a.score||String(b.w.addedAt||'').localeCompare(String(a.w.addedAt||''))||a.w.id.localeCompare(b.w.id)).slice(0,limit).map(x=>x.w);
}
export function creatorWorks(works){return [...works].sort((a,b)=>{const x=a.season,y=b.season;if(x&&y&&a.title.replace(/시즌\s*\d+|season\s*\d+/gi,'').trim()===b.title.replace(/시즌\s*\d+|season\s*\d+/gi,'').trim())return x-y;return String(b.addedAt||'').localeCompare(String(a.addedAt||''))||a.title.localeCompare(b.title)})}

export function cleanLibrary(value){
 const saved=[...new Set((Array.isArray(value?.saved)?value.saved:[]).filter(x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(x)))].slice(0,1000);
 const entries=Object.entries(value?.history&&typeof value.history==='object'&&!Array.isArray(value.history)?value.history:{}).filter(([key,h])=>/^[a-z0-9][a-z0-9-]{0,79}:(?:\d{1,4}|@[A-Za-z0-9_-]{11}:\d+(?:\.\d+)?:\d*(?:\.\d+)?)$/.test(key)&&h&&Number.isFinite(h.time)&&h.time>=0&&Number.isFinite(h.updated)&&h.updated>=0&&typeof h.done==='boolean').sort((a,b)=>b[1].updated-a[1].updated).slice(0,1000);
 const history=Object.fromEntries(entries.map(([k,h])=>[k,{time:h.time,updated:h.updated,done:h.done,...(typeof h.fingerprint==='string'&&/^[A-Za-z0-9_-]{11}:\d+(?:\.\d+)?:\d*(?:\.\d+)?$/.test(h.fingerprint)?{fingerprint:h.fingerprint}:{})}]));
 const result={saved,history};
 if(Array.isArray(value?.followedCreators))result.followedCreators=cleanNames(value.followedCreators,200,120);
 if(Array.isArray(value?.preferredGenres))result.preferredGenres=limitedClassifications(cleanNames(value.preferredGenres,100,80));
 if(value?.favoriteSeen&&typeof value.favoriteSeen==='object'&&!Array.isArray(value.favoriteSeen))result.favoriteSeen=Object.fromEntries(Object.entries(value.favoriteSeen).filter(([k,v])=>/^[a-z0-9][a-z0-9-]{0,79}$/.test(k)&&Array.isArray(v)&&saved.includes(k)).slice(0,1000).map(([k,v])=>[k,cleanNames(v.filter(x=>typeof x==='string'&&/^[A-Za-z0-9_-]{11}:\d+(?:\.\d+)?:\d*(?:\.\d+)?$/.test(x)),300,100)]));
 if(value?.watchDays&&typeof value.watchDays==='object'&&!Array.isArray(value.watchDays))result.watchDays=Object.fromEntries(Object.entries(value.watchDays).filter(([k,v])=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&v&&typeof v==='object'&&!Array.isArray(v)).sort((a,b)=>b[0].localeCompare(a[0])).slice(0,93).map(([k,v])=>[k,Object.fromEntries(Object.entries(v).filter(([id,n])=>/^[a-z0-9][a-z0-9-]{0,79}$/.test(id)&&Number.isFinite(n)&&n>=0).slice(0,200).map(([id,n])=>[id,Math.min(86400,n)]))]));
 return result;
}
export const ratingParts={story:'스토리',visual:'영상미',art:'작품성',craft:'완성도',fun:'재미'};
const partKeys=Object.keys(ratingParts);
/** Earlier formats: one score counts for each part, and three-part votes lend their fun score to story and visual. The security rules do the same. */
const readParts=(data,one)=>{const base=data?.[one]??0,fun=data?.fun??base,spare={art:base,craft:base,fun,story:fun,visual:fun};return Object.fromEntries(partKeys.map(k=>[k,data?.[k]??spare[k]]))};
export function voteParts(vote){return readParts(vote,'score')}
export function ratingTotals(aggregate){return {count:aggregate?.count||0,...readParts(aggregate,'total')}}
/** Every part is scored, or the whole vote is cancelled with zeros. */
export function validVote(vote){const scores=partKeys.map(k=>vote?.[k]);return scores.every(n=>Number.isInteger(n)&&n>=1&&n<=5)||scores.every(n=>n===0)}
export function ratingDelta(aggregate,old,vote){
 if(!validVote(old)||!validVote(vote))throw Error('평점 오류');
 const count=aggregate.count+Number(vote.art>0)-Number(old.art>0),next={count};
 for(const k of partKeys){next[k]=aggregate[k]+vote[k]-old[k];if(!Number.isSafeInteger(next[k])||next[k]<count||next[k]>count*5)throw Error('평점 데이터 오류')}
 if(!Number.isSafeInteger(count)||count<0)throw Error('평점 데이터 오류');
 return next;
}
/** Averages are shown to viewers from this many votes on, so that one score never stands for a whole work. */
export const RATING_PUBLIC_MIN=5;
export function ratingAverage(totals){return totals.count?partKeys.reduce((n,k)=>n+totals[k],0)/partKeys.length/totals.count:0}

// Do not repeat a series name already embedded in its episode title.
const titleKey=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/(?:\b(?:ep(?:isode)?\.?|part)\s*\d+|\d+\s*(?:화|회|편))/giu,'').replace(/[^\p{L}\p{N}]+/gu,'');
export function episodeCardTitle(work,episode){
 const title=episode.displayTitle?.trim()||episode.title||'',series=work.displayTitle?.trim()||work.title||'';
 const a=titleKey(title),b=titleKey(series);
 const repeated=!!(a&&b&&(a===b||a.includes(b)||b.includes(a)));
 return {title,series:repeated?'':series};
}

function cleanNames(values,max,len){return [...new Set(values.filter(x=>typeof x==='string'&&x.trim()&&x.length<=len).map(x=>x.trim()))].slice(0,max)}
// Backup restore is additive; never sum the same day's device report twice.
export function mergeLibrary(local,remote){const a=cleanLibrary(local),b=cleanLibrary(remote),history={...a.history};for(const [k,v] of Object.entries(b.history))if(!history[k]||v.updated>history[k].updated)history[k]=v;const out={saved:[...a.saved,...b.saved],history};for(const k of ['followedCreators','preferredGenres'])if(a[k]||b[k])out[k]=[...(a[k]||[]),...(b[k]||[])];if(a.favoriteSeen||b.favoriteSeen){out.favoriteSeen={...a.favoriteSeen};for(const [k,v] of Object.entries(b.favoriteSeen||{}))out.favoriteSeen[k]=[...(out.favoriteSeen[k]||[]),...v]}if(a.watchDays||b.watchDays){out.watchDays={};for(const source of [a.watchDays,b.watchDays])for(const [day,rows] of Object.entries(source||{})){const row=out.watchDays[day]||={};for(const [id,n] of Object.entries(rows))row[id]=Math.max(row[id]||0,n)}}return cleanLibrary(out)}
