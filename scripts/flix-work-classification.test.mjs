import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {WORK_TYPES,WORK_TYPE_CATEGORIES,genreValue,hasGenre,suggestedWorkType} from '../public/flix/curation-core.js';
import {workFormat,matchesWorkType} from '../public/flix/advanced-discovery.js';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {generateSeo} from './flix-seo.mjs';
const make=(type='다큐멘터리')=>({id:'classification-test',title:'우주 탐사',creator:'테스트',type,genre:genreValue('과학, 역사'),language:'한국어',description:'우주 탐사의 역사와 과학을 소개하는 작품입니다.',status:'완결',episodes:[{number:1,title:'우주 탐사',videoId:'abcdefghijk',duration:600}]});
test('all primary content types validate, separate genre and work format, and preserve legacy type names',()=>{
 for(const type of WORK_TYPES){const w=make(type);assert.deepEqual(validateCatalog([w]),[w]);assert.equal(matchesWorkType(w,type),true);assert.equal(workFormat(w),'단편');assert.equal(hasGenre(w.genre,'과학'),true);}
 assert.throws(()=>validateCatalog([make('시리즈')]));
 assert.equal(suggestedWorkType({title:'AI 다큐멘터리: 우주',autoKind:'영화'}),'다큐멘터리');
 assert.equal(suggestedWorkType({title:'AI 영화: 우주'}),'영화');
 assert.equal(suggestedWorkType({title:'이름만 있는 영상'}),'');
 assert.equal(workFormat({...make(),status:'연재 중'}),'시리즈');
});
test('admin full editor, creator selection and quick editor expose all primary types',()=>{
 const admin=fs.readFileSync('flix-review/admin/index.html','utf8'),home=fs.readFileSync('public/flix/index.html','utf8');
 for(const [source,selector] of [[admin,'<select name="type">'],[admin,'<select id="creatorWorkType">'],[home,'<select name="type">']]){
  const options=source.split(selector)[1].split('</select>')[0];for(const type of WORK_TYPES)assert.ok(options.includes('<option>'+type+'</option>'),type);
 }
 assert.ok(home.includes('id="formats"'));
});
test('every type has its own crawlable category and detail URL',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flix-type-'));
 try{
 fs.writeFileSync(path.join(dir,'index.html'),'<head></head><body><footer></footer></body>');
 const works=WORK_TYPE_CATEGORIES.map(([slug,label,type],i)=>({...make(type),id:'type-'+slug,episodes:[{number:1,title:label,videoId:'type000000'+i,duration:600}]}));
 const urls=generateSeo(dir,validateCatalog(works));
 for(const [slug,label,type] of WORK_TYPE_CATEGORIES){const route='/category/'+slug+'/';assert.ok(urls.includes(route));const html=fs.readFileSync(path.join(dir,route,'index.html'),'utf8');assert.ok(html.includes('data-seo-type="'+type+'"'));assert.ok(html.includes('href="/works/type-'+slug+'/"'));assert.ok(html.includes(label));}
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
