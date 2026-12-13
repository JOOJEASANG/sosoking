import {episodeFingerprint} from './publication-view.js';
import {genreTags} from './curation-core.js';
import {classifications,distinctLabels} from './classification.js';
export const dayKey=(now=Date.now())=>new Date(now+32400000).toISOString().slice(0,10);
export const duration=e=>Number.isFinite(e?.end)&&e.end>(e.start||0)?e.end-(e.start||0):Number.isFinite(e?.duration)&&e.duration>0?e.duration:null;
export function remainingEpisode(w,e,history){if(history[w.id+':'+e.number]?.done)return 0;const d=duration(e);if(d===null)return null;const h=history[w.id+':'+e.number];return Math.max(0,d-Math.max(0,(h?.time||0)-(e.start||0)))}
export function timePicks(works,history,minutes){return works.flatMap(w=>{const i=w.episodes.findIndex(e=>!history[w.id+':'+e.number]?.done);if(i<0)return [];const remaining=remainingEpisode(w,w.episodes[i],history);return remaining!==null&&remaining>0&&remaining<=minutes*60?[{w,i,remaining}]:[]}).sort((a,b)=>b.remaining-a.remaining||a.w.title.localeCompare(b.w.title)).slice(0,10)}
export function calendarEntries(works,month,saved=[],onlySaved=false){return works.filter(w=>!onlySaved||saved.includes(w.id)).flatMap(w=>w.episodes.map((e,i)=>({w,i,date:e.publishedAt}))).filter(x=>typeof x.date==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.date.startsWith(month)).sort((a,b)=>b.date.localeCompare(a.date)||a.w.title.localeCompare(b.w.title)||a.i-b.i)}
export function episodeCoverage(w){if(w.episodes.some(e=>e.sourceNumber!==undefined)){const nums=w.episodes.map(e=>e.sourceNumber??e.number),max=Math.max(...nums),seen=new Set(nums);return {known:true,gaps:Array.from({length:Math.min(max,999)},(_,i)=>i+1).filter(n=>!seen.has(n)),max}}const ranges=w.episodes.map(e=>{const t=String(e.title||'').normalize('NFKC'),m=t.match(/(?:^|\s)(\d{1,3})\s*(?:[~～–—-]\s*(\d{1,3})\s*)?(?:화|회)(?![가-힣\d])/);return m?[Number(m[1]),Number(m[2]||m[1])]:null});if(ranges.some(r=>!r||r[0]<1||r[1]<r[0]||r[1]>500))return {known:false,gaps:[]};const covered=new Set();for(const [a,b] of ranges)for(let n=a;n<=b;n++)covered.add(n);const max=Math.max(...covered),gaps=[];for(let n=1;n<=max;n++)if(!covered.has(n))gaps.push(n);return {known:true,gaps,max}}
export function newSavedEpisodes(works,saved,seen){return works.filter(w=>saved.includes(w.id)).flatMap(w=>{const old=seen[w.id];if(!Array.isArray(old))return [];const keys=new Set(old);return w.episodes.flatMap((e,i)=>keys.has(episodeFingerprint(e))?[]:[{w,i}])})}
export {episodeFingerprint};
export function preferencePicks(works,history,saved,genres,followed=[]){
 const gs=new Map(),cs=new Map(),tags=new Map(),lower=t=>t.toLocaleLowerCase('ko');
 const preferred=new Set(distinctLabels([...genres,...genres.flatMap(genreTags)]).map(lower));
 for(const w of works){
  const viewed=w.episodes.filter(e=>history[w.id+':'+e.number]?.done).length,started=w.episodes.filter(e=>history[w.id+':'+e.number]&&!history[w.id+':'+e.number].done).length;
  const n=Math.min(6,viewed*2+started)+(saved.includes(w.id)?3:0);
  tags.set(w,classifications(w).map(lower));
  if(n){
   for(const g of tags.get(w))gs.set(g,(gs.get(g)||0)+n);
   cs.set(w.creator,(cs.get(w.creator)||0)+n);
  }
 }
 const score=w=>Math.min(15,Math.max(0,...tags.get(w).map(g=>gs.get(g)||0)))+Math.min(12,cs.get(w.creator)||0)+(tags.get(w).some(t=>preferred.has(t))?8:0)+(followed.includes(w.creator)?8:0)+(saved.includes(w.id)?4:0);
 return works.filter(w=>!w.hidden&&!w.episodes.every(e=>history[w.id+':'+e.number]?.done)&&score(w)>0).sort((a,b)=>score(b)-score(a)||String(b.addedAt||'').localeCompare(String(a.addedAt||''))||a.title.localeCompare(b.title)).slice(0,10);
}
export function monthReport(works,history,days,month){const activity=Object.entries(days).filter(([k,v])=>k.startsWith(month)&&v&&typeof v==='object'),seconds=activity.reduce((n,[,v])=>n+Object.values(v).reduce((a,x)=>a+(Number.isFinite(x)&&x>0?Math.min(x,86400):0),0),0);const watched=new Set(activity.flatMap(([,v])=>Object.keys(v).filter(k=>v[k]>0)));const completed=works.filter(w=>w.episodes.every(e=>history[w.id+':'+e.number]?.done)&&w.episodes.some(e=>{const h=history[w.id+':'+e.number];return h&&dayKey(h.updated).startsWith(month)}));return {seconds,watched:watched.size,completed:completed.length}}

// Preserve progress for the original playback entry, even if its ordinal changes.
export function reconcileHistory(works,raw){const known=new Map(works.map(w=>[w.id,w])),out=Object.create(null);for(const [key,h] of Object.entries(raw||{})){if(!h||!Number.isFinite(h.time)||h.time<0||!Number.isFinite(h.updated)||typeof h.done!=='boolean')continue;const split=key.indexOf(':');if(split<=0)continue;const id=key.slice(0,split);if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id))continue;const w=known.get(id);let dest=key,next={time:h.time,updated:h.updated,done:h.done};if(typeof h.fingerprint==='string'&&/^[A-Za-z0-9_-]{11}:\d+(?:\.\d+)?:\d*(?:\.\d+)?$/.test(h.fingerprint))next.fingerprint=h.fingerprint;if(w){const e=next.fingerprint?w.episodes.find(e=>episodeFingerprint(e)===next.fingerprint):w.episodes.find(e=>String(e.number)===key.slice(split+1));if(e){dest=id+':'+e.number;next.fingerprint=episodeFingerprint(e);next.time=Math.max(e.start||0,Math.min(next.time,e.end??Infinity))}else if(next.fingerprint)dest=id+':@'+next.fingerprint;else continue}if(!out[dest]||next.updated>out[dest].updated)out[dest]=next}return out}
