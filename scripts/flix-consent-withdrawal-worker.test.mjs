import {test} from 'node:test';
import assert from 'node:assert/strict';
import {processConsentWithdrawals} from './flix-consent-withdrawal-worker.mjs';
import {publicCatalogSnapshot} from '../public/flix/publication-view.js';
import {assertChannelPublicationAllowed} from '../public/flix/creator-studio/channel-consent.js';
const a='UC'+'a'.repeat(22),b='UC'+'b'.repeat(22);
const work=(id,channel,videoId)=>({id,sourceChannelId:channel,title:id,creator:'Creator',genre:'판타지',language:'ko',description:'description',type:'드라마',status:'연재 중',episodes:[{number:1,title:'1화',videoId}]});
function mock(initial){
 const rows=new Map(Object.entries(initial)),writes=[],reads=[],filters=[];
 const ref=path=>({path});
 const snap=path=>({id:path.split('/').at(-1),ref:ref(path),exists:rows.has(path),data:()=>rows.get(path)});
 const db={doc:ref,collection:name=>{const q={where:(k,op,v)=>{filters.push([k,op,v]);return q},limit:n=>{q.n=n;return q},get:async()=>({docs:[...rows.keys()].filter(p=>p.startsWith(name+'/')&&filters.every(([k,op,v])=>op==='=='&&rows.get(p)[k]===v)).slice(0,q.n).map(snap)})};return q},runTransaction:async fn=>fn({get:async r=>{reads.push(r.path);return snap(r.path)},set:(r,v,opts)=>{writes.push(r.path);rows.set(r.path,opts?.merge?{...rows.get(r.path),...v}:v)}})};
 return {db,rows,writes,reads,filters};
}
test('automatic withdrawal hides every work of refusing channel, retains originals and leaves other channels visible',async()=>{
 const items=[work('a',a,'aaaaaaaaaaa'),work('a2',a,'ccccccccccc'),work('b',b,'bbbbbbbbbbb')],key='flixCreatorConsent/'+a,cat='flixPublic/catalog',m=mock({[key]:{channelId:a,state:'withdrawn',processedAt:null,agreedAt:null},[cat]:{json:JSON.stringify(items),revision:4}});
 assert.equal(await processConsentWithdrawals(m.db,()=>123),1);
 const result=JSON.parse(m.rows.get(cat).json);
 assert.deepEqual(result,[{...items[0],hidden:true},{...items[1],hidden:true},items[2]]);
 assert.deepEqual(publicCatalogSnapshot(result).map(w=>w.id),['b']);
 assert.equal(m.rows.get(cat).revision,5);assert.equal(m.rows.get('flixAutomation/catalogSignal').revision,5);
 assert.equal(m.rows.get(key).processedAt,123);assert.equal(m.rows.get(key).agreedAt,null);
 await assert.rejects(assertChannelPublicationAllowed(result,items,async()=>m.rows.get(key)),/철회/);
 const count=m.writes.length;m.filters.length=0;assert.equal(await processConsentWithdrawals(m.db,()=>456),0);assert.equal(m.writes.length,count);
});
test('no pending requests means no catalogue read or write',async()=>{const m=mock({});assert.equal(await processConsentWithdrawals(m.db,()=>1),0);assert.deepEqual(m.reads,[]);assert.deepEqual(m.writes,[])});
test('a channel with no registered works is still marked processed without incrementing the catalogue revision',async()=>{const key='flixCreatorConsent/'+a,m=mock({[key]:{channelId:a,state:'withdrawn',processedAt:null},'flixPublic/catalog':{json:'[]',revision:3}});assert.equal(await processConsentWithdrawals(m.db,()=>7),1);assert.deepEqual(m.writes,[key]);assert.equal(m.rows.get(key).processedAt,7)});
