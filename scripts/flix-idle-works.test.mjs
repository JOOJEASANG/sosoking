import {test} from 'node:test';
import assert from 'node:assert/strict';
import {idleWorks,finaleWorks,finaleKey,catalogUse} from './flix-idle-works.mjs';
test('idle check lists only public ongoing works, longest pause first, and ignores unknown dates',()=>{
 const now=Date.parse('2026-12-22T03:00:00Z'),w=(id,days,extra={})=>({id,title:id,status:'연재 중',episodes:[{number:1,publishedAt:'2026-01-01'},{number:2,publishedAt:new Date(now-days*86400000).toISOString().slice(0,10)}],...extra});
 const rows=idleWorks([w('fresh',29),w('edge',30),w('old',90,{displayTitle:'오래된 작품'}),w('done',90,{status:'완결'}),w('hidden',90,{hidden:true}),w('unknown',90,{episodes:[{number:1}]})],now);
 assert.deepEqual(rows.map(x=>x.id),['old','edge']);assert.equal(rows[0].title,'오래된 작품');assert.equal(rows[0].days,90);
 const answered=idleWorks([w('old',90,{episodes:[{number:1,videoId:'v1',publishedAt:'2026-01-01'}]})],now),key=finaleKey(answered[0]);assert.equal(answered[0].videoId,'v1');
 assert.deepEqual(idleWorks([w('old',90,{episodes:[{number:1,videoId:'v1',publishedAt:'2026-01-01'}]})],now,30,[key]),[],'answered until the next episode');
 assert.equal(idleWorks([w('old',90,{episodes:[{number:1,videoId:'v1',publishedAt:'2026-01-01'},{number:2,videoId:'v2',publishedAt:'2026-02-01'}]})],now,30,[key]).length,1);
 assert.equal(catalogUse([]),1);assert.equal(catalogUse(['가'.repeat(233334)]),101);
});
test('finale check looks only at the newest episode of public ongoing works',()=>{
 const w=(id,titles,extra={})=>({id,title:id,status:'연재 중',episodes:titles.map((title,i)=>({number:i+1,title,videoId:id+i})),...extra});
 const ids=items=>finaleWorks(items).map(x=>x.id);
 for(const title of ['무진 10화(완결) 주먹과 검','6화 결말 엔딩','8화(최종화)','시즌1 최종회','마지막 회','EP.6 FINALE | 문','Final Episode','[결말포함] 단편','THE END'])assert.deepEqual(ids([w('a',['1화',title])]),['a'],title);
 for(const title of ['3화 미완결','2화 최종 보스 등장','최종화 예고편','마지막 밤','불법조직 최후 마지막에 나타난 요원','Finally home','2화 시작'])assert.deepEqual(ids([w('a',['1화',title])]),[],title);
 assert.deepEqual(ids([w('a',['1화 최종 대결','2화 시작']),w('b',['완결'],{hidden:true}),w('c',['완결'],{status:'완결'}),w('d',['완결'],{finalEpisode:1}),w('최종병기 그녀',['최종병기 그녀 2화'])]),[]);
 const [row]=finaleWorks([w('a',['1화','2화 완결'],{displayTitle:'표시명'})]);
 assert.equal(row.title,'표시명');assert.equal(row.videoId,'a1');assert.equal(row.number,2);
 assert.deepEqual(finaleWorks([w('a',['1화','2화 완결'])],[finaleKey(row)]),[]);assert.equal(finaleWorks([w('a',['1화','2화 완결','3화 진짜 최종화'])],[finaleKey(row)]).length,1);
});
