export const statement='현재 및 향후 공개 작품 소개에 동의합니다';
export const channelPattern=/^UC[A-Za-z0-9_-]{22}$/;
export const commentPattern=/^[A-Za-z0-9_-]{10,200}$/;
export function parseEvidenceLink(value){
 const u=new URL(value);if(u.protocol!=='https:'||!['www.youtube.com','youtube.com','m.youtube.com','youtu.be'].includes(u.hostname)||u.username||u.password)throw Error('유튜브 댓글 링크를 입력하세요.');
 const videoId=u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v'),commentId=u.searchParams.get('lc');
 if(!/^[A-Za-z0-9_-]{11}$/.test(videoId||'')||!commentPattern.test(commentId||''))throw Error('영상의 안내 댓글 시간 링크(v, lc)를 복사하세요.');
 return {videoId,commentId};
}
export function verifyReply({channelId,videoId,commentId},video,parent,replies){
 const p=parent?.snippet;
 if(!channelPattern.test(channelId)||video?.id!==videoId||video?.snippet?.channelId!==channelId||parent?.id!==commentId||p?.videoId!==videoId||p.parentId||!p.authorChannelId?.value||p.authorChannelId.value===channelId)return null;
 const text=p.textOriginal??p.textDisplay;
 if(typeof text!=='string'||!text.startsWith('https://sosoking.co.kr/')||!text.includes(statement)||!text.includes('언제든 철회')||!text.includes('유튜브 공식 플레이어'))return null;
 const matches=replies.filter(r=>r.snippet?.parentId===commentId&&r.snippet?.authorChannelId?.value===channelId&&String(r.snippet?.textOriginal??r.snippet?.textDisplay??'').trim()===statement&&Date.parse(r.snippet.publishedAt)>=Date.parse(p.publishedAt));
 if(matches.length!==1)return null;
 const r=matches[0],q=r.snippet;
 return {videoId,commentId,channelId,notice:text,noticeAuthorId:p.authorChannelId.value,noticeAt:p.publishedAt,replyId:r.id,reply:q.textOriginal??q.textDisplay,replyAt:q.publishedAt,replyUpdatedAt:q.updatedAt||q.publishedAt};
}
