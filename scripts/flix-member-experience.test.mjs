import {test} from 'node:test';import assert from 'node:assert/strict';import {cleanLibrary,mergeLibrary,ratingDelta,ratingAverage,ratingTotals,validVote,voteParts,relatedWorks} from '../public/flix/experience-core.js';
test('private backup accepts only bounded valid favorites and watch records',()=>{const d=cleanLibrary({saved:['a','a','invalid/path'],history:{'a:1':{time:12,updated:1,done:false,fingerprint:'aaaaaaaaaaa:0:'},'bad':{time:1,updated:1,done:false},'b:1':{time:-1,updated:1,done:false}}});assert.deepEqual(d.saved,['a']);assert.deepEqual(Object.keys(d.history),['a:1'])});
test('rating totals change once per account for each part and support cancellation',()=>{
 const p=(art,craft,fun,story=fun,visual=fun)=>({art,craft,fun,story,visual}),none=p(0,0,0);
 assert.deepEqual(ratingDelta({count:0,...none},none,p(5,4,3)),{count:1,...p(5,4,3)});assert.deepEqual(ratingDelta({count:2,...p(7,6,5)},p(5,4,3),p(1,2,3)),{count:2,...p(3,4,5)});
 assert.deepEqual(ratingDelta({count:2,...p(7,6,5)},p(5,4,3),none),{count:1,...p(2,2,2)});assert.throws(()=>ratingDelta({count:0,...none},p(5,5,5),none));
 for(const bad of [p(5,4,0),p(6,1,1),p(1,1,1.5),{}])assert.equal(validVote(bad),false);
 assert.deepEqual(ratingDelta({count:1,...p(5,4,3,2,1)},p(5,4,3,2,1),p(1,2,3,4,5)),{count:1,...p(1,2,3,4,5)});assert.ok(!validVote({art:5,craft:4,fun:3}));
 // Votes and totals saved with three parts lend their fun score to the two later ones.
 assert.deepEqual(voteParts({art:5,craft:4,fun:3}),p(5,4,3));assert.deepEqual(ratingTotals({count:2,art:7,craft:6,fun:5}),{count:2,...p(7,6,5)});
 assert.deepEqual(voteParts({score:4}),p(4,4,4));assert.deepEqual(voteParts(undefined),none);assert.deepEqual(ratingTotals({count:1,total:5}),{count:1,...p(5,5,5)});
 assert.equal(ratingAverage({count:2,...p(8,6,4,7,5)}),3);assert.equal(ratingAverage({count:0,...none}),0);
});
test('related works exclude hidden and current work and favor same genre',()=>{const a={id:'a',type:'드라마',genre:'SF',creator:'x'},b={id:'b',type:'드라마',genre:'SF',creator:'y'},c={id:'c',type:'드라마',genre:'기타',creator:'z'},d={...b,id:'d',hidden:true};assert.deepEqual(relatedWorks(a,[a,c,d,b]).map(w=>w.id),['b','c'])});

test('extended backup keeps member-only personal fields and merges duplicate days without double count',()=>{const x=cleanLibrary({saved:['a'],history:{},followedCreators:['제작자','제작자'],preferredGenres:['SF'],watchDays:{'2026-12-03':{a:25,b:-1}},favoriteSeen:{a:['aaaaaaaaaaa:0:'],b:['bbbbbbbbbbb:0:']}});assert.deepEqual(x.followedCreators,['제작자']);assert.deepEqual(x.favoriteSeen,{a:['aaaaaaaaaaa:0:']});assert.deepEqual(x.watchDays,{'2026-12-03':{a:25}});const y=mergeLibrary(x,{saved:['b'],history:{},watchDays:{'2026-12-03':{a:20,b:8}}});assert.deepEqual(y.saved,['a','b']);assert.deepEqual(y.watchDays,{'2026-12-03':{a:25,b:8}});assert.deepEqual(cleanLibrary({saved:[],history:{}}),{saved:[],history:{}})});

test('preferred genre backups and additive merges never exceed three selections',()=>{assert.deepEqual(cleanLibrary({preferredGenres:['코메디','코미디','SF','판타지','액션']}).preferredGenres,['코미디','SF','판타지']);assert.deepEqual(mergeLibrary({preferredGenres:['로맨스','액션']},{preferredGenres:['공포','SF']}).preferredGenres,['로맨스','액션','공포'])});
