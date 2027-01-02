import {parseYouTubeLinks} from './flix-link-lookup.mjs';
import {creatorChannel} from './flix-approval-plan.mjs';
import {socialLinks} from './flix-social-message.mjs';
// The channel owner proves control by writing the number as a comment under one of the channel's own videos. The operator never comments.
export function verificationNumber(code){
 if(!/^[a-f0-9-]{36}$/.test(code||''))throw Error('확인번호를 만들 수 없습니다. 다시 신청해 주세요.');
 return code.replace(/-/g,'').slice(0,6).toUpperCase();
}
/**
 * The number an applicant leaves. It belongs to the account, not to the application: everyone can read a channel description
 * and an application may carry any code, but nobody else can apply with this account.
 */
export async function accountNumber(uid){
 if(typeof uid!=='string'||!uid)throw Error('확인번호를 만들 수 없습니다. 다시 로그인해 주세요.');
 const hash=new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode('sosoking-creator:'+uid)));
 return [...hash.slice(0,3)].map(b=>b.toString(16).padStart(2,'0')).join('').toUpperCase();
}
/** What the applicant copies. The second sentence is the consent and may be left out. */
export const ownerComment=number=>'소소킹 확인 '+number+' · 현재와 앞으로 공개할 작품을 소소킹에서 소개하는 데 동의합니다';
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
 * Looks for the number where only the channel owner can write it: a comment by the channel under its own videos, or the channel
 * description. A comment counts only after the application, because a number copied from somebody else's comment is always older
 * than the copy. A description has no time, so only the number that belongs to the account counts there. Numbers shown before
 * 2027 came from the application code; they are still accepted in comments.
 */
export async function findOwnerNumber(channelId,{code,uid,since},{fetcher=(...a)=>fetch(...a)}={}){
 const own=await accountNumber(uid),numbers=[own,verificationNumber(code)],key=await publicKey(fetcher);if(!key||!since)return null;
 const has=(text,number)=>new RegExp('(^|[^A-Z0-9])'+number+'($|[^A-Z0-9])','i').test(text);
 const [about,...lists]=await Promise.all([readItems('channels',{part:'snippet',id:channelId,fields:'items(snippet(description))'},key,fetcher),
  ...numbers.map(number=>readItems('commentThreads',{part:'snippet',allThreadsRelatedToChannelId:channelId,searchTerms:number,maxResults:'50',textFormat:'plainText'},key,fetcher))]);
 for(const [i,items] of lists.entries())for(const item of items||[]){
  const c=item?.snippet?.topLevelComment,text=String(c?.snippet?.textDisplay||'').trim(),video=item?.snippet?.videoId;
  if(c?.snippet?.authorChannelId?.value===channelId&&has(text,numbers[i])&&Date.parse(c.snippet.publishedAt)>=since)
   return {place:'comment',text:text.slice(0,300),agreed:/동의합니다/.test(text),url:/^[A-Za-z0-9_-]{11}$/.test(video||'')&&/^[A-Za-z0-9_.-]{10,120}$/.test(c.id||'')?'https://www.youtube.com/watch?v='+video+'&lc='+c.id:''};
 }
 const line=String(about?.[0]?.snippet?.description||'').split(/\r?\n/).find(x=>has(x,own))?.trim();
 return line?{place:'description',text:line.slice(0,300),agreed:/동의합니다/.test(line),url:'https://www.youtube.com/channel/'+channelId+'/about'}:null;
}
const publicEmails=text=>[...new Set((text.match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g)||[]).map(x=>x.toLowerCase()))].filter(x=>x!=='sosoday1976@gmail.com').slice(0,3);
const descriptions=items=>(items||[]).map(x=>String(x?.snippet?.description||''));
/**
 * The addresses creators published for contact, in the channel description and under the newest videos. Read when asked for, never
 * saved. YouTube keeps the links of the channel page to itself. Without any address, a channel that could
 * not be read completely is left out, so a failure never looks like a creator without an address.
 */
export async function findContacts(channelIds,{fetcher=(...a)=>fetch(...a)}={}){
 const wanted=[...new Set(channelIds)].filter(id=>/^UC[A-Za-z0-9_-]{22}$/.test(id||'')).slice(0,50),found=new Map(),key=wanted.length?await publicKey(fetcher):'';if(!key)return found;
 const about=await readItems('channels',{part:'snippet',id:wanted.join(','),maxResults:'50',fields:'items(id,snippet(description))'},key,fetcher),queue=[...wanted];
 const next=async()=>{for(let id;id=queue.shift();){
  const videos=await readItems('playlistItems',{part:'snippet',playlistId:'UU'+id.slice(2),maxResults:'10',fields:'items(snippet(description))'},key,fetcher),text=[...descriptions(about?.filter(x=>x.id===id)),...descriptions(videos)].join('\n'),emails=publicEmails(text),links=socialLinks(text).slice(0,4);
  if(about&&videos||emails.length||links.length)found.set(id,{emails,links});
 }};
 await Promise.all(Array.from({length:5},next));return found;
}
export const findPublicEmails=async(id,options)=>(await findContacts([id],options)).get(id)?.emails||[];
export const findSocialLinks=async(id,options)=>(await findContacts([id],options)).get(id)?.links||[];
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
