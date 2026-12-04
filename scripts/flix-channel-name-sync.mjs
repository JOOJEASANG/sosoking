const validChannel=id=>typeof id==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(id);
const cleanName=name=>typeof name==='string'?name.trim(): '';
// Trust verified video metadata and immutable channel IDs, never name similarity.
export function channelRenamePlan(items,metadata,max=20){
 const known=new Set(items.map(w=>w.sourceChannelId).filter(validChannel)),names=new Map(),ambiguous=new Set();
 for(const c of metadata.values()){
  const name=cleanName(c.creator),id=c.channelId;
  if(c.verifiedPublic!==true||!known.has(id)||!name||name.length>120)continue;
  if(names.has(id)&&names.get(id)!==name)ambiguous.add(id);
  else names.set(id,name);
 }
 const changed=new Map();
 for(const w of items){
  const id=w.sourceChannelId,name=names.get(id);
  if(name&&!ambiguous.has(id)&&w.creator!==name&&(changed.has(id)||changed.size<max))changed.set(id,name);
 }
 return {names:changed,items:items.map(w=>changed.has(w.sourceChannelId)&&w.creator!==changed.get(w.sourceChannelId)?{...w,creator:changed.get(w.sourceChannelId)}:w)};
}
// Read all documents before any transaction writes; only touch existing channel/role/profile links.
// Historical approval and contact records remain unchanged.
export async function channelNamePatches(db,tx,names){
 const patches=[];
 for(const [id,name] of names){
  const ref=db.doc('flixCreatorChannels/'+id),snap=await tx.get(ref);
  if(!snap.exists)continue;
  const d=snap.data();
  if(d.name!==name)patches.push([ref,{name}]);
  if(typeof d.ownerUid!=='string'||!d.ownerUid||d.ownerUid.includes('/'))continue;
  const roleRef=db.doc('flixCreatorRoles/'+d.ownerUid),reviewRef=db.doc('flixCreatorReviews/'+d.ownerUid);
  const [role,review]=await Promise.all([tx.get(roleRef),tx.get(reviewRef)]);
  if(!role.exists||role.data().channelId!==id)continue;
  if(role.data().name!==name)patches.push([roleRef,{name}]);
  const r=review.data();
  if(r?.approved!==true||typeof r.publicId!=='string'||!/^[a-f0-9-]{36}$/.test(r.publicId))continue;
  const publicRef=db.doc('flixCreatorPublic/'+r.publicId),profile=await tx.get(publicRef);
  if(profile.exists&&profile.data().sourceChannelId===id&&profile.data().catalogName!==name)patches.push([publicRef,{catalogName:name}]);
 }
 return patches;
}
