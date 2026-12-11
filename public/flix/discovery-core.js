import {episodeFingerprint} from './publication-view.js';

export function shareUrl(origin,work,episode,knownWorks){
 const id=work?.id;
 if(!/^[a-z0-9][a-z0-9-]{0,79}$/.test(id||''))throw Error('Invalid work');
 const indexed=Array.isArray(knownWorks)&&knownWorks.includes(id);
 const url=new URL(indexed?'/works/'+id+'/':'/',origin);
 if(!indexed)url.searchParams.set('work',id);
 if(Number.isSafeInteger(episode?.number)&&episode.number>0){
  url.searchParams.set('ep',String(episode.number));
  if(/^[A-Za-z0-9_-]{11}$/.test(episode.videoId||''))url.searchParams.set('source',episodeFingerprint(episode));
 }
 return url.href;
}

export function sharedEpisodeIndex(episodes,params){
 const source=params.get('source');
 if(source!==null)return episodes.findIndex(e=>episodeFingerprint(e)===source);
 return episodes.findIndex(e=>String(e.number)===params.get('ep'));
}

export function entrySource(referrer,locationUrl){let current,ref;try{current=new URL(locationUrl);ref=referrer?new URL(referrer):null}catch{return 'unknown'}if(!ref)return 'direct_or_unknown';if(ref.origin===current.origin)return 'internal';const h=ref.hostname.toLowerCase(),is=d=>h===d||h.endsWith('.'+d);if(is('naver.com'))return 'naver';if(is('google.com')||is('google.co.kr'))return 'google';if(is('daum.net'))return 'daum';if(is('youtube.com')||is('youtu.be'))return 'youtube';if(is('kakao.com')||is('kakao.co.kr')||is('kakaocorp.com'))return 'kakao';if(is('facebook.com')||is('instagram.com')||is('x.com')||is('twitter.com')||is('t.co'))return 'social';return 'other_referral'}

export function carriedEntrySource(current,record,now=Date.now()){const permitted=['naver','google','daum','youtube','kakao','social','other_referral','direct_or_unknown','unknown'];return current==='internal'&&record&&permitted.includes(record.source)&&Number.isFinite(record.at)&&now>=record.at&&now-record.at<=1800000?record.source:current}
