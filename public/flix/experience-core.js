// Similarity uses only catalog metadata, not external viewer tracking.
export function relatedWorks(work,catalog,limit=6){
 const score=w=>(w.creator===work.creator?4:0)+(w.genre===work.genre&&w.genre!=='기타'?5:0)+(w.type===work.type?2:0)+(w.season&&work.season&&w.creator===work.creator?1:0);
 return catalog.filter(w=>w.id!==work.id&&!w.hidden&&score(w)>=2).map(w=>({w,score:score(w)})).sort((a,b)=>b.score-a.score||String(b.w.addedAt||'').localeCompare(String(a.w.addedAt||''))||a.w.id.localeCompare(b.w.id)).slice(0,limit).map(x=>x.w);
}
export function creatorWorks(works){return [...works].sort((a,b)=>{const x=a.season,y=b.season;if(x&&y&&a.title.replace(/시즌\s*\d+|season\s*\d+/gi,'').trim()===b.title.replace(/시즌\s*\d+|season\s*\d+/gi,'').trim())return x-y;return String(b.addedAt||'').localeCompare(String(a.addedAt||''))||a.title.localeCompare(b.title)})}
