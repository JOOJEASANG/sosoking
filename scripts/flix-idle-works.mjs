// Ongoing works whose newest dated episode is old enough to check for a hiatus or a finale.
export function idleWorks(items,now=Date.now(),days=30){
 return items.filter(w=>!w.hidden&&w.status==='연재 중').map(w=>{
  const last=w.episodes.map(e=>e.publishedAt||'').filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)).sort().at(-1);
  return {id:w.id,title:w.displayTitle||w.title,last,days:last?Math.floor((now-Date.parse(last))/86400000):null};
 }).filter(x=>x.days!==null&&x.days>=days).sort((a,b)=>b.days-a.days||a.id.localeCompare(b.id));
}
