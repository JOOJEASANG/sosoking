// Photos of characters stay only while a request is open or a work introduction uses them.
const day=86400000;
// A public photo is first marked when nothing uses it and removed a day later at the earliest, so the
// operator's undo keeps working however long the photo had been public. Withdrawn consent removes it at once.
export function photoStep(photo,{ticket,used,withdrawn,now}){
 if(!photo.public)return ['pending','reviewing'].includes(ticket?.state)?'keep':'delete';
 if(withdrawn.has(photo.id))return 'delete';
 if(used.has(photo.id))return photo.unusedAt?'unmark':'keep';
 return !photo.unusedAt?'mark':now-photo.unusedAt>=day?'delete':'keep';
}
export async function removeUnusedPhotos(db,now=Date.now(),size=300){
 let deleted=0,cursor=null,used=null;const withdrawn=new Set();
 for(;;){
  let q=db.collection('flixStudioPhotos').orderBy('__name__').select('public','unusedAt').limit(size);
  if(cursor)q=q.startAfter(cursor);
  const page=await q.get();if(page.empty)break;
  if(!used){
   const catalog=await db.doc('flixPublic/catalog').get();
   if(!catalog.exists)throw Error('Operating catalogue missing');
   const works=JSON.parse(catalog.data().json).filter(w=>w.creatorStory?.photos),left=new Set();
   // A hidden work keeps its photos unless the channel withdrew its consent.
   for(const channel of new Set(works.filter(w=>w.hidden).map(w=>w.sourceChannelId).filter(Boolean)))
    if((await db.doc('flixCreatorConsent/'+channel).get()).data()?.state==='withdrawn')left.add(channel);
   used=new Set();
   for(const w of works)(w.hidden&&left.has(w.sourceChannelId)?withdrawn:used).add(w.creatorStory.photos);
  }
  for(const snap of page.docs){
   const d=snap.data(),photo={id:snap.id,public:d.public===true,unusedAt:d.unusedAt||0};
   const ticket=photo.public?null:(await db.doc('flixStudioRequests/'+snap.id).get()).data();
   const step=photoStep(photo,{ticket,used,withdrawn,now}),unchanged={lastUpdateTime:snap.updateTime};
   if(step==='keep')continue;
   // A request published in the meantime changes the document; the step is then refused and waits for the next run.
   try{
    if(step==='delete'){await snap.ref.delete(unchanged);deleted++}
    else await snap.ref.update({unusedAt:step==='mark'?now:0},unchanged);
   }catch(e){if(e.code!==9&&e.code!==5)throw e}
  }
  cursor=page.docs.at(-1);if(page.size<size)break;
 }
 return deleted;
}
