import {createHash} from 'node:crypto';
// Per-instance fixed windows; bounded memory, no persisted token/IP or extra Firestore reads.
export function createRequestLimiter({windowMs=60000,globalMax=120,tokenMax=8,now=()=>Date.now()}={}){
 let start=now(),total=0;const seen=new Map();
 return token=>{const at=now();if(at-start>=windowMs||at<start){start=at;total=0;seen.clear()}if(total>=globalMax)return false;total++;const key=createHash('sha256').update(token).digest('hex'),count=seen.get(key)||0;if(count>=tokenMax)return false;seen.set(key,count+1);return true};
}
