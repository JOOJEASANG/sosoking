// Circular, distinct visual slots; works with zero to six recommendations.
export function coverflowPositions(count,selected){
 if(!count)return [];
 const center=((selected%count)+count)%count;
 const positions=Array(count).fill('off');
 positions[center]='center';
 for(const [delta,slot] of [[1,'right'],[-1,'left'],[2,'far-right'],[-2,'far-left']]){
  const i=((center+delta)%count+count)%count;
  if(positions[i]==='off')positions[i]=slot;
 }
 return positions;
}
