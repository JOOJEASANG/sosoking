import {parseYouTubeLinks} from './flix-link-lookup.mjs';
import {creatorChannel} from './flix-approval-plan.mjs';
// The channel owner proves control by writing the number as a comment under one of the channel's own videos. The operator never comments.
export function verificationNumber(code){
 if(!/^[a-f0-9-]{36}$/.test(code||''))throw Error('확인번호를 만들 수 없습니다. 다시 신청해 주세요.');
 return code.replace(/-/g,'').slice(0,6).toUpperCase();
}
/** What the applicant copies. The second sentence is the consent and may be left out. */
export const ownerComment=code=>'소소킹 확인 '+verificationNumber(code)+' · 현재와 앞으로 공개할 작품을 소소킹에서 소개하는 데 동의합니다';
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
async function readItems(name,params,key,fetcher){
 const url=new URL('https://www.googleapis.com/youtube/v3/'+name);url.search=new URLSearchParams({...params,key}).toString();
 const response=await fetcher(url).catch(()=>null);return response?.ok?(await response.json().catch(()=>null))?.items||[]:null;
}
/**
 * Looks for the number under the channel's own videos. Only a comment written by the channel itself counts, and only one
 * written after the application: a number copied from somebody else's comment is always older than the copy.
 */
export async function findOwnerNumber(channelId,code,since,{fetcher=(...a)=>fetch(...a)}={}){
 const number=verificationNumber(code),key=await publicKey(fetcher);if(!key||!since)return null;
 const items=await readItems('commentThreads',{part:'snippet',allThreadsRelatedToChannelId:channelId,searchTerms:number,maxResults:'50',textFormat:'plainText'},key,fetcher);
 for(const item of items||[]){
  const c=item?.snippet?.topLevelComment,text=String(c?.snippet?.textDisplay||'').trim(),video=item?.snippet?.videoId;
  if(c?.snippet?.authorChannelId?.value===channelId&&new RegExp('(^|[^A-Z0-9])'+number+'($|[^A-Z0-9])','i').test(text)&&Date.parse(c.snippet.publishedAt)>=since)
   return {text:text.slice(0,300),agreed:/동의합니다/.test(text),url:/^[A-Za-z0-9_-]{11}$/.test(video||'')&&/^[A-Za-z0-9_.-]{10,120}$/.test(c.id||'')?'https://www.youtube.com/watch?v='+video+'&lc='+c.id:''};
 }
 return null;
}
/** Addresses the creator published for contact, in the channel description or under the newest videos. Read when asked for, never saved. */
export async function findPublicEmails(channelId,{fetcher=(...a)=>fetch(...a)}={}){
 if(!/^UC[A-Za-z0-9_-]{22}$/.test(channelId||''))return [];
 const key=await publicKey(fetcher);if(!key)return [];
 const lists=await Promise.all([readItems('channels',{part:'snippet',id:channelId,fields:'items(snippet(description))'},key,fetcher),
  readItems('playlistItems',{part:'snippet',playlistId:'UU'+channelId.slice(2),maxResults:'10',fields:'items(snippet(description))'},key,fetcher)]);
 const text=lists.flatMap(l=>l||[]).map(x=>String(x?.snippet?.description||'')).join('\n');
 return [...new Set((text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)||[]).map(x=>x.toLowerCase()))].filter(x=>x!=='sosoday1976@gmail.com').slice(0,3);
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
 return {...found,videoId:ref.id};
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
