import {getStory} from './creator-stories.js';
import {secondaryGenreLabels,genreDisplayText,isSingleFilm} from './classification.js';
import {episodeLabel} from './curation-core.js';
const plain=s=>String(s||'').replace(/\s+/g,' ').trim();
const title=w=>plain(w?.displayTitle)||plain(w?.title);
const generic=/^제작자가 공개한 AI 영상입니다[.\s]*(?:원본 영상에서 작품 정보를 확인할 수 있습니다[.\s]*)?$/;
export const seconds=e=>Number.isFinite(e?.end)&&e.end>(e.start||0)?e.end-(e.start||0):Number.isFinite(e?.duration)&&e.duration>0?e.duration:null;
export function runtimeLabel(n){if(!Number.isFinite(n)||n<=0)return '';n=Math.floor(n);const h=Math.floor(n/3600),m=Math.floor(n%3600/60),s=n%60;return [h?h+'시간':'',m?m+'분':'',s?s+'초':''].filter(Boolean).join(' ')}
export function confirmedSynopsis(w){const authored=plain(w?.description),source=plain(w?.sourceSynopsis);return authored&&!generic.test(authored)?{text:authored,label:'작품 소개'}:source&&!generic.test(source)?{text:source,label:'제작자 유튜브 소개',source:true}:null}
export function workFacts(w){
 const rows=w.episodes||[],times=rows.map(seconds),total=times.every(n=>n!==null)?times.reduce((a,b)=>a+b,0):null;
 const dates=rows.map(e=>e.publishedAt).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d||'')).sort();
 return {count:rows.length,total,durationKnown:times.filter(n=>n!==null).length,first:dates[0]||'',last:dates.at(-1)||'',dated:dates.length};
}
export function workTags(w){return [...new Set([...secondaryGenreLabels(w),w.language,w.season?'시즌 '+w.season:'',w.status].map(plain).filter(Boolean))].slice(0,14)}
export function workOverview(w){
 const f=workFacts(w),base='《'+title(w)+'》 · '+plain(w.creator)+'의 AI 영상 · '+genreDisplayText(w);
 return [base, f.count&&!isSingleFilm(w)?'등록 영상 '+f.count+'개':'',w.status,f.total?'전체 '+runtimeLabel(f.total):'',plain(w.language)].filter(Boolean).join(' · ');
}
export function workDescription(w){return getStory(w)?.hook||confirmedSynopsis(w)?.text||workOverview(w)}
export function episodeOverview(w,e){
 return [title(w)+' '+episodeLabel(e)+'화 · '+plain(w.creator)+'의 AI 영상 · '+genreDisplayText(w)+'.', '등록 원본: '+plain(e.title)+'.',runtimeLabel(seconds(e))?'재생시간 '+runtimeLabel(seconds(e))+'.':'',e.publishedAt?'원본 공개일 '+e.publishedAt+'.':'',w.language?'언어: '+plain(w.language)+'.':''].filter(Boolean).join(' ');
}

export function detailIntroduction(w){
 return getStory(w)?.hook||confirmedSynopsis(w)?.text||(isSingleFilm(w)?'소소킹에서 바로 시청할 수 있습니다.':'아래 회차 목록에서 보고 싶은 영상을 선택하세요.');
}
