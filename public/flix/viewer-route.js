const workId=id=>typeof id==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(id);
const videoId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{11}$/.test(id);
export function viewerTabPath(tab){return ['browse','latest','search','my','complete','creator','hall','submit'].includes(tab)?'/?tab='+tab:'/'}
export function viewerEpisodePath(work,episode,compilation=null){
 if(!workId(work?.id))return null;
 const p=new URLSearchParams({work:work.id});
 if(compilation){if(!videoId(compilation.videoId))return null;p.set('compilation',compilation.videoId)}
 else{if(!Number.isInteger(episode?.number)||episode.number<1||episode.number>9999)return null;p.set('ep',String(episode.number))}
 return '/?'+p.toString();
}
// A player reconnect or catalog refresh is not another screen view.
export function createPageViewTracker(){let previous=null;return {reset(){previous=null},next(path){if(typeof path!=='string'||!path.startsWith('/')||path===previous)return false;previous=path;return true}}}
