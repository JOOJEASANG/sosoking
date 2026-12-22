// Exercises the real question screens with an in-memory store; database rules are tested separately.
import {chromium} from 'playwright';import {build} from 'esbuild';import http from 'node:http';import fs from 'node:fs';import path from 'node:path';import assert from 'node:assert/strict';
const channel='UC'+'q'.repeat(22),root=path.resolve('dist-public'),shots=process.env.QUESTION_SHOTS;
const harness=`
import {mountQuestions} from './scripts/flix-questions.mjs';import {questionInput,voteChange} from './scripts/flix-question-core.mjs';
const params=new URLSearchParams(location.search),kind=params.get('as')||'guest',channel='${channel}',stamp={toMillis:()=>Date.UTC(2026,11,22)};
const account=k=>k==='guest'?null:{uid:k,admin:k==='admin'};let current=null;const votes={};
const base={channelId:channel,workId:'',answer:'',visible:true,review:false,cleared:false,likes:0,reports:0,createdAt:stamp};
const boards=params.get('empty')?[]:[{id:channel,name:'하늘 AI 스튜디오',open:true}];
let rows=params.get('empty')?[]:[{...base,id:'q2',nick:'정주행러',text:'다음 화는 언제쯤 볼 수 있을까요?',likes:12},{...base,id:'q1',workId:'night',nick:'별이',text:'주인공이 우산을 두고 간 장면은 일부러 넣으신 건가요?',likes:7,answer:'네, 3화에서 다시 나옵니다.\\n끝까지 지켜봐 주세요!'}];
const store={boards:async()=>boards.filter(b=>b.open),board:async id=>boards.find(b=>b.id===id)||null,list:async(id,after)=>after?{items:[{...base,id:'q0',nick:'늦은손님',text:'첫 작품은 무엇이었나요?'}],more:false}:{items:rows.filter(r=>r.visible).map(r=>({...r})),more:params.has('more')},
 mine:async()=>new Set(rows.filter(r=>r.uid===current?.uid).map(r=>r.id)),role:async()=>current?.uid==='creator'?{channelId:channel,name:'하늘 AI 스튜디오'}:null,
 setBoard:async(id,name,open)=>{const b=boards.find(b=>b.id===id);if(b)b.open=open;else boards.push({id,name,open})},
 ask:async(target,workId,input)=>{const id='n'+rows.length;rows.unshift({...base,...questionInput(input),workId,id,uid:current.uid});return id},
 vote:async(id,k)=>{const r=rows.find(r=>r.id===id),n=voteChange(r,votes[id],k);votes[id]=n.vote;Object.assign(r,n.question);return {...n.question,like:n.vote.like}},
 answer:async(id,text)=>{rows.find(r=>r.id===id).answer=text.trim();return text.trim()},hide:async id=>{rows.find(r=>r.id===id).visible=false},remove:async id=>{rows=rows.filter(r=>r.id!==id)},
 reported:async()=>[{...base,id:'q9',nick:'누군가',text:'신고가 들어온 질문입니다.',reports:3,visible:false}],review:async(id,visible)=>{window.reviewed=[id,visible]}};
const view=mountQuestions(document.getElementById('talk'),{store,works:async()=>[{id:'night',title:'밤의 우편국',sourceChannelId:channel}],channel:params.get('c')||'',review:params.get('review')==='1',
 signIn:async()=>{current=account('viewer');await view.setUser(current)},signOut:async()=>{current=null;await view.setUser(null)}});
current=account(kind);view.setUser(current);`;
const {outputFiles}=await build({stdin:{contents:harness,resolveDir:process.cwd()},bundle:true,format:'esm',platform:'browser',write:false});
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.webp':'image/webp'};
const server=http.createServer((req,res)=>{const p=new URL(req.url,'http://x').pathname;if(p==='/talk/app.js'){res.setHeader('content-type','text/javascript');res.end(outputFiles[0].contents);return}const f=path.resolve(root,'.'+(p.endsWith('/')?p+'index.html':p));if(!f.startsWith(root+path.sep)||!fs.existsSync(f)){res.statusCode=404;res.end();return}res.setHeader('content-type',types[path.extname(f)]||'application/octet-stream');res.end(fs.readFileSync(f))});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const home='http://127.0.0.1:'+server.address().port+'/talk/',board=home+'?c='+channel;
const browser=await chromium.launch();
try{
 const page=await browser.newPage({deviceScaleFactor:shots?2:1}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept());await page.route('https://**/*',r=>r.abort());
 const status=page.locator('.talk-status'),card=text=>page.locator('article',{hasText:text});
 const open=async(url,wait)=>{await page.goto(url);await page.getByRole('heading',{name:wait}).first().waitFor()};
 for(const width of [320,390,820,1280]){
  await page.setViewportSize({width,height:844});
  for(const [name,url,wait] of [['home',home,'제작자에게 물어보기'],['empty',home+'?empty=1','제작자에게 물어보기'],['board',board,'하늘 AI 스튜디오에게 물어보기'],['creator',board+'&as=creator','질문을 받고 있습니다'],['review',home+'?review=1&as=admin','신고된 질문']]){
   await open(url,wait);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),name+' overflow '+width);
   for(const b of await page.locator('#talk button:visible').all())assert.ok((await b.boundingBox()).height>=44,name+' button '+width);
   if(shots&&(width===390||width===1280))await page.screenshot({path:path.join(shots,'talk-'+name+'-'+width+'.png'),fullPage:true});
  }
 }
 // A visitor reads freely; one press signs in and sends the question that was already typed.
 await open(board,'하늘 AI 스튜디오에게 물어보기');assert.equal(await page.getByRole('button',{name:'삭제'}).count(),0);assert.equal(await page.getByRole('button',{name:'답변 공개'}).count(),0);
 assert.match(await card('우산을').innerText(),/밤의 우편국[\s\S]*3화에서 다시 나옵니다/);
 await page.getByLabel('별명').fill('새손님');await page.getByLabel('질문',{exact:true}).fill('여기 abc.com 구경 오세요');await page.getByRole('button',{name:'Google 로그인하고 질문 남기기'}).click();
 await status.filter({hasText:'링크나 연락처'}).waitFor();assert.equal(await page.getByLabel('질문',{exact:true}).inputValue(),'여기 abc.com 구경 오세요');
 await page.getByLabel('질문',{exact:true}).fill('음악도 직접 만드시나요?');await page.locator('.talk-form button').first().click();await status.filter({hasText:'질문을 남겼습니다.'}).waitFor();
 await card('음악도 직접').getByRole('button',{name:'삭제'}).click();await status.filter({hasText:'삭제했습니다'}).waitFor();assert.equal(await card('음악도 직접').count(),0);
 await card('다음 화는').getByRole('button',{name:/나도 궁금해요/}).click();await card('다음 화는').getByRole('button',{name:'나도 궁금해요 13'}).waitFor();
 await card('다음 화는').getByRole('button',{name:'신고'}).click();await status.filter({hasText:'신고를 접수'}).waitFor();
 // Liking while signed out keeps the updated count after the account appears.
 await open(board,'하늘 AI 스튜디오에게 물어보기');await card('다음 화는').getByRole('button',{name:/나도 궁금해요/}).click();await card('다음 화는').getByRole('button',{name:'나도 궁금해요 13'}).waitFor();
 // The creator answers, hides and pauses; viewers then cannot ask but can still read.
 await open(board+'&as=creator','질문을 받고 있습니다');await card('다음 화는').getByLabel('답변').fill('금요일 저녁에 공개합니다.');await card('다음 화는').getByRole('button',{name:'답변 공개'}).click();await status.filter({hasText:'답변을 공개'}).waitFor();assert.match(await card('다음 화는').innerText(),/답변 완료[\s\S]*금요일 저녁/);
 await card('우산을').getByRole('button',{name:'숨기기'}).click();await status.filter({hasText:'숨겼습니다'}).waitFor();assert.equal(await card('우산을').count(),0);
 await page.getByRole('button',{name:'그만 받기'}).click();await page.getByRole('button',{name:'질문 받기 시작'}).waitFor();
 await open(board+'&more=1','하늘 AI 스튜디오에게 물어보기');await page.getByRole('button',{name:'질문 더 보기'}).click();await card('첫 작품은').waitFor();assert.ok(await page.getByRole('button',{name:'질문 더 보기'}).isHidden());
 await open(home+'?c='+channel+'&empty=1','제작자에게 물어보기');assert.match(await page.locator('#talk').innerText(),/지금은 새 질문을 받지 않습니다/);assert.equal(await page.locator('.talk-form').count(),0);
 await open(home+'?review=1&as=viewer','신고된 질문');assert.match(await page.locator('#talk').innerText(),/관리자 권한이 필요합니다/);assert.equal(await page.locator('article').count(),0);
 await open(home+'?review=1&as=admin','신고된 질문');await page.getByRole('button',{name:'문제없음 · 계속 공개'}).click();await status.filter({hasText:'계속 공개합니다'}).waitFor();assert.deepEqual(await page.evaluate(()=>window.reviewed),['q9',true]);
 assert.deepEqual(errors,[]);console.log('Creator question screens passed for visitor, creator and administrator at four widths');
}finally{await browser.close();server.close()}
