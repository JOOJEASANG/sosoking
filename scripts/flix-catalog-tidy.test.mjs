import {test} from 'node:test';import assert from 'node:assert/strict';
import {joinDueoksini,tidyCatalog} from './flix-catalog-tidy.mjs';import {combinedForm} from '../public/flix/classification.js';
const film=(id,title,videoId,extra={})=>({id,title,creator:'락락극장',genre:'판타지·액션',type:'영화',workForm:'단편',language:'한국어',status:'연재 중',description:'첫 줄\n둘째 이야기',addedAt:'2026-12-29',sourceChannelId:'UC'+'d'.repeat(22),adminReviewed:true,automationLocked:true,tracking:{enabled:false,autoPublish:false,matchTitle:title},episodes:[{number:1,title,videoId,start:0,duration:900,publishedAt:'2026-12-24'}],...extra});
const items=()=>[film('other','다른 작품','othervideo1'),film('yt-ygaz-h-ikny','두억시니','YGaZ_h-iKnY',{sourceSynopsis:'첫 이야기'}),film('yt-r4vvrqpco0k','두억시니 백여시','r4vVRQPCO0k',{status:'완결'})];
test('the sequel becomes the second episode of one series and nothing else changes',()=>{
 const before=items(),after=joinDueoksini(before),w=after[1];
 assert.equal(after.length,2);assert.deepEqual(after[0],before[0]);assert.deepEqual(w.episodes.map(e=>[e.number,e.videoId]),[[1,'YGaZ_h-iKnY'],[2,'r4vVRQPCO0k']]);
 assert.equal(w.workForm,'시리즈');assert.notEqual(w.type,'영화');assert.equal(w.status,'연재 중');assert.equal(w.description,'1화 돗가비: 첫 이야기\n\n2화 백여시: 둘째 이야기');
 assert.equal(joinDueoksini(after),null);
});
test('works changed since the review are left alone',()=>{
 const hidden=items();hidden[2].hidden=true;assert.equal(joinDueoksini(hidden),null);
 const other=items();other[1].episodes[0].videoId='replacedvid';assert.equal(joinDueoksini(other),null);
});
test('the correction runs once, keeps the originals and never repeats after a restore',async()=>{
 const now=Date.parse('2027-01-02T00:00:00Z'),rows=new Map([['flixPublic/catalog',{json:JSON.stringify(items()),revision:5}]]);let reads=0;
 const snap=p=>{reads++;return {exists:rows.has(p),data:()=>rows.get(p)}},db={doc:p=>({p,get:async()=>snap(p)}),runTransaction:fn=>fn({get:async r=>snap(r.p),set:(r,v)=>rows.set(r.p,v)})};
 assert.equal(await tidyCatalog(db,()=>'t',now),true);assert.equal(rows.get('flixPublic/catalog').revision,6);assert.equal(rows.get('flixAutomation/catalogSignal').revision,6);
 assert.equal(JSON.parse(rows.get('flixAutomation/tidyDueoksini').before).length,2);
 rows.set('flixPublic/catalog',{json:JSON.stringify(items()),revision:7});assert.equal(await tidyCatalog(db,()=>'t',now),false);assert.equal(rows.get('flixPublic/catalog').revision,7);
 reads=0;assert.equal(await tidyCatalog(db,()=>'t',Date.parse('2027-01-08T00:00:00Z')),false);assert.equal(reads,0);
});
test('joining films turns a single film into a series but keeps any other chosen form',()=>{
 const two=w=>({...w,episodes:[...w.episodes,{...w.episodes[0],number:2,videoId:'secondvideo'}]}),[a]=items();
 assert.equal(combinedForm([two(a)],'other')[0].workForm,'시리즈');assert.equal(combinedForm([a],'other')[0].workForm,'단편');
 assert.equal(combinedForm([two({...a,workForm:'기타'})],'other')[0].workForm,'기타');assert.equal(combinedForm([two(a)],'x')[0].workForm,'단편');
});
