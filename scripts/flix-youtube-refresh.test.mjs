import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {countCoverage,canCatchUp,collectCounts,FALLBACK_DELAY} from './flix-youtube-refresh.mjs';
import {YOUTUBE_STATS_REFRESH,YOUTUBE_STATS_MAX_AGE} from '../public/flix/youtube-counts.js';
import {checkRules,beforeConsentHandover} from './flix-rules-guard.mjs';

const a='aaaaaaaaaaa',b='bbbbbbbbbbb',c='ccccccccccc',now=Date.now();
const works=[{title:'긴 제목',displayTitle:'표시 제목',episodes:[
 {videoId:a,number:1},{videoId:a,number:2},{videoId:b,number:3,externalOnly:true}
],compilations:[{videoId:c},{videoId:'ddddddddddd',hidden:true}]},
{hidden:true,episodes:[{videoId:'eeeeeeeeeee'}]}];
test('overview distinguishes zero counts, undisclosed likes, and missing public originals',()=>{
 const data={at:now,rows:[[a,0,0],[b,0,null],['eeeeeeeeeee',43,2]]};
 const info=countCoverage(works,JSON.stringify(data),now);
 assert.equal(info.total,3);assert.equal(info.covered,2);
 assert.deepEqual(info.partial,[{name:'표시 제목 · 3화',id:b,field:'좋아요'}]);
 assert.deepEqual(info.missing,[{name:'표시 제목 · 몰아보기',id:c}]);
 assert.equal(info.requests,1);
 assert.equal(canCatchUp(info,now+YOUTUBE_STATS_REFRESH+FALLBACK_DELAY-1),false);
 assert.equal(canCatchUp(info,now+YOUTUBE_STATS_REFRESH+FALLBACK_DELAY),true);
 const stale=countCoverage(works,data,now+YOUTUBE_STATS_MAX_AGE);
 assert.equal(stale.at,now);assert.equal(stale.missing.length,3);
 assert.equal(stale.expired,true);assert.equal(canCatchUp(countCoverage([],null),now),false);
 for(const bad of [null,'bad',{at:now+1,rows:[]}]){
  const report=countCoverage(works,bad,now);
  assert.equal(report.at,0);assert.equal(report.missing.length,3);
 }
});
test('stats-only lookup batches public IDs, never searches, keeps YouTube-only videos and aborts on session change',async()=>{
 const calls=[];
 const raw=await collectCounts(works,'test-only',{fetcher:async url=>{
  calls.push(url.pathname);
  assert.ok(url.searchParams.get('part').split(',').includes('statistics'));
  assert.deepEqual(url.searchParams.get('id').split(','),[a,b,c]);
  return {ok:true,json:async()=>({items:[a,b].map(id=>({id,snippet:{title:'영화',channelTitle:'예시',description:''},status:{privacyStatus:'public',embeddable:id===a},statistics:{viewCount:'0'},contentDetails:{duration:'PT1M'}}))})};
 }});
 assert.deepEqual(calls,['/youtube/v3/videos']);
 assert.deepEqual(raw.rows,[[a,0,null],[b,0,null]]);
 await assert.rejects(collectCounts(works,'test-only',{active:()=>false}),/세션/);
 await assert.rejects(collectCounts(works,'test-only',{fetcher:async()=>({ok:true,json:async()=>({items:[]})})}),/유지/);
});
test('only the exact youtube count rules can migrate from the deployed baseline',()=>{
 const next=fs.readFileSync('firestore.rules','utf8').replace(/  \/\/ BEGIN DAILY NEW WORK BUDGET\n[\s\S]*?  \/\/ END DAILY NEW WORK BUDGET\n/,'').replace(fs.readFileSync('scripts/flix-genre-settings.rules','utf8'),''),snippet=fs.readFileSync('scripts/flix-youtube-refresh.rules','utf8');
 const old=beforeConsentHandover(next.replace(snippet,''));
 assert.notEqual(next,old);assert.equal(checkRules(next,old),'apply');
 assert.throws(()=>checkRules(next,old+'\n// unexpected'));
 assert.throws(()=>checkRules(next.replace('if flixAdmin() && validCountRefresh()', 'if true'),old));
});
