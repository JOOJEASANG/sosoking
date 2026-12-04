import {test} from 'node:test';
import assert from 'node:assert/strict';
import {searchRightsChannels} from '../public/flix/rights-channel-search.js';
import {suspendRightsChannel} from './flix-moderation.mjs';
const a='UC'+'a'.repeat(22),b='UC'+'b'.repeat(22),w=(id,sourceChannelId,creator,videoId,hidden=false)=>({id,sourceChannelId,creator,title:id,hidden,episodes:[{videoId}]});
const items=[w('one',a,'Studio A','aaaaaaaaaaa'),w('two',a,'Studio A','bbbbbbbbbbb'),w('other',b,'Studio A','ccccccccccc'),w('hidden',a,'Studio A','ddddddddddd',true),w('legacy',undefined,'Studio A','eeeeeeeeeee')];
test('channel search groups verified IDs and keeps same-name creators separate',()=>{const rows=searchRightsChannels(items,'studio a');assert.equal(rows.length,2);assert.deepEqual(rows[0],{id:a,name:'Studio A',works:['one','two']});assert.equal(rows[1].id,b);assert.equal(searchRightsChannels(items,b).length,1);assert.equal(searchRightsChannels(items,'').length,0);assert.equal(searchRightsChannels(items,'missing').length,0)});
test('approved request hides only matching channel and blocks existing originals including hidden works',()=>{const p=suspendRightsChannel(items,a);assert.deepEqual(p.affected,['one','two','hidden']);assert.ok(p.items[0].hidden&&p.items[1].hidden&&p.items[3].hidden);assert.strictEqual(p.items[2],items[2]);assert.strictEqual(p.items[4],items[4]);assert.deepEqual(p.settings.excluded.sort(),['aaaaaaaaaaa','bbbbbbbbbbb','ddddddddddd']);assert.throws(()=>suspendRightsChannel(items,'UC'+'z'.repeat(22)),/찾을 수 없습니다/)});
