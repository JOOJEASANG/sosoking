import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import {lastChanged,origin,creatorUrl,indexedEpisodes,episodeUrl} from './flix-seo.mjs';
import {validateCatalog} from './flix-catalog-validation.mjs';

// Inspect the actual release, including a live catalog snapshot when supplied
// by the deployment, rather than the retired life-portal source directory.
const root=path.resolve('dist-public'),host=origin+'/';
const read=file=>fs.readFileSync(path.join(root,file),'utf8');
const catalog=validateCatalog(JSON.parse(read('catalog.json')));
const works=catalog.filter(work=>!work.hidden);
if(read('index.html').includes('data-live-catalog="required"')){assert.ok(catalog.every(w=>!w.hidden&&!(w.compilations||[]).some(c=>c.hidden)),'Hosting snapshot exposes unpublished content');}
const sitemap=read('sitemap.xml');
const urls=[...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match=>match[1]);
assert.equal(new Set(urls).size,urls.length,'Duplicate sitemap URL');
for(const route of ['/','/works/','/creators/'])assert.ok(urls.includes(origin+route),route);
for(const work of catalog)assert.equal(urls.includes(origin+'/works/'+work.id+'/'),!work.hidden,work.id);
for(const work of catalog)for(const e of indexedEpisodes(work))assert.ok(!urls.includes(origin+episodeUrl(work,e)),'Episode announced: '+work.id+' '+e.number);
// Episode pages are not announced, yet each one is checked like the announced pages.
const pages=[...urls,...works.flatMap(work=>indexedEpisodes(work).map(e=>origin+episodeUrl(work,e)))];
for(const work of works){const html=read(path.join('works',work.id,'index.html'));for(const e of indexedEpisodes(work))assert.ok(html.includes('href="'+episodeUrl(work,e)+'"'),'Unlinked episode page: '+work.id+' '+e.number);}
for(const [,date] of sitemap.matchAll(/<lastmod>([^<]*)<\/lastmod>/g))assert.ok(/^\d{4}-\d{2}-\d{2}$/.test(date)&&date<=new Date().toISOString().slice(0,10),'Bad sitemap date: '+date);
for(const work of works)if(lastChanged([work]))assert.ok(sitemap.includes('/works/'+work.id+'/</loc><lastmod>'+lastChanged([work])+'</lastmod>'),'Missing sitemap date: '+work.id);
const creators=new Set(works.map(work=>work.creator));
for(const creator of new Set(catalog.map(work=>work.creator)))assert.equal(urls.includes(origin+creatorUrl(creator)),creators.has(creator),creator);
for(const address of pages){
 const url=new URL(address);
 assert.equal(url.origin,origin,'Incorrect canonical domain');
 assert.equal(url.search+url.hash,'');
 assert.ok(url.pathname==='/'||/^\/(?:works|creators|category|completed|series|binge|latest|for-creators|plaza)\//.test(url.pathname),address);
 const html=read(path.join(url.pathname,'index.html'));
 assert.match(html,/<html\b[^>]*\slang="ko"(?=\s|>)[^>]*>/,address+" must declare its language");
 assert.match(html,/<meta name="description" content="[^"]+"/);
 assert.match(html,/<title>[^<]+<\/title>/);
 assert.ok(html.includes('<link rel="canonical" href="'+address+'">'),address);
 assert.ok(html.includes('<meta property="og:url" content="'+address+'">'),address);
 assert.doesNotMatch(html,/<meta name="robots" content="[^"]*noindex/);
 const schemas=[...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(match=>JSON.parse(match[1]));
 assert.ok(schemas.some(schema=>schema['@context']==='https://schema.org'&&schema.url===address),address);
}
const home=read('index.html');
// Naver and Google drop site ownership when these tags disappear, as happened when the site was replaced in July 2026.
for(const name of ['naver','google'])assert.equal((home.match(new RegExp('<meta name="'+name+'-site-verification" content="[\\w-]{40,}">','g'))||[]).length,1,'Missing '+name+' ownership tag');
assert.match(home,/<title>소소킹 \| AI 드라마·AI 영화 무료로 보는 곳<\/title>/);
assert.match(home,/<meta name="description" content="소소킹은 AI 드라마와 AI 영화를[^\"]*무료 정주행하세요\.">/);
assert.match(home,/<meta property="og:title" content="소소킹 \| AI 드라마·AI 영화 무료로 보는 곳">/);
assert.match(home,/<h1 class="brand-slogan"><span><b>소<\/b>문난 AI 영상, <b>소<\/b>소한 시간에\.<\/span> <span>이달의 <b>킹<\/b>은 내 손으로!<\/span><\/h1>/);
assert.doesNotMatch(home,/homeSearchLinks|home-search-links/);
for(const url of urls.filter(x=>x.includes('/category/genre-'))){const html=read(path.join(new URL(url).pathname,'index.html'));if(/data-seo-type="/.test(html))continue;assert.match(html,/data-seo-genre="[^"]+"/);assert.ok((html.match(/data-discovery-card/g)||[]).length>=3,'Thin genre collection');assert.ok(home.includes('href="'+new URL(url).pathname+'"'),'Missing genre discovery link')}
const footer=home.match(/<footer class="site-footer" id="siteFooter">[\s\S]*?<\/footer>/)?.[0];assert.ok(footer,'Missing site information');for(const route of ['/rights/','/privacy/','/terms/','/works/','/creators/'])assert.ok(footer.includes('href="'+route+'"'),'Missing footer link: '+route);assert.ok(footer.includes('id="analyticsToggle"'));
for(const address of urls){const route=new URL(address).pathname;if(/^\/(category|completed|series|binge|latest)\//.test(route))assert.ok(footer.includes('href="'+route+'"'),'Missing crawlable footer discovery link: '+route);}
for(const route of ['/works/','/creators/'])assert.ok(home.includes('href="'+route+'"'),'Missing crawlable home link: '+route);
const hasDated=works.some(w=>w.episodes.some(e=>e.publishedAt&&e.publishedAt<=new Date().toISOString().slice(0,10)));assert.equal(urls.includes(origin+'/latest/'),hasDated);assert.equal(home.includes('href="/latest/"'),hasDated);
assert.ok(!fs.existsSync(path.join(root,'en')),'Retired English pages');assert.doesNotMatch(home,/languageSwitch|hreflang="en"|href="\/en\//);assert.ok(fs.existsSync(path.join(root,'admin/creators/index.html')));assert.match(read('admin/creators/index.html'),/noindex,nofollow/);
assert.ok(home.includes('href="'+host+'"'));
const routes=JSON.parse(home.match(/id="seoRoutes">([\s\S]*?)<\/script>/)?.[1]||'null');
assert.deepEqual(routes?.works,works.map(work=>work.id));
assert.equal(routes?.creators&&Object.keys(routes.creators).length,creators.size);
assert.ok(read('robots.txt').includes('Sitemap: '+origin+'/sitemap.xml'));
// One uninterrupted group: some crawlers end a group at the first blank line.
assert.match(read('robots.txt'),/^User-agent: \*\nAllow: \/\nDisallow: \/admin\/\n/);
for(const route of ['/terms/','/privacy/','/creator-studio/']){const html=read(route+'index.html');assert.ok(html.includes('<link rel="canonical" href="'+origin+route+'">'),'Missing canonical: '+route);assert.match(html,/<meta name="description" content="[^"]+"/)}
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

// Production details cannot expose a clickable original link until current publication has been checked.
if(read('index.html').includes('data-live-catalog="required"'))for(const address of pages){const route=new URL(address).pathname;if(!route.startsWith('/works/'))continue;const html=read(path.join(route,'index.html'));if(!html.includes('id="seoWorkContent"'))continue;assert.doesNotMatch(html,/<a class="original-link" href=/);for(const a of html.matchAll(/<a class="original-link"[^>]*>/g))assert.match(a[0],/data-verified-href="https:\/\/www\.youtube\.com\/watch\?v=[^"]+" aria-disabled="true"/)}
for(const address of pages){const html=read(path.join(new URL(address).pathname,'index.html'));assert.ok(html.includes('<span class="footer-contact">운영자 문의: sosoday1976@gmail.com</span>'),'Missing plain operator contact: '+address);assert.doesNotMatch(html,/href="mailto:sosoday1976@gmail\.com"/);}
for(const route of ['privacy/index.html','terms/index.html','rights/index.html'])assert.ok(read(route).includes('mailto:sosoday1976@gmail.com'),'Missing operator contact: '+route);
