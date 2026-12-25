import {test} from 'node:test';
import assert from 'node:assert/strict';
import {documentReader,fetchDocument} from './flix-public-documents.mjs';

const project='demo-project',path='projects/demo-project/databases/(default)/documents/flixPublic/';
const answer=(body,status=200)=>async()=>({ok:status<400,status,json:async()=>body});

test('a public document is read with one simple request and decoded like the database client does',async()=>{
 let seen;
 const fields={version:{stringValue:'editorial-watch-v2'},revision:{integerValue:'31'},ratio:{doubleValue:.5},ready:{booleanValue:false},none:{nullValue:null},ranked:{arrayValue:{values:[{stringValue:'a'},{stringValue:'b'}]}},empty:{arrayValue:{}},nested:{mapValue:{fields:{count:{integerValue:'2'}}}},blank:{mapValue:{}}};
 const request=async(url,options)=>{seen={url,options};return {ok:true,status:200,json:async()=>[{found:{name:path+'recommendations',fields}}]}};
 assert.deepEqual(await fetchDocument(project,'recommendations',{request}),{version:'editorial-watch-v2',revision:31,ratio:.5,ready:false,none:null,ranked:['a','b'],empty:[],nested:{count:2},blank:{}});
 assert.equal(seen.url,'https://firestore.googleapis.com/v1/projects/demo-project/databases/(default)/documents:batchGet');
 assert.deepEqual(JSON.parse(seen.options.body),{documents:[path+'recommendations']});
 // A withdrawn work must disappear at once, so answers are never taken from a browser cache.
 assert.equal(seen.options.cache,'no-store');assert.equal(seen.options.credentials,'omit');
});

test('only an explicit answer from Firestore means that a document does not exist',async()=>{
 assert.equal(await fetchDocument(project,'genreSettings',{request:answer([{missing:path+'genreSettings'}])}),null);
 const problems=[
  answer({error:{status:'NOT_FOUND'}},404),answer({error:{status:'PERMISSION_DENIED'}},403),
  answer([]),answer([{missing:path+'catalog'}]),answer([{found:{name:path+'catalog',fields:{}}}]),
  async()=>{throw TypeError('offline')},
  async()=>({ok:true,status:200,json:async()=>{throw SyntaxError('login page of a public network')}}),
 ];
 for(const request of problems)await assert.rejects(fetchDocument(project,'genreSettings',{request}));
});

test('the database client is used when direct reading fails, and always outside published builds',async()=>{
 let clients=0,requests=0;
 const client=async()=>{clients++;return {readDocument:async name=>({from:'client',name})}};
 const good=async()=>{requests++;return {ok:true,status:200,json:async()=>[{missing:path+'genreSettings'}]}};
 assert.equal(await documentReader({project,client,request:good})('genreSettings'),null);assert.equal(clients,0);
 assert.deepEqual(await documentReader({project,client,request:answer({},503)})('catalog'),{from:'client',name:'catalog'});assert.equal(clients,1);
 assert.deepEqual(await documentReader({project:'',client,request:good})('catalog'),{from:'client',name:'catalog'});
 assert.equal(requests,1,'local copies and tests must not contact live data');
 await assert.rejects(documentReader({project,client:async()=>{throw Error('client unavailable')},request:answer({},503)})('catalog'),/client unavailable/);
});
