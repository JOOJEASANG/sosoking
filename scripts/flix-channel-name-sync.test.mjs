import {test} from 'node:test';
import assert from 'node:assert/strict';
import {channelRenamePlan,channelNamePatches} from './flix-channel-name-sync.mjs';
const a='UC'+'a'.repeat(22),b='UC'+'b'.repeat(22);
const meta=(channelId,creator,verifiedPublic=true)=>({channelId,creator,verifiedPublic});
test('rename all works of the same immutable channel including hidden ones without changing work identity',()=>{
 const items=[{id:'first',sourceChannelId:a,creator:'Old',episodes:[{videoId:'aaaaaaaaaaa'}]},{id:'hidden',sourceChannelId:a,creator:'Old',hidden:true},{id:'other',sourceChannelId:b,creator:'Old'},{id:'legacy',creator:'Old'}];
 const r=channelRenamePlan(items,new Map([['aaaaaaaaaaa',meta(a,'New')]]));
 assert.deepEqual([...r.names],[[a,'New']]);assert.deepEqual(r.items,[{...items[0],creator:'New'},{...items[1],creator:'New'},items[2],items[3]]);
 assert.strictEqual(r.items[0].episodes,items[0].episodes);assert.equal(items[0].creator,'Old');
 assert.equal(channelRenamePlan(r.items,new Map([['v',meta(a,'New')]])).names.size,0);
});
test('reject ambiguous or unverified channel names and unrelated IDs',()=>{
 const items=[{id:'a',sourceChannelId:a,creator:'Old'}];
 for(const values of [[meta(a,'New',false)],[meta(b,'New')],[meta(a,'')],[meta(a,'One'),meta(a,'Two')],[meta(a,'x'.repeat(121))]]){
  const r=channelRenamePlan(items,new Map(values.map((v,i)=>[i,v])));assert.equal(r.names.size,0);assert.strictEqual(r.items[0],items[0]);
 }
});
test('patch only existing matching channel, role and public catalog name; preserve custom profile and consent evidence',async()=>{
 const pid='12345678-1234-1234-1234-123456789abc',rows=new Map([['flixCreatorChannels/'+a,{name:'Old',ownerUid:'uid',url:'https://www.youtube.com/channel/'+a}],['flixCreatorRoles/uid',{name:'Old',channelId:a,enabled:true}],['flixCreatorReviews/uid',{approved:true,publicId:pid}],['flixCreatorPublic/'+pid,{name:'Custom studio title',catalogName:'Old',sourceChannelId:a}],['flixCreatorConsent/'+a,{name:'Old',state:'agreed'}]]);
 const reads=[],db={doc:path=>({path})},tx={get:async ref=>{reads.push(ref.path);return {exists:rows.has(ref.path),data:()=>rows.get(ref.path)}}};
 const patches=await channelNamePatches(db,tx,new Map([[a,'New'],[b,'Unregistered']]));
 assert.deepEqual(patches.map(([ref,patch])=>[ref.path,patch]),[['flixCreatorChannels/'+a,{name:'New'}],['flixCreatorRoles/uid',{name:'New'}],['flixCreatorPublic/'+pid,{catalogName:'New'}]]);
 assert.equal(reads.includes('flixCreatorConsent/'+a),false);
 rows.set('flixCreatorRoles/uid',{name:'Old',channelId:b});const mismatch=await channelNamePatches(db,tx,new Map([[a,'New']]));
 assert.deepEqual(mismatch.map(([ref])=>ref.path),['flixCreatorChannels/'+a]);
});
