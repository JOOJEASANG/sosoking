import {test} from 'node:test';
import assert from 'node:assert/strict';
import {coverflowPositions} from '../public/flix/budget-coverflow.js';
test('coverflow distinct slots and circular index',()=>{
 assert.deepEqual(coverflowPositions(0,0),[]);
 assert.deepEqual(coverflowPositions(1,0),['center']);
 assert.deepEqual(coverflowPositions(2,0),['center','right']);
 assert.deepEqual(coverflowPositions(3,0),['center','right','left']);
 assert.deepEqual(coverflowPositions(4,0),['center','right','far-right','left']);
 assert.deepEqual(coverflowPositions(6,0),['center','right','far-right','off','far-left','left']);
 for(let count=1;count<=6;count++)for(let i=-count;i<=count;i++){
  const slots=coverflowPositions(count,i),active=slots.filter(s=>s!=='off');
  assert.equal(active.length,Math.min(5,count));assert.equal(new Set(active).size,active.length);
  assert.equal(slots[((i%count)+count)%count],'center');
 }
});
