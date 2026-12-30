import {parseYouTubeLinks} from './flix-link-lookup.mjs';
import {creatorChannel} from './flix-approval-plan.mjs';
// The channel owner proves control by replying from the channel account on YouTube.
// The operator's comment must never contain the number: only the signed-in applicant sees it.
export function verificationNumber(code){
 if(!/^[a-f0-9-]{36}$/.test(code||''))throw Error('확인번호를 만들 수 없습니다. 다시 신청해 주세요.');
 return code.replace(/-/g,'').slice(0,6).toUpperCase();
}
const intro='안녕하세요, AI 영상 큐레이션 사이트 소소킹 운영자입니다. ';
const terms='유튜브 공식 플레이어로만 소개하고 영상을 다시 올리지 않으며, 언제든 철회하실 수 있습니다. 신청하지 않으셨다면 편하게 말씀해 주세요.';
export const claimComment=[intro+'제작자 공간 신청을 받아 확인차 연락드립니다.',
 '신청하신 분이 맞으시면, 제작자 공간 화면에 보이는 확인번호 6자리를 이 댓글에 답글로 남겨 주세요.',
 '현재와 앞으로 공개하실 작품을 소소킹에서 소개해도 괜찮으시면 "동의합니다"도 함께 적어 주세요.',terms].join('\n');
export const submissionComment=[intro+'이 작품의 등록 신청을 받아 확인차 연락드립니다.',
 '제작자님께서 신청하신 것이 맞고, 현재와 앞으로 공개하실 작품을 소소킹에서 소개해도 괜찮으시면 이 댓글에 "동의합니다"라고 답글 부탁드립니다.',terms].join('\n');
/** Copy first, then open, so an unsent comment is never lost. */
export async function copyCommentAndOpen(text,url,{writeText=t=>navigator.clipboard.writeText(t),open=u=>window.open(u,'_blank','noopener')}={}){
 try{await writeText(text)}catch{return '복사하지 못했습니다. 브라우저의 클립보드 권한을 확인하세요.'}
 open(url);
 return '확인 댓글을 복사했습니다. 유튜브에서 댓글로 붙여넣고, 영상을 올린 채널 이름으로 달린 답글을 기다려 주세요.';
}
async function publicKey(fetcher){
 const config=await fetcher('/youtube-config.json',{cache:'no-store'}).then(r=>r.ok?r.json():{}).catch(()=>({}));
 return typeof config.publicApiKey==='string'?config.publicApiKey.trim():'';
}
/** An application holds only a video ID. The official API names its title and channel; whatever it cannot find is left out. */
export async function resolveApplicationVideos(ids,{fetcher=(...a)=>fetch(...a)}={}){
 const wanted=[...new Set(ids)].filter(id=>/^[A-Za-z0-9_-]{11}$/.test(id)).slice(0,50),found=new Map(),key=wanted.length?await publicKey(fetcher):'';
 if(!key)return found;
 const url=new URL('https://www.googleapis.com/youtube/v3/videos');
 url.search=new URLSearchParams({part:'snippet',id:wanted.join(','),fields:'items(id,snippet(title,channelId,channelTitle))',key}).toString();
 const response=await fetcher(url).catch(()=>null),data=response?.ok?await response.json().catch(()=>null):null;
 for(const {id,snippet} of data?.items||[])if(wanted.includes(id)&&/^UC[A-Za-z0-9_-]{22}$/.test(snippet?.channelId||''))
  found.set(id,{channelId:snippet.channelId,name:String(snippet.channelTitle||'').trim().slice(0,120)||'제작자',title:String(snippet.title||'').trim()});
 return found;
}
/** The words of the found replies, read from YouTube each time and never saved. */
export async function readReplyTexts(ids,{fetcher=(...a)=>fetch(...a)}={}){
 const wanted=[...new Set(ids)].filter(id=>/^[A-Za-z0-9_.-]{10,120}$/.test(id)),found=new Map(),key=wanted.length?await publicKey(fetcher):'';
 for(let i=0;key&&i<wanted.length;i+=50){
  const url=new URL('https://www.googleapis.com/youtube/v3/comments');
  url.search=new URLSearchParams({part:'snippet',id:wanted.slice(i,i+50).join(','),textFormat:'plainText',fields:'items(id,snippet(textDisplay))',key}).toString();
  const response=await fetcher(url).catch(()=>null),data=response?.ok?await response.json().catch(()=>null):null;
  for(const {id,snippet} of data?.items||[])if(wanted.includes(id))found.set(id,String(snippet?.textDisplay||'').trim().slice(0,500));
 }
 return found;
}
/** The creator behind one pasted video or channel address, named by the official API. */
export async function resolveCreatorLink(input,{fetcher=(...a)=>fetch(...a)}={}){
 const typed=String(input||'').trim();if(!typed)throw Error('유튜브 영상이나 채널 주소를 붙여넣으세요.');
 // A phone may share the title together with the address, or leave out https.
 const text=typed.match(/https?:\/\/\S+/)?.[0]||(/^(?:(?:www|m)\.)?(?:youtube\.com|youtu\.be)\//i.test(typed)?'https://'+typed:typed);
 let ref=null;try{if(text.includes('://'))ref=parseYouTubeLinks(text)[0]}catch{}
 if(ref?.type!=='video'){
  let channel;try{channel=creatorChannel(text)}catch{throw Error('유튜브 영상이나 채널 주소를 확인하세요. (예: https://www.youtube.com/@채널이름)')}
  return resolveClaimChannel(channel,{fetcher});
 }
 if(!await publicKey(fetcher))throw Error('유튜브 조회 키가 설정되지 않았습니다.');
 const found=(await resolveApplicationVideos([ref.id],{fetcher})).get(ref.id);
 if(!found)throw Error('유튜브에서 공개된 영상을 찾지 못했습니다. 주소를 확인하거나 채널 주소를 붙여넣으세요.');
 return found;
}
/** Resolve the applicant's channel address through the official API with the existing restricted browser key. */
export async function resolveClaimChannel(claim,{fetcher=(...a)=>fetch(...a)}={}){
 const key=String(claim?.key||''),byId=/^UC[A-Za-z0-9_-]{22}$/.test(key);
 if(!byId&&!key.startsWith('@'))throw Error('신청한 채널 주소를 확인하세요.');
 const manual=' 추가 관리의 제작자 채널 사전 등록을 이용하세요.';
 const publicApiKey=await publicKey(fetcher);
 if(!publicApiKey)throw Error('유튜브 조회 키가 설정되지 않았습니다.'+manual);
 const url=new URL('https://www.googleapis.com/youtube/v3/channels');
 url.search=new URLSearchParams({part:'snippet',...(byId?{id:key}:{forHandle:key}),fields:'items(id,snippet(title))',key:publicApiKey}).toString();
 const response=await fetcher(url).catch(()=>null);
 if(!response?.ok)throw Error('유튜브에서 채널을 조회하지 못했습니다. 잠시 후 다시 시도하거나'+manual);
 const item=(await response.json()).items?.[0],name=String(item?.snippet?.title||'').trim().slice(0,120);
 if(!/^UC[A-Za-z0-9_-]{22}$/.test(item?.id||'')||byId&&item.id!==key||!name)throw Error('유튜브에서 신청한 채널을 찾을 수 없습니다. 주소가 맞는지 확인하세요.');
 return {channelId:item.id,name};
}
