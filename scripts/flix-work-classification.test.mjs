import {test} from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {WORK_TYPES,WORK_TYPE_CATEGORIES,SUGGESTED_GENRES,classificationGenreOptions,selectedGenreValue,resetWorkClassification,genreValue,hasGenre,suggestedWorkType,workTypeOptions,workTypeValue} from '../public/flix/curation-core.js';
import {workFormat,matchesWorkType} from '../public/flix/advanced-discovery.js';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {generateSeo} from './flix-seo.mjs';
const make=(type='다큐멘터리')=>({id:'classification-test',title:'우주 탐사',creator:'테스트',type,genre:genreValue('과학, 역사'),language:'한국어',description:'우주 탐사의 역사와 과학을 소개하는 작품입니다.',status:'완결',episodes:[{number:1,title:'우주 탐사',videoId:'abcdefghijk',duration:600}]});
test('all primary content types validate, separate genre and work format, and preserve legacy type names',()=>{
 for(const type of WORK_TYPES){const w=make(type);assert.deepEqual(validateCatalog([w]),[w]);assert.equal(w.type,type);assert.equal(workFormat(w),'단편');assert.equal(hasGenre(w.genre,'과학'),true);}
 assert.ok(!WORK_TYPES.includes('뮤직비디오'));assert.ok(!WORK_TYPES.includes('단편'));assert.ok(!WORK_TYPES.includes('시리즈'));assert.equal(WORK_TYPES.length,21);assert.equal(SUGGESTED_GENRES.length,0);
 for(const type of ['뮤직비디오','실험 영화','SF·모험'])assert.equal(validateCatalog([make(type)])[0].type,type);
 for(const type of ['', '<script>', 'x'.repeat(25)])assert.throws(()=>validateCatalog([make(type)]));
 assert.equal(workTypeValue('  실험   영화  '),'실험 영화');assert.equal(workTypeOptions([make('뮤직비디오'),make('실험 영화')],['실험 영화']).filter(t=>t==='실험 영화').length,1);assert.ok(!workTypeOptions([make('뮤직비디오')]).includes('뮤직비디오'));
 assert.equal(suggestedWorkType({title:'AI 다큐멘터리: 우주',autoKind:'영화'}),'다큐멘터리');
 assert.equal(suggestedWorkType({title:'AI 영화: 우주'}),'영화');
 assert.equal(suggestedWorkType({title:'이름만 있는 영상'}),'');
 assert.equal(workFormat({...make(),status:'연재 중'}),'시리즈');
});
test('admin full editor, creator selection and quick editor do not inject presets',()=>{
 const admin=fs.readFileSync('flix-review/admin/index.html','utf8'),home=fs.readFileSync('public/flix/index.html','utf8');
 for(const [source,selector] of [[admin,'<select name="type">'],[admin,'<select id="creatorWorkType">'],[home,'<select name="type">']]){
  const options=source.split(selector)[1].split('</select>')[0];for(const type of WORK_TYPES)assert.ok(!options.includes('<option>'+type+'</option>'),type);assert.ok(!options.includes('<option>뮤직비디오</option>'));
 }
 assert.ok(home.includes('id="types"'));assert.ok(home.includes('id="genres"'));assert.ok(!home.includes('id="formats"'));
});
test('every type has its own crawlable category and detail URL',()=>{
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flix-type-'));
 try{
 fs.writeFileSync(path.join(dir,'index.html'),'<head></head><body><footer></footer></body>');
 const works=WORK_TYPE_CATEGORIES.map(([slug,label,type],i)=>({...make(type),id:'type-'+slug,episodes:[{number:1,title:label,videoId:'type'+String(i).padStart(7,'0'),duration:600}]}));
 works.push({...make('기존 실험작'),id:'custom-type',episodes:[{number:1,title:'기존 실험작',videoId:'custom00001',duration:600}]});works.push({...make('뮤직비디오'),id:'legacy-type',episodes:[{number:1,title:'기존 작품',videoId:'legacy00001',duration:600}]});const urls=generateSeo(dir,validateCatalog(works));assert.ok(urls.includes('/category/music-video/'));const custom=urls.find(u=>u.startsWith('/category/type-'));assert.ok(custom);assert.ok(fs.readFileSync(path.join(dir,custom,'index.html'),'utf8').includes('data-seo-type="기존 실험작"'));
 for(const [slug,label,type] of WORK_TYPE_CATEGORIES){const route='/category/'+slug+'/';assert.ok(urls.includes(route));const html=fs.readFileSync(path.join(dir,route,'index.html'),'utf8');assert.ok(html.includes('data-seo-type="'+type+'"'));assert.ok(html.includes('href="/works/type-'+slug+'/"'));assert.ok(html.includes(label));}
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});

test('classification reset changes only two fields and the options use existing classifications only',()=>{const items=[make('기존 유형'),{...make(),id:'second',genre:'기존 장르',hidden:true,episodes:[{number:1,title:'기존 원본',videoId:'abcdefghijz',duration:100}]}];const result=resetWorkClassification(items);assert.deepEqual(result,items.map(w=>({...w,type:'미분류',genre:'미분류'})));assert.deepEqual(validateCatalog(result),result);assert.equal(workFormat(result[0]),workFormat(items[0]));assert.equal(selectedGenreValue('미분류','SF'),'SF');assert.equal(selectedGenreValue('SF','판타지'),'SF·판타지');assert.ok(classificationGenreOptions(items).includes('기존 장르'));assert.deepEqual(classificationGenreOptions([]),[]);assert.deepEqual(workTypeOptions([]),[]);assert.ok(workTypeOptions(items,['직접 입력']).includes('직접 입력'));assert.ok(!workTypeOptions(items).includes('모션코믹'));});

test('unclassified works can still generate detail pages without a classification category',()=>{const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flix-unclassified-'));try{fs.writeFileSync(path.join(dir,'index.html'),'<head></head><body><footer></footer></body>');const urls=generateSeo(dir,[{...make('미분류'),genre:'미분류'}]);assert.ok(urls.includes('/works/classification-test/'));assert.ok(!fs.readFileSync(path.join(dir,'works/index.html'),'utf8').includes('seo-format-filter'));}finally{fs.rmSync(dir,{recursive:true,force:true})}});
