import {matchesInitials} from '../public/flix/discovery-core.js';
// Shared rules of the viewer plaza: the monthly vote, which firestore.rules enforces, and the work search.
export const CANDIDATES=8;
export const workPattern=/^[a-z0-9][a-z0-9-]{0,79}$/;
const seoul=now=>new Date(now+32400000);
export const monthOf=now=>seoul(now).toISOString().slice(0,7);
export const dayOf=now=>Math.floor((now+32400000)/86400000);
export function previousMonth(month){const [y,m]=month.split('-').map(Number);return m===1?(y-1)+'-12':y+'-'+String(m-1).padStart(2,'0')}
export const monthName=month=>Number(month.slice(5))+'월';
export const workName=w=>w?.displayTitle?.trim()||w?.title||'';
export const publicWorks=items=>(items||[]).filter(w=>w.hidden!==true&&w.episodes?.length&&workPattern.test(w.id));

/** Moves one ballot in the tally; an emptied work leaves the tally. */
export function castVote(counts,before,after){
 if(!workPattern.test(after))throw Error('작품을 확인해 주세요.');
 if(before===after)throw Error('이미 이 작품에 투표했습니다.');
 const next={...counts};
 if(before){next[before]=Math.max(0,(next[before]||0)-1);if(!next[before])delete next[before]}
 next[after]=(next[after]||0)+1;return next;
}
function hash(text){let h=2166136261;for(const c of text)h=Math.imul(h^c.codePointAt(0),16777619);h^=h>>>13;return Math.imul(h,1540483477)>>>0}
/** Voted works first; the rest is a rotating pick that is the same for every visitor during the month. */
export function voteBoard(works,counts,month,size=CANDIDATES){
 const votes=w=>Number.isSafeInteger(counts?.[w.id])&&counts[w.id]>0?counts[w.id]:0,picks=new Map(works.map(w=>[w.id,hash(month+w.id)]));
 const order=(a,b)=>votes(b)-votes(a)||picks.get(a.id)-picks.get(b.id)||a.id.localeCompare(b.id);
 let rank=0,last=0;
 return [...works].sort(order).slice(0,size).map((work,i)=>{const count=votes(work);if(count!==last){rank=i+1;last=count}return {work,votes:count,rank:count?rank:0}});
}
export function findWorks(works,input,limit=8){
 const plain=v=>String(v||'').normalize('NFKC').toLocaleLowerCase('ko').replace(/\s+/g,''),term=plain(input);
 return term?works.filter(w=>plain(workName(w)+w.title+w.creator).includes(term)||matchesInitials(input,[workName(w),w.title,w.creator])).slice(0,limit):[];
}
