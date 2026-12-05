import {youtubeStatsIndex,youtubeValue} from '../youtube-counts.js';
export const creatorTabs=[['works','내 작품','M3 5h18v14H3z M10 9l5 3-5 3z'],['stats','통계','M3 3v18h18 M7 16v-5 M12 16V7 M17 16V4'],['feedback','요청사항','M3 4h18v13H9l-6 4z M7 8h10 M7 12h7'],['profile','내 소개','M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21v-2a8 8 0 0 1 16 0v2']];
export function normalizeCreatorTab(tab){if(tab==='consent')return 'consent';return creatorTabs.some(([id])=>id===tab)?tab:'works'}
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
