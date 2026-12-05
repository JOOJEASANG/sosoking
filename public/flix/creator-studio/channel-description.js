// Fetch only the authenticated creator's verified public channel; no private API key or OAuth.
export async function readChannelDescription(channelId,{fetcher=fetch,signal}={}){
 if(!/^UC[A-Za-z0-9_-]{22}$/.test(channelId||''))throw Error('인증된 채널 ID가 필요합니다.');
 const config=await fetcher('/youtube-config.json',{cache:'no-store',signal});
 if(!config.ok)throw Error('YouTube 조회 설정을 확인할 수 없습니다.');
 const {publicApiKey}=await config.json();
 if(typeof publicApiKey!=='string'||!publicApiKey.trim())throw Error('YouTube 공개 조회 키가 설정되지 않았습니다. 공식 채널 소개를 복사하여 붙여넣어 주세요.');
 const url=new URL('https://www.googleapis.com/youtube/v3/channels');
 url.search=new URLSearchParams({part:'snippet',id:channelId,fields:'items(id,snippet(description))',key:publicApiKey}).toString();
 const response=await fetcher(url,{signal});
 if(!response.ok)throw Error('YouTube 소개를 가져오지 못했습니다. 잠시 후 다시 시도하거나 직접 붙여넣어 주세요.');
 const data=await response.json(),item=Array.isArray(data.items)?data.items.find(x=>x.id===channelId):null;
 if(!item||typeof item.snippet?.description!=='string')throw Error('채널 소개를 확인할 수 없습니다.');
 const value=item.snippet.description;
 if(value.length>1500)throw Error('소개가 저장 한도 1500자를 초과합니다. 공식 채널에서 복사한 뒤 길이를 조정해 주세요.');
 return value;
}
