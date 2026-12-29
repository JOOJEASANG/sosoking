import test from 'node:test';
import assert from 'node:assert/strict';
import {mountLeave} from './flix-creator-leave.mjs';

function page(answer){
 const make=tag=>({tag,children:[],attributes:{},append(...n){this.children.push(...n)},setAttribute(k,v){this.attributes[k]=v}});
 globalThis.document={createElement:make};globalThis.confirm=()=>answer;return make('main');
}
const button=box=>box.children.find(n=>n.tag==='button'),alert=box=>box.children.find(n=>n.attributes?.role==='alert');

test('leaving asks once, does nothing when declined and explains a failure',async()=>{
 let calls=0;
 let box=mountLeave(page(false),{leave:async()=>{calls++}});await button(box).onclick();assert.equal(calls,0);assert.equal(button(box).disabled,false);
 box=mountLeave(page(true),{leave:async()=>{calls++}});await button(box).onclick();await button(box).onclick();assert.equal(calls,1,'a second press is ignored');
 box=mountLeave(page(true),{leave:async()=>{throw Object.assign(Error('raw'),{code:'permission-denied'})}});await button(box).onclick();
 assert.match(alert(box).textContent,/다시 로그인/);assert.equal(button(box).disabled,false);
 assert.equal(button(mountLeave(page(true),{preview:true})).disabled,true);
});
