import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root=path.resolve('dist-public');
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const manifest=JSON.parse(read('manifest.webmanifest'));
assert.equal(manifest.id,'/');
assert.equal(manifest.start_url,'/');
assert.equal(manifest.scope,'/');
assert.equal(manifest.display,'standalone');
assert.equal(manifest.name,'소소킹 AI영상 플레이어');
assert.equal(manifest.lang,'ko');
assert.ok(manifest.icons.some(icon=>icon.sizes==='192x192'&&icon.purpose==='any'));
assert.ok(manifest.icons.some(icon=>icon.sizes==='512x512'&&icon.purpose==='any'));
assert.ok(manifest.icons.some(icon=>icon.sizes==='512x512'&&icon.purpose==='maskable'));
for(const icon of [...manifest.icons,{src:'/icons/ai-brand-32.png',sizes:'32x32'},{src:'/icons/ai-brand-180.png',sizes:'180x180'}]){
 const url=new URL(icon.src,'https://sosoking.co.kr');
 assert.equal(url.origin,'https://sosoking.co.kr');
 const binary=fs.readFileSync(path.join(root,url.pathname));
 const [width,height]=icon.sizes.split('x').map(Number);
 assert.equal(binary.subarray(0,8).toString('hex'),'89504e470d0a1a0a',icon.src);
 assert.equal(binary.readUInt32BE(16),width,icon.src);
 assert.equal(binary.readUInt32BE(20),height,icon.src);
}
const html=read('index.html');
assert.match(html,/<link\b[^>]*rel="manifest"[^>]*href="\/manifest\.webmanifest(?:\?[^\"]*)?"/);
assert.match(html,/<link\b[^>]*rel="apple-touch-icon"[^>]*href="\/icons\/ai-brand-180\.png"/);
assert.match(html,/<script\b[^>]*src="\/viewer-entry\.js(?:\?[^\"]*)?"/);
assert.match(read('register-sw.js'),/serviceWorker\.register\('\/sw\.js'\)/);
// The current app deliberately drops legacy caches rather than serving stale
// offline catalogs or authentication responses through a fetch handler.
assert.match(read('sw.js'),/caches\.delete/);
assert.doesNotMatch(read('sw.js'),/addEventListener\(['"]fetch['"]/);
for(const retired of ['daily.html','community.html','event.html','js/life.js','old-phone.html','election.html','ferry.html','orders.html','settlement.html','memories.html','tools.html','my.html','data/local-ferry.json'])assert.ok(!fs.existsSync(path.join(root,retired)),retired);
assert.equal(read('admin/validation.js'),fs.readFileSync('scripts/flix-catalog-validation.mjs','utf8'),'Published editor must use the public catalog validator');
console.log('AI video PWA and release asset verification passed');
