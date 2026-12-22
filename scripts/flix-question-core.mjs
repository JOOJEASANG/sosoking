// Shared limits for creator questions. firestore.rules enforces the same values.
export const PAGE=20,DAILY=5,HIDE_AT=3;
export const channelPattern=/^UC[A-Za-z0-9_-]{22}$/;
const blocked=/https?:|www\.|[a-z0-9]\.(com|net|org|kr|io|me|ly|gg|shop|site|xyz)|@/i;
const rude=/씨발|시발놈|병신|개새끼|좆|ㅅㅂ|ㅄ/;
export function line(value,low,high,label){
 const text=String(value??'').replace(/\s+/g,' ').trim();
 if(text.length<low||text.length>high)throw Error(label+'은 '+low+'자에서 '+high+'자로 써 주세요.');
 if(blocked.test(text))throw Error(label+'에는 링크나 연락처를 넣을 수 없습니다.');
 if(rude.test(text))throw Error(label+'에 쓸 수 없는 표현이 있습니다.');
 return text;
}
export function questionInput({nick,text}){
 const name=line(nick,2,12,'별명');
 if(/제작자|관리자|운영자|소소킹/.test(name))throw Error('제작자나 운영자로 보이는 별명은 쓸 수 없습니다.');
 return {nick:name,text:line(text,5,200,'질문')};
}
// A falling timestamp keeps new questions first without a composite index.
export function questionId(now,random){return String(9999999999999-now).padStart(13,'0')+'-'+random}
export const dayOf=now=>Math.floor((now+32400000)/86400000);
export function voteChange(question,vote,kind){
 const before={like:vote?.like===true,report:vote?.report===true},after={...before};
 if(kind==='like')after.like=!before.like;
 else if(before.report)throw Error('이미 신고한 질문입니다.');
 else after.report=true;
 const likes=question.likes+(+after.like)-(+before.like),reports=question.reports+(+after.report)-(+before.report);
 return {vote:after,question:{likes,reports,visible:question.cleared||reports<HIDE_AT,review:question.review||(reports>question.reports&&!question.cleared)}};
}
