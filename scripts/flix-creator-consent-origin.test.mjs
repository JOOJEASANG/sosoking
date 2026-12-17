import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../server/creator-consent-server.mjs',import.meta.url),'utf8');
test('creator consent exact origin allowlist includes current hosting target and retains existing origins',()=>{
 const match=source.match(/origins=new Set\(\[([^\]]*)\]\)/);
 assert.ok(match);
 const origins=new Set([...match[1].matchAll(/'([^']+)'/g)].map(m=>m[1]));
 const site=JSON.parse(readFileSync(new URL('../firebase.json',import.meta.url),'utf8')).hosting.target;
 assert.ok(origins.has('https://'+site+'.web.app'));
 for(const origin of ['https://sosoking.co.kr','https://www.sosoking.co.kr','https://sosoking-481e6.web.app','https://sosoking-481e6.firebaseapp.com'])assert.ok(origins.has(origin));
 assert.ok(!origins.has('*'));
 assert.ok(!origins.has('https://'+site+'.web.app.evil.example'));
 assert.ok(source.includes("!origins.has(origin)"));
});
