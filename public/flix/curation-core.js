const videoId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{11}$/.test(x),channelId=x=>typeof x==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(x);
export function cleanCuration(d){return {excluded:[...new Set((Array.isArray(d?.excluded)?d.excluded:[]).filter(videoId))].slice(0,500),held:[...new Set((Array.isArray(d?.held)?d.held:[]).filter(videoId))].slice(0,500),trusted:[...new Set((Array.isArray(d?.trusted)?d.trusted:[]).filter(channelId))].slice(0,100)}}
// Only explicit format labels and delimited subtitles are removed. No fuzzy/prefix matching.
const promo=/^(?:AI\s*(?:드라마|영화|애니메이션|애니|사극|drama|film|movie|animation)|4K|8K|UHD|FHD|HD|본편)$/i;
const excludedTitle=/몰아보기|통합본|모아보기|전편|전\s*회차|full\s*(?:season|series)|예고|티저|쇼츠|shorts|trailer|teaser|하이라이트|비하인드|메이킹|recap/i;
const cleanLabel=s=>String(s||'').normalize('NFKC').trim().replace(/^(?:\s*[\[(]([^\])]+)[\])]\s*)+/u,part=>{const labels=[...part.matchAll(/[\[(]([^\])]+)[\])]/g)];return labels.every(x=>promo.test(x[1].trim()))?'':part}).replace(/^(?:AI\s*(?:드라마|영화|애니메이션|애니|사극|drama|film|movie|animation))\s*[:|·–—-]?\s+(?=\S)/i,'').replace(/(?:\s*[\[(](?:4K|8K|UHD|FHD|HD|본편)[\])]\s*)+$/i,'').replace(/^[\s|:·._-]+|[\s|:·._-]+$/g,'').trim();
export const seriesKey=title=>cleanLabel(title).replace(/(?:^|\s)season\s*0*(\d{1,2})(?!\d)/gi,' 시즌 $1').replace(/시즌\s*0*(\d{1,2})(?!\d)/g,'시즌 $1').toLowerCase().replace(/[\s\p{P}\p{S}]+/gu,'');
const usableKey=k=>k.length>=2&&!/^(?:ai(?:드라마|영화|애니메이션|애니|사극|drama|film|movie)|드라마|영화|애니메이션|시즌\d+|season\d+|4k|8k)$/i.test(k);
// Some creators put two or more of their episodes into one video: "EP.28-30", "28~30화".
const bundled=[/\bEP(?:ISODE)?\.?\s*(\d{1,3})(?:화|회)?(?:\s*[~〜]\s*|[-–—,&+·])(?:EP(?:ISODE)?\.?\s*)?(\d{1,3})(?:\s*(?:화|회|편))?(?=[\s\])|:,.]|$)/i,
 /(?<![\d.]|시즌\s?|season\s?|\bS)(?:제\s*)?(\d{1,3})\s*(?:화|회|편)?(?:\s*[~〜]\s*|[-–—,&+·])(?:제\s*)?(\d{1,3})\s*(?:화|회|편)(?![가-힣\d])/i];
export function episodeSpan(title){
 const t=String(title||'').normalize('NFKC');if(excludedTitle.test(t))return null;
 for(const rule of bundled){const m=t.match(rule),from=Number(m?.[1]),to=Number(m?.[2]);if(m&&from>0&&to>from&&to-from<10)return {from,to,index:m.index,length:m[0].length}}
 return null;
}
export function sourceEpisode(title){
 let t=cleanLabel(title);if(excludedTitle.test(t))return null;
 const span=episodeSpan(t);if(span)t=t.slice(0,span.index)+'EP.'+span.from+t.slice(span.index+span.length);
 t=t.replace(/(?:\s*[\[(]\s*(?:완결|최종화|최종회|마지막\s*회)\s*[\])]|\s+(?:완결|최종화|최종회|마지막\s*회))\s*$/i,'').trim();
 const pattern=/(?:\bS(\d{1,2})\s*E(\d{1,3})(?!\d)|\b(?:EP(?:ISODE)?\.?|PART\s*)\s*(\d{1,3})(?!\d)|(?:제\s*)?(\d{1,3})\s*(?:화|회|편)(?![가-힣\d]))/gi;
 const matches=[...t.matchAll(pattern)];if(matches.length!==1)return null;
 const m=matches[0],number=Number(m[2]||m[3]||m[4]),before=t.slice(0,m.index),after=t.slice(m.index+m[0].length);
 if(!number||number>999||m[1]&&Number(m[1])===0)return null;
 // A leading episode marker keeps the following full title. Only a clear delimiter
 // after a nonempty title may separate a subtitle; season information is never discarded.
 // "[Work EP.3] Subtitle": the brackets hold the work name.
 const boxed=/^\s*[\])]/.test(after)&&!/(?:시즌\s*\d|season\s*\d|\bS\d{1,2}\b)/i.test(after)?before.match(/^\s*[\[(]([^\[\]()]*\S)\s*$/):null;
 const tail=before.trim()&&/^\s*(?:[:|·–—-])\s*\S/.test(after)&&!/(?:시즌\s*\d|season\s*\d|\bS\d{1,2}\b)/i.test(after)?'':after;
 const name=cleanLabel((boxed?boxed[1]:before)+(m[1]?' 시즌 '+Number(m[1])+' ':' ')+(boxed?'':tail)),key=seriesKey(name);
 return usableKey(key)?{number,title:name,key,...(span?{to:span.to}:{})}:null;
}
// Display-only channel filter. Never infer numbering from duration or upload order.
export function isNumberedEpisodeCandidate(c){
 return !!c&&c.typeHint!=='trailer'&&c.typeHint!=='compilation'&&c.nonOriginal!==true&&!!sourceEpisode(c.title);
}
export function workSeriesKeys(w){return new Set([w.tracking?.matchTitle,w.title,...(Array.isArray(w.seriesAliases)?w.seriesAliases:[]),...w.episodes.slice(0,1).map(e=>sourceEpisode(e.title)?.title)].filter(Boolean).map(seriesKey).filter(usableKey))}
export function episodeUpdateEligible(work){
 const {episodes}=work;
 return !work.hidden&&work.status==='연재 중'&&work.finalEpisode===undefined&&channelId(work.sourceChannelId)
  &&episodes.length>0&&new Set(episodes.map(e=>e.videoId)).size===episodes.length&&!episodes.some(e=>e.start>0||e.end);
}

// A partial upload list only supersedes the videos that YouTube actually returned.
export function episodeScanCoverage(result){
 if(!result.truncated)return null;
 return [...new Set([...(result.items||[]),...(result.rejected||[])].map(item=>item.videoId).filter(videoId))];
}
export function mergeEpisodeScan(previous,fresh,coverage){
 if(coverage===null)return fresh;
 const inspected=new Set([...coverage,...fresh.map(row=>row.videoId)]);
 return [...previous.filter(row=>!inspected.has(row.videoId)),...fresh];
}
// Review-only matching. Never use a similar title for automatic publication.
export function followupMatch(w,identity,items=[]){
 if(!identity||!w?.sourceChannelId||w.hidden||w.status!=='연재 중'||w.finalEpisode!==undefined)return '';
 w=numberFromTitles(w);if(w.episodes.some(e=>identity.number>=displayedEpisodeNumber(e)&&identity.number<=episodeEnd(e)))return '';
 const keys=workSeriesKeys(w),similar=key=>key.length>=4&&identity.key.length>=4&&(key.includes(identity.key)||identity.key.includes(key))&&Math.min(key.length,identity.key.length)/Math.max(key.length,identity.key.length)>=0.55;
 const exact=keys.has(identity.key);
 if(!exact&&![...keys].some(similar))return '';
 if(items.some(other=>other.id!==w.id&&other.sourceChannelId===w.sourceChannelId&&[...workSeriesKeys(other)].some(k=>k===identity.key||!exact&&similar(k))))return '';
 const consistent=w.episodes.every(e=>{const x=sourceEpisode(e.title);return x&&x.number===displayedEpisodeNumber(e)&&keys.has(x.key)});
 return exact&&consistent?'exact':'review';
}
export function aliasTitles(value){const rows=Array.isArray(value)?value:String(value||'').split(/\r?\n/);const unique=new Map();for(const row of rows){const s=String(row||'').trim();if(!s)continue;const k=seriesKey(s);if(s.length>100||!usableKey(k)||sourceEpisode(s)||/[|]/.test(s))throw Error('별칭은 회차 번호 없이 실제 작품명만 한 줄씩 입력하세요 (100자 이하).');unique.set(k,s)}if(unique.size>3)throw Error('작품명 별칭은 최대 3개입니다.');return [...unique.values()]}
export function groupCandidates(items,settings={}){const {excluded,trusted}=cleanCuration(settings),skip=new Set(excluded),trust=new Set(trusted),groups=new Map(),seen=new Set();for(const c of items){if(!videoId(c.videoId)||seen.has(c.videoId)||skip.has(c.videoId))continue;seen.add(c.videoId);const identity=sourceEpisode(c.title),safe=identity&&channelId(c.channelId)&&c.creator;const key=c.workId&&safe?'work:'+c.workId+':'+c.channelId:safe?'series:'+c.channelId+':'+identity.key:'video:'+c.videoId;let g=groups.get(key);if(!g){g={key,title:safe?(c.workId&&c.seriesMatchTitle?c.seriesMatchTitle:identity.title):c.title,creator:c.creator,channelId:c.channelId,workId:c.workId||null,trusted:trust.has(c.channelId),items:[]};groups.set(key,g)}g.items.push({...c,sourceNumber:safe?identity.number:null})}return [...groups.values()].map(g=>{g.items.sort((a,b)=>(a.sourceNumber||0)-(b.sourceNumber||0)||a.videoId.localeCompare(b.videoId));const ns=g.items.map(x=>x.sourceNumber);g.contiguous=ns.every((n,i)=>Number.isInteger(n)&&n===ns[0]+i);return g}).sort((a,b)=>Number(!!b.workId)-Number(!!a.workId)||Number(b.trusted)-Number(a.trusted)||b.items.length-a.items.length)}
export function batchEligible(group,start=1){return !!group?.contiguous&&group.items.length>0&&group.items[0].sourceNumber===start}

// Only explicit author-provided metadata is used; never guess chapter boundaries or plot.
export function seasonOf(title){const m=[...String(title||'').normalize('NFKC').matchAll(/(?:시즌\s*(\d{1,2})|(?:^|\s)season\s*(\d{1,2})\b|\bS(\d{1,2})(?=\s*E\d|\b))/gi)];const n=[...new Set(m.map(x=>Number(x[1]||x[2]||x[3])))];return n.length===1&&n[0]>0?n[0]:null}
export function compilationRange(title){const t=String(title||'').normalize('NFKC');if(!/몰아보기|통합본|모아보기|전편|전\s*회차|full\s*(?:season|series)/i.test(t))return null;const m=[...t.matchAll(/(?:\bEP(?:ISODE)?\.?\s*|제\s*)?(\d{1,3})\s*(?:화|회)?\s*[~～–—-]\s*(?:EP\.?\s*)?(\d{1,3})\s*(?:화|회|\b)/gi)];if(m.length!==1||Number(m[0][1])!==1||Number(m[0][2])<2||Number(m[0][2])>40)return null;return {count:Number(m[0][2]),title:t.replace(m[0][0],'').replace(/몰아보기|통합본|모아보기|전편|전\s*회차|full\s*(?:season|series)/gi,'').replace(/^[\s|:·._-]+|[\s|:·._-]+$/g,'').trim()}}
export function explicitChapters(title,description,total){
 const range=compilationRange(title);if(!range||!Number.isFinite(total)||total<=0)return [];
 const rows=[];
 for(const line of String(description||'').normalize('NFKC').split(/\r?\n/)){
  const m=line.match(/^\s*(?:[-•]\s*)?(?:(\d{1,2}):)?(\d{1,3}):([0-5]\d)\s*(?:[-–:]\s*)?(?:제\s*(\d{1,3})\s*화|(\d{1,3})\s*(?:화|회)|EP(?:ISODE)?\.?\s*(\d{1,3}))(?=\s|[.:\-·]|$)(.*)$/i);
  if(!m)continue;const start=Number(m[1]||0)*3600+Number(m[2])*60+Number(m[3]),number=Number(m[4]||m[5]||m[6]);rows.push({number,start,label:m[7].replace(/^[\s.:\-·]+/,'').trim().slice(0,100)});
 }
 if(rows.length!==range.count||rows[0].start!==0||rows.some((r,i)=>r.number!==i+1||r.start>=total||i>0&&r.start-rows[i-1].start<30)||total-rows.at(-1).start<30)return [];
 return rows.map((r,i)=>({...r,end:rows[i+1]?.start??total}));
}
function videoSeconds(value){const m=String(value||'').match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/);return m?Number(m[1]||0)*3600+Number(m[2]||0)*60+Number(m[3]||0):0}
export function candidateEpisodes(c,number=1){
 const total=videoSeconds(c.duration);
 const base={title:c.title,videoId:c.videoId,start:0,...(c.externalOnly===true?{externalOnly:true}:{}),...(total>0?{duration:total}:{}),...(c.publishedAt?{publishedAt:c.publishedAt.slice(0,10)}:{})};
 const chapters=Array.isArray(c.chapters)?c.chapters:[],range=compilationRange(c.title);
 if(!c.externalOnly&&number===1&&range&&chapters.length===range.count&&chapters.every((x,i)=>x.number===i+1&&Number.isInteger(x.start)&&Number.isInteger(x.end)&&x.end-x.start>=30&&x.start===(i?chapters[i-1].end:0))&&chapters.at(-1).end===total)return chapters.map(x=>({...base,number:x.number,start:x.start,end:x.end,duration:x.end-x.start,displayTitle:x.label||x.number+'화'}));
 return [{...base,number}];
}
export function metadataFields(c){return {...(channelId(c.channelId)?{sourceChannelId:c.channelId}:{}),...(seasonOf(c.title)?{season:seasonOf(c.title)}:{}),...(c.sourceSynopsis?{sourceSynopsis:c.sourceSynopsis.slice(0,500)}:{})}}
export function comparisonTitle(title){return seriesKey(compilationRange(title)?.title||sourceEpisode(title)?.title||String(title||''))}

// A structural edit is a draft operation; every original and chapter is retained exactly once.
export function playlistId(value){const s=String(value||'').trim();if(!s)return '';let id=s;try{const u=new URL(s);if(!['https:','http:'].includes(u.protocol)||!['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)||u.username||u.password||u.port||u.pathname!=='/playlist')throw Error();id=u.searchParams.get('list')||''}catch{if(s.includes('://'))throw Error('YouTube 재생목록 주소를 확인하세요.')}if(!/^(?:PL|OLAK5uy_|FL|UU)[A-Za-z0-9_-]{8,100}$/.test(id))throw Error('유효한 YouTube 재생목록 ID를 입력하세요.');return id}
export function sameCreator(a,b){return a.sourceChannelId&&b.sourceChannelId?a.sourceChannelId===b.sourceChannelId:a.creator===b.creator}
export function reorganizeWorks(items,{sourceId,targetId,numbers,newTitle,newId}){
 const next=structuredClone(items),source=next.find(w=>w.id===sourceId),target=next.find(w=>w.id===targetId);
 if(!source||source.hidden||targetId&&(!target||target.hidden||target.id===source.id||!sameCreator(source,target)))throw Error('같은 제작자의 공개 작품만 이동할 수 있습니다.');
 if(source.finalEpisode!==undefined||target?.finalEpisode!==undefined)throw Error('최종회차 확정을 해제한 뒤 회차 분리·통합을 진행하세요.');
 const chosen=new Set(numbers);if(!chosen.size||[...chosen].some(n=>!Number.isInteger(n)||!source.episodes.some(e=>e.number===n)))throw Error('이동할 회차를 선택하세요.');
 const moving=source.episodes.filter(e=>chosen.has(e.number)),left=source.episodes.filter(e=>!chosen.has(e.number));
 if(compilationItems(source).length)throw Error('몰아보기 연결을 검토한 뒤 작품 분리·통합을 진행하세요. 기존 통합 영상은 자동 이동하지 않습니다.');
 // Do not move a subset of a compilation: the original must stay within one work.
 if(moving.some(e=>left.some(x=>x.videoId===e.videoId)))throw Error('같은 통합본 영상의 구간은 모두 함께 이동해야 합니다.');
 if(!target&&(!left.length||!String(newTitle||'').trim()||String(newTitle).trim().length>200||!newId||next.some(w=>w.id===newId)))throw Error('새 작품명과 분리할 일부 회차를 선택하세요.');
 const resequence=(eps,work)=>{const identities=eps.map(e=>sourceEpisode(e.title));const canonical=new Set([work.tracking?.matchTitle,work.title,...(work.seriesAliases||[])].filter(Boolean).map(seriesKey));const safe=identities.every(x=>x&&canonical.has(x.key))&&new Set(identities.map(x=>x.number)).size===eps.length&&identities.map(x=>x.number).sort((a,b)=>a-b).every((n,i)=>n===i+1);
 const ordered=safe?eps.map((e,i)=>({e,n:identities[i].number})).sort((a,b)=>a.n-b.n).map(x=>x.e):eps;return {...work,automationLocked:work.automationLocked===true||!safe,episodes:ordered.map((e,i)=>({...e,number:i+1}))}};
 let destination=target||{id:newId,title:String(newTitle).trim(),creator:source.creator,genre:source.genre,type:source.type,language:source.language,status:'연재 중',description:'제작자가 공개한 AI 영상입니다. 원본 영상에서 작품 정보를 확인할 수 있습니다.',addedAt:new Date().toISOString().slice(0,10),...(source.sourceChannelId?{sourceChannelId:source.sourceChannelId}:{}),tracking:{enabled:true,autoPublish:true,matchTitle:String(newTitle).trim()},episodes:[]};
 destination=resequence([...destination.episodes,...moving],destination);
 const result=next.filter(w=>w.id!==sourceId&&w.id!==destination.id);if(left.length)result.push(resequence(left,source));result.push(destination);
 // Preserve original catalog order for existing works.
 const order=new Map(items.map((w,i)=>[w.id,i]));result.sort((a,b)=>(order.get(a.id)??items.length)-(order.get(b.id)??items.length));
 return {items:result,targetId:destination.id,sourceRemoved:!left.length,locked:destination.automationLocked===true};
}

// Alternate full/partial compilations are never counted as numbered episodes.
export const compilationItems=w=>Array.isArray(w?.compilations)?w.compilations:[];
export const originalIds=w=>[...w.episodes,...compilationItems(w)].map(e=>e.videoId);
export const visibleCompilations=w=>compilationItems(w).filter(c=>c.hidden!==true);
export function compilationIdentity(title){
 const t=String(title||'').normalize('NFKC');
 if(!/몰아보기|통합본|모아보기|전편|전\s*회차|full\s*(?:season|series)/i.test(t))return null;
 const ranges=[...t.matchAll(/(?:제\s*|\bEP\.?\s*)?(\d{1,3})\s*(?:화|회)?\s*[~～–—-]\s*(?:EP\.?\s*)?(\d{1,3})\s*(?:화|회|\b)/gi)];
 if(ranges.length>1)return null;
 const r=ranges[0],from=r?Number(r[1]):null,to=r?Number(r[2]):null;
 if(r&&(!(from>=1)||to<=from||to>999))return null;
 const name=(r?t.replace(r[0],''):t).replace(/몰아보기|통합본|모아보기|전편|전\s*회차|full\s*(?:season|series)/gi,'').replace(/전체\s*보기|전체\s*본편/gi,'').trim();
 const key=seriesKey(name);
 return usableKey(key)?{key,from,to}:null;
}
export function matchingCompilationWorks(items,c){
 const identity=compilationIdentity(c.title);
 if(!identity||!channelId(c.channelId))return [];
 return items.filter(w=>!w.hidden&&w.type!=='영화'&&w.sourceChannelId===c.channelId&&workSeriesKeys(w).has(identity.key)&&w.episodes.length>0&&w.episodes.every(e=>!compilationIdentity(e.title)));
}
// Which use to highlight first. "5화 (전편)" or "EP.1 [풀버전]" is one whole episode, not several joined ones.
export function looksLikeBinge(c){
 const title=String(c?.title||'').normalize('NFKC');
 if(/몰아보기|통합본|모아보기/.test(title)||compilationIdentity(title)?.from)return true;
 if(/\bEP(?:ISODE)?\.?\s*\d|\d\s*(?:화|회)(?![가-힣])/i.test(title)&&!/정주행|한\s*번에/.test(title))return false;
 return c?.typeHint==='compilation'||!!compilationIdentity(title)||/풀\s*버전|정주행|한\s*번에/.test(title);
}
// One video that is the whole work: no episode number, not a joined video, trailer, review or Shorts-length clip.
export function looksLikeSingleFilm(c){
 const title=String(c?.title||'').normalize('NFKC'),named=/단편|short\s*(?:film|movie)/i.test(title);
 if(!title.trim()||c.typeHint==='trailer'||c.nonOriginal===true||excludedTitle.test(title)||sourceEpisode(title)||/몰아보기|통합본|모아보기/.test(title)||compilationIdentity(title)?.from)return false;
 return named||!looksLikeBinge(c)&&videoSeconds(c.duration)>180;
}
// A finished one-video work. Chapters are not split into episodes; the film type keeps it out of season links.
export function singleFilmWork(c,{genre=UNCLASSIFIED,now=Date.now()}={}){
 const title=String(c.title||'').trim();
 return {id:'yt-'+c.videoId.toLowerCase().replace(/_/g,'-'),title,creator:c.creator,genre:['영화','단편','시리즈','기타'].includes(genre)?UNCLASSIFIED:genre,language:'한국어',type:'영화',workForm:'단편',status:'완결',
  description:'제작자가 공개한 AI 영상입니다. 원본 영상에서 작품 정보를 확인할 수 있습니다.',sourceChannelId:c.channelId,adminReviewed:true,automationLocked:true,
  tracking:{enabled:false,autoPublish:false,matchTitle:title.slice(0,200)},addedAt:new Date(now).toISOString().slice(0,10),episodes:candidateEpisodes({...c,chapters:[]},1)};
}
// A suggestion for the operator only: the registered series whose name appears in the title, the most specific one first.
export function suggestCompilationWork(items,c){
 const title=seriesKey(String(c?.title||'').normalize('NFKC'));if(!title||!channelId(c?.channelId))return null;
 const found=items.filter(w=>!w.hidden&&w.type!=='영화'&&w.sourceChannelId===c.channelId&&w.episodes.length>0&&!w.episodes.some(e=>compilationIdentity(e.title)))
  .map(work=>({work,length:Math.max(0,...[...workSeriesKeys({...work,seriesAliases:[...(work.seriesAliases||[]),work.displayTitle]})].filter(k=>title.includes(k)).map(k=>k.length))}))
  .filter(x=>x.length).sort((a,b)=>b.length-a.length);
 return found.length&&found[0].length!==found[1]?.length?found[0].work:null;
}
export function addCompilation(items,workId,c,{manual=false}={}){if(c?.externalOnly)throw Error('외부 재생 제한 영상은 일반 회차로 등록하세요.');
 const target=items.find(w=>w.id===workId),identity=compilationIdentity(c.title);
 if(!target||target.hidden||target.type==='영화'||!videoId(c.videoId)||!channelId(c.channelId)||c.verifiedPublic!==true||(!manual&&c.nonOriginal===true)||c.adultLabel===true||!c.title?.trim()||!sameCreator(target,{creator:c.creator,sourceChannelId:c.channelId}))throw Error('같은 제작자의 검증된 통합본만 연결할 수 있습니다.');
 if(!manual&&(!identity||matchingCompilationWorks(items,c).length!==1||matchingCompilationWorks(items,c)[0].id!==target.id||target.automationLocked))throw Error('동일 작품 여부를 관리자에게 확인하세요.');
 if(items.some(w=>originalIds(w).includes(c.videoId)))throw Error('이미 등록된 원본 영상입니다.');
 const raw=candidateEpisodes({...c,chapters:[]},1)[0];
 if(!raw.duration||(!manual&&raw.duration<600))throw Error(manual?'영상의 재생시간을 확인하지 못했습니다.':'자동 통합본은 10분 이상이어야 합니다.');
 if(compilationItems(target).length>=20)throw Error('몰아보기 영상은 작품당 최대 20개입니다.');
 const {number,start,...entry}=raw;
 if(identity?.from&&identity?.to){entry.from=identity.from;entry.to=identity.to}
 return items.map(w=>w.id===workId?{...w,compilations:[...compilationItems(w),entry]}:w);
}

// Verified compilation selected from the existing work screen.
export function quickCompilationPlan(items,workId,id,evidence,settings={}){
 const w=items.find(x=>x.id===workId);if(!w||w.hidden||w.type==='영화')throw Error('공개 중인 시리즈 작품을 선택하세요.');
 const c=evidence.find(x=>x.videoId===id),seed=evidence.find(x=>x.videoId===w.episodes[0].videoId),channel=w.sourceChannelId||(seed?.verifiedPublic===true&&seed.channelId);
 const block=manualVideoBlock(c,{...settings,registered:items.flatMap(originalIds)});if(block)throw Error(block);
 if(!channelId(channel)||c.channelId!==channel)throw Error('동일한 공식 제작자 채널의 영상만 연결할 수 있습니다.');
 if(c.typeHint==='trailer'||c.externalOnly)throw Error('재생 가능한 본편 몰아보기 영상만 연결할 수 있습니다.');
 const updated=items.map(x=>x.id===workId?{...x,sourceChannelId:channel,adminReviewed:true}:x);
 return addCompilation(updated,workId,c,{manual:true});
}

// Link-only append: no editing of the selected work's existing metadata or entries.
export function quickEpisodeIds(input){const raw=String(input||'').trim().split(/[\s,]+/).filter(Boolean);if(!raw.length||raw.length>20)throw Error('추가할 영상 링크를 1~20개 입력하세요.');const ids=raw.map(s=>{let u;try{u=new URL(s)}catch{throw Error('YouTube 영상 주소만 입력하세요.')}if(u.protocol!=='https:'||u.username||u.password||u.port)throw Error('YouTube 영상 주소만 입력하세요.');const parts=u.pathname.split('/').filter(Boolean),id=u.hostname==='youtu.be'&&parts.length===1?parts[0]:['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)?(parts[0]==='watch'?u.searchParams.get('v'):parts.length===2&&['shorts','live'].includes(parts[0])?parts[1]:null):null;if(!/^[A-Za-z0-9_-]{11}$/.test(id||''))throw Error('개별 YouTube 본편 영상 주소를 확인하세요.');return id});if(new Set(ids).size!==ids.length)throw Error('중복된 영상 링크가 있습니다.');return ids}
export function quickEpisodePlan(items,workId,ids,evidence,settings={},{allowTitleMismatch=false}={}){const w=items.find(x=>x.id===workId);if(!w||w.hidden||w.finalEpisode!==undefined)throw Error('공개 중인 미확정 작품을 선택하세요.');const used=new Set(items.flatMap(originalIds)),blocked=new Set([...(settings.excluded||[]),...(settings.held||[])]),byId=new Map(evidence.map(c=>[c.videoId,c]));if(!ids.length||ids.length>20||new Set(ids).size!==ids.length||ids.some(id=>used.has(id)||blocked.has(id)))throw Error('이미 등록되었거나 제외된 영상입니다.');const seed=byId.get(w.episodes[0].videoId),channel=w.sourceChannelId||(seed?.verifiedPublic===true&&seed.channelId);if(!/^UC[A-Za-z0-9_-]{22}$/.test(channel||''))throw Error('기존 작품의 공식 제작자 채널을 확인하지 못했습니다.');const rows=ids.map(id=>byId.get(id));if(rows.some(c=>!c||c.verifiedPublic!==true||c.channelId!==channel||c.adultLabel||(c.typeHint==='compilation'||compilationIdentity(c.title))&&looksLikeBinge(c)||!Number.isFinite(candidateEpisodes(c)[0].duration)||candidateEpisodes(c)[0].duration<=0))throw Error('동일 제작자의 공개 본편 영상만 추가할 수 있습니다. 몰아보기는 별도 등록하세요.');const identities=rows.map(c=>sourceEpisode(c.title)),keys=workSeriesKeys(w);if(!allowTitleMismatch&&identities.some(x=>x&&keys.size&&!keys.has(x.key)))throw Error('기존 작품명과 다른 영상이 포함되어 있습니다.');const known=numberFromTitles(w).episodes,pairs=rows.map((c,i)=>({c,identity:identities[i]}));if(identities.every(Boolean))pairs.sort((a,b)=>a.identity.number-b.identity.number);const numbers=[];let nextDisplay=episodeEnd(known.at(-1))+1;for(const {identity} of pairs){if(identity&&identity.number!==nextDisplay)throw Error(identities.every(Boolean)?'다음 회차 번호가 연속되지 않습니다. 상세 편집에서 확인하세요.':'회차 순서를 확인하세요.');numbers.push(nextDisplay);nextDisplay=(identity?.to??nextDisplay)+1}const episodes=[...known,...pairs.map(({c},i)=>{const e=candidateEpisodes(c,w.episodes.length+i+1)[0],n=numbers[i];return n===e.number?e:{...e,sourceNumber:n}})];return items.map(x=>x.id===workId?{...x,sourceChannelId:channel,adminReviewed:true,episodes}:x)}

// Manual editorial eligibility is independent of discovery/ranking heuristics.
export function manualVideoBlock(c,{excluded=[],held=[],registered=[]}={}){if(!c||c.verifiedPublic!==true)return '공식 API 공개·재생 확인 필요';if(c.adultLabel)return '성인 콘텐츠 분류 · 등록 제한';if(excluded.includes(c.videoId))return '제외 또는 공개 해제된 영상';if(held.includes(c.videoId))return '보류된 영상';if(registered.includes(c.videoId))return '이미 등록 또는 기존 승인 기록에 포함된 영상';if(!videoId(c.videoId)||!channelId(c.channelId))return '원본 영상 또는 채널 ID 확인 필요';return ''}
export function manualVideoWarnings(c){return [c?.externalOnly?'외부 재생 제한 · YouTube에서 시청':'',c?.typeHint==='trailer'?'예고편·티저로 자동 분류됨':'',c?.nonOriginal?'요약·리뷰로 자동 분류됨 · 원본 권리 확인 필요':'',c?.aiEvidence!==true&&c?.aiHint!==true?'AI 제작 여부 직접 확인 필요':''].filter(Boolean)}

// Title heuristics are advisory for explicitly reviewed manual selections only.
export function manualSeriesWarning(rows,target){const keys=new Set(rows.map(c=>sourceEpisode(c.title)?.key).filter(Boolean));const expected=target?workSeriesKeys(target):null;return target?[...keys].some(k=>!expected.has(k))?'원본 제목에서 기존 작품명과 다른 이름이 감지되었습니다. 같은 작품인지 직접 확인하세요.':'':keys.size>1?'원본 제목에서 서로 다른 작품명이 감지되었습니다. 같은 작품의 회차라면 직접 확인 후 등록할 수 있습니다.':''}

 // A replacement preserves the ordinal, with an optional manually chosen display title.
 // A changed video never carries the old timing, duration, publication date or original title.
export function episodeReplacementId(input){
 const raw=String(input||'').trim();
 const ids=videoId(raw)?[raw]:quickEpisodeIds(raw);
 if(ids.length!==1)throw Error('교체할 YouTube 영상 링크 한 개만 입력하세요.');
 return ids[0];
}
export function episodeReplacement(work,oldEpisode,id,evidence,items,settings={},seedId,{keepDisplayTitle=false}={}){
 if(!work||!oldEpisode||!videoId(id))throw Error('올바른 회차 영상 링크를 입력하세요.');
 const same=id===oldEpisode.videoId;
 const rows=new Map(evidence.map(c=>[c.videoId,c])),c=rows.get(id);
 const seed=rows.get(seedId),channel=work.sourceChannelId||((seedId!==id||same)&&work.episodes.some(e=>e.videoId===seedId)&&seed?.verifiedPublic===true&&seed.channelId);
 if(!channelId(channel))throw Error('기존 작품의 공식 제작자 채널을 확인하지 못했습니다.');
 const block=manualVideoBlock(c,{...settings,registered:items.flatMap(originalIds).filter(x=>!same||x!==id)});
 if(block)throw Error(block);
 if(c.channelId!==channel)throw Error('기존 작품과 다른 제작자 채널의 영상입니다.');
 if(c.typeHint==='compilation'||compilationIdentity(c.title))throw Error('몰아보기 영상은 별도 등록하세요.');
 if(typeof c.title!=='string'||!c.title.trim())throw Error('원본 영상 제목 확인 필요');
 const [episode]=candidateEpisodes(c,oldEpisode.number);
 if(!episode.duration||!Number.isFinite(episode.duration))throw Error('영상 길이를 확인하지 못했습니다.');
 if(!episode.publishedAt||!/^\d{4}-\d{2}-\d{2}$/.test(episode.publishedAt)||!Number.isFinite(Date.parse(episode.publishedAt)))throw Error('영상 공개일을 확인하지 못했습니다.');
 // Refreshing the same original must not destroy an intentional chapter range.
 if(same){
  const start=oldEpisode.start||0,end=oldEpisode.end;
  if(start>=episode.duration||end!==undefined&&(end>episode.duration||end<=start))throw Error('기존 재생 구간이 새 영상 길이를 벗어납니다. 구간을 먼저 수정하세요.');
  episode.start=start;
  if(end!==undefined){episode.end=end;episode.duration=end-start}
 }
 return {channel,episode:{...episode,...(oldEpisode.sourceNumber!==undefined?{sourceNumber:oldEpisode.sourceNumber}:{}),...(keepDisplayTitle&&oldEpisode.displayTitle?{displayTitle:oldEpisode.displayTitle}:{})},warnings:manualVideoWarnings(c)};
}

// Keep the existing catalog genre string compatible with older releases.
export function genreTags(value){
 const seen=new Set(),out=[];
 for(const part of String(value??'').normalize('NFKC').split(/[·,、/;|\n]+/u)){
  const label=part.trim().replace(/\s+/gu,' '),key=label.toLocaleLowerCase('ko');
  if(label&&!seen.has(key)){seen.add(key);out.push(label)}
 }
 return out;
}
export function genreValue(value){
 const tags=genreTags(value),joined=tags.join('·');
 if(!tags.length||tags.length>8||tags.some(t=>t.length>24)||joined.length>80)throw Error('장르는 1~8개, 각 24자 이하, 전체 80자 이하로 입력하세요.');
 return joined;
}
export const hasGenre=(value,tag)=>genreTags(value).some(g=>g.toLocaleLowerCase('ko')===String(tag).toLocaleLowerCase('ko'));
export function genreOptions(works,remembered=[]){
 const values=[...remembered,...works.map(w=>w.genre)].flatMap(genreTags);
 return genreTags(values.join('·')).sort((a,b)=>a.localeCompare(b,'ko'));
}

/** Exact genre-tag rename; unrelated tags and work fields are never changed. */
export function renameGenre(items,remembered,from,to){
 const old=genreTags(from),next=genreTags(to);
 if(old.length!==1||next.length!==1||next[0].length>24)throw Error('기존 장르와 새 장르 이름을 각각 한 개씩 입력하세요 (24자 이하).');
 const matches=g=>g.toLocaleLowerCase('ko')===old[0].toLocaleLowerCase('ko');
 if(!genreOptions(items,remembered).some(matches))throw Error('저장된 장르를 선택하세요.');
 if(old[0]===next[0])throw Error('변경할 새 이름을 입력하세요.');
 const map=tags=>tags.map(g=>matches(g)?next[0]:g);
 let count=0;const works=items.map(w=>{const tags=genreTags(w.genre);if(!tags.some(matches))return w;count++;return {...w,genre:genreValue(map(tags).join('·'))}});
 return {items:works,remembered:genreOptions([],map(genreOptions([],remembered)).concat(next)).slice(0,300),count};
}
export function insertExternalEpisode(items,workId,position,id,evidence,settings={}, {allowTitleMismatch=false,sourceNumber=null,force=false}={}){
 const w=items.find(x=>x.id===workId);
 if(!w||w.hidden||!Number.isInteger(position)||position<1||position>w.episodes.length+1)throw Error('공개 작품과 삽입할 회차 위치를 선택하세요.');
 const c=evidence.find(x=>x.videoId===id),seed=evidence.find(x=>x.videoId===w.episodes[0].videoId),channel=w.sourceChannelId||(seed?.verifiedPublic===true&&seed.channelId);
 const block=manualVideoBlock(c,{...settings,registered:items.flatMap(originalIds)});
 if(block)throw Error(block);
 if(!channelId(channel)||c.channelId!==channel)throw Error('동일한 공식 제작자 채널의 영상만 추가할 수 있습니다.');
 if(c.typeHint==='trailer'||!force&&(c.typeHint==='compilation'||compilationIdentity(c.title)))throw Error('본편 회차 영상만 추가하세요.');
 const e=candidateEpisodes(force?{...c,chapters:[]}:c,position)[0];if(!e.duration||!e.publishedAt||!e.title)throw Error('공식 영상 정보가 부족합니다.');
 const identity=sourceEpisode(c.title),keys=workSeriesKeys(w),matched=identity&&keys.has(identity.key);
 if(identity&&!matched&&!allowTitleMismatch&&!force)throw Error('기존 작품명과 다른 원본 제목입니다.');
 if(sourceNumber!==null&&(!Number.isInteger(sourceNumber)||sourceNumber<1||sourceNumber>999))throw Error('실제 회차 번호는 1~999 사이의 정수로 입력하세요.');
 if(!force&&identity&&sourceNumber!==null&&identity.number!==sourceNumber)throw Error('입력한 회차 번호와 원본 제목의 회차 번호가 다릅니다.');
 let episodes=[...w.episodes];
 // Older registrations used position as the label even when an original was missing.
 // Infer labels only from an unambiguous, same-work, increasing sequence.
 if(!episodes.some(x=>x.sourceNumber!==undefined)){
  const originals=episodes.map(x=>sourceEpisode(x.title));
  if(originals.every((x,i)=>x&&keys.has(x.key)&&x.number>(i?originals[i-1].to??originals[i-1].number:0))){
   episodes=episodes.map((x,i)=>({...x,sourceNumber:originals[i].number}));
  }
 }
 const gaps=episodeGapNumbers(episodes),prev=position>1?episodeEnd(episodes[position-2]):0,size=(identity?.to??identity?.number??0)-(identity?.number??0)+1,next=position<=episodes.length?displayedEpisodeNumber(episodes[position-1]):null;
 const available=gaps.filter(n=>n>prev&&(next===null||n<next));
 const requested=sourceNumber??identity?.number??null;
 if(force){
  const n=sourceNumber??(available.includes(identity?.number)?identity.number:prev+1);
  if(n<=prev||n>999||next!==null&&n>next)throw Error('선택한 위치에 맞는 실제 회차 번호를 입력하세요.');
  const shift=next!==null&&n===next;
  episodes=episodes.map((x,i)=>({...x,sourceNumber:displayedEpisodeNumber(x)+(shift&&i>=position-1?size:0)}));
  episodes.splice(position-1,0,{...e,sourceNumber:n});
 }else if(available.length){
  const n=requested??(available.length===1?available[0]:null);
  if(n===null)throw Error('빈 회차가 여러 개입니다. 추가할 실제 회차 번호를 입력하세요.');
  if(!available.includes(n))throw Error('실제 '+n+'화가 들어갈 삽입 위치를 선택하세요.');
  if(!matched&&!allowTitleMismatch)throw Error('빈 회차의 원본 작품명과 번호를 직접 확인하세요.');
  episodes=episodes.map(x=>({...x,sourceNumber:displayedEpisodeNumber(x)}));
  episodes.splice(position-1,0,{...e,sourceNumber:n});
 }else{
  // A numbered original must not duplicate an existing original of the same work.
  if(matched&&episodes.some(x=>{const old=sourceEpisode(x.title);return old&&keys.has(old.key)&&old.number===identity.number}))throw Error('동일한 원본 회차가 이미 등록되어 있습니다. 기존 회차를 확인하세요.');
  if(gaps.length&&requested!==null&&gaps.includes(requested))throw Error('실제 '+requested+'화가 들어갈 빈 회차 위치를 선택하세요.');
  const n=prev+1;
  if(requested!==null&&requested!==n)throw Error('실제 '+requested+'화가 들어갈 위치를 선택하세요. 기존 회차 번호도 확인하세요.');
  // Without a reserved gap, insert at the chosen position and move later labels forward.
  episodes=episodes.map((x,i)=>({...x,sourceNumber:displayedEpisodeNumber(x)+(i>=position-1?size:0)}));
  episodes.splice(position-1,0,{...e,sourceNumber:n});
 }
 return items.map(x=>x.id===workId?{...w,sourceChannelId:channel,adminReviewed:true,episodes:episodes.map((e,i)=>{const next={...e,number:i+1};if(next.sourceNumber===next.number)delete next.sourceNumber;return next}),...(w.finalEpisode!==undefined?{finalEpisode:episodes.length}: {})}:x);
}

// Middle insertion of a combined original preserves the individual originals and records its real coverage.
export function insertMiddleVideo(items,workId,position,id,evidence,settings={}, {sourceNumber=null,endNumber=null,force=false}={}){
 const c=evidence.find(x=>x.videoId===id),range=compilationIdentity(c?.title);
 if(endNumber===null&&(force||!range&&c?.typeHint!=='compilation'))return {items:insertExternalEpisode(items,workId,position,id,evidence,settings,{allowTitleMismatch:true,sourceNumber,force}),compilation:false};
 const w=items.find(x=>x.id===workId);
 if(!w||!Number.isInteger(position)||position<1||position>w.episodes.length+1)throw Error('삽입할 회차 위치를 선택하세요.');
 const from=sourceNumber??range?.from??null,to=endNumber??range?.to??null;
 if(!Number.isInteger(from)||!Number.isInteger(to)||from<1||to<=from||to>999)throw Error('몰아보기의 실제 시작 회차와 종료 회차를 입력하세요.');
 if(!force&&range?.from&&(range.from!==from||range.to!==to))throw Error('입력한 범위와 원본 제목의 회차 범위가 다릅니다.');
 // Correct clearly identifiable legacy labels without guessing or changing video order.
 let episodes=w.episodes;
 if(!episodes.some(e=>e.sourceNumber!==undefined)){
  const keys=workSeriesKeys(w),originals=episodes.map(e=>sourceEpisode(e.title));
  if(originals.every((x,i)=>x&&keys.has(x.key)&&x.number>(i?originals[i-1].to??originals[i-1].number:0)))episodes=episodes.map((e,i)=>originals[i].number===e.number?e:{...e,sourceNumber:originals[i].number});
 }
 const corrected=items.map(x=>x.id===workId?{...w,episodes}:x);
 const next=quickCompilationPlan(corrected,workId,id,evidence,settings);
 return {compilation:true,from,to,items:next.map(x=>x.id===workId?{...x,compilations:compilationItems(x).map(entry=>entry.videoId===id?{...entry,from,to}:entry)}:x)};
}

// A ranged compilation is one playable entry, not invented individual episodes.
export function episodeTimeline(w,{reverse=false}={}){
 const originals=w.episodes.map((episode,index)=>({kind:'episode',number:displayedEpisodeNumber(episode),episode,index}));
 const ranges=visibleCompilations(w).filter(c=>Number.isInteger(c.from)&&Number.isInteger(c.to)&&c.from>=1&&c.to>c.from).map(compilation=>({kind:'compilation',number:compilation.from,compilation}));
 const gaps=episodeGapNumbers(w.episodes).filter(n=>!ranges.some(r=>n>=r.compilation.from&&n<=r.compilation.to)).map(number=>({kind:'gap',number}));
 const order={compilation:0,episode:1,gap:2};
 const rows=[...originals,...ranges,...gaps].sort((a,b)=>a.number-b.number||order[a.kind]-order[b.kind]);
 return reverse?rows.reverse():rows;
}

/** Check only the playback mode of an existing original; never replace its metadata. */
export function verifiedPlaybackMode(work,id,evidence,settings={}){
 if(!work?.episodes.some(e=>e.videoId===id))throw Error('이미 등록된 회차를 선택하세요.');
 const c=evidence.find(x=>x.videoId===id),block=manualVideoBlock(c,settings);
 if(block)throw Error(block);
 if(work.sourceChannelId&&work.sourceChannelId!==c.channelId)throw Error('기존 공식 제작자 채널과 다릅니다.');
 return {channel:c.channelId,externalOnly:c.externalOnly===true};
}

// Keep playback IDs and history indexes stable while reserving missing source episode labels.
export const displayedEpisodeNumber=e=>e.sourceNumber??e.number;
// The last creator episode inside one video; the title is the only source, so nothing extra is stored.
export const episodeEnd=e=>{const n=displayedEpisodeNumber(e),span=episodeSpan(e.title);return span&&span.from===n?span.to:n};
export const episodeLabel=e=>{const n=displayedEpisodeNumber(e),end=episodeEnd(e);return end>n?n+'~'+end:String(n)};
export const episodeTotal=episodes=>episodes.reduce((sum,e)=>sum+(episodeEnd(e)-displayedEpisodeNumber(e)||0)+1,0);
// Videos of a work with bundled episodes were counted 1, 2, 3… Use the creator's numbers when every title agrees.
export function numberFromTitles(w){
 if(!w?.episodes?.length||w.episodes.some(e=>e.sourceNumber!==undefined)||!w.episodes.some(e=>episodeSpan(e.title)))return w;
 const ids=w.episodes.map(e=>sourceEpisode(e.title));
 if(!ids.every((x,i)=>x&&x.key===ids[0].key&&x.number>(i?ids[i-1].to??ids[i-1].number:0)))return w;
 return {...w,episodes:w.episodes.map((e,i)=>ids[i].number===e.number?e:{...e,sourceNumber:ids[i].number})};
}
export function episodeGapNumbers(episodes){
 if(!episodes.some(e=>e.sourceNumber!==undefined))return [];
 const numbers=episodes.map(displayedEpisodeNumber),seen=new Set(episodes.flatMap(e=>Array.from({length:episodeEnd(e)-displayedEpisodeNumber(e)+1},(_,i)=>displayedEpisodeNumber(e)+i))),max=Math.max(0,...seen);
 if(max>999||numbers.some(n=>!Number.isInteger(n)||n<1))return [];
 return Array.from({length:max},(_,i)=>i+1).filter(n=>!seen.has(n));
}
export function creatorEpisodeNumbers(rows,target){
 target=numberFromTitles(target);
 const existing=target?.episodes||[],ids=rows.map(c=>sourceEpisode(c?.title)),keys=target?workSeriesKeys(target):new Set(ids[0]?[ids[0].key]:[]);
 const known=ids.length>0&&ids.every(x=>x&&keys.has(x.key)&&x.key===ids[0].key);
 const prev=existing.length?episodeEnd(existing.at(-1)):0;
 if(!known)return rows.map((_,i)=>prev+i+1);
 const nums=ids.map(x=>x.number);
 if(nums.some((n,i)=>n<=(i?ids[i-1].to??nums[i-1]:prev)))throw Error('원본 회차가 중복되거나 순서가 다릅니다. 순서를 정리하거나 등록 작품에서 빈 회차를 편집하세요.');
 if(existing.some(e=>{const id=sourceEpisode(e.title);return id&&keys.has(id.key)&&id.number!==displayedEpisodeNumber(e)}))throw Error('기존 작품의 회차 번호가 원본과 다릅니다. 등록 작품에서 원본 회차 번호 적용을 먼저 확인하세요.');
 return nums;
}
export function creatorNumberedEpisodes(rows,target){
 const episodes=[...(numberFromTitles(target)?.episodes||[])],numbers=creatorEpisodeNumbers(rows,target);
 rows.forEach((c,i)=>{
  const next=episodes.length+1,number=numbers[i],result=candidateEpisodes(c,next);
  for(const e of result)episodes.push(result.length===1&&number!==e.number?{...e,sourceNumber:number}:e);
 });
 return episodes;
}

// Preserve legacy catalog fields for existing clients, workers and season identifiers.
export const UNCLASSIFIED='미분류';
export const WORK_TYPE_CATEGORIES=Object.freeze([["drama","AI 드라마","드라마"],["film","AI 영화","영화"],["animation","AI 애니메이션","애니메이션"],["documentary","AI 다큐멘터리","다큐멘터리"],["education","AI 교양·정보","교양·정보"],["variety","AI 예능","예능"],["web-drama","AI 웹드라마","웹드라마"],["web-film","AI 웹영화","웹영화"],["sitcom","AI 시트콤","시트콤"],["sketch-comedy","AI 스케치 코미디","스케치 코미디"],["animated-short","AI 애니메이션 단편","애니메이션 단편"],["motion-comic","AI 모션코믹","모션코믹"],["audio-drama","AI 오디오 드라마","오디오 드라마"],["mockumentary","AI 모큐멘터리","모큐멘터리"],["experimental-film","AI 실험 영화","실험 영화"],["visual-poem","AI 영상 시","영상 시"],["storytelling","AI 스토리텔링","스토리텔링"],["interview","AI 인터뷰","인터뷰"],["essay","AI 영상 에세이","영상 에세이"],["educational-animation","AI 교육 애니메이션","교육 애니메이션"],["other","기타 AI 영상","기타"]].map(row=>Object.freeze(row)));
export const WORK_TYPES=Object.freeze(WORK_TYPE_CATEGORIES.map(row=>row[2]));
export const SUGGESTED_GENRES=Object.freeze([]);
export function resetWorkClassification(items){return items.map(w=>w.type===UNCLASSIFIED&&w.genre===UNCLASSIFIED?w:{...w,type:UNCLASSIFIED,genre:UNCLASSIFIED});}
export function suggestedWorkType(candidate={}){
 const t=String(candidate.title||'');
 if(/다큐멘터리|(?:^|[^가-힣])다큐(?:[^가-힣]|$)|documentary/i.test(t))return '다큐멘터리';
 if(/뮤직\s*비디오|music\s*video/i.test(t))return '기타';
 if(/교양|교육\s*영상|정보\s*영상|educational\s*video/i.test(t))return '교양·정보';
 if(/예능|버라이어티|variety\s*show/i.test(t))return '예능';
 if(WORK_TYPES.includes(candidate.autoKind))return candidate.autoKind;
 if(/단편|short\s*film/i.test(t))return '영화';
 if(/시리즈|\bseries\b/i.test(t))return '드라마';
 return /애니메이션|animation/i.test(t)?'애니메이션':/영화|film|movie/i.test(t)?'영화':/드라마|사극|drama/i.test(t)?'드라마':'';
}

// User-entered primary types share the existing catalogue and a browser-local option list.
export function workTypeValue(value){const label=String(value??'').normalize('NFKC').trim().replace(/\s+/gu,' ');if(!/^[\p{L}\p{N}][\p{L}\p{N}\p{M} .·&+()_\/-]{0,23}$/u.test(label))throw Error('작품 유형은 문자 또는 숫자로 시작하며 1~24자로 입력하세요.');return label;}
export function workTypeOptions(works=[],remembered=[]){const seen=new Set(),out=[];for(const value of [...remembered,...works.map(w=>w.type)]){let label;try{label=workTypeValue(value)}catch{continue}const key=label.toLocaleLowerCase('ko');if(label==='뮤직비디오'||seen.has(key))continue;seen.add(key);out.push(label)}return out;}
// Catalog-backed options and user-created browser choices, without preset suggestions.
const classificationKeys={type:'sosoking.flix.admin.workTypeOptions.v1',genre:'sosoking.flix.admin.genreOptions.v1'};
const rememberedCache={type:[],genre:[]};
export function rememberedClassificationOptions(kind){
 let stored=[];try{const v=JSON.parse(localStorage.getItem(classificationKeys[kind])||'[]');if(Array.isArray(v))stored=v.filter(x=>typeof x==='string').slice(0,300)}catch{}
 const all=[...rememberedCache[kind],...stored];
 return (kind==='type'?workTypeOptions([],all):genreOptions([],all)).filter(x=>x!==UNCLASSIFIED).slice(0,300);
}
export function rememberClassificationOption(kind,value){
 const label=kind==='type'?workTypeValue(value):genreValue(value);
 if(label===UNCLASSIFIED||kind==='genre'&&genreTags(label).length!==1||kind==='type'&&label==='뮤직비디오')throw Error('새 분류 이름을 한 개씩 입력하세요.');
 const old=rememberedClassificationOptions(kind),match=old.find(x=>x.toLocaleLowerCase('ko')===label.toLocaleLowerCase('ko'));
 if(match)return match;if(old.length>=300)throw Error('저장 가능한 옵션 수를 초과했습니다.');
 rememberedCache[kind]=[...old,label];try{localStorage.setItem(classificationKeys[kind],JSON.stringify(rememberedCache[kind]))}catch{}
 return label;
}
export function clearRememberedClassificationOptions(){for(const kind of ['type','genre']){rememberedCache[kind]=[];try{localStorage.removeItem(classificationKeys[kind])}catch{}}}
export function forgetClassificationOption(matches){
 for(const kind of ['type','genre']){
  rememberedCache[kind]=rememberedClassificationOptions(kind).filter(label=>!matches(label));
  try{localStorage.setItem(classificationKeys[kind],JSON.stringify(rememberedCache[kind]))}catch{}
 }
}
export function classificationGenreOptions(works=[],remembered=[]){return genreOptions(works,remembered).filter(g=>g!==UNCLASSIFIED);}
export function selectedGenreValue(value,choice){const current=genreTags(value).filter(g=>g!==UNCLASSIFIED&&g!=='기타');return genreValue([...current,choice].join('·'));}
