export const episodeFingerprint=e=>e.videoId+':'+(e.start||0)+':'+(e.end||'');

// Hosting snapshots must not expose unpublished works or compilations.
export function publicCatalogSnapshot(items) {
  return items.filter(w=>w.hidden!==true).map(w=>({...w,...(Array.isArray(w.compilations)?{compilations:w.compilations.filter(c=>c.hidden!==true)}:{})}));
}
// Detect old original links even if the work itself is still published.
export function detailSourceSignature(work) {
  return JSON.stringify([work.episodes.map(e=>[e.number,e.videoId,e.start??0,e.end??null,e.externalOnly===true,...(e.sourceNumber!==undefined?[e.sourceNumber]:[])]),(work.compilations||[]).filter(c=>!c.hidden).map(c=>c.videoId)]);
}
export function isCurrentDetail(work,signature) {
  return !!work && work.hidden!==true && detailSourceSignature(work)===signature;
}

// Match only the requested episode so new later episodes do not invalidate earlier pages.
export function episodeSourceSignature(e){return JSON.stringify([e.number,e.videoId,e.start??0,e.end??null,e.externalOnly===true,...(e.sourceNumber!==undefined?[e.sourceNumber]:[])])}
export function isCurrentEpisode(work,number,signature){const e=work?.episodes?.find(e=>e.number===number);return !!work&&!work.hidden&&!!e&&episodeSourceSignature(e)===signature}
