import {episodeFingerprint} from './publication-view.js';

// "ㅅㅊㄷ" finds "서초동": each query letter is a full character or the first consonant of one, starting at a word.
const initials='ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
// Korean keyboards join some consonants typed in a row, such as ㄱ and ㅅ.
const joined={ㄳ:'ㄱㅅ',ㄵ:'ㄴㅈ',ㄶ:'ㄴㅎ',ㄺ:'ㄹㄱ',ㄻ:'ㄹㅁ',ㄼ:'ㄹㅂ',ㄽ:'ㄹㅅ',ㄾ:'ㄹㅌ',ㄿ:'ㄹㅍ',ㅀ:'ㄹㅎ',ㅄ:'ㅂㅅ'};
const initialOf=c=>{const n=c.charCodeAt(0)-0xac00;return n>=0&&n<11172?initials[Math.floor(n/588)]:''};
export function matchesInitials(query,names){
 const q=[...String(query||'').normalize('NFC').toLocaleLowerCase('ko').replace(/[ㄳ-ㅄ]/g,c=>joined[c]||c).replace(/\s+/g,'')];
 if(!q.some(c=>initials.includes(c)))return false;
 return names.some(name=>{
  const letters=[],starts=[];let edge=true;
  for(const c of String(name||'').normalize('NFC').toLocaleLowerCase('ko')){if(/[^\p{L}\p{N}]/u.test(c)){edge=true;continue}if(edge)starts.push(letters.length);letters.push(c);edge=false}
  return starts.some(at=>q.every((c,i)=>letters[at+i]===c||(initials.includes(c)&&letters[at+i]!==undefined&&initialOf(letters[at+i])===c)));
 });
}
/** A scene link is honoured only inside the shared episode. */
export function sceneTime(value,episode){
 if(!/^[1-9]\d{0,4}$/.test(value||''))return null;
 const t=Number(value),end=episode?.end||(episode?.duration>0?(episode.start||0)+episode.duration:Infinity);
 return t>=(episode?.start||0)&&t<end-1?t:null;
}
export const clock=n=>{const s=Math.max(0,Math.floor(n)),h=Math.floor(s/3600),m=Math.floor(s%3600/60);return (h?h+':'+String(m).padStart(2,'0'):m)+':'+String(s%60).padStart(2,'0')};
export function shareUrl(origin,work,episode,knownWorks,time=0){
 const id=work?.id;
 if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id||''))throw Error('Invalid work');
 const indexed=Array.isArray(knownWorks)&&knownWorks.includes(id);
 const url=new URL(indexed?'/works/'+id+'/':'/',origin);
 if(!indexed)url.searchParams.set('work',id);
 if(Number.isSafeInteger(episode?.number)&&episode.number>0){
  url.searchParams.set('ep',String(episode.number));
  if(/^[A-Za-z0-9_-]{11}$/.test(episode.videoId||''))url.searchParams.set('source',episodeFingerprint(episode));
 }
 if(Number.isSafeInteger(time)&&time>0)url.searchParams.set('t',String(time));
 return url.href;
}

export function sharedEpisodeIndex(episodes,params){
 const source=params.get('source');
 if(source!==null)return episodes.findIndex(e=>episodeFingerprint(e)===source);
 return episodes.findIndex(e=>String(e.number)===params.get('ep'));
}

export function entrySource(referrer,locationUrl){let current,ref;try{current=new URL(locationUrl);ref=referrer?new URL(referrer):null}catch{return 'unknown'}if(!ref)return 'direct_or_unknown';if(ref.origin===current.origin)return 'internal';const h=ref.hostname.toLowerCase(),is=d=>h===d||h.endsWith('.'+d);if(is('naver.com'))return 'naver';if(is('google.com')||is('google.co.kr'))return 'google';if(is('daum.net'))return 'daum';if(is('youtube.com')||is('youtu.be'))return 'youtube';if(is('kakao.com')||is('kakao.co.kr')||is('kakaocorp.com'))return 'kakao';if(is('facebook.com')||is('instagram.com')||is('x.com')||is('twitter.com')||is('t.co'))return 'social';return 'other_referral'}

export function carriedEntrySource(current,record,now=Date.now()){const permitted=['naver','google','daum','youtube','kakao','social','other_referral','direct_or_unknown','unknown'];return current==='internal'&&record&&permitted.includes(record.source)&&Number.isFinite(record.at)&&now>=record.at&&now-record.at<=1800000?record.source:current}
