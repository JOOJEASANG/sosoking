// Explicit administrator links only. Never group on inferred title similarity.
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
