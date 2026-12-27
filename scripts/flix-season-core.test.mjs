import {test} from 'node:test';import assert from 'node:assert/strict';import {seasonGroupKey,seriesMembers,distinctSeries,seriesResume,nextSeriesSeason,expandSeriesFavorites,toggleSeriesFavorite,linkSeasons,seasonTitle} from '../public/flix/season-core.js';import {validateCatalog} from './flix-catalog-validation.mjs';
const make=(id,season,videoId,extra={})=>({id,season,seriesTitle:'연결 작품',creator:'제작자',type:'드라마',genre:'SF',title:'작품 시즌 '+season,language:'한국어',description:'소개',status:'완결',episodes:[{number:1,title:'1화',videoId}],...extra});
const a=make('a',1,'aaaaaaaaaaa'),b=make('b',2,'bbbbbbbbbbb'),c=make('c',3,'ccccccccccc'),other=make('other',1,'ddddddddddd',{creator:'다른 제작자'}),hidden=make('hidden',4,'eeeeeeeeeee',{hidden:true});
test('explicit matching links group only same creator, type and visible seasons',()=>{const items=[b,a,c,other,hidden];assert.deepEqual(seriesMembers(b,items).map(w=>w.id),['a','b','c']);assert.deepEqual(distinctSeries([b,a,c,other],items).map(w=>w.id),['b','other']);assert.equal(seasonGroupKey({...a,seriesTitle:undefined}),null);assert.notEqual(seasonGroupKey({...a,sourceChannelId:'UC'+'x'.repeat(22)}),seasonGroupKey(a));assert.equal(nextSeriesSeason(c,items),null);assert.equal(nextSeriesSeason(a,[a,c]),null)});
test('resume, favorites, and missing seasons preserve existing work IDs',()=>{const items=[a,b,c];assert.equal(seriesResume(c,items,{}).id,'a');assert.equal(seriesResume(a,items,{'b:1':{updated:1,done:false}}).id,'b');assert.equal(seriesResume(a,items,{'a:1':{updated:1,done:true}}).id,'b');assert.deepEqual(expandSeriesFavorites(items,['a']),['a','b','c']);assert.deepEqual(toggleSeriesFavorite(b,items,['a','b','c','unrelated']),['unrelated']);assert.deepEqual(toggleSeriesFavorite(c,items,[]),['a','b','c'])});
test('catalog validation rejects duplicate season numbers without changing existing IDs',()=>{assert.deepEqual(validateCatalog([a,b,c]),[a,b,c]);assert.throws(()=>validateCatalog([a,{...b,season:1}]),/중복/);assert.throws(()=>validateCatalog([{...a,season:0}]),/시즌 번호/);assert.doesNotThrow(()=>validateCatalog([{...a,seriesTitle:undefined},other]))});
const channel='UC'+'s'.repeat(22),titled=(id,title,extra={})=>({id,title,creator:'제작자',type:'시리즈',sourceChannelId:channel,episodes:[{number:1}],...extra});
const groups=works=>{const rows=linkSeasons(works);return rows.map(w=>seriesMembers(w,rows).map(x=>x.id+x.season).join(',')).filter(x=>x.includes(','))[0]||''};
test('seasons with the same title are linked without operator input and nothing is written back',()=>{
 const works=[titled('c','낙하: 707 시즌 3',{season:3}),titled('a','낙하: 707 시즌 1',{season:1,seriesTitle:'낙하 707'}),titled('b','낙하: 707 시즌 2'),titled('x','낙하 707 외전'),titled('y','낙하: 감찰관')],before=JSON.stringify(works);
 assert.equal(groups(works),'a1,b2,c3');assert.equal(linkSeasons(works)[2].seriesTitle,'낙하 707');assert.equal(JSON.stringify(works),before);assert.equal(linkSeasons(works)[3],works[3]);
 assert.equal(groups([titled('a','작품 A'),titled('b','작품 A Season 2')]),'a1,b2','a first season without a number');
 assert.deepEqual(seasonTitle({title:'CODENAME J | Season 2'}),{name:'CODENAME J',number:2});assert.equal(seasonTitle({title:'작품 시즌1 시즌2'}).number,null);assert.equal(seasonTitle({title:'긴 제목 시즌1',displayTitle:'짧은 제목'}).name,'짧은 제목');
});
test('uncertain titles stay separate',()=>{
 for(const works of [
  [titled('a','작품 시즌 1'),titled('b','작품 시즌 2',{sourceChannelId:'UC'+'t'.repeat(22)})],
  [titled('a','작품 시즌 1'),titled('b','작품 시즌 2',{type:'드라마'})],
  [titled('a','작품 시즌 1'),titled('b','작품 시즌 1')],
  [titled('a','작품'),titled('b','작품')],
  [titled('a','작품'),titled('b','작품'),titled('c','작품 시즌 2')],
  [titled('a','지옥판사 인간계로 출장갑니다'),titled('b','지옥판사 시즌2')],
  [titled('a','작품 시즌 1'),titled('b','작품 시즌 2',{hidden:true})],
  [titled('a','작품 시즌 1',{type:'영화'}),titled('b','작품 시즌 2',{type:'영화'})],
  [titled('a','작품 시즌 1',{sourceChannelId:undefined}),titled('b','작품 시즌 2',{sourceChannelId:undefined})],
 ])assert.equal(groups(works),'',works.map(w=>w.title).join(' / '));
});
