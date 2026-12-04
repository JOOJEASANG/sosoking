import {youtubeStatsIndex,youtubeValue} from '../youtube-counts.js';
export const creatorTabs=[['dashboard','대시보드','M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z'],['works','내 작품','M3 5h18v14H3z M10 9l5 3-5 3z'],['stats','작품 통계','M3 3v18h18 M7 16v-5 M12 16V7 M17 16V4'],['news','신작 홍보','M3 10v4h5l10 5V5L8 10z M8 14l2 6'],['schedule','제작 일정','M3 6h18v15H3z M7 3v6 M17 3v6 M3 10h18'],['profile','내 소개','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a8 8 0 0 1 16 0v2'],['consent','동의·철회','M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M8 12h8'],['feedback','요청사항','M3 4h18v13H9l-6 4z M7 8h10 M7 12h7']];
export function normalizeCreatorTab(tab){if(tab==='submit')return 'works';return creatorTabs.some(([id])=>id===tab)?tab:'dashboard'}
export function ownedPublicWorks(items,channel){return items.filter(w=>!w.hidden&&w.sourceChannelId===channel)}
export function creatorWorkMetrics(works,snapshot,now=Date.now()){
 const index=youtubeStatsIndex(snapshot,now);
 const rows=works.map(w=>{
  const ids=[...new Set([...w.episodes,...(w.compilations||[]).filter(c=>!c.hidden)].map(e=>e.videoId))];
  const values=ids.map(id=>youtubeValue(index,id,now));
  const views=values.filter(x=>x?.views!=null),likes=values.filter(x=>x?.likes!=null);
  return {id:w.id,title:w.displayTitle||w.title,originals:ids.length,views:views.length?views.reduce((n,x)=>n+x.views,0):null,likes:likes.length?likes.reduce((n,x)=>n+x.likes,0):null,viewCoverage:views.length,likeCoverage:likes.length};
 });
 return {at:index.at,rows};
}

// Only the enabled, server-verified creator role (or explicit preview fixture) supplies the name.
export function creatorBrandName(role){return role?.enabled===true&&typeof role.name==='string'&&role.name.trim()?role.name.trim():'제작자 스튜디오'}
