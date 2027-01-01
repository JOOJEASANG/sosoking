// One short message to one creator on Instagram or another social service. The operator sends it by hand; nothing is sent from here.
export const socialSites={instagram:'인스타그램',threads:'스레드',x:'X',tiktok:'틱톡'};
/** More than a few first messages a day look like spam to every service, and the account is what gets lost. */
export const SOCIAL_DAILY=3;
const hosts={'instagram.com':'instagram','threads.net':'threads','threads.com':'threads','x.com':'x','twitter.com':'x','tiktok.com':'tiktok'};
// Addresses of posts and pages, which name no account.
const pages=new Set(['p','reel','reels','tv','explore','stories','accounts','direct','about','share','intent','hashtag','search','home','i','t','tag','legal','privacy']);
const build={instagram:n=>'https://www.instagram.com/'+n+'/',threads:n=>'https://www.threads.net/@'+n,x:n=>'https://x.com/'+n,tiktok:n=>'https://www.tiktok.com/@'+n};
const account=(site,name)=>/^[A-Za-z0-9._]{1,30}$/.test(name)&&/[A-Za-z0-9_]/.test(name)?{site,label:socialSites[site],name,url:build[site](name)}:null;
/** The account behind one address, rebuilt from its parts so that nothing else of the pasted text is opened. */
export function socialAccount(text){
 const m=String(text||'').trim().match(/^(?:https?:\/\/)?(?:(?:www|m|mobile|vm)\.)?([a-z]+\.(?:com|net))\/(@?)([A-Za-z0-9._]+)(?=[/?#]|$)/i),site=m&&hosts[m[1].toLowerCase()];
 if(!site||!m[2]&&(pages.has(m[3].toLowerCase())||site==='tiktok'||site==='threads'))return null;
 return account(site,m[3].replace(/\.+$/,''));
}
/** Every account named in a description, as an address or as "Instagram: @name". */
export function socialLinks(text){
 const found=new Map(),add=a=>{if(a&&!found.has(a.url.toLowerCase()))found.set(a.url.toLowerCase(),a)},source=String(text||'');
 for(const [address] of source.matchAll(/(?<![A-Za-z0-9.@-])(?:https?:\/\/)?(?:(?:www|m|mobile)\.)?(?:instagram|threads|x|twitter|tiktok)\.(?:com|net)\/@?[A-Za-z0-9._]+(?:[/?#])?/gi))add(socialAccount(address));
 for(const [,name] of source.matchAll(/(?:instagram|insta|인스타그램|인스타)\s*[:：|·-]?\s*@([A-Za-z0-9._]{2,30})/gi))add(account('instagram',name.replace(/\.+$/,'')));
 const order=Object.keys(socialSites);return [...found.values()].sort((a,b)=>order.indexOf(a.site)-order.indexOf(b.site));
}
const SENT=new RegExp('('+Object.values(socialSites).join('|')+') 메시지 보냄','g');
/** One line in the operator-only record. The address itself is not kept. */
export const socialLine=label=>label+' 메시지 보냄';
/** The service the last message went to; an email sent later takes its place. */
export const socialSent=record=>record?.method==='other'?[...String(record.note||'').matchAll(SENT)].at(-1)?.[1]||'':'';
const seoulDay=ms=>new Date(ms+9*3600000).toISOString().slice(0,10);
export function sentToday(records,now=Date.now()){
 return [...records].filter(r=>{const at=r?.sentAt?.toMillis?.();return at&&socialSent(r)&&seoulDay(at)===seoulDay(now)}).length;
}
/** The sentence about the work, with the line only a person who watched it can write. */
export const praiseLine=(title,praise='')=>(title?'「'+title+'」':'올리신 작품')+' 잘 봤습니다.'+(praise.trim()?' '+praise.trim():'');
/** A first message has no address in it: services hide unasked messages with links. */
export function socialDraft({name='',title='',published=false}){
 return [(name?name+'님 ':'')+'안녕하세요, AI 영상 소개 사이트 소소킹을 운영하고 있습니다.',praiseLine(title),
  published?'저희 사이트에 작품을 소개하고 있는데, 계속 소개해도 괜찮으신지 여쭙고 싶어 연락드렸습니다.':'저희 사이트에 작품을 소개해도 될지 여쭙고 싶어 연락드렸습니다.',
  '영상은 유튜브 공식 플레이어로 재생되고 비용은 없습니다. 답장 주시면 사이트 주소와 자세한 내용을 보내드리겠습니다.','원치 않으시면 편하게 말씀해 주세요.'].join('\n');
}
