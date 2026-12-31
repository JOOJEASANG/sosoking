// Ongoing works whose newest dated episode is old enough to check for a hiatus or a finale.
export function idleWorks(items,now=Date.now(),days=30,skipped=[]){
 const skip=new Set(skipped);
 return items.filter(w=>!w.hidden&&w.status==='연재 중').map(w=>{
  const last=w.episodes.map(e=>e.publishedAt||'').filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort().at(-1);
  const e=w.episodes.at(-1);
  return {id:w.id,title:w.displayTitle||w.title,videoId:e?.videoId,number:e?.sourceNumber||e?.number,episode:e?.title||'',last,days:last?Math.floor((now-Date.parse(last))/86400000):null};
 }).filter(x=>x.days!==null&&x.days>=days&&!skip.has(finaleKey(x))).sort((a,b)=>b.days-a.days||a.id.localeCompare(b.id));
}

// Wording that usually marks a last episode. It only suggests; the administrator decides.
const FINALE=/(?<!미)완결|종결|결말|엔딩|최종|마지막\s*(?:화|회|편|에피소드)|完結|大結局|\bfinale\b|\bfinal\s*(?:episode|ep|chapter|part)\b|\blast\s*(?:episode|ep|chapter)\b|\bthe\s+end\b/i;
const NOT_FINALE=/최종\s*(?:보스|병기|시험|면접|후보)/g,PREVIEW=/예고|티저|\bteaser\b|\btrailer\b/i;
export const finaleKey=x=>x.id+':'+x.videoId;
/** Ongoing works whose newest episode is titled like a finale. Words in the work's own name do not count. */
export function finaleWorks(items,skipped=[]){
 const skip=new Set(skipped);
 return items.filter(w=>!w.hidden&&w.status==='연재 중'&&w.finalEpisode===undefined&&w.episodes.length).map(w=>{
  const e=w.episodes.at(-1),names=[w.displayTitle,w.title].filter(n=>n?.trim().length>1);
  const text=[e.title,e.displayTitle].filter(Boolean).map(t=>names.reduce((s,n)=>s.replaceAll(n,' '),t).replace(NOT_FINALE,' ')).join(' / ');
  return {id:w.id,title:w.displayTitle||w.title,videoId:e.videoId,number:e.sourceNumber||e.number,episode:e.title||'',word:PREVIEW.test(text)?undefined:text.match(FINALE)?.[0]};
 }).filter(x=>x.word&&!skip.has(finaleKey(x)));
}

/** The public list is one record with a fixed size, so the operator hears about it long before it is full. */
export const CATALOG_LIMIT=700000;
export const catalogUse=items=>Math.ceil(new TextEncoder().encode(JSON.stringify(items)).length/CATALOG_LIMIT*100);
