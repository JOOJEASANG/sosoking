import test from 'node:test';
import assert from 'node:assert/strict';
import {resetCatalogOnce} from './flix-editorial-reset.mjs';
import fs from 'node:fs';
const fixture=JSON.parse(fs.readFileSync(new URL('../public/flix/catalog.json',import.meta.url)));
const archive='flixSeedImports/2026-12-01-editorial-reset-v1',catalog='flixPublic/catalog',seed='flixSeedImports/2026-11-26-initial-expansion';
function fake(initial=[]){const docs=new Map(initial);return {docs,doc:p=>p,runTransaction:async fn=>{const writes=[];const result=await fn({get:async p=>({exists:docs.has(p),data:()=>docs.get(p)}),set:(p,v)=>writes.push([p,v])});for(const [p,v] of writes)docs.set(p,v);return result;}}}
test('archives original, empties public catalog and recommendations, prevents old seed and never repeats',async()=>{
 const json=JSON.stringify(fixture),db=fake([[catalog,{json,revision:8}],['members/one',{keep:true}]]);
 assert.equal((await resetCatalogOnce(db,[],()=>1)).applied,true);
 assert.equal(db.docs.get(archive).json,json);
 assert.deepEqual(db.docs.get(catalog),{json:'[]',revision:9,updatedAt:1});
 assert.deepEqual(db.docs.get('flixPublic/recommendations').ranked,[]);
 assert.equal(db.docs.get(seed).added,0);
 assert.deepEqual(db.docs.get('members/one'),{keep:true});
 db.docs.set(catalog,{json,revision:10});
 assert.equal((await resetCatalogOnce(db,[],()=>2)).applied,false);
 assert.equal(db.docs.get(catalog).revision,10);
});
test('archives static fallback if no cloud catalog exists',async()=>{
 const db=fake();await resetCatalogOnce(db,fixture,()=>1);
 assert.equal(db.docs.get(archive).originalCloudExists,false);
 assert.equal(db.docs.get(archive).workCount,fixture.length);
 assert.equal(db.docs.get(catalog).json,'[]');
});
