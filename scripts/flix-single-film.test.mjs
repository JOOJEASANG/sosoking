import test from 'node:test';
import assert from 'node:assert/strict';
import {addCompilation,looksLikeSingleFilm,singleFilmWork,UNCLASSIFIED} from '../public/flix/curation-core.js';
import {workFormType,formOptions,genreDisplayText,releaseFilmType} from '../public/flix/classification.js';
import {validateCatalog} from './flix-catalog-validation.mjs';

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
