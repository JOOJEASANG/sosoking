import {genreTags,displayedEpisodeNumber} from './curation-core.js';
const plain=s=>String(s||'').replace(/\s+/g,' ').trim();
const title=w=>plain(w?.displayTitle)||plain(w?.title);
const generic=/^제작자가 공개한 AI 영상입니다[.\s]*(?:원본 영상에서 작품 정보를 확인할 수 있습니다[.\s]*)?$/;
export const seconds=e=>Number.isFinite(e?.end)&&e.end>(e.start||0)?e.end-(e.start||0):Number.isFinite(e?.duration)&&e.duration>0?e.duration:null;
export function runtimeLabel(n){if(!Number.isFinite(n)||n<=0)return '';n=Math.floor(n);const h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=n%60;return [h?h+'시간':'',m?m+'분':'',s?s+'초':''].filter(Boolean).join(' ')}
export function confirmedSynopsis(w){const authored=plain(w?.description),source=plain(w?.sourceSynopsis);return authored&&!generic.test(authored)?{text:authored,label:'작품 소개'}:source&&!generic.test(source)?{text:source,label:'제작자 제공 소개'}:null}
export function workFacts(w){
 const rows=w.episodes||[],times=rows.map(seconds),total=times.every(n=>n!==null)?times.reduce((a,b)=>a+b,0):null;
 const dates=rows.map(e=>e.publishedAt).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')).sort();
 return {count:rows.length,total,durationKnown:times.filter(n=>n!==null).length,first:dates[0]||'',last:dates.at(-1)||'',dated:dates.length};
}
export function workTags(w){return [...new Set([w.type?'AI '+w.type:'',...genreTags(w.genre||''),w.language,w.season?'시즌 '+w.season:'',w.status].map(plain).filter(Boolean))].slice(0,14)}
export function workOverview(w){
 const f=workFacts(w),base=title(w)+'은(는) '+plain(w.creator)+'의 '+plain(w.genre)+' AI '+plain(w.type)+' 작품입니다.';
 return [base, f.count?'현재 등록된 영상 '+f.count+'개'+(w.status?' · '+w.status:'')+'.':'',f.total?'등록 회차 전체 재생시간 '+runtimeLabel(f.total)+'.':'',w.language?'언어: '+plain(w.language)+'.':''].filter(Boolean).join(' ');
}
export function workDescription(w){return confirmedSynopsis(w)?.text||workOverview(w)}
export function episodeOverview(w,e){
 return [title(w)+' '+displayedEpisodeNumber(e)+'화 · '+plain(w.creator)+'의 AI '+plain(w.type)+'.', '등록 원본: '+plain(e.title)+'.',runtimeLabel(seconds(e))?'재생시간 '+runtimeLabel(seconds(e))+'.':'',e.publishedAt?'원본 공개일 '+e.publishedAt+'.':'',w.language?'언어: '+plain(w.language)+'.':''].filter(Boolean).join(' ');
}
