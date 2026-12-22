import {test} from 'node:test';
import assert from 'node:assert/strict';
import {HOLD_LIMITS,planRightsHold,processRightsReports,releaseRightsHold,sharesHold} from './flix-rights-hold.mjs';
import {publicCatalogSnapshot} from '../public/flix/publication-view.js';
import {dayOf} from './flix-stats-core.mjs';
const a='UC'+'a'.repeat(22),b='UC'+'b'.repeat(22),now=Date.UTC(2026,11,22,3),today=dayOf(now);
const vid=n=>String(n).padStart(11,'v');
const work=(id,channel,n,extra={})=>({id,sourceChannelId:channel,title:id,creator:'Creator',genre:'판타지',language:'ko',description:'description',type:'드라마',status:'연재 중',episodes:[{number:1,title:'1화',videoId:vid(n)}],...extra});
const video=(n,extra={})=>({kind:'report_rights',status:'pending',day:today,videoId:vid(n),...extra});
const channel=(id,extra={})=>({kind:'report_rights',status:'pending',day:today,channelId:id,...extra});
const cat='flixPublic/catalog';
function mock(items,initial={}){
 const rows=new Map(Object.entries({[cat]:{json:JSON.stringify(items),revision:4},...initial})),writes=[],reads=[];
 const snap=path=>({id:path.split('/').at(-1),ref:{path},exists:rows.has(path),data:()=>rows.get(path)});
 const value=(row,key)=>key.split('.').reduce((x,k)=>x?.[k],row);
 const db={doc:path=>({path}),collection:name=>{
  const make=(filters,n)=>({where:(k,op,v)=>make([...filters,[k,op,v]],n),limit:x=>make(filters,x),get:async()=>{
   for(const [,op] of filters)assert.ok(['==','in'].includes(op),'equality filters need no composite index');
   return {docs:[...rows.keys()].filter(p=>p.startsWith(name+'/')&&filters.every(([k,op,v])=>op==='in'?v.includes(value(rows.get(p),k)):value(rows.get(p),k)===v)).slice(0,n).map(snap)};
  }});
  return make([],Infinity);
 },runTransaction:async fn=>{let wrote=false;return fn({get:async r=>{assert.equal(wrote,false,'reads precede writes');reads.push(r.path);return snap(r.path)},set:(r,v,o)=>{wrote=true;writes.push(r.path);rows.set(r.path,o?.merge?{...rows.get(r.path),...v}:v)}})}};
 return {db,rows,writes,reads,items:()=>JSON.parse(rows.get(cat).json),visible(){return publicCatalogSnapshot(this.items()).map(w=>w.id)}};
}
const run=m=>processRightsReports(m.db,()=>'now',now);

test('a video report hides only its work, journals the prior catalogue and leaves the report for review',async()=>{
 const items=[work('one',a,1),work('two',a,2)],key='flixSubmissions/u_1_rights',m=mock(items,{[key]:video(1)});
 assert.deepEqual(await run(m),{held:1,review:0});
 assert.deepEqual(m.visible(),['two']);
 assert.deepEqual(m.rows.get(key),{...video(1),hold:{state:'held',day:today,works:['one'],compilations:[]},updatedAt:'now'});
 assert.equal(m.rows.get(cat).revision,5);assert.equal(m.rows.get('flixAutomation/catalogSignal').revision,5);
 assert.deepEqual(m.rows.get('flixOperations/v5'),{revision:5,json:JSON.stringify(items),createdAt:'now',owner:'worker',kind:'rights'});
 assert.ok(!m.writes.includes('flixAutomation/curation'),'a hold never excludes originals');
 const count=m.writes.length;assert.deepEqual(await run(m),{held:0,review:0});assert.equal(m.writes.length,count);
});
test('no new report means no catalogue read and no write',async()=>{const m=mock([work('one',a,1)]);assert.deepEqual(await run(m),{held:0,review:0});assert.deepEqual(m.reads,[]);assert.deepEqual(m.writes,[])});
test('a channel report hides visible works only and release restores exactly those',async()=>{
 const items=[work('one',a,1),work('old',a,2,{hidden:true}),work('other',b,3)],key='flixSubmissions/u_1_rights',m=mock(items,{[key]:channel(a)});
 await run(m);assert.deepEqual(m.visible(),['other']);
 assert.deepEqual(m.rows.get(key).hold.works,['one']);
 assert.deepEqual(releaseRightsHold(m.items(),m.rows.get(key).hold),items);
 assert.throws(()=>releaseRightsHold(items,{state:'review'}),/기록/);
});
test('a compilation report hides the alternate, not the episodes',()=>{
 const items=[work('one',a,1,{compilations:[{videoId:vid(9)},{videoId:vid(8)}]})],plan=planRightsHold(items,video(9),{today});
 assert.equal(plan.items[0].hidden,undefined);assert.deepEqual(plan.items[0].compilations,[{videoId:vid(9),hidden:true},{videoId:vid(8)}]);
 assert.deepEqual(releaseRightsHold(plan.items,plan.hold),items);
});
test('channels with recorded consent wait for the administrator; a refusal is not consent',async()=>{
 for(const [records,held] of [
  [{['flixCreatorConsent/'+a]:{state:'agreed'}},0],[{['flixCreatorOutreach/'+a]:{state:'agreedPromo'}},0],
  [{['flixCreatorConsent/'+a]:{state:'agreed'},['flixCreatorOutreach/'+a]:{state:'withdrawn'}},1],
  [{['flixCreatorOutreach/'+a]:{state:'waiting'}},1]
 ]){
  const key='flixSubmissions/u_1_rights',m=mock([work('one',a,1)],{[key]:video(1),...records});
  assert.equal((await run(m)).held,held);
  if(!held){assert.equal(m.rows.get(key).hold.reason,'consented');assert.equal(m.rows.get(cat).revision,4);assert.deepEqual(m.visible(),['one'])}
 }
});
test('a work re-opened after an earlier hold is not hidden again by repeated reports',async()=>{
 const m=mock([work('one',a,1)],{'flixSubmissions/x':video(1,{status:'declined',day:today-5,hold:{state:'held',day:today-5,works:['one'],compilations:[]}}),'flixSubmissions/y':channel(a)});
 assert.deepEqual(await run(m),{held:0,review:1});assert.equal(m.rows.get('flixSubmissions/y').hold.reason,'repeated');assert.deepEqual(m.visible(),['one']);
});
test('mass reports stop at the daily limit and an oversized channel is never hidden automatically',async()=>{
 const items=Array.from({length:20},(_,i)=>work('w'+i,'UC'+String(i).padStart(22,'0'),i+1));
 const m=mock(items,Object.fromEntries(items.map((_,i)=>['flixSubmissions/r'+i,video(i+1)])));
 const first=await run(m);assert.equal(first.held,HOLD_LIMITS.perDay);assert.equal(first.held+first.review,20);
 assert.equal(m.visible().length,20-HOLD_LIMITS.perDay);
 m.rows.set('flixSubmissions/late',video(20));assert.equal((await run(m)).held,0);
 const many=Array.from({length:HOLD_LIMITS.perReport+1},(_,i)=>work('m'+i,b,i+1)),plan=planRightsHold(many,channel(b),{today});
 assert.equal(plan.hold.reason,'limit');assert.strictEqual(plan.items,many);
});
test('unlisted, hidden and malformed reports change nothing',async()=>{
 const m=mock([work('one',a,1,{hidden:true})],{'flixSubmissions/p':video(7),'flixSubmissions/q':video(1),'flixSubmissions/r':channel('bad')});
 assert.deepEqual(await run(m),{held:0,review:2});
 assert.equal(m.rows.get('flixSubmissions/p').hold.reason,'not-listed');assert.equal(m.rows.get('flixSubmissions/q').hold.reason,'already-hidden');
 assert.equal(m.rows.get('flixSubmissions/r').hold,undefined);assert.equal(m.rows.get(cat).revision,4);
});
test('the administrator is told when another report covers the same held work',()=>{
 const items=[work('one',a,1,{hidden:true}),work('two',b,2)],hold={state:'held',works:['one'],compilations:[]};
 assert.equal(sharesHold(hold,items,channel(a)),true);assert.equal(sharesHold(hold,items,video(1)),true);assert.equal(sharesHold(hold,items,video(2)),false);
});
