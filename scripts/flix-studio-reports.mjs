import {dayOf,dayLabel} from './flix-stats-core.mjs';
import {reactions} from '../public/flix/creator-stories.js';

const minimum=5,cap=5000;
// Fixed Monday–Sunday windows prevent exposing individuals through daily rolling differences.
export const weekStart=day=>day-((day+3)%7)-7;
function tally(rows,start){
 const seconds=new Array(7).fill(0),daily=seconds.map(()=>new Set()),uids=new Set();
 for(const row of rows){
  const i=row.day-start;
  if(i<0||i>=7)continue;
  uids.add(row.uid);daily[i].add(row.uid);seconds[i]+=row.watchSeconds;
 }
 if(uids.size<minimum)return null;
 return {count:uids.size,seconds:seconds.reduce((a,n)=>a+n,0),days:daily.every(day=>day.size>=minimum)?seconds:[]};
}
// One row is one browser, target and day. Hidden until five different browsers moved in the week.
function moves(rows,target,start){
 const list=rows.filter(r=>r.target===target&&r.uid&&r.day>=start&&r.day<start+7);
 return new Set(list.map(r=>r.uid)).size<minimum?null:new Set(list.map(r=>r.uid+'_'+r.day)).size;
}
export function weeklyReports(works,views,answers,start,partial=false,visits=[]){
 const groups=new Map(),rows=new Map(),votes=new Map();
 for(const w of works){
  if(w.hidden||!/^UC[\w-]{22}$/.test(w.sourceChannelId))continue;
  if(!groups.has(w.sourceChannelId))groups.set(w.sourceChannelId,{start,range:dayLabel(start)+' ~ '+dayLabel(start+6),partial,rows:[]});
  rows.set(w.id,[]);votes.set(w.id,new Map());
 }
 if(partial)return groups;
 for(const row of views)if(row.uid&&Number.isInteger(row.day)&&Number.isInteger(row.watchSeconds)&&row.watchSeconds>0&&row.watchSeconds<=86400)rows.get(row.workId)?.push(row);
 for(const vote of answers)if(vote.uid&&vote.day>=start&&vote.day<start+7&&Object.hasOwn(reactions,vote.answer))votes.get(vote.workId)?.set(vote.uid,vote.answer);
 for(const w of works){
  if(!rows.has(w.id))continue;
  const list=rows.get(w.id),current=tally(list,start);
  const youtube=moves(visits,w.id,start);
  if(!current&&youtube===null)continue;
  const totals=Object.fromEntries(Object.keys(reactions).map(key=>[key,0]));
  const seen=new Set(list.filter(v=>v.day>=start&&v.day<start+7).map(v=>v.uid));
  let count=0;
  for(const [uid,key] of votes.get(w.id))if(seen.has(uid)){totals[key]++;count++}
  groups.get(w.sourceChannelId).rows.push({id:w.id,current,previous:tally(list,start-7),poll:count>=minimum?totals:null,youtube});
 }
 for(const [channel,group] of groups)group.channelVisits=moves(visits,channel,start);
 return groups;
}
export async function publishReports(db,now=Date.now()){
 const start=weekStart(dayOf(now)),marker=db.doc('flixAutomation/studioWeek');
 if((await marker.get()).data()?.start>=start)return;
 const snapshot=await db.doc('flixPublic/catalog').get(),data=snapshot.data();
 if(!data?.json)return;
 const channels=await db.collection('flixCreatorRoles').where('enabled','==',true).limit(401).get();
 if(channels.size>400)throw Error('Creator report channel limit');
 const allowed=new Set(channels.docs.map(d=>d.data().channelId));
 const works=JSON.parse(data.json).filter(w=>allowed.has(w.sourceChannelId)&&!w.hidden);
 if(!works.length)return;
 const read=(col,from)=>db.collection(col).where('day','>=',from).where('day','<',start+7).limit(cap+1).get();
 const [views,answers,visits]=await Promise.all([read('flixViewerWorkDays',start-7),read('flixViewerReactions',start),read('flixYoutubeVisits',start)]);
 const partial=[views,answers,visits].some(x=>x.size>cap);
 const reports=weeklyReports(works,views.docs.map(x=>x.data()),answers.docs.map(x=>x.data()),start,partial,visits.docs.map(x=>x.data()));
 await db.runTransaction(async tx=>{
  const [state,latest]=await Promise.all([tx.get(marker),tx.get(snapshot.ref)]);
  if(state.data()?.start>=start||latest.data()?.revision!==data.revision)return;
  for(const [channel,report] of reports)tx.set(db.doc('flixStudioReports/'+channel),report);
  tx.set(marker,{start,partial});
 });
}
