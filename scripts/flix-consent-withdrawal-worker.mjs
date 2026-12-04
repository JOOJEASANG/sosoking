import {validateCatalog} from './flix-catalog-validation.mjs';
import {channelSuspension} from '../public/flix/creator-studio/channel-consent.js';
// Only pending, verified creator decisions; no YouTube calls, no catalogue read while idle.
export async function processConsentWithdrawals(db,timestamp){
 const pending=await db.collection('flixCreatorConsent').where('state','==','withdrawn').where('processedAt','==',null).limit(20).get();
 if(!pending.docs.length)return 0;
 return db.runTransaction(async tx=>{
  const current=await Promise.all(pending.docs.map(d=>tx.get(d.ref)));
  const active=current.filter(d=>d.exists&&d.data().state==='withdrawn'&&d.data().processedAt===null&&/^UC[A-Za-z0-9_-]{22}$/.test(d.id)&&d.data().channelId===d.id);
  if(!active.length)return 0;
  const cat=db.doc('flixPublic/catalog'),snap=await tx.get(cat);
  if(!snap.exists)throw Error('Operating catalogue missing');
  const data=snap.data(),before=validateCatalog(JSON.parse(data.json));
  const after=validateCatalog(active.reduce((items,d)=>channelSuspension(items,d.id),before));
  if(JSON.stringify(before)!==JSON.stringify(after)){
   const json=JSON.stringify(after);if(Buffer.byteLength(json)>700000)throw Error('Catalogue size limit');
   const revision=data.revision+1;tx.set(cat,{json,revision,updatedAt:timestamp()});tx.set(db.doc('flixAutomation/catalogSignal'),{revision,updatedAt:timestamp()});
  }
  for(const d of active)tx.set(d.ref,{processedAt:timestamp()},{merge:true});
  return active.length;
 });
}
