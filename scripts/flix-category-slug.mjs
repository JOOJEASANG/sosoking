import {createHash} from 'node:crypto';
import {WORK_TYPE_CATEGORIES} from '../public/flix/curation-core.js';

const hash=label=>createHash('sha256').update(label,'utf8').digest('hex').slice(0,24);
// Search engines already know these addresses, so they stay as they are.
const PUBLISHED_TYPES=['공포','사극','스릴러','액션','판타지','SF'],PUBLISHED_TAGS=['단편영화','오컬트','첩보'];
const TYPES=[...WORK_TYPE_CATEGORIES.map(([slug,,label])=>[label,slug]),['뮤직비디오','music-video'],['단편','short-film'],['시리즈','series-type']];
const GENRES=[['로맨스','romance'],['코미디','comedy'],['범죄','crime'],['무협','martial-arts'],['가족','family'],['미스터리','mystery'],['BL','bl'],['GL','gl'],
 ['수사','investigation'],['모험','adventure'],['감동','heartwarming'],['힐링','healing'],['일상','slice-of-life'],['청춘','youth'],['성장','coming-of-age'],['학교','school'],['직장','workplace'],['의학','medical'],['법정','courtroom'],['전쟁','war'],['재난','disaster'],['스포츠','sports'],['음악','music'],['역사','history'],['시대극','period-drama']];
const known=new Map([...PUBLISHED_TYPES.map(x=>[x,'type-'+hash(x)]),...PUBLISHED_TAGS.map(x=>[x,'genre-tag-'+hash(x)]),...TYPES,...GENRES.map(([label,slug])=>[label,'genre-'+slug])]);
const taken=new Set(known.values());

const FIRST=['g','kk','n','d','tt','r','m','b','pp','s','ss','','j','jj','ch','k','t','p','h'];
const VOWEL=['a','ae','ya','yae','eo','e','yeo','ye','o','wa','wae','oe','yo','u','wo','we','wi','yu','eu','ui','i'];
const LAST=['','k','k','k','n','n','n','t','l','k','m','l','l','l','p','l','m','p','p','t','t','ng','t','t','k','t','p','t'];
const romanize=label=>[...label].map(c=>{
 const n=c.charCodeAt(0)-0xac00;
 return n>=0&&n<11172?FIRST[Math.floor(n/588)]+VOWEL[Math.floor(n%588/28)]+LAST[n%28]:/[a-z0-9]/i.test(c)?c.toLowerCase():'-';
}).join('').replace(/-+/g,'-').replace(/^-|-$/g,'');

// One label has one address, whether it is a work's main type or an added genre.
export function categorySlug(label){
 if(known.has(label))return known.get(label);
 const text=romanize(label),slug='genre-'+text;
 return text&&!taken.has(slug)?slug:'genre-tag-'+hash(label);
}
// Labels that would share a readable address fall back to their own unique one.
export function categorySlugs(labels){
 const used=new Map();
 for(const label of [...new Set(labels)].sort((a,b)=>a.localeCompare(b,'ko'))){
  const slug=categorySlug(label);used.set(label,[...used.values()].includes(slug)?'genre-tag-'+hash(label):slug);
 }
 return used;
}
