import {validateCatalog} from './flix-catalog-validation.mjs';
import {rankWorks} from './flix-recommendations.mjs';

// A one-time, recoverable editorial reset. Never repeat on subsequent deployments.
export async function resetCatalogOnce(db, fallback, timestamp){
 const catalog=db.doc('flixPublic/catalog');
 const archive=db.doc('flixSeedImports/2026-12-01-editorial-reset-v1');
 const legacySeed=db.doc('flixSeedImports/2026-11-26-initial-expansion');
 const recommendations=db.doc('flixPublic/recommendations');
 return db.runTransaction(async tx=>{
  const done=await tx.get(archive);
  if(done.exists)return {applied:false};
  const [snap,seed]=await Promise.all([tx.get(catalog),tx.get(legacySeed)]);
  const data=snap.data(),items=validateCatalog(data?JSON.parse(data.json):fallback);
  const json=data?data.json:JSON.stringify(items);
  if(Buffer.byteLength(json)>700000)throw Error('Catalog archive exceeds safe limit');
  const revision=(data?.revision||0)+1;
  tx.set(archive,{json,originalRevision:data?.revision||0,originalCloudExists:snap.exists,workCount:items.length,episodeCount:items.reduce((n,w)=>n+w.episodes.length,0),createdAt:timestamp()});
  tx.set(catalog,{json:'[]',revision,updatedAt:timestamp()});
  tx.set(recommendations,{...rankWorks([]),updatedAt:timestamp()});
  if(!seed.exists)tx.set(legacySeed,{importedAt:timestamp(),mode:'retired-by-editorial-reset',added:0});
  return {applied:true,works:items.length,revision};
 });
}
