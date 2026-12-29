import {classifyCandidate,pairRomance} from './flix-discovery-policy.mjs';
import {durationSeconds} from './flix-catalog-validation.mjs';
import {originalIds,sourceEpisode,seriesKey,workSeriesKeys,compilationIdentity} from '../public/flix/curation-core.js';
export const DAILY_RECOMMENDATION_LIMIT=3;
export const DAILY_DISCOVERY_QUERIES=['한국 AI 드라마 1화','한국 AI 영화 본편','한국 AI 애니메이션 시리즈'];
export const discoveryDay=(now=Date.now())=>new Date(now+32400000).toISOString().slice(0,10);
const vid=x=>/^[\w-]{11}$/.test(x||'');
const channel=x=>/^UC[\w-]{22}$/.test(x||'');
const identity=c=>sourceEpisode(c.title)?.key||compilationIdentity(c.title)?.key||seriesKey(c.title);
const same=(a,b)=>a&&b&&(a===b||(a.length>=4&&b.length>=4&&Math.min(a.length,b.length)/Math.max(a.length,b.length)>=0.8&&(a.includes(b)||b.includes(a))));
export const unwantedPick=c=>c.pairRomance===true||pairRomance(c);
export function selectDailyRecommendations(found,works,settings={},recent=[],now=Date.now()){
 const blocked=new Set([...works.flatMap(originalIds),...(settings.excluded||[]),...(settings.held||[]),...recent.filter(x=>now-x.at<7*86400000).map(x=>x.videoId)]);
 const knownChannels=new Set(works.filter(w=>!w.hidden).map(w=>w.sourceChannelId));
 const candidates=[];
 for(const c of found){
  const kind=classifyCandidate(c),ep=sourceEpisode(c.title),id=identity(c),published=Date.parse(c.publishedAt);
  if(!kind||!id||unwantedPick(c)||!vid(c.videoId)||!channel(c.channelId)||blocked.has(c.videoId)||c.verifiedPublic!==true||c.externalOnly||c.aiEvidence!==true||c.koreanEvidence!==true||!Number.isFinite(published)||published>now||kind==='series'&&ep?.number!==1)continue;
  if(works.some(w=>w.sourceChannelId===c.channelId&&[...workSeriesKeys(w)].some(k=>same(k,id))))continue;
  const views=Math.max(0,Number(c.viewCount)||0),likes=Math.max(0,Number(c.likeCount)||0),age=Math.max(1,(now-published)/86400000),seconds=durationSeconds(c.duration);
  const ratio=Math.min(0.15,(likes+3)/(views+150)),velocity=Math.log10(1+views/age);
  const score=velocity*12+Math.log10(1+views)*5+ratio*160+Math.min(seconds/60,35)*0.35+(kind==='series'?6:kind==='series-compilation'?4:0)+(knownChannels.has(c.channelId)?3:0);
  const recommendationReason=[kind==='series'?'1화부터 시청 가능':kind==='series-compilation'?'제작자 공개 통합본':'본편 영상',views?'조회 '+views.toLocaleString('ko-KR')+'회':'',likes?'좋아요 '+likes.toLocaleString('ko-KR')+'개':'',knownChannels.has(c.channelId)?'기존 등록 제작자':''].filter(Boolean).join(' · ');
  candidates.push({...c,discoveryKind:kind,recommendationReason,score,id});
 }
 candidates.sort((a,b)=>b.score-a.score||a.videoId.localeCompare(b.videoId));
 const chosen=[],seenIds=new Set(),seenTitles=new Set(),seenChannels=new Set();
 for(const diversify of [true,false])for(const c of candidates){
  if(chosen.length>=DAILY_RECOMMENDATION_LIMIT)break;
  const k=c.channelId+':'+c.id;
  if(seenIds.has(c.videoId)||seenTitles.has(k)||diversify&&seenChannels.has(c.channelId))continue;
  seenIds.add(c.videoId);seenTitles.add(k);seenChannels.add(c.channelId);
  const {score,id,...row}=c;chosen.push(row);
 }
 return chosen;
}
export async function dailyDiscovery({works,settings,previous={},now=Date.now(),reserve,search,lookup}){
 const day=discoveryDay(now);
 let recent=Array.isArray(previous.recent)?previous.recent.filter(x=>Number.isFinite(x.at)&&now-x.at>=0&&now-x.at<7*86400000).slice(-21):[];
 if(previous.day===day)return null;
 // Reserve before searching so retries, reloads and forced scans cannot repeat daily API calls.
 await reserve({day,recent,status:'pending'});
 const ids=new Set();let failed=0;
 for(const q of DAILY_DISCOVERY_QUERIES){try{for(const id of await search(q))if(vid(id))ids.add(id)}catch{failed++;}}
 const excluded=new Set([...works.flatMap(originalIds),...(settings.excluded||[]),...(settings.held||[]),...recent.map(x=>x.videoId)]);
 const pending=[...ids].filter(id=>!excluded.has(id)).slice(0,75),found=[];
 for(let i=0;i<pending.length;i+=50){try{found.push(...await lookup(pending.slice(i,i+50)))}catch{failed++;}}
 const rows=selectDailyRecommendations(found,works,settings,recent,now);
 recent=[...recent,...rows.map(x=>({videoId:x.videoId,at:now}))].slice(-21);
 return {state:{day,recent,status:failed?'partial':'ok'},rows};
}
