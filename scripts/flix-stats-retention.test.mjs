import {test} from 'node:test';
import assert from 'node:assert/strict';
import {removeExpired,pendingRights} from './flix-stats-retention.mjs';
function fakeDb(rows){
 const query=(cutoff,size,after)=>({
  orderBy:()=>query(cutoff,size,after),limit:n=>query(cutoff,n,after),startAfter:d=>query(cutoff,size,d),
  get:async()=>{const all=[...rows].filter(([,r])=>r.day<cutoff).sort(([a,x],[b,y])=>x.day-y.day||a.localeCompare(b)),last=after?.data();
   const docs=all.filter(([id,r])=>!last||r.day>last.day||r.day===last.day&&id>after.ref).slice(0,size).map(([ref,r])=>({ref,data:()=>r}));
   return {docs,size:docs.length,empty:!docs.length};}});
 return {collection:()=>({where:(_f,_o,cutoff)=>query(cutoff,Infinity,null)}),
  batch:()=>{const ids=[];return {delete:id=>ids.push(id),commit:async()=>ids.forEach(id=>rows.delete(id))}}};
}
test('expired rows are removed but unreviewed rights notices survive every page',async()=>{
 const rows=new Map();
 for(let i=0;i<5;i++)rows.set('a-rights-'+i,{day:1,kind:'report_rights',status:'pending'});
 rows.set('b-reviewed',{day:1,kind:'report_rights',status:'reviewed'});
 rows.set('c-declined',{day:2,kind:'report_rights',status:'declined'});
 rows.set('d-suggestion',{day:2,kind:'suggestion',status:'pending'});
 rows.set('e-recent',{day:10,kind:'suggestion',status:'pending'});
 assert.deepEqual(await removeExpired(fakeDb(rows),'flixSubmissions',10,{keep:pendingRights,size:2}),{deleted:3,kept:5,more:false});
 assert.deepEqual([...rows.keys()].sort(),['a-rights-0','a-rights-1','a-rights-2','a-rights-3','a-rights-4','e-recent']);
 rows.get('a-rights-0').status='reviewed';
 assert.equal((await removeExpired(fakeDb(rows),'flixSubmissions',10,{keep:pendingRights,size:2})).deleted,1);
});
test('other collections delete every expired row and report an unfinished backlog',async()=>{
 const rows=new Map(Array.from({length:7},(_,i)=>['r'+i,{day:i,kind:'report_rights',status:'pending'}]));
 assert.deepEqual(await removeExpired(fakeDb(rows),'flixViewerDays',7,{size:2,batches:2}),{deleted:4,kept:0,more:true});
 assert.equal(rows.size,3);
});
