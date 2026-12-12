import {test} from 'node:test';
import assert from 'node:assert/strict';
import {dailyPlan,digest,runDaily} from './flix-operator-daily.mjs';
test('daily operations only start at 09:00 KST and expire 30-day snapshots',()=>{
 const start=Date.parse('2026-12-12T00:00:00Z');
 assert.equal(dailyPlan(start-1).due,false);
 assert.equal(dailyPlan(start).due,true);
 assert.equal(dailyPlan(start,{day:'2026-12-12'}).due,false);
 assert.equal(dailyPlan(start).cutoff,start-30*86400000);
});
test('summary includes counts only, hides private titles and ignores hidden works',()=>{
 const w={title:'private',episodes:[{number:1,videoId:'a'}]};
 assert.deepEqual(digest([w,{...w,hidden:true}],{health:'[{"videoId":"a","available":false}]',episodeUpdates:'[{}]'},3),{kind:'sosoking-admin-daily',episodes:'1',limited:'1',pending:'3'});
});
test('repeated runs and unchanged revisions do not create duplicate snapshots',async()=>{
 const data={'flixPublic/catalog':{revision:3,json:'[]'}};
 const db={doc:key=>({key,get:async()=>({data:()=>data[key]})}),collection:()=>({doc:id=>db.doc(id),where:()=>({limit:()=>({get:async()=>({size:0})})})}),
 runTransaction:fn=>fn({get:ref=>ref.get(),set:(ref,value)=>{data[ref.key]=value}})};
 const enabled=process.env.FLIX_PUSH_ENABLED;
 process.env.FLIX_PUSH_ENABLED='false';
 try{
  for(const day of [12,12,13])await runDaily(db,null,Date.UTC(2026,11,day));
  assert.equal(data['day-2026-12-12'].revision,3);
  assert.equal(data['day-2026-12-13'],undefined);
  data['flixPublic/catalog'].revision=4;
  await runDaily(db,null,Date.UTC(2026,11,14));
  assert.equal(data['day-2026-12-14'].revision,4);
 }finally{if(enabled===undefined)delete process.env.FLIX_PUSH_ENABLED;else process.env.FLIX_PUSH_ENABLED=enabled}
});
