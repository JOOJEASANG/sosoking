import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {Resvg} from '@resvg/resvg-js';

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
 // Decode the generated PNG and check all four corners, including the
 // original artwork's inner corners in the padded maskable icon.
 const svg='<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="'+width+'" height="'+height+'"><image width="'+width+'" height="'+height+'" xlink:href="data:image/png;base64,'+binary.toString('base64')+'"/></svg>';
 const pixels=new Resvg(svg).render().pixels;
 assert.equal(pixels.length,width*height*4,icon.src+' RGBA');
 const inset=icon.purpose==='maskable'?96:0,extent=width-inset*2;
 for(const [u,v] of [[0,0],[.1,.02],[.02,.1],[.05,.05]]){
  const x=inset+Math.floor(extent*u),y=inset+Math.floor(extent*v);
  for(const [xx,yy] of [[x,y],[width-1-x,y],[x,height-1-y],[width-1-x,height-1-y]]){
   const offset=(yy*width+xx)*4;
   assert.ok(pixels[offset]<40&&pixels[offset+1]<40&&pixels[offset+2]<40&&pixels[offset+3]===255,icon.src+' white or transparent corner at '+xx+','+yy);
  }
 }

}
const html=read('index.html');
assert.match(html,/<link\b[^>]*rel="manifest"[^>]*href="\/manifest\.webmanifest(?:\?[^\"]*)?"/);
assert.match(html,/<link\b[^>]*rel="apple-touch-icon"[^>]*href="\/icons\/ai-brand-180\.png(?:\?[^"]*)?"/);
assert.match(html,/<script\b[^>]*src="\/viewer-entry\.js(?:\?[^\"]*)?"/);
assert.match(read('viewer-entry.js'),/const MODULES=\["\/cloud-catalog\.js","\/flix\.js/,'The viewer must know which modules to fetch together');
assert.match(read('register-sw.js'),/serviceWorker\.register\('\/sw\.js'\)/);
// The current app deliberately drops legacy caches rather than serving stale
// offline catalogs or authentication responses through a fetch handler.
assert.match(read('sw.js'),/caches\.delete/);
assert.doesNotMatch(read('sw.js'),/addEventListener\(['"]fetch['"]/);
for(const retired of ['daily.html','community.html','event.html','js/life.js','old-phone.html','election.html','ferry.html','orders.html','settlement.html','memories.html','tools.html','my.html','data/local-ferry.json'])assert.ok(!fs.existsSync(path.join(root,retired)),retired);
assert.equal(read('admin/validation.js'),fs.readFileSync('scripts/flix-catalog-validation.mjs','utf8'),'Published editor must use the public catalog validator');
console.log('AI video PWA and release asset verification passed');

// Every deployed HTML route must load the common link-button stylesheet in its head.
let htmlCount=0;
function verifyLinkButtons(dir){for(const entry of fs.readdirSync(dir,{withFileTypes:true})){const file=path.join(dir,entry.name);if(entry.isDirectory())verifyLinkButtons(file);else if(entry.name.endsWith('.html')){const source=fs.readFileSync(file,'utf8'),head=source.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1];assert.ok(head,'Explicit head missing: '+file);assert.equal((head.match(/href="\/link-buttons\.css\?v=[a-zA-Z0-9_-]+"/g)||[]).length,1,'Common link stylesheet missing or duplicated: '+file);assert.equal((head.match(/rel="icon"/g)||[]).length,1,'Site icon missing or duplicated: '+file);htmlCount++}}}
verifyLinkButtons(root);assert.ok(htmlCount>7);assert.match(read('admin/index.html'),/<\/head><body>[\s\S]*?id="authPanel"[\s\S]*?<script type="module" src="\.\/online\.js"><\/script><\/body><\/html>/);console.log('Shared link styling verified on '+htmlCount+' HTML pages');

// The retired creator production tools must not be advertised by the main page.
assert.match(html,/class="member-creator-link" id="memberCreatorLink" href="\/creator-studio\/approval\/">제작자이신가요\? 채널 연결하기</);
assert.doesNotMatch(html,/내 작품·제작 일정·소개 관리/);

// Unknown addresses use a Korean page that search engines do not index.
const notFound=read('404.html');assert.match(notFound,/<meta name="robots" content="noindex">/);assert.match(notFound,/페이지를 찾을 수 없습니다/);assert.match(notFound,/href="\/design\.css/);
assert.doesNotMatch(read('admin/index.html'),/design\.css/);
assert.equal(typeof JSON.parse(read('youtube-config.json')).oauthApproved,'boolean');
