import test from 'node:test';import assert from 'node:assert/strict';
import {categorySlug,categorySlugs} from './flix-category-slug.mjs';

test('category addresses already published never change',()=>{
 for(const [label,slug] of [['공포','type-6c82c24828d233714fc15947'],['사극','type-6a21272018e317ba3635be9e'],['스릴러','type-38a77d6964f838415af767c9'],['액션','type-bd570beec63ccc63c380995f'],['판타지','type-0bef9d1c5113f4a1fb821b21'],['SF','type-6612396204354eb1edad994b'],
  ['단편영화','genre-tag-63371e4fc670bc30164059d2'],['오컬트','genre-tag-4f5dff7837612e6f1b04c9c5'],['첩보','genre-tag-aaa4d6d43827bc8705e14d56'],
  ['드라마','drama'],['영화','film'],['애니메이션','animation'],['다큐멘터리','documentary'],['시트콤','sitcom'],['단편','short-film'],['시리즈','series-type'],
  ['로맨스','genre-romance'],['코미디','genre-comedy'],['범죄','genre-crime'],['무협','genre-martial-arts'],['미스터리','genre-mystery']])assert.equal(categorySlug(label),slug,label);
});

test('new categories get a readable address, and two labels never share one',()=>{
 assert.equal(categorySlug('법정'),'genre-courtroom');assert.equal(categorySlug('시대극'),'genre-period-drama');assert.equal(categorySlug('퇴마'),'genre-toema');assert.equal(categorySlug('AI 웹툰'),'genre-ai-weptun');
 for(const label of ['romance','★','愛'])assert.match(categorySlug(label),/^genre-tag-[0-9a-f]{24}$/);
 const slugs=categorySlugs(['가 나','가-나','퇴마','퇴마']);assert.equal(slugs.size,3);assert.equal(new Set(slugs.values()).size,3);
 for(const slug of slugs.values())assert.match(slug,/^[a-z0-9-]+$/);
});
