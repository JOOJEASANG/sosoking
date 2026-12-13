import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {classificationFields,classificationOptions,classifications,classificationText,editClassifications,hasClassification,matchesClassifications,newClassification,renameClassification,limitedClassifications,matchesAnyClassification,genreFirstOptions,GENRE_CHOICES} from '../public/flix/classification.js';
import {preferencePicks} from '../public/flix/binge-core.js';
import {relatedWorks} from '../public/flix/experience-core.js';
import {generateSeo} from './flix-seo.mjs';
import {validateCatalog} from './flix-catalog-validation.mjs';

const source=JSON.parse(fs.readFileSync('public/flix/catalog.json','utf8'));
const a={...source[0],type:'드라마',genre:'드라마·사극·판타지'};
const b={...source[1],type:'시리즈',genre:'판타지·드라마·코메디'};
const c={...source[2],type:'영화',genre:'판타지·호러·공포'};
test('combined labels count a work once and match every selection across both fields',()=>{
 const all=[a,b,c],opts=classificationOptions(all,['코미디','코메디','미사용','미분류','뮤직비디오']);
 assert.equal(classificationText(a),'드라마 · 사극 · 판타지');
 assert.deepEqual(classifications(c),['영화','판타지','공포']);
 assert.deepEqual(opts[0],{label:'판타지',count:3});
 assert.deepEqual(opts.find(x=>x.label==='드라마'),{label:'드라마',count:2});
 assert.deepEqual(opts.filter(x=>x.label.includes('코')), [{label:'코미디',count:1}]);
 assert.deepEqual(opts.at(-1),{label:'미사용',count:0});
 assert.deepEqual(all.filter(w=>matchesClassifications(w,['드라마','시리즈'])),[b]);
 assert.equal(hasClassification(a,'판'),false);
 assert.equal(hasClassification(c,'호러'),true);
 assert.equal(hasClassification({type:'다큐',genre:'SF·코믹로맨스'},'로맨스'),false);
 assert.deepEqual(classifications({type:'교양·정보',genre:'미분류'}),['교양·정보']);
 assert.deepEqual(classifications({type:'미분류',genre:'미분류'}),[]);
 assert.deepEqual(classifications({type:'단편',episodes:Array(8),genre:'기타'}),['단편']);
});
test('unmodified catalog round trips, including old spellings, without touching identifiers or episodes',()=>{
 const items=[...source,a,b,c];
 assert.deepEqual(items.map(w=>({...w,...classificationFields(classifications(w),w)})),items);
 assert.deepEqual(classificationFields(['시리즈','판타지','시리즈','코메디','코미디']),{type:'시리즈',genre:'판타지·코미디'});
 assert.deepEqual(classificationFields(['SF']),{type:'SF',genre:'미분류'});
 assert.deepEqual(classificationFields([]),{type:'미분류',genre:'미분류'});
 assert.deepEqual(editClassifications(b,['판타지'],'add'),b);
});
test('rename across primary and secondary labels merges collisions and preserves hidden records',()=>{
 const works=[a,{...b,hidden:true},c,{...source[3],type:'웹드라마',genre:'전쟁'}],old=structuredClone(works);
 const plan=renameClassification(works,'드라마','판타지');
 assert.equal(plan.count,2);
 assert.deepEqual(plan.items,[{...a,type:'판타지',genre:'사극'},{...b,hidden:true,genre:'판타지·코미디'},...works.slice(2)]);
 assert.deepEqual(works,old);
 validateCatalog(plan.items);
});
test('bulk add, remove and replace reject invalid labels and enforce field limits without truncation',()=>{
 const plus=editClassifications(a,['액션'],'add');
 assert.deepEqual(plus,{...a,genre:'사극·판타지·액션'});
 assert.deepEqual(editClassifications(plus,['드라마','액션'],'remove'),{...a,type:'사극',genre:'판타지'});
 assert.deepEqual(editClassifications(a,['애니메이션'],'replace'),{...a,type:'애니메이션',genre:'미분류'});
 assert.throws(()=>editClassifications(a,[],'replace'));
 for(const value of ['','전체','미분류','A·B','액션, 드라마','a'.repeat(25),'<tag>'])assert.throws(()=>newClassification(value));
 assert.throws(()=>classificationFields(Array.from({length:10},(_,i)=>'분류'+i)));
 assert.throws(()=>classificationFields(['시리즈',...Array.from({length:4},(_,i)=>'가'.repeat(22)+i)]));
});
test('preferences, related works and old favorites use the same tags',()=>{
 assert.equal(preferencePicks([b],{},[],['시리즈'])[0].id,b.id);
 assert.equal(preferencePicks([b],{},[],['코메디'])[0].id,b.id);
 assert.equal(preferencePicks([c],{},[],['호러'])[0].id,c.id);
 assert.equal(relatedWorks(a,[a,{...b,creator:'다른 제작자',genre:'드라마'}])[0].id,b.id);
});
test('existing category URLs include works classified in either field and never hidden works',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'sosoking-classes-'));
 try{
  fs.writeFileSync(path.join(dir,'index.html'),'<head></head><body><footer></footer></body>');
  generateSeo(dir,[a,b,{...c,genre:'드라마',hidden:true}]);
  const html=fs.readFileSync(path.join(dir,'category/drama/index.html'),'utf8');
  for(const w of [a,b])assert.ok(html.includes('data-work-id="'+w.id+'"'));
  assert.ok(!html.includes('data-work-id="'+c.id+'"'));
  assert.match(html,/data-live-genre>AI 판타지 · 드라마 · 코미디<\/span>/);
  assert.doesNotMatch(html,/data-live-genre>AI 시리즈 ·/);
  assert.doesNotMatch(html,/드라마 · 드라마|코메디/);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('genre-first options, inclusive viewing filter and three selection limit preserve original works',()=>{
 const items=[a,b,c],before=structuredClone(items);
 assert.deepEqual(items.filter(w=>matchesAnyClassification(w,['사극','공포'])),[a,c]);
 assert.deepEqual(limitedClassifications(['코메디','코미디','판타지','공포','액션']),['코미디','판타지','공포']);
 assert.deepEqual(limitedClassifications(null),[]);
 assert.ok(genreFirstOptions(items,{includePresets:true}).some(x=>x.label==='로맨스'&&x.count===0));
 assert.ok(!genreFirstOptions(items).some(x=>x.label==='로맨스'));
 assert.equal(genreFirstOptions(items,{includePresets:true})[0].label,GENRE_CHOICES[0]);
 assert.deepEqual(items,before);
});

test('shared options delete and rename actual tags atomically without deleting videos',async()=>{
 const {planGenreChange,managedGenreOptions,validateGenreSettings}=await import('../public/flix/classification.js');
 const works=[a,b,c],original=structuredClone(works);
 const removed=planGenreChange(works,null,{kind:'delete',label:'판타지'});
 assert.equal(removed.count,3);
 assert.ok(removed.items.every(w=>!hasClassification(w,'판타지')));
 assert.deepEqual(removed.items.map(w=>w.episodes),works.map(w=>w.episodes));
 assert.deepEqual(removed.items.map(w=>w.id),works.map(w=>w.id));
 assert.ok(!managedGenreOptions(removed.items,{includePresets:true,settings:removed.rows}).some(x=>x.label==='판타지'));
 const renamed=planGenreChange(works,null,{kind:'rename',label:'드라마',name:'이야기'});
 assert.equal(renamed.count,2);assert.ok(renamed.items.every(w=>!hasClassification(w,'드라마')));
 assert.ok(renamed.items.slice(0,2).every(w=>hasClassification(w,'이야기')));
 validateCatalog(renamed.items);
 const hidden=planGenreChange(works,null,{kind:'disable',label:'판타지'});
 assert.deepEqual(hidden.items,works);assert.equal(hidden.count,0);
 assert.ok(!managedGenreOptions(works,{includePresets:true,settings:hidden.rows}).some(x=>x.label==='판타지'));
 const restored=planGenreChange(works,hidden.rows,{kind:'restore',label:'판타지'});
 assert.ok(managedGenreOptions(works,{includePresets:true,settings:restored.rows}).some(x=>x.label==='판타지'));
 const added=planGenreChange(works,restored.rows,{kind:'add',name:'추리'});
 assert.ok(managedGenreOptions(works,{includePresets:true,settings:added.rows}).some(x=>x.label==='추리'));
 const up=planGenreChange(works,added.rows,{kind:'up',label:'추리'});
 assert.equal(up.rows.at(-2).label,'추리');
 assert.throws(()=>validateGenreSettings([{label:'액션',name:'액션',state:'invalid'}]));
 assert.deepEqual(works,original);
});

test('two-level defaults and separately managed form options preserve legacy catalogue fields',async()=>{
 const {workFormType,formOptions,secondaryGenreOptions,secondaryGenreLabels,secondaryFields,planGenreChange,validateGenreSettings}=await import('../public/flix/classification.js');
 const works=[{...a,status:'완결',episodes:[a.episodes[0]],season:undefined,tracking:undefined},{...b,status:'연재 중'},c];
 assert.deepEqual(formOptions([]).map(r=>r.label),['단편','시리즈','기타']);
 assert.equal(workFormType(works[0]),'단편');assert.equal(workFormType(works[1]),'시리즈');
 assert.equal(workFormType({...works[1],workForm:'장편'}),'장편');
 assert.ok(secondaryGenreOptions(works,{includePresets:true}).some(r=>r.label==='애니메이션'));
 assert.ok(!secondaryGenreOptions(works,{includePresets:true}).some(r=>['단편','시리즈','기타','영화'].includes(r.label)));
 assert.deepEqual(secondaryFields(secondaryGenreLabels(c),c),{type:c.type,genre:c.genre});
 assert.equal(secondaryFields(['액션'],c).type,c.type);
 const added=planGenreChange(works,null,{group:'format',kind:'add',name:'장편'});
 const renamed=planGenreChange(works,added.rows,{group:'format',kind:'rename',label:'시리즈',name:'연속극'});
 assert.equal(renamed.items[1].workForm,'연속극');
 assert.equal(renamed.items[1].type,works[1].type);assert.equal(renamed.items[1].genre,works[1].genre);
 assert.deepEqual(renamed.items.map(w=>w.episodes),works.map(w=>w.episodes));
 assert.ok(!formOptions(renamed.items,renamed.rows).some(r=>r.label==='시리즈'));
 const deleted=planGenreChange(renamed.items,renamed.rows,{group:'format',kind:'delete',label:'연속극'});
 assert.equal(deleted.items[1].workForm,'미분류');
 const genre=planGenreChange(deleted.items,deleted.rows,{kind:'add',name:'추리'});
 assert.ok(formOptions(genre.items,genre.rows).some(r=>r.label==='장편'));
 assert.ok(secondaryGenreOptions(genre.items,{includePresets:true,settings:genre.rows}).some(r=>r.label==='추리'));
 assert.doesNotThrow(()=>validateGenreSettings([{label:'추리',name:'추리',state:'active'},{label:'추리',name:'추리',state:'active',group:'format'}]));
});

test('viewer genre labels exclude first-level form without changing metadata',async()=>{const {genreDisplayText}=await import('../public/flix/classification.js');assert.equal(genreDisplayText({type:'시리즈',genre:'액션·판타지',workForm:'시리즈'}),'액션 · 판타지');assert.equal(genreDisplayText({type:'드라마',genre:'액션',workForm:'장편'}),'드라마 · 액션');assert.equal(genreDisplayText({type:'단편',genre:'미분류'}),'미분류')});
