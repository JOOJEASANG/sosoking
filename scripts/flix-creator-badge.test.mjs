import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {creatorBadge} from './flix-creator-badge.mjs';

test('the creator badge comes only from an approval that is in use',()=>{
 assert.deepEqual(creatorBadge({name:' 묵화서원 ',enabled:true,channelId:'UC'+'a'.repeat(22)}),{name:'묵화서원'});
 for(const role of [undefined,null,{},{name:'이름'},{name:'이름',enabled:false},{name:'이름',enabled:'true'},{name:'',enabled:true},{name:7,enabled:true}])assert.equal(creatorBadge(role),null);
});
test('members cannot make themselves creators',()=>{
 const rules=fs.readFileSync(new URL('../firestore.rules',import.meta.url),'utf8'),block=rules.slice(rules.indexOf('match /flixCreatorRoles/{uid}')).split('\n  }')[0];
 assert.match(block,/allow create,update: if flixAdmin\(\)/);assert.match(block,/allow delete: if false/);assert.equal((block.match(/allow /g)||[]).length,4);
});
