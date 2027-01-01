// Photos of characters stay only while a request is open or a work introduction uses them.
// A day of grace keeps the operator's undo working.
export const unusedPhoto=(photo,ticket,used,now,day=86400000)=>photo.public
 ?!used.has(photo.id)&&now-photo.updatedAt>=day
 :!['pending','reviewing'].includes(ticket?.state);
export async function removeUnusedPhotos(db,now=Date.now()){
 const page=await db.collection('flixStudioPhotos').select('public').limit(500).get();
 if(page.empty)return 0;
 const catalog=await db.doc('flixPublic/catalog').get();
 if(!catalog.exists)throw Error('Operating catalogue missing');
 const withPhotos=JSON.parse(catalog.data().json).filter(w=>w.creatorStory?.photos),withdrawn=new Set();
 // A hidden work keeps its photos unless the channel withdrew its consent.
 for(const channel of new Set(withPhotos.filter(w=>w.hidden).map(w=>w.sourceChannelId).filter(Boolean)))
  if((await db.doc('flixCreatorConsent/'+channel).get()).data()?.state==='withdrawn')withdrawn.add(channel);
 const used=new Set(withPhotos.filter(w=>!(w.hidden&&withdrawn.has(w.sourceChannelId))).map(w=>w.creatorStory.photos));
 let deleted=0;
 for(const snap of page.docs){
  const photo={id:snap.id,public:snap.data().public===true,updatedAt:snap.updateTime.toMillis()};
  const ticket=photo.public?null:(await db.doc('flixStudioRequests/'+snap.id).get()).data();
  if(!unusedPhoto(photo,ticket,used,now))continue;
  // A request published in the meantime changes the document, so this delete is then refused.
  await snap.ref.delete({lastUpdateTime:snap.updateTime}).then(()=>deleted++,e=>{if(e.code!==9)throw e});
 }
 return deleted;
}
