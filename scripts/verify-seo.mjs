import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {origin,creatorUrl} from './flix-seo.mjs';
import {validateCatalog} from './flix-catalog-validation.mjs';

// Inspect the actual release, including a live catalog snapshot when supplied
// by the deployment, rather than the retired life-portal source directory.
const root=path.resolve('dist-public'),host=origin+'/';
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const catalog=validateCatalog(JSON.parse(read('catalog.json')));
const works=catalog.filter(work=>!work.hidden);
const sitemap=read('sitemap.xml');
const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
assert.equal(new Set(urls).size,urls.length,'Duplicate sitemap URL');
for(const route of ['/','/works/','/creators/','/en/'])assert.ok(urls.includes(origin+route),route);
for(const work of catalog)assert.equal(urls.includes(origin+'/works/'+work.id+'/'),!work.hidden,work.id);
const creators=new Set(works.map(work=>work.creator));
for(const creator of new Set(catalog.map(work=>work.creator)))assert.equal(urls.includes(origin+creatorUrl(creator)),creators.has(creator),creator);
for(const address of urls){
 const url=new URL(address);
 assert.equal(url.origin,origin,'Incorrect canonical domain');
 assert.equal(url.search+url.hash,'');
 assert.ok(url.pathname==='/'||url.pathname==='/en/'||/^\/(?:works|creators|category|completed|series|binge)\//.test(url.pathname),address);
 const html=read(path.join(url.pathname,'index.html'));
 assert.match(html,url.pathname==='/en/'?/<html\b[^>]*\slang="en"(?=\s|>)[^>]*>/:/<html\b[^>]*\slang="ko"(?=\s|>)[^>]*>/,address+" must declare its language");
 assert.match(html,/<meta name="description" content="[^"]+"/);
 assert.match(html,/<title>[^<]+<\/title>/);
 assert.ok(html.includes('<link rel="canonical" href="'+address+'">'),address);
 assert.ok(html.includes('<meta property="og:url" content="'+address+'">'),address);
 assert.doesNotMatch(html,/<meta name="robots" content="[^"]*noindex/);
 const schemas=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));
 assert.ok(schemas.some(schema=>schema['@context']==='https://schema.org'&&schema.url===address),address);
}
const home=read('index.html');const en=read('en/index.html');for(const id of ['mainNav','memberAccount','languageSwitch','hero','listing','watch','viewerConsent','viewerConsentAccept','memberDialog'])assert.ok(home.includes('id="'+id+'"')&&en.includes('id="'+id+'"'),'Shared viewer ID '+id);assert.equal(home.includes('data-live-catalog="required"'),en.includes('data-live-catalog="required"'));assert.ok(en.includes('/viewer-entry.js?v=language20261201'));assert.doesNotMatch(en,/\/en\/app\.js/);
assert.ok(home.includes('href="'+host+'"'));
const routes=JSON.parse(home.match(/id="seoRoutes">([\s\S]*?)<\/script>/)?.[1]||'null');
assert.deepEqual(routes?.works,works.map(work=>work.id));
assert.equal(routes?.creators&&Object.keys(routes.creators).length,creators.size);
assert.ok(read('robots.txt').includes('Sitemap: '+origin+'/sitemap.xml'));
assert.match(read('robots.txt'),/Disallow: \/admin\//);
assert.match(read('admin/index.html'),/noindex,nofollow/);
assert.match(read('rights/index.html'),/noindex,follow/);
// Check local links/assets and unique element IDs on every shipped HTML page.
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(entry=>entry.isDirectory()?walk(path.join(dir,entry.name)):[path.join(dir,entry.name)])}
const htmlFiles=walk(root).filter(file=>file.endsWith('.html'));
for(const file of htmlFiles){
 const html=fs.readFileSync(file,'utf8'),relative=path.relative(root,file);
 const ids=[...html.matchAll(/<[^>]+\sid="([^"]+)"/g)].map(match=>match[1]);
 assert.equal(new Set(ids).size,ids.length,'Duplicate HTML id: '+relative);
 const base=new URL(relative.replace(/index\.html$/,''),host);
 for(const match of html.matchAll(/<(?:a|link|script|img)\b[^>]*\s(?:href|src)="([^"]+)"/g)){
  const url=new URL(match[1].replaceAll('&amp;','&'),base);
  if(url.origin!==origin)continue;
  const target=path.join(root,url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname);
  assert.ok(fs.existsSync(target),'Missing local link/asset: '+relative+' → '+url.pathname);
 }
}
console.log('AI video SEO verification passed: '+urls.length+' sitemap URLs, '+htmlFiles.length+' HTML pages');
