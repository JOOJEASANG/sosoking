// The real administrator page on an in-memory database: real login check, real transactions, no network.
import http from 'node:http';import fs from 'node:fs';import path from 'node:path';
import {build} from 'esbuild';
const firestore=`
const rows=window.__db??=new Map(Object.entries(window.__seed||{}).map(([k,v])=>[k,revive(v)])),watchers=new Set();
function stamp(ms){return {toMillis:()=>ms,toDate:()=>new Date(ms),isEqual:o=>o?.toMillis?.()===ms}}
function revive(v){if(Array.isArray(v))return v.map(revive);if(v&&typeof v==='object'){if(typeof v.__at==='number')return stamp(v.__at);return Object.fromEntries(Object.entries(v).map(([k,x])=>[k,revive(x)]))}return v}
const SERVER={server:true},ID={id:true},num=v=>v?.toMillis?.()??v;
const settle=v=>Object.fromEntries(Object.entries(v).map(([k,x])=>[k,x===SERVER?stamp(Date.now()):x]));
const snap=ref=>({id:ref.path.split('/').pop(),ref,exists:()=>rows.has(ref.path),data:()=>rows.get(ref.path),metadata:{fromCache:false,hasPendingWrites:false}});
function write(path,v,merge){v===null?rows.delete(path):rows.set(path,merge?{...rows.get(path),...settle(v)}:settle(v));(window.__writes??=[]).push(path)}
const notify=()=>{for(const w of [...watchers])w()};
window.__put=(path,v)=>{rows.set(path,revive(v));notify()};
export const getFirestore=()=>({}),serverTimestamp=()=>SERVER,documentId=()=>ID,Timestamp={fromMillis:stamp,now:()=>stamp(Date.now())};
export const doc=(base,...p)=>({path:[base?.path,...p].filter(Boolean).join('/')}),collection=(base,...p)=>({path:p.join('/'),parts:[]});
export const query=(q,...parts)=>({...q,parts:[...q.parts,...parts]}),where=(f,op,v)=>({where:[f,op,v]}),orderBy=(f,d='asc')=>({order:[f,d]}),limit=n=>({limit:n}),startAfter=()=>({after:true}),select=()=>({});
function run(q){
 let docs=[...rows.keys()].filter(k=>k.startsWith(q.path+'/')&&k.split('/').length===q.path.split('/').length+1).map(k=>snap({path:k}));
 for(const p of q.parts){
  if(p.where){const [f,op,v]=p.where,test={'==':x=>v===null?x==null:num(x)===num(v),'>=':x=>num(x)>=num(v),'<':x=>num(x)<num(v),'>':x=>num(x)>num(v),'in':x=>v.includes(x)}[op];docs=docs.filter(d=>test(f===ID?d.id:d.data()[f]))}
  if(p.order){const [f,d]=p.order,val=x=>f===ID?x.id:num(x.data()[f])??0;docs.sort((a,b)=>(val(a)>val(b)?1:val(a)<val(b)?-1:0)*(d==='desc'?-1:1))}
  if(p.after)docs=[];if(p.limit)docs=docs.slice(0,p.limit);
 }
 return {docs,size:docs.length,empty:!docs.length,forEach:f=>docs.forEach(f)};
}
export const getDoc=async r=>snap(r),getDocFromServer=getDoc,getDocs=async q=>run(q),getDocsFromServer=getDocs,getCountFromServer=async q=>({data:()=>({count:run(q).size})});
export const setDoc=async(r,v,o)=>{write(r.path,v,o?.merge);notify()},updateDoc=async(r,v)=>{write(r.path,v,true);notify()},deleteDoc=async r=>{write(r.path,null);notify()};
export async function runTransaction(_,fn){const queue=[],result=await fn({get:async r=>snap(r),set:(r,v,o)=>queue.push([r.path,v,o?.merge]),update:(r,v)=>queue.push([r.path,v,true]),delete:r=>queue.push([r.path,null])});for(const x of queue)write(...x);notify();return result}
export function onSnapshot(target,options,next){if(typeof options==='function')next=options;const send=()=>next(target.parts?run(target):snap(target));watchers.add(send);queueMicrotask(send);return ()=>watchers.delete(send)}
`;
const auth=`
const user={uid:'owner',email:'owner@example.test',emailVerified:true,isAnonymous:false,getIdTokenResult:async()=>({claims:{email:'owner@example.test',email_verified:true}}),getIdToken:async()=>'x'};
const account={currentUser:window.__signedOut?null:user,authStateReady:async()=>{}};
export const getAuth=()=>account,setPersistence=async()=>{},browserLocalPersistence={},signOut=async()=>{account.currentUser=null},onAuthStateChanged=(a,next)=>{queueMicrotask(()=>next(a.currentUser));return ()=>{}};
export const signInWithEmailAndPassword=async()=>{},signInWithPopup=async()=>{};export class GoogleAuthProvider{}
`;
const modules={'firebase/firestore':firestore,'firebase/auth':auth,
 'firebase/app':`const apps=[];export const getApps=()=>apps,initializeApp=(options,name)=>{const a={options,name};apps.push(a);return a};`,
 'firebase/messaging':`export const isSupported=async()=>false,getMessaging=()=>({}),getToken=async()=>'';`};
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html; charset=utf-8','.json':'application/json','.webp':'image/webp','.svg':'image/svg+xml'};
export async function adminFixture({dist='dist-public',videos=[]}={}){
 const fake={name:'fake-firebase',setup(b){b.onResolve({filter:/^firebase\//},a=>({path:a.path,namespace:'fake'}));b.onLoad({filter:/.*/,namespace:'fake'},a=>({contents:modules[a.path],loader:'js'}))}};
 const bundle=await build({entryPoints:['flix-review/admin/online.js'],bundle:true,format:'esm',platform:'browser',external:['./admin.js'],write:false,plugins:[fake]});
 const fixed={'/admin/online.js':['.js',bundle.outputFiles[0].text],'/__/firebase/init.json':['.json',JSON.stringify({projectId:'sosoking-481e6',apiKey:'test',appId:'test'})],'/youtube-config.json':['.json',JSON.stringify({publicApiKey:'test'})]};
 const server=http.createServer((req,res)=>{let p=decodeURIComponent(new URL(req.url,'http://localhost').pathname);if(p.endsWith('/'))p+='index.html';try{const [ext,body]=fixed[p]||[path.extname(p),fs.readFileSync(path.join(dist,p))];res.setHeader('Content-Type',types[ext]||'application/octet-stream');res.end(body)}catch{res.statusCode=404;res.end()}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const byId=new Map(videos.map(v=>[v.id,v]));
 async function open(browser,seed,options={}){
  const page=await browser.newPage(options),base='http://127.0.0.1:'+server.address().port;page.setDefaultTimeout(8000);const failures=[];page.on('console',m=>{if(m.type()==='error')failures.push(m.text())});
  await page.route(u=>!u.href.startsWith(base),route=>{
   const u=new URL(route.request().url());if(u.hostname!=='www.googleapis.com')return route.abort();
   const q=u.searchParams,kind=u.pathname.split('/').pop();let items=[];
   if(kind==='channels')items=videos.some(v=>v.snippet.channelId===q.get('id'))?[{id:q.get('id'),contentDetails:{relatedPlaylists:{uploads:'UU'+q.get('id').slice(2)}}}]:[];
   if(kind==='playlistItems')items=videos.filter(v=>'UU'+v.snippet.channelId.slice(2)===q.get('playlistId')&&!v.unlisted).map(v=>({contentDetails:{videoId:v.id}}));
   if(kind==='videos')items=q.get('id').split(',').map(id=>byId.get(id)).filter(Boolean);
   return route.fulfill({contentType:'application/json',headers:{'access-control-allow-origin':'*'},body:JSON.stringify({items})});
  });
  await page.addInitScript(seed=>{window.__seed=seed},seed);
  await page.goto(base+'/admin/'+(options.search||''));
  await page.waitForFunction(()=>!document.querySelector('#workspace').hidden&&document.querySelector('#dailyBoard')).catch(()=>{throw Error('administrator page did not open: '+failures.join(' | ').slice(0,800))});
  return page;
 }
 return {open,close:()=>new Promise(r=>server.close(r))};
}
export const at=ms=>({__at:ms});
export const video=(id,title,channel,creator,extra={})=>({id,snippet:{title,channelId:channel,channelTitle:creator,publishedAt:'2026-12-20T00:00:00Z',description:'AI 드라마',tags:['AI 드라마'],defaultLanguage:'ko'},contentDetails:{duration:'PT12M'},statistics:{viewCount:'5200',likeCount:'310'},status:{privacyStatus:'public',embeddable:true},...extra});
