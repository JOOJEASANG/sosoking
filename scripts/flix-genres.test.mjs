import {test} from 'node:test';
import assert from 'node:assert/strict';
import {genreTags,genreValue,genreOptions,hasGenre} from '../public/flix/curation-core.js';
import {relatedWorks} from '../public/flix/experience-core.js';
import {preferencePicks} from '../public/flix/binge-core.js';
test('legacy combined genres and new multi genre inputs share individual options',()=>{
 assert.deepEqual(genreTags('범죄·스릴러'),['범죄','스릴러']);
 assert.equal(genreValue('액션, 판타지 / 액션, SF, sf'),'액션·판타지·SF');
 assert.ok(hasGenre('사극·SF','sf'));assert.ok(!hasGenre('액션·판타지','판'));
 assert.deepEqual(new Set(genreOptions([{genre:'액션·판타지'},{genre:'판타지·사극'}],['로맨스'])),new Set(['액션','판타지','사극','로맨스']));
 assert.throws(()=>genreValue(' , '));assert.throws(()=>genreValue('a'.repeat(25)));
});
test('genre recommendations recognize any matching tag',()=>{
 const w={id:'a',title:'A',genre:'액션·판타지',creator:'A',type:'드라마',episodes:[{number:1}]};
 const other={...w,id:'b',title:'B',creator:'B',type:'영화',genre:'판타지·사극'};
 assert.equal(relatedWorks(w,[w,other])[0].id,'b');
 assert.equal(preferencePicks([other],{},[],['판타지'])[0].id,'b');
});
