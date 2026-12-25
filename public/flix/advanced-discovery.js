// Until a visitor picks an order, the newest registrations come first. A new work must not start on the last page.
export function newestRegistered(works){return [...works].sort((a,b)=>String(b.addedAt||'').localeCompare(String(a.addedAt||'')))}
export function sortWorks(works,sort){if(!sort)return newestRegistered(works);return [...works].sort((a,b)=>{if(sort==='title')return (a.displayTitle||a.title).localeCompare(b.displayTitle||b.title,'ko');return String(b.episodes.map(e=>e.publishedAt||'').sort().at(-1)||'').localeCompare(String(a.episodes.map(e=>e.publishedAt||'').sort().at(-1)||''))})}

// A one-episode work still in production is a series, not a standalone film.
export function workFormat(w){return (w.episodes.length>1||w.status==='연재 중'||w.tracking?.enabled===true||Number(w.season)>0)?'시리즈':'단편'}
export function matchesWorkType(w,type){return !type||(type==='단편'||type==='시리즈'?workFormat(w)===type:w.type===type)}
