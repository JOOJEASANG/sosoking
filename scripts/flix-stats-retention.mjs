// Rights notices stay until an administrator reviews or declines them.
export const pendingRights=row=>row?.kind==='report_rights'&&row.status==='pending';
export async function removeExpired(db,name,cutoff,{keep=()=>false,batches=20,size=400}={}){
 let deleted=0,kept=0,cursor=null,more=false;
 for(let i=0;i<batches;i++){
  let q=db.collection(name).where('day','<',cutoff).orderBy('day').limit(size);
  // Kept rows remain in the result set, so continue after them instead of reading them again.
  if(cursor)q=q.startAfter(cursor);
  const page=await q.get();more=page.size===size;
  if(page.empty)break;
  const expired=page.docs.filter(d=>!keep(d.data()));
  if(expired.length){const batch=db.batch();for(const d of expired)batch.delete(d.ref);await batch.commit();}
  deleted+=expired.length;kept+=page.size-expired.length;cursor=page.docs.at(-1);
  if(!more)break;
 }
 return {deleted,kept,more};
}
