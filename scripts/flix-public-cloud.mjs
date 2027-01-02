import {validateCatalog} from './flix-catalog-validation.mjs';
import {photoId} from '../public/flix/creator-stories.js';
import {documentReader,fetchDocument} from './flix-public-documents.mjs';
import {validateGenreSettings} from '../public/flix/classification.js';
import {validYoutubeSnapshot,verticalVideoIds} from '../public/flix/youtube-counts.js';
import {cachedRead,CATALOG_CACHE,RECOMMENDATIONS_CACHE,CATALOG_TTL,RECOMMENDATIONS_TTL} from '../public/flix/data-cache.js';

// PUBLIC_PROJECT is set by scripts/build.mjs for published builds only, so local copies and tests never read live data.
const client=()=>import('/cloud-live.js');
const readDocument=documentReader({project:PUBLIC_PROJECT,client});
const savedJson=data=>data?JSON.parse(data.json):null;

export function readPublicCatalog({force=false}={}) {
  return cachedRead(CATALOG_CACHE,async()=>savedJson(await readDocument('catalog')),{ttl:CATALOG_TTL,force,validate:value=>value===null?null:validateCatalog(value)});
}

export function readRecommendations({force=false}={}) {
  return cachedRead(RECOMMENDATIONS_CACHE,async()=>{
    const d=await readDocument('recommendations');if(d?.version!=='editorial-watch-v2')return null;
    return {ranked:d.ranked,popular:d.popular,monthlyPopular:d.monthlyPopular,newWorks:d.newWorks,youtubeStats:validYoutubeSnapshot(d.youtubeStats),verticalVideos:verticalVideoIds(d.verticalVideos)};
  },{ttl:RECOMMENDATIONS_TTL,force,validate:d=>{
    if(d===null)return null;if(!d||typeof d!=='object')throw Error('Invalid recommendations');
    const ids=(key,max)=>(Array.isArray(d[key])?d[key]:[]).filter(x=>typeof x==='string'&&/^[a-z0-9][a-z0-9-]{0,79}$/.test(x)).slice(0,max);
    return {ranked:ids('ranked',100),popular:ids('popular',10),popularSource:'watch',monthlyPopular:ids('monthlyPopular',10),newWorks:ids('newWorks',10),youtubeStats:validYoutubeSnapshot(d.youtubeStats),verticalVideos:verticalVideoIds(d.verticalVideos)};
  }});
}

// The public totals of one work: no account, one small read. Null while nobody has rated it.
export function readWorkRating(id){
 if(!PUBLIC_PROJECT)return Promise.reject(Error('공개 평점 연결 없음'));
 return fetchDocument(PUBLIC_PROJECT,id,{collection:'flixWorkRatings'});
}

// Approved photos never change under the same id, so each is read once per visit.
const castPhotos=new Map();
export function readCastPhotos(id){
 if(!PUBLIC_PROJECT||!photoId(id))return Promise.resolve([]);
 if(!castPhotos.has(id))castPhotos.set(id,fetchDocument(PUBLIC_PROJECT,id,{collection:'flixStudioPhotos'}).then(d=>Array.isArray(d?.photos)?d.photos:[]).catch(error=>{castPhotos.delete(id);throw error}));
 return castPhotos.get(id);
}

export function readGenreSettings({force=false}={}){
 return cachedRead('sosoking.flix.genre-settings.v1',async()=>savedJson(await readDocument('genreSettings')),{ttl:CATALOG_TTL,force,validate:validateGenreSettings});
}

export async function watchGenreSettings(onChange){
 return (await client()).watchDocument('genreSettings',data=>{try{onChange(validateGenreSettings(savedJson(data)))}catch{}});
}

export async function readFreshGenreCatalog(){const value=savedJson(await readDocument('catalog'));return value?validateCatalog(value):null}
