// Only totals leave this file: no name, address or account number is stored or logged.
export const MEMBER_COUNT_EVERY=3600000,WEEK=7*86400000;
export const memberCountDue=(at,now=Date.now())=>!(Number.isFinite(at)&&at<=now&&now-at<MEMBER_COUNT_EVERY);
// A member signed in with Google. Anonymous statistics and suggestion identifiers are not members.
export async function countMembers(auth,now=Date.now()){
 let total=0,week=0,token;
 do{
  const page=await auth.listUsers(1000,token);
  for(const u of page.users){
   if(u.disabled||!u.providerData?.some(p=>p.providerId==='google.com'))continue;
   total++;if(now-Date.parse(u.metadata?.creationTime)<WEEK)week++;
  }
  token=page.pageToken;
 }while(token);
 return {total,week,at:now};
}
