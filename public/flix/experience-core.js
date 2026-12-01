import {genreTags,hasGenre} from './curation-core.js';
// Similarity uses only catalog metadata, not external viewer tracking.
export function relatedWorks(work,catalog,limit=6){
 const score=w=>(w.creator===work.creator?4:0)+(genreTags(work.genre).some(g=>g!=='기타'&&hasGenre(w.genre,g))?5:0)+(w.type===work.type?2:0)+(w.season&&work.season&&w.creator===work.creator?1:0);
 return catalog.filter(w=>w.id!==work.id&&!w.hidden&&score(w)>=2).map(w=>({w,score:score(w)})).sort((a,b)=>b.score-a.score||String(b.w.addedAt||'').localeCompare(String(a.w.addedAt||''))||a.w.id.localeCompare(b.w.id)).slice(0,limit).map(x=>x.w);
}
export function creatorWorks(works){return [...works].sort((a,b)=>{const x=a.season,y=b.season;if(x&&y&&a.title.replace(/시즌\s*\d+|season\s*\d+/gi,'').trim()===b.title.replace(/시즌\s*\d+|season\s*\d+/gi,'').trim())return x-y;return String(b.addedAt||'').localeCompare(String(a.addedAt||''))||a.title.localeCompare(b.title)})}

export function cleanLibrary(value){
 const saved=[...new Set((Array.isArray(value?.saved)?value.saved:[]).filter(x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(x)))].slice(0,1000);
 const entries=Object.entries(value?.history&&typeof value.history==='object'&&!Array.isArray(value.history)?value.history:{}).filter(([key,h])=>/^[a-z0-9][a-z0-9-]{0,79}:(?:\d{1,4}|@[A-Za-z0-9_-]{11}:\d+(?:\.\d+)?:\d*(?:\.\d+)?)$/.test(key)&&h&&Number.isFinite(h.time)&&h.time>=0&&Number.isFinite(h.updated)&&h.updated>=0&&typeof h.done==='boolean').sort((a,b)=>b[1].updated-a[1].updated).slice(0,1000);
 const history=Object.fromEntries(entries.map(([k,h])=>[k,{time:h.time,updated:h.updated,done:h.done,...(typeof h.fingerprint==='string'&&/^[A-Za-z0-9_-]{11}:\d+(?:\.\d+)?:\d*(?:\.\d+)?$/.test(h.fingerprint)?{fingerprint:h.fingerprint}:{})}]));
 return {saved,history};
}
export function ratingDelta(aggregate,oldScore,score){
 if(!Number.isInteger(oldScore)||oldScore<0||oldScore>5||!Number.isInteger(score)||score<0||score>5)throw Error('평점 오류');
 const count=aggregate.count+Number(score>0)-Number(oldScore>0),total=aggregate.total+score-oldScore;
 if(!Number.isSafeInteger(count)||!Number.isSafeInteger(total)||count<0||total<count||total>count*5)throw Error('평점 데이터 오류');
 return {count,total};
}

// Do not repeat a series name already embedded in its episode title.
const titleKey=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/(?:\b(?:ep(?:isode)?\.?|part)\s*\d+|\d+\s*(?:화|회|편))/giu,'').replace(/[^\p{L}\p{N}]+/gu,'');
export function episodeCardTitle(work,episode){
 const title=episode.displayTitle?.trim()||episode.title||'',series=work.displayTitle?.trim()||work.title||'';
 const a=titleKey(title),b=titleKey(series);
 const repeated=!!(a&&b&&(a===b||a.includes(b)||b.includes(a)));
 return {title,series:repeated?'':series};
}
