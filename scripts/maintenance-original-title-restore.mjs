import assert from 'node:assert/strict';
import {initializeApp,applicationDefault} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {sourceEpisode} from '../public/flix/curation-core.js';

function restorePlan(items,history,official){
 const next=structuredClone(items),changes=[],review=[];
 const prior=new Map();
 for(const version of history)for(const w of version){if(!prior.has(w.id))prior.set(w.id,[]);prior.get(w.id).push(w)}
 for(const w of next){
  const before=prior.get(w.id)||[],first=w.episodes[0],oldWork=before.filter(x=>x.episodes?.[0]?.videoId===first.videoId&&(!w.sourceChannelId||!x.sourceChannelId||w.sourceChannelId===x.sourceChannelId));
  const verified=e=>{const v=official.get(e.videoId);return v&&(!w.sourceChannelId||w.sourceChannelId===v.channelId)?v:null};
  const v=verified(first),canonical=new Set(v?[v.title,sourceEpisode(v.title)?.title].filter(Boolean):[]);
  const historicalTitle=oldWork.find(x=>canonical.has(x.title)&&x.title!==w.title)?.title;
  if(v&&!canonical.has(w.title)&&historicalTitle){changes.push({work:w.id,field:'work',from:w.title,to:historicalTitle,hidden:!!w.hidden});w.title=historicalTitle}
  else if(!v||(!canonical.has(w.title)&&oldWork.some(x=>x.title!==w.title)))review.push({work:w.id,field:'work'});
  for(const e of w.episodes){
   const m=verified(e);
   if(!m){review.push({work:w.id,field:'episode',number:e.number,reason:'unavailable'});continue}
   if(e.title===m.title)continue;
   const former=before.some(x=>(!w.sourceChannelId||!x.sourceChannelId||x.sourceChannelId===w.sourceChannelId)&&x.episodes?.some(p=>p.videoId===e.videoId&&p.number===e.number&&(p.start||0)===(e.start||0)&&(p.end??null)===(e.end??null)&&p.title===m.title));
   if(!former){review.push({work:w.id,field:'episode',number:e.number,reason:'no-matching-history'});continue}
   changes.push({work:w.id,field:'episode',number:e.number,from:e.title,to:m.title,hidden:!!w.hidden});e.title=m.title;
  }
 }
 return {next,changes,review};
}
const fixture={id:'test',title:'수정된 작품',displayTitle:'표시 작품',sourceChannelId:'channel',episodes:[{number:1,videoId:'aaaaaaaaaaa',title:'수정된 회차',displayTitle:'표시 회차',start:0}]};
const history=[[{...fixture,title:'원본 작품',episodes:[{...fixture.episodes[0],title:'원본 작품 1화'}]}]];
const official=new Map([['aaaaaaaaaaa',{title:'원본 작품 1화',channelId:'channel'}]]);
const checked=restorePlan([fixture],history,official);
assert.equal(checked.next[0].title,'원본 작품');
assert.equal(checked.next[0].episodes[0].title,'원본 작품 1화');
assert.equal(checked.next[0].displayTitle,'표시 작품');
assert.equal(checked.next[0].episodes[0].displayTitle,'표시 회차');
assert.equal(checked.changes.length,2);
assert.equal(restorePlan([fixture],[],official).changes.length,0);
assert.equal(restorePlan([fixture],history,new Map([['aaaaaaaaaaa',{title:'원본 작품 1화',channelId:'other'}]])).changes.length,0);
assert.equal(fixture.title,'수정된 작품');
if(process.env.TITLE_RESTORE_MODE!=='apply')throw Error('Explicit maintenance mode required');
const key=process.env.YOUTUBE_API_KEY;
if(!key)throw Error('YouTube API key unavailable');
initializeApp({credential:applicationDefault(),projectId:'sosoking-481e6'});
const db=getFirestore(),ref=db.doc('flixPublic/catalog'),snap=await ref.get(),data=snap.data();
if(!data?.json||!Number.isSafeInteger(data.revision))throw Error('Live catalog unavailable');
const items=validateCatalog(JSON.parse(data.json));
const archived=await db.collection('flixOperations').orderBy('createdAt','desc').limit(100).select('json','revision','kind').get();
const versions=[];
for(const d of archived.docs){try{const v=d.data();const p=JSON.parse(v.json);if(Array.isArray(p))versions.push(p)}catch{}}
const ids=[...new Set(items.flatMap(w=>w.episodes.map(e=>e.videoId)))];
if(ids.length>5000)throw Error('Catalog exceeds maintenance batch limit');
const found=new Map();
for(let i=0;i<ids.length;i+=50){
 const batch=ids.slice(i,i+50),url=new URL('https://www.googleapis.com/youtube/v3/videos');
 url.search=new URLSearchParams({part:'snippet,status',id:batch.join(','),key});
 const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('YouTube lookup failed: HTTP '+response.status);
 const body=await response.json();
 if(!Array.isArray(body.items))throw Error('Invalid official video response');
 for(const v of body.items)if(batch.includes(v.id)&&v.status?.privacyStatus==='public'&&typeof v.snippet?.title==='string'&&v.snippet.title.trim()&&v.snippet.channelId)found.set(v.id,{title:v.snippet.title,channelId:v.snippet.channelId});
}
const plan=restorePlan(items,versions,found);
const json=JSON.stringify(validateCatalog(plan.next));
if(Buffer.byteLength(json)>700000)throw Error('Catalog size limit');
if(plan.changes.length)await db.runTransaction(async tx=>{
 const current=await tx.get(ref);
 if(current.data()?.revision!==data.revision||current.data()?.json!==data.json)throw Error('Concurrent catalog edit; no restore performed');
 const revision=data.revision+1;
 tx.create(db.doc('flixOperations/v'+revision),{json:data.json,revision,owner:'system-title-restore',kind:'edit',createdAt:FieldValue.serverTimestamp()});
 tx.set(ref,{json,revision,updatedAt:FieldValue.serverTimestamp()});
 tx.set(db.doc('flixAutomation/catalogSignal'),{revision,updatedAt:FieldValue.serverTimestamp()});
});
const summary={works:items.length,episodes:items.reduce((n,w)=>n+w.episodes.length,0),uniqueVideos:ids.length,verifiedVideos:found.size,historySnapshots:versions.length,workTitlesRestored:plan.changes.filter(x=>x.field==='work').length,episodeTitlesRestored:plan.changes.filter(x=>x.field==='episode').length,unresolvedWorkTitles:plan.review.filter(x=>x.field==='work').length,unresolvedEpisodeTitles:plan.review.filter(x=>x.field==='episode').length,revision:data.revision+(plan.changes.length?1:0)};
console.log('TITLE_RESTORE_RESULT '+JSON.stringify(summary));
for(const x of plan.changes.filter(x=>!x.hidden).slice(0,100))console.log('RESTORED '+JSON.stringify(x));
