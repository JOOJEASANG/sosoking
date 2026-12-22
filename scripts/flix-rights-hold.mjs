import {validateCatalog} from './flix-catalog-validation.mjs';
import {rightsIntakePolicy} from './flix-moderation.mjs';
import {dayOf} from './flix-stats-core.mjs';
// A temporary hold is reversible: it never adds originals to the exclusion list
// and never records a creator decision. Anything over a limit waits for the administrator.
export const HOLD_LIMITS={perReport:8,perDay:12,reportsPerRun:20,lookbackDays:3};
export const holdReasons={
 'not-listed':'공개 목록에서 대상 작품을 찾지 못했습니다.',
 'already-hidden':'대상 작품이 이미 숨겨져 있어 추가로 숨기지 않았습니다.',
 consented:'소개 동의가 확인된 채널이라 자동으로 숨기지 않았습니다.',
 repeated:'이전 신고 후 다시 공개한 작품이라 자동으로 숨기지 않았습니다.',
 limit:'자동 숨김 한도를 넘어 숨기지 않았습니다.'
};
const matches=(w,row)=>row.channelId?w.sourceChannelId===row.channelId:w.episodes.some(e=>e.videoId===row.videoId);
const heldKeys=hold=>[...(hold?.works||[]),...(hold?.compilations||[]).map(c=>c.work+'/'+c.videoId)];

/** Visible targets of one report: whole works, or a single alternate compilation. */
export function rightsTargets(items,row){
 rightsIntakePolicy(row);
 const listed=items.filter(w=>matches(w,row)||(row.videoId&&(w.compilations||[]).some(c=>c.videoId===row.videoId)));
 const works=[],compilations=[];
 for(const w of listed){
  if(w.hidden)continue;
  if(matches(w,row))works.push(w.id);
  else if((w.compilations||[]).some(c=>c.videoId===row.videoId&&!c.hidden))compilations.push({work:w.id,videoId:row.videoId});
 }
 return {listed:listed.length>0,works,compilations,channels:[...new Set(listed.filter(w=>!w.hidden).map(w=>w.sourceChannelId).filter(Boolean))]};
}
function setHidden(items,hold,hidden){
 const works=new Set(hold.works||[]),alternates=new Set((hold.compilations||[]).map(c=>c.work+'/'+c.videoId));
 const mark=x=>{if(!!x.hidden===hidden)return x;const {hidden:_,...rest}=x;return hidden?{...rest,hidden:true}:rest};
 return items.map(w=>{
  const next=works.has(w.id)?mark(w):w;
  if(!(next.compilations||[]).some(c=>alternates.has(w.id+'/'+c.videoId)))return next;
  return {...next,compilations:next.compilations.map(c=>alternates.has(w.id+'/'+c.videoId)?mark(c):c)};
 });
}
/** Decide one report. `history` holds every earlier automatic hold still on record. */
export function planRightsHold(items,row,{history=[],consented=new Set(),today=dayOf()}={}){
 const target=rightsTargets(items,row),keys=heldKeys(target),review=reason=>({items,hold:{state:'review',reason,day:today}});
 if(!target.listed)return review('not-listed');
 if(!keys.length)return review('already-hidden');
 if(target.channels.some(c=>consented.has(c)))return review('consented');
 const before=new Set(history.flatMap(heldKeys));
 if(keys.some(k=>before.has(k)))return review('repeated');
 const used=history.filter(h=>h.day===today).reduce((n,h)=>n+heldKeys(h).length,0);
 if(keys.length>HOLD_LIMITS.perReport||used+keys.length>HOLD_LIMITS.perDay)return review('limit');
 const hold={state:'held',day:today,works:target.works,compilations:target.compilations};
 return {items:setHidden(items,hold,true),hold};
}
/** Undo exactly what this hold hid; works hidden for any other reason are not listed in it. */
export function releaseRightsHold(items,hold){
 if(hold?.state!=='held')throw Error('임시 숨김 기록이 없습니다.');
 return setHidden(items,hold,false);
}
export function sharesHold(hold,items,row){
 const ids=new Set([...(hold?.works||[]),...(hold?.compilations||[]).map(c=>c.work)]);
 return items.some(w=>ids.has(w.id)&&(matches(w,row)||(row.videoId&&(w.compilations||[]).some(c=>c.videoId===row.videoId))));
}
const agreed=(account,manual)=>!['declined','withdrawn'].includes(manual?.state)&&account?.state!=='withdrawn'&&(account?.state==='agreed'||['agreed','agreedPromo'].includes(manual?.state));

/** Runs in the existing scheduled worker. With no new report it reads no catalogue and writes nothing. */
export async function processRightsReports(db,timestamp,now=Date.now()){
 const today=dayOf(now),col=db.collection('flixSubmissions');
 const days=Array.from({length:HOLD_LIMITS.lookbackDays},(_,i)=>today-i);
 const pending=await col.where('kind','==','report_rights').where('status','==','pending').where('day','in',days).limit(100).get();
 const fresh=pending.docs.filter(d=>!d.data().hold).slice(0,HOLD_LIMITS.reportsPerRun);
 if(!fresh.length)return {held:0,review:0};
 const past=(await col.where('hold.state','==','held').limit(500).get()).docs.map(d=>d.data().hold);
 return db.runTransaction(async tx=>{
  const cat=db.doc('flixPublic/catalog'),[snap,...rows]=await Promise.all([tx.get(cat),...fresh.map(d=>tx.get(d.ref))]);
  if(!snap.exists)throw Error('Operating catalogue missing');
  const data=snap.data(),before=validateCatalog(JSON.parse(data.json)),reports=[];
  for(const d of rows){
   const row=d.data();if(!d.exists||row.status!=='pending'||row.hold)continue;
   try{if(rightsIntakePolicy(row))reports.push({ref:d.ref,row})}catch{/* malformed intake stays for the administrator */}
  }
  reports.sort((a,b)=>(a.row.createdAt?.toMillis?.()||0)-(b.row.createdAt?.toMillis?.()||0));
  const channels=[...new Set(reports.flatMap(r=>rightsTargets(before,r.row).channels))];
  const consented=new Set((await Promise.all(channels.map(async c=>{
   const [account,manual]=await Promise.all([tx.get(db.doc('flixCreatorConsent/'+c)),tx.get(db.doc('flixCreatorOutreach/'+c))]);
   return agreed(account.data(),manual.data())?c:null;
  }))).filter(Boolean));
  const history=[...past],result={held:0,review:0};let items=before;
  for(const r of reports){
   const plan=planRightsHold(items,r.row,{history,consented,today});items=plan.items;r.hold=plan.hold;
   if(plan.hold.state==='held'){history.push(plan.hold);result.held++}else result.review++;
  }
  if(result.held){
   const json=JSON.stringify(validateCatalog(items));if(Buffer.byteLength(json)>700000)throw Error('Catalogue size limit');
   const revision=data.revision+1;
   tx.set(db.doc('flixOperations/v'+revision),{revision,json:data.json,createdAt:timestamp(),owner:'worker',kind:'rights'});
   tx.set(cat,{json,revision,updatedAt:timestamp()});
   tx.set(db.doc('flixAutomation/catalogSignal'),{revision,updatedAt:timestamp()});
  }
  for(const r of reports)tx.set(r.ref,{hold:r.hold,updatedAt:timestamp()},{merge:true});
  return result;
 });
}
