import test from 'node:test';
import assert from 'node:assert/strict';
import {addCompilation,looksLikeSingleFilm,singleFilmWork,UNCLASSIFIED} from '../public/flix/curation-core.js';
import fs from 'node:fs';import os from 'node:os';import path from 'node:path';
import {isSingleFilm,workFormType,formOptions,genreDisplayText,releaseFilmType} from '../public/flix/classification.js';
import {validateCatalog} from './flix-catalog-validation.mjs';
import {generateSeo} from './flix-seo.mjs';
import {workOverview,detailIntroduction} from '../public/flix/work-information.js';

const video=(title,extra={})=>({videoId:'Film_000-01',title,creator:'제작자',channelId:'UC'+'f'.repeat(22),duration:'PT12M30S',publishedAt:'2026-12-20T00:00:00Z',verifiedPublic:true,typeHint:'review',...extra});

test('whole single videos are suggested as short films; episodes, bundles and promotion are not',()=>{
 for(const c of [video('AI 단편 영화 | 바다의 끝'),video('마지막 등대'),video('단편영화 바다 [풀버전]'),video('Short Film: Harbor',{duration:'PT90S'})])assert.equal(looksLikeSingleFilm(c),true,c.title);
 for(const c of [video('강철주먹 1화'),video('강철주먹 1~12화 몰아보기'),video('단편 모음 몰아보기'),video('단편 영화 예고편'),video('바다',{typeHint:'trailer'}),video('바다 해설',{nonOriginal:true}),video('짧은 장면',{duration:'PT40S'}),video('')])assert.equal(looksLikeSingleFilm(c),false,c.title);
});
test('one video makes one finished short film even when it has chapters',()=>{
 const c=video('마지막 등대',{chapters:[{title:'하나',start:0},{title:'둘',start:300}]}),w=singleFilmWork(c,{genre:'애니메이션',now:Date.parse('2026-12-29T00:00:00Z')});
 assert.deepEqual(validateCatalog([w]),[w]);
 assert.deepEqual([w.id,w.type,w.genre,w.status,w.episodes.length,w.episodes[0].duration,w.addedAt],['yt-film-000-01','영화','애니메이션','완결',1,750,'2026-12-29']);
 assert.equal(workFormType(w),'단편');assert.equal(w.tracking.enabled,false);
 assert.equal(singleFilmWork(c,{genre:'영화'}).genre,UNCLASSIFIED);
 assert.equal(formOptions([w]).find(r=>r.label==='단편').name,'단편영화');
});
test('a short film refiled as a series accepts seasons and binge videos and keeps everything else',()=>{
 const film=singleFilmWork(video('마지막 등대'),{genre:'애니메이션'}),series=releaseFilmType({...film,workForm:'시리즈',status:'연재 중'});
 assert.deepEqual(series,{...film,type:'애니메이션',genre:UNCLASSIFIED,workForm:'시리즈',status:'연재 중'});
 assert.equal(genreDisplayText(series),genreDisplayText(film));
 validateCatalog([{...series,seriesTitle:'마지막 등대',season:1}]);
 assert.equal(addCompilation([series],series.id,video('마지막 등대 1~5화 몰아보기',{videoId:'Binge_00-01',duration:'PT40M'}),{manual:true})[0].compilations.length,1);
 assert.equal(releaseFilmType(film),film,'a film that stays a film is untouched');
 const plain=releaseFilmType({...singleFilmWork(video('마지막 등대')),workForm:'시리즈'});assert.equal(plain.type,UNCLASSIFIED);validateCatalog([plain]);
});
test('a one-video short film carries no episode number; series and multi-part films keep theirs',()=>{
 const film=singleFilmWork(video('마지막 등대'),{genre:'애니메이션'}),second={...film.episodes[0],number:2,videoId:'Film_000-02'};
 const series={...film,id:'series',type:'드라마',workForm:'시리즈',status:'연재 중',episodes:[{...film.episodes[0],videoId:'Film_000-03'}]},parts={...film,id:'parts',episodes:[{...film.episodes[0],videoId:'Film_000-04'},{...second}]};
 assert.deepEqual([film,series,parts,{...film,episodes:[{...film.episodes[0],title:'등대 1~5화'}]}].map(isSingleFilm),[true,false,false,false]);
 assert.ok(!/등록 영상/.test(workOverview(film))&&!/회차/.test(detailIntroduction(film)));assert.match(detailIntroduction(series),/회차/);
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'flix-film-'));try{fs.writeFileSync(path.join(dir,'index.html'),'<head></head><body><footer></footer></body>');generateSeo(dir,[film,series]);
  const read=(...p)=>fs.readFileSync(path.join(dir,...p,'index.html'),'utf8'),body=id=>read('works',id).split('id="seoWorkContent"')[1].split('다른 작품 둘러보기')[0];
  assert.doesNotMatch(body(film.id),/1회|1화|회차|1개/);assert.match(body('series'),/1회 · /);assert.match(body('series'),/공개 영상 및 회차/);
  const rows=read('latest').match(/<li data-discovery-card.*?<\/li>/g);assert.equal(rows.filter(r=>/1회/.test(r)).length,1);
 }finally{fs.rmSync(dir,{recursive:true,force:true})}
});
