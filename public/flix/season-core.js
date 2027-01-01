// Links come from the operator, or from linkSeasons when titles are identical apart from the season number.
export function seasonGroupKey(w){
 const title=typeof w?.seriesTitle==='string'?w.seriesTitle.normalize('NFKC').trim().toLowerCase():'';
 if(!title||!Number.isInteger(w.season)||w.season<1||w.season>99||w.type==='영화')return null;
 const owner=w.sourceChannelId?'channel:'+w.sourceChannelId:'creator:'+String(w.creator||'').trim();
 return JSON.stringify([owner,w.type,title]);
}
export function seriesMembers(w,works){
 const key=seasonGroupKey(w);if(!key)return w&&!w.hidden?[w]:[];
 const rows=works.filter(x=>!x.hidden&&seasonGroupKey(x)===key).sort((a,b)=>a.season-b.season||a.id.localeCompare(b.id));
 // Fail separately if malformed data has conflicting season numbers.
 return new Set(rows.map(x=>x.season)).size===rows.length&&rows.some(x=>x.id===w.id)?rows:[w];
}
export function distinctSeries(items,works=items){
 const seen=new Set();return items.filter(w=>{const group=seriesMembers(w,works),key=group.length>1?seasonGroupKey(w):'work:'+w.id;if(seen.has(key))return false;seen.add(key);return true});
}
export function seriesResume(w,works,history){
 const members=seriesMembers(w,works);if(members.length<2)return w;
 const last=members.flatMap(x=>x.episodes.map(e=>({w:x,e,h:history[x.id+':'+e.number]}))).filter(x=>x.h).sort((a,b)=>b.h.updated-a.h.updated)[0];
 if(last){if(!last.h.done||last.w.episodes.some(e=>!history[last.w.id+':'+e.number]?.done))return last.w;
 const next=members.find(x=>x.season>last.w.season&&x.episodes.some(e=>!history[x.id+':'+e.number]?.done));if(next)return next;
 return members.find(x=>x.episodes.some(e=>!history[x.id+':'+e.number]?.done))||last.w}
 return members[0];
}
export function nextSeriesSeason(w,works){return seriesMembers(w,works).find(x=>x.season===w.season+1)||null}
export function expandSeriesFavorites(works,saved){const ids=new Set(saved);for(const w of works)if(ids.has(w.id))for(const x of seriesMembers(w,works))ids.add(x.id);return [...ids]}
export function toggleSeriesFavorite(w,works,saved){const members=seriesMembers(w,works),ids=new Set(members.map(x=>x.id));return members.some(x=>saved.includes(x.id))?saved.filter(id=>!ids.has(id)):[...new Set([...saved,...ids])]}

const seasonMark=/[([]?\s*(?:시즌\s*(\d{1,2})|\bseason\s*(\d{1,2})\b|\bS(\d{1,2})\b)\s*[)\]]?/gi;
// "낙하: 707 시즌 2" is the series "낙하: 707", season 2. Two different numbers name no single season.
export function seasonTitle(w){
 const title=String(w?.displayTitle||w?.title||'').normalize('NFKC'),found=[...title.matchAll(seasonMark)].map(m=>Number(m[1]||m[2]||m[3]));
 const number=new Set(found).size===1&&found[0]>0?found[0]:null;
 const name=(number?title.replace(seasonMark,' '):title).replace(/\s+/g,' ').replace(/^[\s|:·,\-–—]+|[\s|:·,\-–—]+$/g,'');
 return {name,number};
}
// A linked season whose own name has no number would look the same as the other seasons.
export function seasonName(w,works){
 const name=w?.displayTitle?.trim()||w?.title||'';
 return seriesMembers(w,works).length>1&&!seasonTitle(w).number?name+' 시즌 '+w.season:name;
}
const nameKey=name=>String(name||'').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,'');
// Fill in the links nobody typed. Nothing is stored: the published catalog keeps its own fields.
// A group needs one verified channel, one type, the same name and distinct season numbers; otherwise every work stays separate.
export function linkSeasons(works){
 const groups=new Map();
 for(const w of works){
  if(w.hidden||w.type==='영화'||!w.sourceChannelId)continue;
  const title=seasonTitle(w),name=w.seriesTitle||title.name,key=nameKey(name);if(key.length<2)continue;
  const id=JSON.stringify([w.sourceChannelId,w.type,key]),rows=groups.get(id)||[];
  rows.push({w,name,season:Number.isInteger(w.season)?w.season:title.number});groups.set(id,rows);
 }
 const linked=new Map();
 for(const rows of groups.values()){
  if(rows.length<2)continue;
  // The first season is often published without a number.
  const open=rows.filter(r=>r.season===null);
  if(open.length===1&&!rows.some(r=>r.season===1))open[0].season=1;
  if(rows.some(r=>r.season===null)||new Set(rows.map(r=>r.season)).size!==rows.length)continue;
  const first=[...rows].sort((a,b)=>a.season-b.season),seriesTitle=(first.find(r=>r.w.seriesTitle)||first[0]).name;
  for(const r of rows)linked.set(r.w,{...r.w,seriesTitle,season:r.season});
 }
 return works.map(w=>linked.get(w)||w);
}
