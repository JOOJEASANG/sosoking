// The public lists are requested while the screen's code is still loading; flix.js picks up the same answers.
const cloud=import('/cloud-catalog.js');
const first=read=>cloud.then(read).catch(()=>{});
export const firstCatalog=first(m=>m.readPublicCatalog());
export const firstRecommendations=first(m=>m.readRecommendations());
export const firstGenreSettings=first(m=>m.readGenreSettings?.());
