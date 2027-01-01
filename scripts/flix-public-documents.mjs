// Public lists are read once over Firestore's plain HTTPS address, the way Firebase's own small client does it.
// The same rules apply and each read is billed the same, but viewers no longer download the full database client.
const location=project=>'projects/'+project+'/databases/(default)/documents';

function plain(value){
 if('mapValue' in value)return plainFields(value.mapValue.fields);
 if('arrayValue' in value)return (value.arrayValue.values||[]).map(plain);
 if('integerValue' in value)return Number(value.integerValue);
 return Object.values(value)[0];
}
function plainFields(fields={}){return Object.fromEntries(Object.entries(fields).map(([key,value])=>[key,plain(value)]))}

export async function fetchDocument(project,name,{request=fetch,timeout=6000,collection='flixPublic'}={}){
 const document=location(project)+'/'+collection+'/'+name;
 // text/plain avoids an extra permission round trip between sites.
 const response=await request('https://firestore.googleapis.com/v1/'+location(project)+':batchGet',{method:'POST',headers:{'Content-Type':'text/plain'},body:JSON.stringify({documents:[document]}),cache:'no-store',credentials:'omit',signal:AbortSignal.timeout(timeout)});
 if(!response.ok)throw Error('공개 정보 조회 실패 '+response.status);
 const [answer]=await response.json();
 if(answer?.found?.name===document)return plainFields(answer.found.fields);
 // Only Firestore's own answer means "not saved yet"; anything else is a connection problem.
 if(answer?.missing===document)return null;
 throw Error('공개 정보 응답 확인 필요');
}

/** Reads a public document directly, and through the full database client when that is not possible. */
export function documentReader({project,client,request}={}){
 return async name=>{
  if(project)try{return await fetchDocument(project,name,{request})}catch{}
  return (await client()).readDocument(name);
 };
}
