// Channel selection belongs to the current navigation, never to a Google account.
export function channelSelection(href){
 const url=new URL(href),id=url.searchParams.get('channel')||'';
 return /^UC[A-Za-z0-9_-]{22}$/.test(id)?id:'';
}
export function withoutChannelSelection(href){
 const url=new URL(href);url.searchParams.delete('channel');return url.pathname+url.search+url.hash;
}
// Unknown or unavailable data is not evidence of deletion.
export async function verifyChannelSelection(id,read){
 if(!id)return {state:'none',record:null};
 try{const record=await read(id);return record===null?{state:'missing',record:null}:{state:'registered',record}}catch{return {state:'unavailable',record:null}}
}
