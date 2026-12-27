// Exercises the real plaza page with an in-memory vote; database rules are tested separately.
import {chromium} from 'playwright';import {build} from 'esbuild';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve('dist-public'),shots=process.env.PLAZA_SHOTS;
const harness=`
import {mountPlaza} from './scripts/flix-plaza.mjs';import {castVote} from './scripts/flix-plaza-core.mjs';
const names=['까칠한 북부대공','오늘부터 악플 실명','조선 밤손님','별을 줍는 우편배달부와 사라진 겨울의 약속','낙하: 707 시즌 1','마지막 막차','고양이 왕국','심해의 등대','비밀 레시피','검은 숲의 아이'];
const catalog=names.map((title,i)=>({id:'work-'+i,title,displayTitle:'',creator:'제작자 '+(i%3+1),status:'완결',episodes:Array.from({length:i%4+1},(_,n)=>({number:n+1,title:n+1+'화',videoId:'abcdefghij'+i}))}));
catalog.push({...catalog[0],id:'secret',title:'숨긴 작품',hidden:true});
const kind=new URLSearchParams(location.search).get('as')||'',month=['2026-12','2026-11'];let tally=kind==='new'?{}:{'work-2':4,'work-7':2},mine='';window.votes=[];
mountPlaza(document.getElementById('plaza'),{now:()=>Date.UTC(2026,11,27),works:async()=>{if(kind==='down')throw Error('offline');return kind==='empty'?[]:catalog},
 counts:async m=>{if(kind==='nocount')throw Error('offline');return m===month[0]?tally:m===month[1]&&kind!=='new'?{'work-5':9}:{}},
 vote:async id=>{window.votes.push(id);if(kind==='fail')throw Object.assign(Error('Missing or insufficient permissions.'),{code:'permission-denied'});tally=castVote(tally,mine,id);mine=id;return {month:month[0],counts:tally}}});`;
const {outputFiles}=await build({stdin:{contents:harness,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false});
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png'};
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://x').pathname;if(p==='/plaza/app.js'){res.setHeader('content-type','text/javascript');res.end(outputFiles[0].contents);return}const f=path.resolve(root,'.'+(p.endsWith('/')?p+'index.html':p));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.statusCode=404;res.end();return}res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f))});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const home='http://127.0.0.1:'+server.address().port+'/plaza/',shared=home+'?t='+encodeURIComponent('주말에 몰아볼 사극')+'&w=work-3.work-1.gone.secret';
const browser=await chromium.launch();
try{
 const context=await browser.newContext({deviceScaleFactor:shots?2:1,permissions:['clipboard-read','clipboard-write']}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.route('https://**/*',r=>r.abort());
 const toast=page.locator('.plaza-toast'),card=id=>page.locator('.plaza-card[data-work="'+id+'"]'),make=page.locator('#make');
 const open=async(url,wait)=>{await page.goto(url);await page.getByText(wait).first().waitFor()};
 const pick=async name=>{await make.getByLabel('작품 이름으로 찾아 담기').fill(name);await make.locator('.plaza-found button').first().click()};
 for(const width of [320,390,820,1280]){
  await page.setViewportSize({width,height:844});
  for(const [name,url,wait] of [['home',home,'12월의 킹'],['new',home+'?as=new','12월의 킹'],['shared',shared,'주말에 몰아볼 사극'],['empty',home+'?as=empty','곧 새로운 작품으로']]){
   await open(url,wait);if(name==='home'){await page.getByLabel('다른 작품 찾아 킹으로 뽑기').fill('제작자 1');await pick('우편배달부');await pick('막차')}
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow '+width);
   for(const b of await page.locator('#plaza button:visible').all())assert.ok((await b.boundingBox()).height>=44,name+' button '+width);
   if(shots&&(width===390||width===1280))await page.screenshot({path:path.join(shots,'plaza-'+name+'-'+width+'.png'),fullPage:true});
  }
 }
 // One press votes; choosing another work moves the same ballot, also after a reload.
 await open(home,'12월의 킹');assert.equal(await page.locator('.plaza-card').count(),8);assert.equal(await page.locator('.plaza-card').first().getAttribute('data-work'),'work-2');assert.match(await page.locator('#vote').innerText(),/11월의 킹\s*마지막 막차/);
 await card('work-7').getByRole('button').click();await toast.filter({hasText:'내가 뽑은 킹: ‘심해의 등대’'}).waitFor();assert.match(await card('work-7').innerText(),/3표[\s\S]*내가 뽑은 킹/);
 await card('work-2').getByRole('button').click();await toast.filter({hasText:'내가 뽑은 킹: ‘조선 밤손님’'}).waitFor();assert.match(await card('work-2').innerText(),/5표/);assert.match(await card('work-7').innerText(),/2표/);assert.equal(await page.getByRole('button',{name:'내가 뽑은 킹'}).count(),1);
 await card('work-2').getByRole('button').click();assert.deepEqual(await page.evaluate(()=>window.votes),['work-7','work-2']);
 await page.getByLabel('다른 작품 찾아 킹으로 뽑기').fill('검은숲');await page.getByRole('button',{name:'검은 숲의 아이 뽑기',exact:true}).click();await card('work-9').getByText('1표').waitFor();
 await page.reload();await page.getByRole('button',{name:'검은 숲의 아이 킹으로 뽑기'}).or(page.locator('.plaza-card').first()).first().waitFor();assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('sosoking.plaza.vote.v1'))),{month:'2026-12',workId:'work-9'});
 // A list is built in order, saved in this browser and shared as an address.
 await make.getByRole('button',{name:'저장하고 공유하기'}).click();await toast.filter({hasText:'목록 이름은'}).waitFor();
 await make.getByLabel('목록 이름').fill('비 오는 날 볼 것');await pick('우편배달부');await pick('막차');await pick('막차');await toast.filter({hasText:'이미 담은'}).waitFor();
 await make.getByRole('button',{name:'마지막 막차 위로'}).click();await make.getByRole('button',{name:'저장하고 공유하기'}).click();await toast.filter({hasText:'복사했습니다'}).waitFor();
 const url=await page.evaluate(()=>navigator.clipboard.readText());assert.equal(new URL(url).searchParams.get('w'),'work-5.work-3');
 await make.getByRole('button',{name:'고치기'}).click();await make.getByRole('button',{name:'별을 줍는 우편배달부와 사라진 겨울의 약속 빼기'}).click();await make.getByRole('button',{name:'저장하고 공유하기'}).click();await make.getByText('1작품').waitFor();assert.equal(await page.locator('.plaza-lists li').count(),1);
 // A visitor opens the address, watches in order and keeps a copy; unavailable works are left out.
 await open(shared,'주말에 몰아볼 사극');assert.deepEqual(await page.locator('.plaza-watch a').evaluateAll(a=>a.map(x=>x.getAttribute('href'))),['/?work=work-3','/?work=work-1']);assert.match(await page.locator('.plaza-shared').innerText(),/공개가 끝난 작품 2편/);assert.equal(await page.locator('h1').count(),1);assert.doesNotMatch(await page.locator('#plaza').innerText(),/숨긴 작품/);
 await page.getByRole('button',{name:'내 목록에 담기'}).click();await toast.filter({hasText:'담았습니다'}).waitFor();assert.equal(await page.locator('.plaza-lists li').count(),2);await page.locator('.plaza-lists li').first().getByRole('button',{name:'삭제'}).click();assert.equal(await page.locator('.plaza-lists li').count(),1);
 // Problems stay readable and never leave a blank page.
 await open(home+'?as=fail','12월의 킹');await page.evaluate(()=>localStorage.clear());await page.reload();await card('work-2').getByRole('button').click();await toast.filter({hasText:'잠시 후'}).waitFor();assert.match(await card('work-2').innerText(),/4표/);
 await open(home+'?as=nocount','12월의 킹');assert.equal(await page.locator('.plaza-card').count(),8);await open(home+'?as=down','연결하지 못했습니다');await page.getByRole('button',{name:'다시 시도'}).waitFor();
 assert.deepEqual(errors,[]);console.log('Viewer plaza passed for voting, list building and shared lists at four widths');
}finally{await browser.close();server.close()}
