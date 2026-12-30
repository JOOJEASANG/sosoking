// Finds what a channel owner answered under the operator's notice. Only the owner's own replies count.
export const WAITING_STATES=['sent','waiting','replied'];
const CHANNEL=/^UC[A-Za-z0-9_-]{22}$/;
const words=c=>String(c?.snippet?.textOriginal||c?.snippet?.textDisplay||'').replace(/\r\n?/g,'\n').trim();
const author=c=>c?.snippet?.authorChannelId?.value||'';
/** A viewer may mention the site as well, so the notice must also read like one. */
export const isNotice=text=>/소소킹|sosoking/i.test(text)&&/운영자|sosoking\.co\.kr|큐레이션/i.test(text);
/** The operator's own comments on this channel. */
export function noticeThreads(threads,channelId){
 return (threads||[]).filter(t=>{const top=t?.snippet?.topLevelComment;return t.snippet?.channelId===channelId&&author(top)!==channelId&&isNotice(words(top))});
}
/** Oldest first. The words themselves are not kept: the privacy notice promises that comments are never stored. */
export function ownerReplies(thread,comments,channelId){
 return (comments||[]).filter(c=>author(c)===channelId&&words(c)&&Number.isFinite(Date.parse(c.snippet.publishedAt)))
  .map(c=>({id:c.id,at:Date.parse(c.snippet.publishedAt),videoId:thread.snippet.videoId||''}))
  .sort((a,b)=>a.at-b.at);
}
/** Opens that very reply on YouTube. */
export function replyUrl(reply){const id=reply?.ids?.at(-1)||'';return /^[A-Za-z0-9_-]{11}$/.test(reply?.videoId||'')&&/^[A-Za-z0-9_.-]{10,120}$/.test(id)?'https://www.youtube.com/watch?v='+reply.videoId+'&lc='+id:''}
const millis=t=>t?.toMillis?.()||0;
/** "Keep waiting" sets aside every reply up to that moment. */
export function unread(record,at){return WAITING_STATES.includes(record?.state)&&(record.state!=='waiting'||at>millis(record.updatedAt))}
/** New notices are looked at often, old ones once a day. */
export function replyDue(record,checkedAt,now){
 const age=now-millis(record.sentAt);
 return !checkedAt||now-checkedAt>=(age<7*86400000?3:24)*3600000-600000;
}
export const watched=(id,record)=>CHANNEL.test(id)&&WAITING_STATES.includes(record?.state)&&record.method==='channel';
