// Hosting snapshots must not expose unpublished works or compilations.
export function publicCatalogSnapshot(items) {
  return items.filter(w=>w.hidden!==true).map(w=>({...w,...(Array.isArray(w.compilations)?{compilations:w.compilations.filter(c=>c.hidden!==true)}:{})}));
}
// Detect old original links even if the work itself is still published.
export function detailSourceSignature(work) {
  return JSON.stringify([work.episodes.map(e=>[e.number,e.videoId,e.start??0,e.end??null,e.externalOnly===true]),(work.compilations||[]).filter(c=>!c.hidden).map(c=>c.videoId)]);
}
export function isCurrentDetail(work,signature) {
  return !!work && work.hidden!==true && detailSourceSignature(work)===signature;
}
