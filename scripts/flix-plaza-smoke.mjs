// Exercises the real plaza page with an in-memory vote; database rules are tested separately.
import {chromium} from 'playwright';import {build} from 'esbuild';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const root=path.resolve('dist-public'),shots=process.env.PLAZA_SHOTS;
const harness=`
import {mountPlaza} from './scripts/flix-plaza.mjs';import {castVote} from './scripts/flix-plaza-core.mjs';
const names=['까칠한 북부대공','오늘부터 악플 실명','조선 밤손님','별을 줍는 우편배달부와 사라진 겨울의 약속','낙하: 707 시즌 1','마지막 막차','고양이 왕국','심해의 등대','비밀 레시피','검은 숲의 아이'];
const catalog=names.map((title,i)=>({id:'work-'+i,title,displayTitle:'',creator:'제작자 '+(i%3+1),status:'완결',episodes:Array.from({length:i%4+1},(_,n)=>({number:n+1,title:n+1+'화',videoId:'abcdefghij'+i}))}));
Object.assign(catalog[3],{genre:'로맨스·판타지',sourceSynopsis:'편지를 잃어버린 집배원이 눈 덮인 마을로 돌아온다. 별을 줍는 우편배달부와 사라진 겨울의 약속은 그렇게 시작된다.'});
catalog.push({...catalog[0],id:'secret',title:'숨긴 작품',hidden:true});
const kind=new URLSearchParams(location.search).get('as')||'',month=['2026-12','2026-11'];window.names=names;let tally=kind==='new'?{}:{'work-2':4,'work-7':2},mine='';window.votes=[];
mountPlaza(document.getElementById('plaza'),{now:()=>Date.UTC(2026,11,27)+864e5*Number(new URLSearchParams(location.search).get('d')||0),works:async()=>{if(kind==='down')throw Error('offline');return kind==='empty'?[]:catalog},
 counts:async m=>{if(kind==='nocount')throw Error('offline');return m===month[0]?tally:m===month[1]&&kind!=='new'?{'work-5':9}:{}},
 vote:async id=>{window.votes.push(id);if(kind==='fail')throw Object.assign(Error('Missing or insufficient permissions.'),{code:'permission-denied'});tally=castVote(tally,mine,id);mine=id;return {month:month[0],counts:tally}}});`;
const {outputFiles}=await build({stdin:{contents:harness,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false});
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp','.png':'image/png'};
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://x').pathname;if(p==='/plaza/app.js'){res.setHeader('content-type','text/javascript');res.end(outputFiles[0].contents);return}const f=path.resolve(root,'.'+(p.endsWith('/')?p+'index.html':p));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.statusCode=404;res.end();return}res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f))});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const home='http://127.0.0.1:'+server.address().port+'/plaza/',shared=home+'?t='+encodeURIComponent('주말에 몰아볼 사극')+'&w=work-3.work-1.gone.secret';
const browser=await chromium.launch();
try{
 const context=await browser.newContext({deviceScaleFactor:shots?2:1,permissions:['clipboard-read','clipboard-write']}),page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.route('https://**/*',r=>r.abort());
 const toast=page.locator('.plaza-toast'),card=id=>page.locator('.plaza-card[data-work="'+id+'"]');
 const open=async(url,wait)=>{await page.goto(url);await page.getByText(wait).first().waitFor()};
 for(const width of [320,390,820,1280]){
  await page.setViewportSize({width,height:844});
  for(const [name,url,wait] of [['home',home,'12월의 킹'],['new',home+'?as=new','12월의 킹'],['shared',shared,'12월의 킹'],['empty',home+'?as=empty','곧 새로운 작품으로']]){
   await open(url,wait);if(name==='home')await page.getByLabel('다른 작품 찾아 킹으로 뽑기').fill('제작자 1');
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
 // Lists were retired: an address shared earlier opens the ordinary plaza, and what a browser kept stays untouched.
 await page.evaluate(()=>localStorage.setItem('sosoking.plaza.lists.v1','[{"title":"a","ids":["work-1"]}]'));await open(shared,'12월의 킹');assert.equal(await page.locator('h1').innerText(),'시청자 광장');assert.doesNotMatch(await page.locator('main').innerText(),/정주행 목록|내 목록|주말에 몰아볼/);assert.equal(await page.locator('#make,.plaza-lists,.plaza-shared').count(),0);assert.match(await page.evaluate(()=>localStorage.getItem('sosoking.plaza.lists.v1')),/work-1/);
 // The daily question: a wrong answer clears the picture a little and adds a hint; nothing is sent or asked twice.
 const quiz=page.locator('#quiz'),state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('sosoking.plaza.quiz.v1'))),blur=()=>page.locator('.quiz-image img').evaluate(i=>{i.style.transition='none';return Number((getComputedStyle(i).filter.match(/blur\(([\d.]+)px/)||[0,0])[1])});
 const names=await page.evaluate(()=>window.names);
 await page.route('https://i.ytimg.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#234"/><circle cx="170" cy="190" r="80" fill="#e8a13c"/><rect x="280" y="110" width="110" height="170" fill="#b23b52"/></svg>'}));
 const {dailyQuiz}=await import('./flix-quiz-core.mjs');
 const today=Math.floor((Date.UTC(2026,11,27)+32400000)/864e5),plan=d=>dailyQuiz(names.map((title,i)=>({id:'work-'+i,title,creator:'제작자 '+(i%3+1),episodes:[{}]})),today+d),label=id=>names[Number(id.slice(5))];
 for(const width of [320,390,820,1280]){
  await page.setViewportSize({width,height:844});await page.evaluate(()=>localStorage.clear());await open(home,'오늘의 퀴즈');
  const q=plan(0),wrong=q.choices.filter(id=>id!==q.answer),press=id=>quiz.getByRole('button',{name:label(id),exact:true}).click(),fits=async()=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'quiz overflow '+width);for(const b of await quiz.locator('button:visible,a:visible').all())assert.ok((await b.boundingBox()).height>=44)};
  assert.equal(await quiz.locator('.quiz-choices button').count(),4);assert.equal(await quiz.locator('.quiz-hints li').count(),0);const first=await blur();assert.ok(first>8,'blur '+first);await fits();
  const snap=async n=>{if(shots){await page.waitForTimeout(500);await quiz.screenshot({path:path.join(shots,'quiz-'+n+'-'+width+'.png')})}};await snap('start');
  await press(wrong[0]);assert.equal(await quiz.locator('.quiz-hints li').count(),1);const second=await blur();assert.ok(second<first&&second>0);assert.ok(await quiz.getByRole('button',{name:label(wrong[0])+' · 아니에요'}).isDisabled());await fits();await snap('hint');
  await page.reload();await quiz.waitFor();assert.equal(await quiz.locator('.quiz-hints li').count(),1,'a reload keeps the attempts');
  await press(q.answer);assert.match(await quiz.innerText(),/정답! 2번 만에/);assert.equal(await blur(),0);assert.equal(await quiz.locator('.quiz-go').getAttribute('href'),'/?work='+q.answer);assert.equal(await quiz.locator('.quiz-choices').count(),0);await fits();await snap('won');
 }
 await quiz.getByRole('button',{name:'결과 공유하기'}).click();await toast.filter({hasText:'결과를 복사'}).waitFor();const result=await page.evaluate(()=>navigator.clipboard.readText());assert.match(result,/^소소킹 오늘의 퀴즈 12월 27일 🟥🟩\n[\s\S]*\/plaza\/$/);assert.ok(!result.includes(label(plan(0).answer)),'a shared result never tells the answer');
 // The next day brings another question and the streak; three misses end the day.
 await open(home+'?d=1','오늘의 퀴즈');const next=plan(1);assert.notEqual(next.answer,plan(0).answer);for(const id of next.choices.filter(id=>id!==next.answer))await quiz.getByRole('button',{name:label(id),exact:true}).click();
 assert.match(await quiz.innerText(),/아쉬워요[\s\S]*2일 연속 도전 중/);assert.equal((await state()).tries.length,3);
 // A collected story becomes the question without giving the name away.
 let told=0;while(plan(told).answer!=='work-3')told++;await open(home+'?d='+told,'이 이야기는 어떤 작품일까요?');assert.match(await quiz.locator('.quiz-story').innerText(),/집배원이[\s\S]*○○○은 그렇게/);if(shots)await quiz.screenshot({path:path.join(shots,'quiz-story-1280.png')});
 // Without its picture the question is still answerable, and a small list has no question.
 await page.evaluate(()=>localStorage.clear());await page.unroute('https://i.ytimg.com/**');await open(home,'어떤 작품일까요?');await quiz.getByText('힌트 · 제작자').waitFor();assert.ok(await quiz.locator('.quiz-image').isHidden());assert.equal(await quiz.locator('.quiz-choices button').count(),4);
 await open(home+'?as=empty','곧 새로운 작품으로');assert.equal(await quiz.count(),0);
 // World cup: every choice moves on, a reload and one step back keep the bracket, and the winner can get the monthly vote.
 await page.route('https://i.ytimg.com/**',r=>r.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" width="480" height="360"><rect width="480" height="360" fill="#345"/></svg>'}));
 const cup=page.locator('#cup'),taste=page.locator('#taste'),tidy=async(part,name,width)=>{assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow '+width);for(const b of await part.locator('button:visible,a.quiz-go:visible').all())assert.ok((await b.boundingBox()).height>=44,name+' '+width);if(shots)await part.screenshot({path:path.join(shots,name+'-'+width+'.png')})};
 for(const width of [320,390,820,1280]){
  await page.setViewportSize({width,height:844});await page.evaluate(()=>localStorage.clear());await open(home,'AI 영상 월드컵');await tidy(page.locator('.plaza-games'),'games-start',width);
  assert.equal(await cup.getByRole('button',{name:'16강 시작'}).count(),0,'ten works fill eight places only');await cup.getByRole('button',{name:'8강 시작'}).click();
  assert.match(await cup.innerText(),/8강 1 \/ 4/);assert.equal(await cup.locator('.cup-card').count(),2);await tidy(cup,'cup-match',width);
  await cup.locator('.cup-card').first().click();await cup.locator('.cup-card').last().click();assert.match(await cup.innerText(),/8강 3 \/ 4/);await cup.getByRole('button',{name:'이전으로'}).click();assert.match(await cup.innerText(),/8강 2 \/ 4/);
  await page.reload();await cup.getByText('8강 2 / 4').waitFor();let last;while(await cup.locator('.cup-card').count()){last=await cup.locator('.cup-card strong').first().innerText();await cup.locator('.cup-card').first().click()}
  assert.match(await cup.innerText(),/나의 우승작/);assert.equal(await cup.locator('.quiz-title').innerText(),last);assert.match(await cup.locator('.quiz-go').getAttribute('href'),/^\/\?work=work-\d$/);await tidy(cup,'cup-winner',width);
  if(width===1280){await cup.getByRole('button',{name:'결과 공유하기'}).click();await toast.filter({hasText:'결과를 복사'}).waitFor();const text=await page.evaluate(()=>navigator.clipboard.readText());assert.ok(text.includes('나의 우승작은 ‘'+last+'’')&&text.endsWith('/plaza/#cup'));await cup.getByRole('button',{name:'이달의 킹으로 뽑기'}).click();await toast.filter({hasText:'내가 뽑은 킹: ‘'+last+'’'}).waitFor()}
  // Taste test: six answers, one step back, a result that survives a reload.
  await taste.getByRole('button',{name:'테스트 시작'}).click();await tidy(taste,'taste-ask',width);for(const n of [0,0,0])await taste.locator('.quiz-choices button').nth(n).click();await taste.getByRole('button',{name:'이전으로'}).click();assert.match(await taste.innerText(),/3 \/ 6/);
  while(await taste.locator('.quiz-choices').count())await taste.locator('.quiz-choices button').first().click();
  assert.match(await taste.innerText(),/당신은 ‘직진 액션파’/);assert.equal(await taste.locator('.plaza-card').count(),3);await tidy(taste,'taste-result',width);await page.reload();await taste.getByText('직진 액션파').waitFor();
 }
 await taste.getByRole('button',{name:'다시 하기'}).click();assert.match(await taste.innerText(),/1 \/ 6/);
 // An address shared from a result opens at its game, below the fixed header.
 await page.goto('about:blank');await open(home+'#taste','내 취향 테스트');await page.waitForFunction(()=>{const top=document.querySelector('#taste').getBoundingClientRect().top;return scrollY>0&&top>=0&&top<innerHeight/2});
 await open(home+'?as=empty','곧 새로운 작품으로');assert.equal(await cup.count()+await taste.count(),0);
 // Problems stay readable and never leave a blank page.
 await open(home+'?as=fail','12월의 킹');await page.evaluate(()=>localStorage.clear());await page.reload();await card('work-2').getByRole('button').click();await toast.filter({hasText:'잠시 후'}).waitFor();assert.match(await card('work-2').innerText(),/4표/);
 await open(home+'?as=nocount','12월의 킹');assert.equal(await page.locator('.plaza-card').count(),8);await open(home+'?as=down','연결하지 못했습니다');await page.getByRole('button',{name:'다시 시도'}).waitFor();
 assert.deepEqual(errors,[]);console.log('Viewer plaza passed for voting, the daily quiz, the world cup and the taste test at four widths');
}finally{await browser.close();server.close()}
