export const validRightsChannel=id=>typeof id==='string'&&/^UC[A-Za-z0-9_-]{22}$/.test(id);
const norm=s=>String(s||'').normalize('NFKC').trim().toLocaleLowerCase('ko');
export function searchRightsChannels(items,input){
 const q=norm(input);if(!q)return [];
 const groups=new Map();
 for(const w of items||[]){
  if(w.hidden||!validRightsChannel(w.sourceChannelId)||!w.creator)continue;
  const id=w.sourceChannelId,row=groups.get(id)||{id,name:w.creator,works:[],names:new Set()};
  row.names.add(w.creator);row.works.push(w.displayTitle||w.title);groups.set(id,row);
 }
 return [...groups.values()].filter(r=>[...r.names,r.id].some(n=>norm(n).includes(q))).sort((a,b)=>Number(norm(b.name)===q)-Number(norm(a.name)===q)||a.name.localeCompare(b.name,'ko')||a.id.localeCompare(b.id)).map(({id,name,works})=>({id,name,works})).slice(0,50);
}
