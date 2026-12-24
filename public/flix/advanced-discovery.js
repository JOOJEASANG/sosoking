export function workRuntime(w){const times=w.episodes.map(e=>Number.isFinite(e.end)?e.end-(e.start||0):Number.isFinite(e.duration)?e.duration:null);return times.length&&times.every(x=>Number.isFinite(x)&&x>0)?times.reduce((a,b)=>a+b,0):null}
export function advancedMatch(w,{episodes='',runtime='',year=''}={}){
 const n=w.episodes.length,t=workRuntime(w),latest=w.episodes.map(e=>e.publishedAt||'').filter(x=>/^\d{4}-\d{2}-\d{2}$/.test(x)).sort().at(-1)||'';
 return (!episodes||(episodes==='single'?n===1:episodes==='short'?n>=2&&n<=5:n>=6))&&(!runtime||t!==null&&(runtime==='long'?t>7200:t<=Number(runtime)*60))&&(!year||latest.slice(0,4)===year);
}
// Until a visitor picks an order, the newest registrations come first. A new work must not start on the last page.
export function newestRegistered(works){return [...works].sort((a,b)=>String(b.addedAt||'').localeCompare(String(a.addedAt||'')))}
export function sortWorks(works,sort){if(!sort)return newestRegistered(works);return [...works].sort((a,b)=>{if(sort==='title')return (a.displayTitle||a.title).localeCompare(b.displayTitle||b.title,'ko');if(sort==='episodes')return b.episodes.length-a.episodes.length||a.title.localeCompare(b.title);if(sort==='duration')return (workRuntime(a)??Infinity)-(workRuntime(b)??Infinity)||a.title.localeCompare(b.title);return String(b.episodes.map(e=>e.publishedAt||'').sort().at(-1)||'').localeCompare(String(a.episodes.map(e=>e.publishedAt||'').sort().at(-1)||''))})}

// A one-episode work still in production is a series, not a standalone film.
export function workFormat(w){return (w.episodes.length>1||w.status==='연재 중'||w.tracking?.enabled===true||Number(w.season)>0)?'시리즈':'단편'}
export function matchesWorkType(w,type){return !type||(type==='단편'||type==='시리즈'?workFormat(w)===type:w.type===type)}
