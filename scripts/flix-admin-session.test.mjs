import {test} from 'node:test';
import assert from 'node:assert/strict';
import {sharedSiteSession,signOutSiteSessions,hasAdminAccess} from './flix-admin-session.mjs';
function fixture(memberUser=null,legacyUser=null){
 const base={name:'base'},member={name:'sosoking-member'},calls=[];
 const authFor=app=>app===base?legacy:shared;
 const make=(app,currentUser)=>({app,currentUser,async authStateReady(){calls.push('ready:'+app.name)}});
 const shared=make(member,memberUser),legacy=make(base,legacyUser);
 const deps={member:()=>member,authFor,async persist(auth,mode){calls.push('persist:'+auth.app.name);assert.ok(mode)}};
 return {base,member,shared,legacy,calls,deps};
}
test('viewer and both administrator destinations reuse the same persisted interactive session',async()=>{
 const f=fixture({uid:'admin',isAnonymous:false},{uid:'stats',isAnonymous:true});
 for(const destination of ['viewer','admin','creators']){
  const session=await sharedSiteSession(f.base,f.deps);
  assert.equal(session.auth,f.shared,destination);assert.equal(session.auth.currentUser.uid,'admin');
 }
 assert.equal(f.calls.filter(c=>c==='persist:sosoking-member').length,3);
});
test('guest or anonymous services use the shared interactive account for future logins',async()=>{
 const f=fixture(null,{uid:'guest',isAnonymous:true});
 assert.equal((await sharedSiteSession(f.base,f.deps)).auth,f.shared);
 assert.equal(f.shared.currentUser,null);
});
test('previous non-anonymous administrator session is retained until logout',async()=>{
 const f=fixture(null,{uid:'legacy',isAnonymous:false});
 assert.equal((await sharedSiteSession(f.base,f.deps)).auth,f.legacy);
 assert.ok(!f.calls.some(c=>c.startsWith('persist:')));
});
test('logout clears both interactive accounts and retains unrelated anonymous services',async()=>{
 const f=fixture({uid:'admin',isAnonymous:false},{uid:'previous',isAnonymous:false}),cleared=[];
 const logout=async a=>{cleared.push(a.app.name);a.currentUser=null};
 await signOutSiteSessions(f.base,{...f.deps,logout});
 assert.deepEqual(cleared.sort(),['base','sosoking-member']);assert.equal((await sharedSiteSession(f.base,f.deps)).auth,f.shared);assert.equal(f.shared.currentUser,null);
 const g=fixture({uid:'admin',isAnonymous:false},{uid:'guest',isAnonymous:true});
 await signOutSiteSessions(g.base,{...g.deps,logout});
 assert.equal(g.shared.currentUser,null);assert.equal(g.legacy.currentUser.uid,'guest');
});
test('restoration itself never grants administrator access to guests or anonymous users',async()=>{
 assert.equal(await hasAdminAccess(null,null,null),false);
 assert.equal(await hasAdminAccess(null,{isAnonymous:true},null),false);
});
