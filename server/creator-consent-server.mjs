import http from 'node:http';
import {initializeApp,applicationDefault} from 'firebase-admin/app';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {createRequestLimiter} from './creator-consent-limit.mjs';
import {ConsentError,processCreatorDecision} from './creator-consent-core.mjs';
const project='sosoking-481e6',clientId=process.env.CREATOR_CONSENT_OAUTH_CLIENT_ID||'';
if(!/^[0-9]+-[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))throw Error('Valid creator consent OAuth client ID required');
initializeApp({credential:applicationDefault(),projectId:project});
const db=getFirestore(),origins=new Set(['https://sosoking.co.kr','https://www.sosoking.co.kr','https://sosoking-481e6.web.app','https://sosoking-481e6.firebaseapp.com','https://aimoviepaly.web.app']);
const write=(res,status,body)=>{res.writeHead(status,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});res.end(JSON.stringify(body))};
const allowRequest=createRequestLimiter();
const server=http.createServer(async(req,res)=>{
 const origin=req.headers.origin;
 if(req.url==='/health'&&req.method==='GET')return write(res,200,{ok:true});
 if(req.url!=='/api/creator-consent'||!origins.has(origin))return write(res,403,{error:'허용되지 않은 요청입니다.'});
 res.setHeader('Access-Control-Allow-Origin',origin);res.setHeader('Vary','Origin');
 res.setHeader('Access-Control-Allow-Methods','POST, OPTIONS');res.setHeader('Access-Control-Allow-Headers','Authorization, Content-Type');
 if(req.method==='OPTIONS'){res.writeHead(204);return res.end()}
 if(req.method!=='POST'||!/^application\/json(?:;|$)/i.test(req.headers['content-type']||''))return write(res,405,{error:'요청 형식을 확인하세요.'});
 const token=(req.headers.authorization||'').match(/^Bearer ([^ ]+)$/)?.[1];
 if(!token||token.length<20||token.length>4096||!/^[A-Za-z0-9._~+/-]+=*$/.test(token))return write(res,401,{error:'YouTube 인증이 필요합니다.'});
 if(!allowRequest(token)){res.setHeader('Retry-After','60');return write(res,429,{error:'인증 요청이 많습니다. 잠시 후 다시 시도해 주세요.'})}
 try{
  let body='';for await(const chunk of req){body+=chunk;if(Buffer.byteLength(body)>4096)return write(res,413,{error:'요청이 너무 큽니다.'})}
  let input;try{input=JSON.parse(body)}catch{return write(res,400,{error:'요청 내용을 확인하세요.'})}
  const result=await processCreatorDecision({input,token,clientId,db,timestamp:()=>FieldValue.serverTimestamp()});
  write(res,200,result);
 }catch(error){if(error instanceof ConsentError)return write(res,error.status,{error:error.message});write(res,503,{error:'인증 또는 저장 연결에 실패했습니다. 다시 시도해 주세요.'});}
});
server.requestTimeout=25000;server.headersTimeout=10000;server.listen(Number(process.env.PORT)||8080,'0.0.0.0');
