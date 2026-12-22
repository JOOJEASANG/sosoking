import {test} from 'node:test';
import assert from 'node:assert/strict';
import {idleWorks} from './flix-idle-works.mjs';
test('idle check lists only public ongoing works, longest pause first, and ignores unknown dates',()=>{
 const now=Date.parse('2026-12-22T03:00:00Z'),w=(id,days,extra={})=>({id,title:id,status:'연재 중',episodes:[{number:1,publishedAt:'2026-01-01'},{number:2,publishedAt:new Date(now-days*86400000).toISOString().slice(0,10)}],...extra});
 const rows=idleWorks([w('fresh',29),w('edge',30),w('old',90,{displayTitle:'오래된 작품'}),w('done',90,{status:'완결'}),w('hidden',90,{hidden:true}),w('unknown',90,{episodes:[{number:1}]})],now);
 assert.deepEqual(rows.map(x=>x.id),['old','edge']);assert.equal(rows[0].title,'오래된 작품');assert.equal(rows[0].days,90);
});
