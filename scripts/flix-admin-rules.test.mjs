import {test,after,before} from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';import {doc,getDoc,setDoc,deleteDoc,serverTimestamp,writeBatch,collection,getDocs,Timestamp,query,where,orderBy,documentId,startAfter,limit,updateDoc,getCountFromServer} from 'firebase/firestore';
let env;before(async()=>{env=await initializeTestEnvironment({projectId:'demo-sosoking',firestore:{rules:fs.readFileSync('firestore.rules','utf8')}});await env.clearFirestore();await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'flixAdmins','owner'),{enabled:true})})});after(async()=>{await env?.cleanup()});
test('only provisioned admin can publish; public read and revision control',async()=>{const guest=env.unauthenticatedContext().firestore(),other=env.authenticatedContext('ordinary').firestore(),owner=env.authenticatedContext('owner').firestore(),ref=db=>doc(db,'flixPublic','catalog'),data=revision=>({json:'[]',revision,updatedAt:serverTimestamp()});await assertFails(setDoc(ref(guest),data(1)));await assertFails(setDoc(ref(other),data(1)));await assertFails(setDoc(doc(other,'flixAdmins','ordinary'),{enabled:true}));assert.equal((await assertSucceeds(getDoc(doc(owner,'flixAdmins','owner')))).exists(),true);await assertFails(getDoc(doc(other,'flixAdmins','owner')));await assertSucceeds(setDoc(ref(owner),data(1)));assert.equal((await assertSucceeds(getDoc(ref(guest)))).data().revision,1);await assertFails(setDoc(ref(owner),data(1)));await assertFails(setDoc(ref(owner),{...data(2),unexpected:true}));await assertSucceeds(setDoc(ref(owner),data(2)));await assertFails(deleteDoc(ref(owner)));});
test('automation request admin-only, cannot forge results or overwrite pending request',async()=>{const guest=env.unauthenticatedContext().firestore(),other=env.authenticatedContext('ordinary').firestore(),owner=env.authenticatedContext('owner').firestore(),ref=db=>doc(db,'flixAutomation','lookup'),request={owner:'owner',id:'abc12345-def67890',links:'https://youtu.be/abcdefghijk',status:'pending',requestedAt:serverTimestamp()};await assertFails(setDoc(ref(guest),request));await assertFails(setDoc(ref(other),{...request,owner:'ordinary'}));await assertSucceeds(setDoc(ref(owner),request));await assertFails(setDoc(ref(owner),{...request,status:'done',result:'[]'}));await assertFails(setDoc(ref(owner),{...request,id:'different-request-1234'}));await assertFails(getDoc(ref(other)));await assertFails(setDoc(doc(owner,'flixAutomation','report'),{state:'ok'}))});
test('viewer metrics require anonymous auth; no public listing or cross-user reads',async()=>{const guest=env.unauthenticatedContext().firestore(),viewer=env.authenticatedContext('viewer',{firebase:{sign_in_provider:'anonymous'}}).firestore(),other=env.authenticatedContext('other',{firebase:{sign_in_provider:'anonymous'}}).firestore(),owner=env.authenticatedContext('owner').firestore();const day=Math.floor((Date.now()+32400000)/86400000),ref=db=>doc(db,'flixViewerDays','viewer_'+day),work=db=>doc(db,'flixViewerWorkDays','viewer_'+day+'_test');const data={uid:'viewer',day,firstDay:day,activeSeconds:30,watchSeconds:20,playing:true,updatedAt:serverTimestamp()},w={uid:'viewer',day,workId:'test',watchSeconds:20,updatedAt:serverTimestamp()};await assertFails(setDoc(ref(guest),data));await assertFails(setDoc(ref(other),data));await assertFails(setDoc(ref(viewer),{...data,activeSeconds:10000}));await assertFails(setDoc(work(viewer),w));const batch=writeBatch(viewer);batch.set(ref(viewer),data);batch.set(work(viewer),w);await assertSucceeds(batch.commit());await assertFails(getDoc(ref(other)));await assertFails(getDocs(collection(viewer,'flixViewerDays')));await assertFails(setDoc(ref(viewer),{...data,activeSeconds:60,watchSeconds:40}));await assertSucceeds(getDoc(ref(owner)));await assertSucceeds(getDocs(collection(owner,'flixViewerWorkDays')))});
test('legacy UID or verified email admins work; unverified or disabled identities are rejected',async()=>{await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await setDoc(doc(db,'admins','legacy-uid'),{role:'admin'});await setDoc(doc(db,'admins','legacy@example.test'),{role:'admin'});await setDoc(doc(db,'admins','disabled-uid'),{enabled:false})});const uid=env.authenticatedContext('legacy-uid').firestore(),verified=env.authenticatedContext('verified-user',{email:'legacy@example.test',email_verified:true}).firestore(),unverified=env.authenticatedContext('unverified-user',{email:'legacy@example.test',email_verified:false}).firestore(),disabled=env.authenticatedContext('disabled-uid').firestore(),other=env.authenticatedContext('ordinary').firestore(),guest=env.unauthenticatedContext().firestore();const ref=db=>doc(db,'flixAutomation','report');await assertSucceeds(getDoc(ref(uid)));await assertSucceeds(getDoc(ref(verified)));await assertFails(getDoc(ref(unverified)));await assertFails(getDoc(ref(disabled)));await assertFails(getDoc(ref(other)));await assertFails(getDoc(ref(guest)));await assertSucceeds(getDoc(doc(uid,'admins','legacy-uid')));await assertSucceeds(getDoc(doc(verified,'admins','legacy@example.test')));await assertFails(getDoc(doc(unverified,'admins','legacy@example.test')));await assertFails(setDoc(doc(other,'admins','ordinary'),{role:'admin'}));await assertFails(setDoc(doc(uid,'admins','new-admin'),{role:'admin'}));});
test('refresh queue admin-only, rate limited; public recommendation reads only',async()=>{const owner=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore(),guest=env.unauthenticatedContext().firestore(),ref=db=>doc(db,'flixAutomation','refresh'),rec=db=>doc(db,'flixPublic','recommendations'),data={owner:'owner',id:'refresh-1234567890',status:'pending',requestedAt:serverTimestamp()};await assertFails(setDoc(ref(guest),data));await assertFails(setDoc(ref(other),{...data,owner:'ordinary'}));await assertSucceeds(setDoc(ref(owner),data));await assertFails(setDoc(ref(owner),{...data,id:'refresh-1234567891'}));await assertFails(setDoc(ref(owner),{...data,status:'done'}));await assertFails(getDoc(ref(other)));await assertSucceeds(getDoc(rec(guest)));await assertFails(setDoc(rec(owner),{ranked:['test']}))});
test('curation settings are private and bounded',async()=>{const owner=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore(),guest=env.unauthenticatedContext().firestore(),ref=db=>doc(db,'flixAutomation','curation'),data={excluded:['abcdefghijk'],trusted:['UCabcdefghijklmnopqrstuv'],updatedAt:serverTimestamp()};await assertFails(setDoc(ref(other),data));await assertFails(getDoc(ref(guest)));await assertSucceeds(setDoc(ref(owner),data));await assertFails(setDoc(ref(owner),{...data,excluded:Array(501).fill('abcdefghijk')}));await assertFails(setDoc(ref(owner),{...data,extra:true}));await assertSucceeds(getDoc(ref(owner)))});
test('private submission: one per anonymous identity per day, no public list or self review',async()=>{const owner=env.authenticatedContext('owner').firestore(),guest=env.unauthenticatedContext().firestore(),viewer=env.authenticatedContext('submitter',{firebase:{sign_in_provider:'anonymous'}}).firestore(),other=env.authenticatedContext('another',{firebase:{sign_in_provider:'anonymous'}}).firestore(),day=Math.floor((Date.now()+32400000)/86400000),ref=db=>doc(db,'flixSubmissions','submitter_'+day),data={uid:'submitter',day,kind:'suggestion',videoId:'abcdefghijk',status:'pending',createdAt:serverTimestamp()};await assertFails(setDoc(ref(guest),data));await assertFails(setDoc(ref(other),data));await assertFails(setDoc(ref(viewer),{...data,videoId:'invalid'}));await assertSucceeds(setDoc(ref(viewer),data));await assertFails(setDoc(ref(viewer),{...data,videoId:'lmnopqrstuv'}));await assertFails(getDoc(ref(other)));await assertFails(getDocs(collection(viewer,'flixSubmissions')));await assertSucceeds(getDocs(collection(owner,'flixSubmissions')));await assertFails(setDoc(ref(viewer),{status:'reviewed',reviewedAt:serverTimestamp()},{merge:true}));await assertSucceeds(setDoc(ref(owner),{status:'reviewed',reviewedAt:serverTimestamp()},{merge:true}));await assertFails(setDoc(ref(owner),{videoId:'lmnopqrstuv'},{merge:true}));});
test('push token is private, owner-only, bounded and removable',async()=>{const owner=env.authenticatedContext('push-browser',{firebase:{sign_in_provider:'anonymous'}}).firestore(),other=env.authenticatedContext('other-push',{firebase:{sign_in_provider:'anonymous'}}).firestore(),admin=env.authenticatedContext('owner').firestore(),guest=env.unauthenticatedContext().firestore(),ref=db=>doc(db,'flixPushSubscriptions','push-browser'),day=Math.floor((Date.now()+32400000)/86400000),d={token:'test-registration-token-only',seen:{work:'abcdefghijk:0'},day,updatedAt:serverTimestamp()};await assertFails(setDoc(ref(guest),d));await assertFails(setDoc(ref(other),d));await assertSucceeds(setDoc(ref(owner),d));await assertFails(getDoc(ref(admin)));await assertFails(getDoc(ref(other)));await assertFails(getDocs(collection(owner,'flixPushSubscriptions')));await assertFails(setDoc(ref(owner),d));await assertSucceeds(deleteDoc(ref(owner)));});
test('review hold list bounded and admin-only',async()=>{const owner=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore(),ref=db=>doc(db,'flixAutomation','curation'),data={excluded:[],trusted:[],held:['abcdefghijk'],updatedAt:serverTimestamp()};await assertSucceeds(setDoc(ref(owner),data));await assertFails(setDoc(ref(other),data));await assertFails(setDoc(ref(owner),{...data,held:Array(501).fill('abcdefghijk')}))});
test('five minute telemetry batches work at day creation and cannot outrun elapsed time',async()=>{
 const day=Math.floor((Date.now()+32400000)/86400000),uid='batch-viewer';
 const viewer=env.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore();
 const ref=doc(viewer,'flixViewerDays',uid+'_'+day),work=doc(viewer,'flixViewerWorkDays',uid+'_'+day+'_work');
 const data={uid,day,firstDay:day,activeSeconds:300,watchSeconds:300,playing:true,updatedAt:serverTimestamp()};
 const batch=writeBatch(viewer);batch.set(ref,data);batch.set(work,{uid,day,workId:'work',watchSeconds:300,updatedAt:serverTimestamp()});await assertSucceeds(batch.commit());
 const seed=async seconds=>env.withSecurityRulesDisabled(async c=>{const db=c.firestore(),updatedAt=Timestamp.fromMillis(Date.now()-seconds*1000);await setDoc(doc(db,ref.path),{...data,updatedAt});await setDoc(doc(db,work.path),{uid,day,workId:'work',watchSeconds:300,updatedAt})});
 await seed(60);await assertFails(setDoc(ref,{...data,activeSeconds:600,watchSeconds:600}));
 await seed(300);const next=writeBatch(viewer);next.set(ref,{...data,activeSeconds:600,watchSeconds:600});next.set(work,{uid,day,workId:'work',watchSeconds:600,updatedAt:serverTimestamp()});await assertSucceeds(next.commit());
 await assertFails(setDoc(ref,{...data,activeSeconds:906,watchSeconds:906}));
});
test('publication signal requires an admin catalog update in the same atomic write',async()=>{
 const owner=env.authenticatedContext('owner').firestore(),guest=env.unauthenticatedContext().firestore();
 const ref=doc(owner,'flixPublic','catalog'),signal=doc(owner,'flixAutomation','catalogSignal');
 const revision=(await getDoc(ref)).data().revision+1;
 await assertFails(setDoc(signal,{revision,updatedAt:serverTimestamp()}));
 const b=writeBatch(owner);b.set(ref,{json:'[]',revision,updatedAt:serverTimestamp()});b.set(signal,{revision,updatedAt:serverTimestamp()});await assertSucceeds(b.commit());
 await assertFails(getDoc(doc(guest,signal.path)));await assertFails(setDoc(signal,{revision:revision+1,updatedAt:serverTimestamp()}));
 await assertFails(getDoc(doc(owner,'flixAutomation','scanState')));
});

test('Google member library is private; anonymous and cross-account access denied',async()=>{const a=env.authenticatedContext('library-a',{firebase:{sign_in_provider:'google.com'}}).firestore(),b=env.authenticatedContext('library-b',{firebase:{sign_in_provider:'google.com'}}).firestore(),anon=env.authenticatedContext('library-a',{firebase:{sign_in_provider:'anonymous'}}).firestore();const ref=db=>doc(db,'flixMemberLibrary','library-a');await assertSucceeds(setDoc(ref(a),{json:'{"saved":[],"history":{}}',updatedAt:serverTimestamp()}));await assertSucceeds(getDoc(ref(a)));await assertFails(getDoc(ref(b)));await assertFails(getDoc(ref(anon)));await assertFails(setDoc(ref(b),{json:'{}',updatedAt:serverTimestamp()}));await assertSucceeds(deleteDoc(ref(a)))});
test('a vote scores every part and moves the public totals by the exact difference',async()=>{
 const member=uid=>env.authenticatedContext(uid,{firebase:{sign_in_provider:'google.com'}}).firestore(),a=member('rating-a'),b=member('rating-b'),c=member('rating-c'),guest=env.unauthenticatedContext().firestore();
 const total=(db,id='rating-test')=>doc(db,'flixWorkRatings',id),vote=(db,uid,id='rating-test')=>doc(db,'flixWorkRatings',id,'votes',uid),at=v=>({...v,updatedAt:serverTimestamp()}),p=(art,craft,fun,story=fun,visual=fun)=>({art,craft,fun,story,visual});
 const both=(db,uid,mine,sum,id)=>{const batch=writeBatch(db);batch.set(vote(db,uid,id),at(mine));batch.set(total(db,id),at(sum));return batch.commit()};
 await assertFails(setDoc(total(a),at({count:1,...p(5,4,3)})));await assertFails(setDoc(vote(a,'rating-a'),at(p(5,4,3))));
 for(const bad of [p(5,4,0),p(6,4,3),p(5,4,2.5),p(5,4,3,0,3),p(5,4,3,3,6),{art:5,craft:4,fun:3},{score:5}])await assertFails(both(a,'rating-a',bad,{count:1,...p(5,4,3)}));
 await assertFails(both(a,'rating-a',p(5,4,3),{count:1,total:5}));await assertFails(both(a,'rating-a',p(5,4,3),{count:1,art:5,craft:4,fun:3}));await assertFails(both(a,'rating-a',p(5,4,3,2,1),{count:1,...p(5,4,3,2,2)}));await assertFails(both(guest,'rating-a',p(5,4,3),{count:1,...p(5,4,3)}));
 await assertSucceeds(both(a,'rating-a',p(5,4,3),{count:1,...p(5,4,3)}));assert.equal((await assertSucceeds(getDoc(total(guest)))).data().fun,3);await assertFails(getDoc(vote(b,'rating-a')));
 await assertFails(both(b,'rating-b',p(2,2,2),{count:2,...p(10,6,5)}));await assertFails(both(b,'rating-b',p(2,2,2),{count:1,...p(5,4,5)}));
 await assertSucceeds(both(b,'rating-b',p(2,2,2),{count:2,...p(7,6,5)}));await assertFails(both(b,'rating-b',p(3,2,2),{count:2,...p(8,6,5)}),'too soon');
 // One earlier single score keeps counting, and its owner can replace or cancel it.
 const long=new Date(Date.now()-60000);await env.withSecurityRulesDisabled(async x=>{const db=x.firestore();for(const id of ['rating-old','rating-gone']){await setDoc(vote(db,'rating-a',id),{score:5,updatedAt:long});await setDoc(total(db,id),{count:1,total:5,updatedAt:long})}});
 await assertSucceeds(both(c,'rating-c',p(1,2,3),{count:2,...p(6,7,8)},'rating-old'));await assertFails(both(a,'rating-a',p(4,4,4),{count:3,...p(10,11,12)},'rating-old'));
 await assertSucceeds(both(a,'rating-a',p(4,4,4),{count:2,...p(5,6,7)},'rating-old'));await assertSucceeds(both(a,'rating-a',p(0,0,0),{count:0,...p(0,0,0)},'rating-gone'));
 // Three-part votes lend their fun score to story and visual until their owner votes again.
 await env.withSecurityRulesDisabled(async x=>{const db=x.firestore(),three={art:5,craft:4,fun:3};await setDoc(vote(db,'rating-a','rating-three'),{...three,updatedAt:long});await setDoc(total(db,'rating-three'),{count:1,...three,updatedAt:long})});
 await assertSucceeds(both(b,'rating-b',p(1,1,1,2,5),{count:2,...p(6,5,4,5,8)},'rating-three'));await assertSucceeds(both(a,'rating-a',p(5,5,5,4,1),{count:2,...p(6,6,6,6,6)},'rating-three'));
});

test('automatic history is admin-readable only and no browser can forge it',async()=>{const owner=env.authenticatedContext('owner').firestore(),guest=env.unauthenticatedContext().firestore(),other=env.authenticatedContext('ordinary').firestore(),ref=db=>doc(db,'flixAutoHistory','2');await env.withSecurityRulesDisabled(async c=>{await setDoc(ref(c.firestore()),{revision:2,json:'[]'})});await assertSucceeds(getDoc(ref(owner)));await assertSucceeds(getDocs(collection(owner,'flixAutoHistory')));await assertFails(getDoc(ref(guest)));await assertFails(getDoc(ref(other)));await assertFails(setDoc(ref(owner),{revision:3,json:'[]'}));await assertFails(deleteDoc(ref(owner)))});
test('structured error reports use existing private per-day intake cap',async()=>{const uid='reporter',viewer=env.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore(),owner=env.authenticatedContext('owner').firestore(),day=Math.floor((Date.now()+32400000)/86400000),ref=db=>doc(db,'flixSubmissions',uid+'_'+day),data={uid,day,kind:'report_missing',videoId:'abcdefghijk',status:'pending',createdAt:serverTimestamp()};await assertFails(setDoc(ref(viewer),{...data,kind:'free-text'}));await assertSucceeds(setDoc(ref(viewer),data));await assertFails(setDoc(ref(viewer),{...data,kind:'report_playback'}));await assertSucceeds(getDoc(ref(owner)));await assertSucceeds(setDoc(ref(owner),{status:'reviewed',reviewedAt:serverTimestamp()},{merge:true}))});

test('retired life and community paths cannot be read or written by clients',async()=>{const guest=env.unauthenticatedContext().firestore(),member=env.authenticatedContext('retired-user').firestore();await env.withSecurityRulesDisabled(async c=>{await setDoc(doc(c.firestore(),'publicItems','retired'),{title:'old'});await setDoc(doc(c.firestore(),'lifePosts','retired'),{state:'published',owner:'retired-user'})});for(const db of [guest,member]){for(const name of ['publicItems','lifePosts','lifePolls','lifeElections']){await assertFails(getDoc(doc(db,name,'retired')));await assertFails(setDoc(doc(db,name,'retired'),{title:'changed'}))}}});

test('rights notices use a separate private daily slot and cannot use normal submission ids',async()=>{const uid='rights-reporter',viewer=env.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore(),other=env.authenticatedContext('other',{firebase:{sign_in_provider:'anonymous'}}).firestore(),owner=env.authenticatedContext('owner').firestore(),day=Math.floor((Date.now()+32400000)/86400000),normal=db=>doc(db,'flixSubmissions',uid+'_'+day),rights=db=>doc(db,'flixSubmissions',uid+'_'+day+'_rights'),data={uid,day,kind:'report_rights',videoId:'abcdefghijk',status:'pending',createdAt:serverTimestamp()};await assertFails(setDoc(normal(viewer),data));await assertFails(setDoc(rights(viewer),{...data,kind:'suggestion'}));await assertSucceeds(setDoc(normal(viewer),{...data,kind:'suggestion'}));await assertSucceeds(setDoc(rights(viewer),data));await assertFails(setDoc(rights(viewer),data));await assertFails(getDoc(rights(other)));await assertSucceeds(getDoc(rights(owner)));await assertSucceeds(setDoc(rights(owner),{status:'reviewed',reviewedAt:serverTimestamp()},{merge:true}))});

test('creator studio: private drafts, admin-only approval, bounded public listing and revocation',async()=>{
 const guest=env.unauthenticatedContext().firestore(),a=env.authenticatedContext('studio-a',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),b=env.authenticatedContext('studio-b',{firebase:{sign_in_provider:'google.com'}}).firestore(),admin=env.authenticatedContext('owner').firestore();
 const draft=db=>doc(db,'flixCreatorDrafts','studio-a'),id='12345678-1234-1234-1234-123456789abc',pub=db=>doc(db,'flixCreatorPublic',id);
 const fields={name:'Test studio',bio:'Intro',tools:'',noteTitle:'Note',note:'Text',news:'',channel:'https://www.youtube.com/@test',video:'abcdefghijk',updatedAt:serverTimestamp()};
 await assertFails(setDoc(draft(guest),fields));await assertFails(setDoc(draft(b),fields));await assertFails(setDoc(draft(a),fields));const channel='UC'+'s'.repeat(22);await assertSucceeds(setDoc(doc(admin,'flixCreatorRoles','studio-a'),{channelId:channel,name:'Studio A',enabled:true,updatedAt:serverTimestamp()}));await assertFails(setDoc(draft(a),{...fields,channel:'https://evil.example'}));await assertSucceeds(setDoc(draft(a),fields));await assertFails(getDoc(draft(guest)));await assertFails(getDoc(draft(b)));await assertSucceeds(getDoc(draft(admin)));await assertFails(setDoc(pub(a),{...fields,catalogName:''}));await assertFails(setDoc(doc(a,'flixCreatorReviews','studio-a'),{approved:true}));await assertFails(setDoc(draft(a),fields));await assertFails(setDoc(pub(admin),{...fields,catalogName:''}));const pubFields={...fields,catalogName:'Studio A',sourceChannelId:channel,channel:'https://www.youtube.com/channel/'+channel};await assertFails(setDoc(pub(admin),{...pubFields,channel:fields.channel}));await assertSucceeds(setDoc(pub(admin),pubFields));await assertSucceeds(getDoc(pub(guest)));await assertFails(getDocs(collection(guest,'flixCreatorPublic')));await assertFails(deleteDoc(pub(a)));await assertSucceeds(deleteDoc(pub(admin)));
});

test('work approval is private, bound to verified recipient, immutable and admin-published',async()=>{
 const admin=env.authenticatedContext('owner').firestore(),guest=env.unauthenticatedContext().firestore(),maker=env.authenticatedContext('maker',{email:'maker@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),other=env.authenticatedContext('other',{email:'other@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
 const id='abcdefff-1234-1234-1234-123456789abc',ref=db=>doc(db,'flixWorkApprovals',id),channel='UC'+'a'.repeat(22),data={email:'',channelId:channel,work:'{}',baseline:'null',state:'pending',uid:'',createdAt:serverTimestamp(),expiresAt:Timestamp.fromMillis(Date.now()+86400000),respondedAt:null,publishedAt:null,version:1};
 await assertFails(setDoc(ref(maker),data));await assertSucceeds(setDoc(ref(admin),data));await assertFails(getDoc(ref(guest)));await assertFails(getDoc(ref(other)));await assertFails(getDoc(ref(maker)));await assertSucceeds(setDoc(doc(admin,'flixCreatorRoles','maker'),{channelId:channel,name:'제작자',enabled:true,updatedAt:serverTimestamp()}));await assertSucceeds(getDoc(ref(maker)));await assertFails(setDoc(ref(admin),{state:'approved',uid:'maker',respondedAt:serverTimestamp()},{merge:true}));await assertFails(setDoc(ref(maker),{state:'approved',uid:'maker',work:'changed',respondedAt:serverTimestamp()},{merge:true}));await assertSucceeds(setDoc(ref(maker),{state:'approved',uid:'maker',respondedAt:serverTimestamp()},{merge:true}));await assertFails(setDoc(ref(maker),{state:'published',publishedAt:serverTimestamp()},{merge:true}));await assertFails(setDoc(ref(admin),{state:'published',publishedAt:serverTimestamp()},{merge:true}));
 const role=db=>doc(db,'flixCreatorRoles','maker'),request=db=>doc(db,'flixCreatorWorkRequests','maker'),submission={title:'작품',videos:'abcdefghijk',targetId:'',channelId:channel,state:'pending',updatedAt:serverTimestamp()};
 await assertFails(setDoc(role(maker),{channelId:channel,name:'제작자',enabled:true,updatedAt:serverTimestamp()}));await assertSucceeds(setDoc(role(admin),{channelId:channel,name:'제작자',enabled:false,updatedAt:serverTimestamp()}));await assertFails(setDoc(request(maker),submission));await assertSucceeds(setDoc(role(admin),{channelId:channel,name:'제작자',enabled:true,updatedAt:serverTimestamp()}));await assertFails(setDoc(request(maker),{...submission,channelId:'UC'+'b'.repeat(22)}));await assertFails(setDoc(request(maker),submission));await assertFails(getDoc(request(maker)));await assertFails(getDoc(request(other)));await assertFails(setDoc(request(admin),submission));await assertSucceeds(setDoc(role(admin),{channelId:channel,name:'제작자',enabled:false,updatedAt:serverTimestamp()}));await assertFails(setDoc(request(maker),submission));
});

test('a waiting applicant may apply again after a moment, never decide or touch another application',async()=>{
 const who=uid=>env.authenticatedContext(uid,{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),uid='claim-again',maker=who(uid),other=who('claim-other'),admin=env.authenticatedContext('owner').firestore(),channel='UC'+'y'.repeat(22),ref=db=>doc(db,'flixCreatorClaims',uid);
 const first={key:'@again',url:'https://www.youtube.com/@again',code:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',state:'pending'},again={key:channel,url:'https://www.youtube.com/channel/'+channel,code:'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',state:'pending',updatedAt:serverTimestamp()},seed=(state,age)=>env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'flixCreatorClaims',uid),{...first,state,updatedAt:new Date(Date.now()-age)}));
 await seed('pending',0);await assertFails(setDoc(ref(maker),again));
 await seed('pending',60000);await assertFails(setDoc(ref(other),again));await assertFails(setDoc(ref(maker),{...again,state:'approved'}));await assertSucceeds(setDoc(ref(maker),again));
 await seed('approved',60000);await assertFails(setDoc(ref(maker),again));
 // The letter is prepared before it is sent: the secret is saved, but nothing says that it was sent.
 const outreach=db=>doc(db,'flixCreatorOutreach',channel),ready={name:'y',state:'ready',method:'none',note:'제작자 공간 초대 bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',promoPostedAt:null,sentAt:null,updatedAt:serverTimestamp()};
 await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'flixCreatorChannels',channel),{name:'y',url:again.url,ownerUid:'',updatedAt:new Date()}));
 await assertSucceeds(setDoc(outreach(admin),ready));await assertFails(getDoc(outreach(maker)));
});
test('a mailed link opens one creator space once, for its own channel, and declining needs no account',async()=>{
 const who=uid=>env.authenticatedContext(uid,{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),admin=env.authenticatedContext('owner').firestore(),guest=env.unauthenticatedContext().firestore(),channel='UC'+'v'.repeat(22),foreign='UC'+'w'.repeat(22),now=serverTimestamp(),uuid=n=>'cccccccc-cccc-4ccc-8ccc-'+String(n).padStart(12,'0');
 const invite=(db,code)=>doc(db,'flixCreatorInvites',code),open=(id,name='v 제작자')=>({channelId:id,name,state:'open',createdAt:now,updatedAt:now});
 const seed=(id,state='sent',owner='')=>env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await setDoc(doc(db,'flixCreatorChannels',id),{name:'v 제작자',url:'https://www.youtube.com/channel/'+id,ownerUid:owner,updatedAt:new Date()});await setDoc(doc(db,'flixCreatorOutreach',id),{name:'v',state,note:'x',updatedAt:new Date()})});
 const accept=(db,uid,code,id,change={})=>{const b=writeBatch(db),skip=change.skip||[],put=(key,ref,value,merge)=>{if(!skip.includes(key))b.set(ref,{...value,...change[key]},merge?{merge:true}:{})};
  put('invite',invite(db,code),{state:'accepted',updatedAt:now},true);put('claim',doc(db,'flixCreatorClaims',uid),{key:id,url:'https://www.youtube.com/channel/'+id,code,state:'approved',updatedAt:now});
  put('role',doc(db,'flixCreatorRoles',uid),{channelId:id,name:'v 제작자',enabled:true,updatedAt:now});put('channel',doc(db,'flixCreatorChannels',id),{ownerUid:uid,updatedAt:now},true);
  put('consent',doc(db,'flixCreatorConsent',id),{channelId:id,uid,name:'v 제작자',state:'agreed',termsVersion:1,agreedAt:now,updatedAt:now,processedAt:null});return b.commit()};
 await seed(channel);await seed(foreign);const a=who('invite-a'),b=who('invite-b');
 await assertFails(setDoc(invite(a,uuid(1)),open(channel)));await assertFails(setDoc(invite(admin,'short'),open(channel)));await assertFails(setDoc(invite(admin,uuid(1)),{...open(channel),state:'accepted'}));
 for(const n of [1,2,3,4])await assertSucceeds(setDoc(invite(admin,uuid(n)),open(channel)));
 await assertSucceeds(getDoc(invite(guest,uuid(1))));await assertFails(getDocs(query(collection(a,'flixCreatorInvites'),limit(30))));await assertSucceeds(getDocs(query(collection(admin,'flixCreatorInvites'),where('state','==','declined'),orderBy(documentId()),limit(30))));
 // Nothing may be left out, added or aimed at someone else's channel.
 for(const key of ['invite','claim','role','channel','consent'])await assertFails(accept(a,'invite-a',uuid(1),channel,{skip:[key]}),key);
 await assertFails(accept(a,'invite-a',uuid(9),channel),'unknown code');await assertFails(accept(a,'invite-a',uuid(1),foreign),'another channel');await assertFails(accept(a,'invite-b',uuid(1),channel),'another account');
 for(const change of [{role:{name:'다른 이름'}},{role:{extra:1}},{claim:{url:'https://www.youtube.com/channel/'+foreign}},{channel:{name:'바꿈'}},{channel:{ownerUid:'invite-b'}},{consent:{state:'withdrawn'}},{consent:{uid:'invite-b'}},{invite:{channelId:foreign}}])await assertFails(accept(a,'invite-a',uuid(1),channel,change),JSON.stringify(change));
 await assertFails(accept(guest,'invite-a',uuid(1),channel));await assertFails(accept(env.authenticatedContext('invite-a',{email_verified:false,firebase:{sign_in_provider:'google.com'}}).firestore(),'invite-a',uuid(1),channel));await assertFails(accept(env.authenticatedContext('invite-a',{email_verified:true,firebase:{sign_in_provider:'anonymous'}}).firestore(),'invite-a',uuid(1),channel));
 // A refusal the operator recorded stops every link of that channel.
 await seed(channel,'declined');await assertFails(accept(a,'invite-a',uuid(1),channel));await seed(channel);
 // Declining: one field, one direction, no account.
 await assertFails(setDoc(invite(guest,uuid(1)),{state:'declined',name:'x',updatedAt:now},{merge:true}));await assertFails(setDoc(invite(guest,uuid(1)),{state:'closed',updatedAt:now},{merge:true}));await assertFails(setDoc(invite(guest,uuid(1)),{state:'accepted',updatedAt:now},{merge:true}));
 await assertSucceeds(setDoc(invite(guest,uuid(1)),{state:'declined',updatedAt:now},{merge:true}));await assertFails(setDoc(invite(guest,uuid(1)),{state:'open',updatedAt:now},{merge:true}));
 await assertSucceeds(setDoc(invite(guest,uuid(3)),{state:'declined',updatedAt:now},{merge:true}));await assertSucceeds(setDoc(invite(admin,uuid(3)),{state:'closed',updatedAt:now},{merge:true}));await assertFails(accept(a,'invite-a',uuid(3),channel),'closed');
 // A changed mind still counts, once.
 await assertSucceeds(accept(a,'invite-a',uuid(1),channel));await assertSucceeds(getDoc(doc(a,'flixCreatorConsent',channel)));await assertFails(setDoc(invite(guest,uuid(1)),{state:'declined',updatedAt:now},{merge:true}));
 await assertFails(accept(b,'invite-b',uuid(1),channel),'used');await assertFails(accept(b,'invite-b',uuid(2),channel),'owned by another account');
 await assertSucceeds(setDoc(invite(admin,uuid(5)),open(foreign)));await assertFails(accept(a,'invite-a',uuid(5),foreign),'one account, one channel');
 // The operator disconnects the account together with its role; the real creator can then take a new link.
 const ref=doc(admin,'flixCreatorChannels',channel),close=()=>{const w=writeBatch(admin);w.set(doc(admin,'flixCreatorRoles','invite-a'),{channelId:channel,name:'v 제작자',enabled:false,updatedAt:now});w.set(ref,{ownerUid:'',updatedAt:now},{merge:true});return w.commit()};
 await assertFails(setDoc(ref,{ownerUid:'',updatedAt:now},{merge:true}));await assertFails(setDoc(doc(a,'flixCreatorChannels',channel),{ownerUid:'',updatedAt:now},{merge:true}));await assertSucceeds(close());
 await assertFails(accept(a,'invite-a',uuid(1),channel),'the old link stays used');await assertSucceeds(accept(b,'invite-b',uuid(2),channel));
});
test('channel claims cannot self approve and channel work is not public',async()=>{const admin=env.authenticatedContext('owner').firestore(),user=env.authenticatedContext('claim-user',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),guest=env.unauthenticatedContext().firestore(),claim=db=>doc(db,'flixCreatorClaims','claim-user'),channel='UC'+'z'.repeat(22);const d={key:'@test',url:'https://www.youtube.com/@test',code:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',state:'pending',updatedAt:serverTimestamp()};await assertSucceeds(setDoc(claim(user),d));await assertFails(getDoc(claim(guest)));await assertFails(setDoc(claim(user),{...d,state:'approved'}));await assertFails(setDoc(doc(user,'flixCreatorRoles','claim-user'),{channelId:channel,name:'test',enabled:true,updatedAt:serverTimestamp()}));await assertSucceeds(setDoc(claim(admin),{state:'approved',updatedAt:serverTimestamp()},{merge:true}))});

// The operator's list of creators adds no permission of its own: every query and record it sends must already be allowed.
test('the creators list can read every group and save an agreement, a notice and a refusal',async()=>{
 const admin=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore(),channel='UC'+'l'.repeat(22),ref=doc(admin,'flixCreatorOutreach',channel);
 for(const [name,...filters] of [['flixCreatorChannels'],['flixCreatorOutreach'],['flixCreatorConsent'],['flixSubmissions',where('kind','==','creator')],['flixCreatorClaims',where('state','==','pending')]]){
  const list=db=>getDocs(query(collection(db,name),...filters,orderBy(documentId()),limit(30)));
  await assertSucceeds(list(admin));await assertFails(list(other));
 }
 const record=state=>({name:'제작자',state,method:'channel',note:state==='sent'?'':'제작자 신청 · 채널 이름으로 달린 답글에서 확인 · https://www.youtube.com/watch?v=abcdefghijk',promoPostedAt:null,sentAt:serverTimestamp(),updatedAt:serverTimestamp()});
 await assertFails(setDoc(ref,record('agreed')));
 const channelFirst=writeBatch(admin);channelFirst.set(doc(admin,'flixCreatorChannels',channel),{name:'제작자',url:'https://www.youtube.com/channel/'+channel,ownerUid:'',updatedAt:serverTimestamp()});channelFirst.set(doc(admin,'flixCreatorChannelKeys',channel),{channelId:channel});
 await assertSucceeds(channelFirst.commit());await assertSucceeds(setDoc(ref,record('sent')));
 const {sentAt}=(await getDoc(ref)).data();await assertSucceeds(setDoc(ref,{...record('agreed'),sentAt}));
 // A refusal is saved together with the list that no longer shows the works.
 const catalog=doc(admin,'flixPublic','catalog'),revision=((await getDoc(catalog)).data()?.revision||0)+1,refusal=writeBatch(admin);
 refusal.set(catalog,{json:'[]',revision,updatedAt:serverTimestamp()});refusal.set(doc(admin,'flixAutomation','catalogSignal'),{revision,updatedAt:serverTimestamp()});refusal.set(ref,{...record('withdrawn'),sentAt});
 await assertSucceeds(refusal.commit());assert.equal((await getDoc(ref)).data().state,'withdrawn');
});
test('found creator replies are read by the operator only and written by no browser',async()=>{const admin=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore(),guest=env.unauthenticatedContext().firestore(),ref=db=>doc(db,'flixCreatorReplies','UC'+'r'.repeat(22));
 await env.withSecurityRulesDisabled(c=>setDoc(ref(c.firestore()),{ids:['reply'],at:1}));
 await assertSucceeds(getDoc(ref(admin)));await assertSucceeds(getDocs(query(collection(admin,'flixCreatorReplies'),limit(30))));await assertFails(getDocs(collection(admin,'flixCreatorReplies')));
 for(const db of [other,guest]){await assertFails(getDoc(ref(db)));await assertFails(getDocs(query(collection(db,'flixCreatorReplies'),limit(30))))}
 for(const db of [admin,other,guest]){await assertFails(setDoc(ref(db),{ids:['forged'],at:2}));await assertFails(deleteDoc(ref(db)))}
});
test('creator outreach records are admin-only and tied to registered channel',async()=>{const admin=env.authenticatedContext('owner').firestore(),member=env.authenticatedContext('outreach-member',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),guest=env.unauthenticatedContext().firestore(),channel='UC'+'o'.repeat(22),ref=db=>doc(db,'flixCreatorOutreach',channel);const d={name:'제작자',state:'ready',method:'none',note:'',sentAt:null,updatedAt:serverTimestamp()};await assertFails(setDoc(ref(admin),d));await assertSucceeds(setDoc(doc(admin,'flixCreatorChannels',channel),{name:'제작자',url:'https://www.youtube.com/channel/'+channel,ownerUid:'',updatedAt:serverTimestamp()}));await assertFails(setDoc(ref(member),d));await assertSucceeds(setDoc(ref(admin),d));await assertFails(getDoc(ref(guest)));await assertFails(getDoc(ref(member)));await assertFails(setDoc(ref(admin),{...d,state:'sent'}));await assertSucceeds(setDoc(ref(admin),{...d,state:'sent',method:'email',sentAt:serverTimestamp()}));await assertSucceeds(getDoc(ref(admin)));await assertFails(setDoc(ref(admin),{...d,state:'sent',method:'none',sentAt:serverTimestamp()}));await assertSucceeds(deleteDoc(ref(admin)))});

import {readApprovalPages} from './flix-admin-lookup.mjs';
test('direct publication reads refusal records in legal pages, and writes catalog with channel mappings atomically',async()=>{const admin=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore(),guest=env.unauthenticatedContext().firestore(),col=db=>collection(db,'flixWorkApprovals'),channel='UC'+'e'.repeat(22);await env.withSecurityRulesDisabled(async c=>{const db=c.firestore(),batch=writeBatch(db);for(let i=0;i<31;i++)batch.set(doc(db,'flixWorkApprovals','declined-test-'+String(i).padStart(2,'0')),{state:'declined',channelId:channel,work:'{}'});await batch.commit()});await assertFails(getDocs(query(col(admin),where('state','==','declined'),limit(301))));await assertFails(getDocs(query(col(other),where('state','==','declined'),limit(30))));const rows=await assertSucceeds(readApprovalPages((cursor,size)=>getDocs(query(col(admin),where('state','in',['declined']),orderBy(documentId()),...(cursor?[startAfter(cursor)]:[]),limit(size)))));assert.ok(rows.filter(x=>x.channelId===channel).length===31);const cat=doc(admin,'flixPublic','catalog'),revision=(await getDoc(cat)).data().revision+1,batch=writeBatch(admin);batch.set(doc(admin,'flixCreatorChannels',channel),{name:'Test',url:'https://www.youtube.com/channel/'+channel,ownerUid:'',updatedAt:serverTimestamp()});batch.set(doc(admin,'flixCreatorChannelKeys',channel),{channelId:channel});batch.set(doc(admin,'flixCreatorChannelKeys','@permissiontest'),{channelId:channel});batch.set(cat,{json:'[]',revision,updatedAt:serverTimestamp()});batch.set(doc(admin,'flixAutomation','catalogSignal'),{revision,updatedAt:serverTimestamp()});await assertSucceeds(batch.commit());await assertFails(getDoc(doc(guest,'flixCreatorChannels',channel)));assert.equal((await getDoc(doc(guest,'flixPublic','catalog'))).data().revision,revision)});

test('only administrators can delete creator request records; roles and old refusal records stay protected',async()=>{const admin=env.authenticatedContext('owner').firestore(),member=env.authenticatedContext('delete-request-user',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),guest=env.unauthenticatedContext().firestore(),cols=['flixCreatorClaims','flixCreatorWorkRequests','flixCreatorDrafts','flixCreatorRoles','flixWorkApprovals'];await env.withSecurityRulesDisabled(async c=>{for(const col of cols)await setDoc(doc(c.firestore(),col,'delete-request-user'),{state:'declined',updatedAt:serverTimestamp()})});for(const col of cols.slice(0,3)){const ref=db=>doc(db,col,'delete-request-user');await assertFails(deleteDoc(ref(member)));await assertFails(deleteDoc(ref(guest)));await assertSucceeds(deleteDoc(ref(admin)));assert.equal((await getDoc(ref(admin))).exists(),false)}for(const col of cols.slice(3))await assertFails(deleteDoc(doc(admin,col,'delete-request-user')))});

test('creator feedback is private, bounded and only admin can respond',async()=>{const admin=env.authenticatedContext('owner').firestore(),claims={email_verified:true,firebase:{sign_in_provider:'google.com'}},maker=env.authenticatedContext('feedback-maker',claims).firestore(),other=env.authenticatedContext('feedback-other',claims).firestore(),guest=env.unauthenticatedContext().firestore(),channel='UC'+'f'.repeat(22),ref=db=>doc(db,'flixCreatorFeedback','feedback-maker'),role=doc(admin,'flixCreatorRoles','feedback-maker'),data={name:'Studio Feedback',channelId:channel,category:'feature',title:'통계',body:'작품별 통계 요청',state:'pending',reply:'',updatedAt:serverTimestamp()};await assertFails(setDoc(ref(maker),data));await assertSucceeds(setDoc(role,{channelId:channel,name:data.name,enabled:true,updatedAt:serverTimestamp()}));await assertFails(setDoc(ref(maker),{...data,channelId:'UC'+'x'.repeat(22)}));await assertFails(setDoc(ref(maker),{...data,body:'x'.repeat(1501)}));await assertSucceeds(setDoc(ref(maker),data));await assertSucceeds(getDoc(ref(maker)));await assertFails(getDoc(ref(other)));await assertFails(getDoc(ref(guest)));await assertFails(getDocs(query(collection(maker,'flixCreatorFeedback'),limit(30))));await assertSucceeds(getDocs(query(collection(admin,'flixCreatorFeedback'),limit(30))));await assertFails(setDoc(ref(maker),data));await assertFails(setDoc(ref(maker),{state:'completed',reply:'self',updatedAt:serverTimestamp()},{merge:true}));await assertFails(setDoc(ref(admin),{body:'changed',state:'reviewing',reply:'검토',updatedAt:serverTimestamp()},{merge:true}));await assertSucceeds(setDoc(ref(admin),{state:'reviewing',reply:'검토 중',updatedAt:serverTimestamp()},{merge:true}));await assertFails(setDoc(ref(admin),{state:'completed',reply:'',updatedAt:serverTimestamp()},{merge:true}));await assertSucceeds(setDoc(ref(admin),{state:'completed',reply:'답변 완료',updatedAt:serverTimestamp()},{merge:true}));assert.equal((await getDoc(ref(maker))).data().reply,'답변 완료');await assertFails(setDoc(ref(maker),data));await assertSucceeds(setDoc(role,{channelId:channel,name:data.name,enabled:false,updatedAt:serverTimestamp()}));await assertFails(getDoc(ref(maker)));await assertFails(deleteDoc(ref(maker)))});

test('shared outreach template only operator may read write reset',async()=>{const admin=env.authenticatedContext('owner').firestore(),member=env.authenticatedContext('feedback-maker',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),guest=env.unauthenticatedContext().firestore(),ref=db=>doc(db,'flixCreatorSettings','outreachTemplate'),data={subject:'[소소킹] {{creator}}',body:'{{studioUrl}}',updatedAt:serverTimestamp()};await assertFails(setDoc(ref(member),data));await assertFails(setDoc(ref(guest),data));await assertFails(setDoc(ref(admin),{...data,subject:'a\nb'}));await assertFails(setDoc(ref(admin),{...data,body:'x'.repeat(6001)}));await assertSucceeds(setDoc(ref(admin),data));await assertFails(getDoc(ref(member)));await assertFails(getDoc(ref(guest)));assert.equal((await assertSucceeds(getDoc(ref(admin)))).data().subject,data.subject);await assertFails(deleteDoc(ref(member)));await assertSucceeds(deleteDoc(ref(admin)));assert.equal((await getDoc(ref(admin))).exists(),false)});

test('channel consent belongs only to verified channel owner; withdrawal and admin processing are separate',async()=>{const admin=env.authenticatedContext('owner').firestore(),claims={email_verified:true,firebase:{sign_in_provider:'google.com'}},maker=env.authenticatedContext('consent-maker',claims).firestore(),other=env.authenticatedContext('consent-other',claims).firestore(),guest=env.unauthenticatedContext().firestore(),channel='UC'+'n'.repeat(22),ref=db=>doc(db,'flixCreatorConsent',channel),role=doc(admin,'flixCreatorRoles','consent-maker'),r={channelId:channel,name:'Consent Studio',enabled:true,updatedAt:serverTimestamp()},data={channelId:channel,uid:'consent-maker',name:r.name,state:'agreed',termsVersion:1,agreedAt:serverTimestamp(),updatedAt:serverTimestamp(),processedAt:null};await assertFails(setDoc(ref(guest),data));await assertFails(setDoc(ref(admin),data));await assertFails(setDoc(ref(maker),data));await assertSucceeds(setDoc(role,r));await assertFails(setDoc(ref(maker),data));await assertSucceeds(setDoc(doc(admin,'flixCreatorChannels',channel),{name:r.name,url:'https://www.youtube.com/channel/'+channel,ownerUid:'consent-maker',updatedAt:serverTimestamp()}));await assertFails(setDoc(ref(other),data));await assertFails(setDoc(ref(maker),{...data,termsVersion:2}));await assertFails(setDoc(ref(maker),{...data,state:'withdrawn'}));await assertSucceeds(setDoc(ref(maker),data));const old=(await assertSucceeds(getDoc(ref(maker)))).data();await assertFails(getDoc(ref(guest)));await assertFails(getDoc(ref(other)));await assertFails(getDocs(query(collection(maker,'flixCreatorConsent'),limit(30))));await assertSucceeds(getDocs(query(collection(admin,'flixCreatorConsent'),limit(30))));await assertFails(setDoc(ref(admin),{state:'withdrawn',updatedAt:serverTimestamp()},{merge:true}));await assertFails(setDoc(ref(maker),data));const withdrawal={...old,state:'withdrawn',updatedAt:serverTimestamp(),processedAt:null};await assertFails(setDoc(ref(maker),{...withdrawal,agreedAt:serverTimestamp()}));await assertSucceeds(setDoc(ref(maker),withdrawal));await assertFails(setDoc(ref(maker),{processedAt:serverTimestamp()},{merge:true}));await assertFails(setDoc(ref(maker),data));await assertSucceeds(setDoc(ref(admin),{processedAt:serverTimestamp()},{merge:true}));assert.ok((await getDoc(ref(maker))).data().processedAt);await assertFails(deleteDoc(ref(admin)));await assertSucceeds(setDoc(ref(maker),data));await assertSucceeds(setDoc(role,{...r,enabled:false,updatedAt:serverTimestamp()}));await assertFails(setDoc(ref(maker),{...data,state:'withdrawn'}));});

test('retired creator work requests preserve legacy records but reject new requests and updates',async()=>{const admin=env.authenticatedContext('owner').firestore(),maker=env.authenticatedContext('retired-request-maker',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),guest=env.unauthenticatedContext().firestore(),channel='UC'+'v'.repeat(22),ref=db=>doc(db,'flixCreatorWorkRequests','retired-request-maker'),data={title:'작품',videos:'abcdefghijk',targetId:'',channelId:channel,state:'pending',updatedAt:serverTimestamp()};await assertSucceeds(setDoc(doc(admin,'flixCreatorRoles','retired-request-maker'),{channelId:channel,name:'Maker',enabled:true,updatedAt:serverTimestamp()}));await assertFails(setDoc(ref(maker),data));await assertFails(setDoc(ref(admin),data));await env.withSecurityRulesDisabled(async c=>setDoc(ref(c.firestore()),data));await assertSucceeds(getDoc(ref(admin)));await assertFails(getDoc(ref(maker)));await assertFails(getDoc(ref(guest)));await assertFails(setDoc(ref(maker),data));await assertFails(setDoc(ref(admin),{state:'reviewed',updatedAt:serverTimestamp()},{merge:true}));await assertSucceeds(deleteDoc(ref(admin)))});

test('creator alert push subscription is admin-only and self-owned; worker state cannot be forged',async()=>{const owner=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore(),guest=env.unauthenticatedContext().firestore(),ref=db=>doc(db,'flixAdminPushSubscriptions','owner'),data={token:'x'.repeat(50),updatedAt:serverTimestamp()};await assertFails(setDoc(ref(guest),data));await assertFails(setDoc(doc(other,'flixAdminPushSubscriptions','ordinary'),data));await assertFails(setDoc(doc(owner,'flixAdminPushSubscriptions','another'),data));await assertFails(setDoc(ref(owner),{...data,cursors:{}}));await assertSucceeds(setDoc(ref(owner),data));await assertSucceeds(getDoc(ref(owner)));await assertFails(getDoc(ref(other)));await assertFails(getDocs(collection(owner,'flixAdminPushSubscriptions')));await assertFails(setDoc(doc(owner,'flixAdminPushState','owner'),{registeredAt:serverTimestamp()}));await assertSucceeds(deleteDoc(ref(owner)))});

test('verified owner can refuse before first agreement, but cannot bypass pending suspension',async()=>{const admin=env.authenticatedContext('owner').firestore(),maker=env.authenticatedContext('first-refusal',{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore(),channel='UC'+'z'.repeat(22),ref=db=>doc(db,'flixCreatorConsent',channel),data={channelId:channel,uid:'first-refusal',name:'Refusal',state:'withdrawn',termsVersion:1,agreedAt:null,updatedAt:serverTimestamp(),processedAt:null};await assertSucceeds(setDoc(doc(admin,'flixCreatorRoles','first-refusal'),{channelId:channel,name:'Refusal',enabled:true,updatedAt:serverTimestamp()}));await assertSucceeds(setDoc(doc(admin,'flixCreatorChannels',channel),{name:'Refusal',url:'https://www.youtube.com/channel/'+channel,ownerUid:'first-refusal',updatedAt:serverTimestamp()}));await assertFails(setDoc(ref(admin),data));await assertSucceeds(setDoc(ref(maker),data));await assertFails(setDoc(ref(maker),{...data,state:'agreed',agreedAt:serverTimestamp()}));await assertSucceeds(setDoc(ref(admin),{processedAt:serverTimestamp()},{merge:true}));await assertSucceeds(setDoc(ref(maker),{...data,state:'agreed',agreedAt:serverTimestamp()}));});

test('channel rights target is private, exclusive, and only accepted for rights notices',async()=>{const uid='channel-rights',viewer=env.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore(),owner=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('other-channel-rights',{firebase:{sign_in_provider:'anonymous'}}).firestore(),day=Math.floor((Date.now()+32400000)/86400000),ref=db=>doc(db,'flixSubmissions',uid+'_'+day+'_rights'),data={uid,day,kind:'report_rights',channelId:'UC'+'a'.repeat(22),status:'pending',createdAt:serverTimestamp()};await assertFails(setDoc(ref(viewer),{...data,videoId:'abcdefghijk'}));await assertFails(setDoc(ref(viewer),{...data,channelId:'invalid'}));await assertFails(setDoc(doc(viewer,'flixSubmissions',uid+'_'+day),{...data,kind:'suggestion'}));await assertSucceeds(setDoc(ref(viewer),data));await assertFails(getDoc(ref(other)));await assertSucceeds(getDoc(ref(owner)));await assertFails(setDoc(ref(owner),{channelId:'UC'+'b'.repeat(22),status:'reviewed',reviewedAt:serverTimestamp()},{merge:true}));await assertSucceeds(setDoc(ref(owner),{status:'reviewed',reviewedAt:serverTimestamp()},{merge:true}));});

test('operator notes are private and rollback journal matches the atomic pre-image',async()=>{
 const db=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore();
 const path='flixOperatorNotes/demo',note={text:'확인',deferred:true,updatedAt:serverTimestamp()};
 await assertSucceeds(setDoc(doc(db,path),note));
 await assertFails(getDoc(doc(other,path)));
 await assertFails(setDoc(doc(db,path),{...note,text:'a'.repeat(501)}));
 await assertFails(setDoc(doc(other,path),note));
 const ref=doc(db,'flixPublic/catalog'),before=(await getDoc(ref)).data(),revision=before.revision+1;
 const row={kind:'edit',createdAt:serverTimestamp(),revision,json:before.json,owner:'owner'};
 const journal=doc(db,'flixOperations/v'+revision);
 await assertFails(setDoc(journal,row));
 const publish=json=>{const batch=writeBatch(db);batch.set(ref,{revision,json:'[]',updatedAt:serverTimestamp()});batch.set(journal,{...row,json});return batch.commit()};
 await assertFails(publish('wrong'));
 await assertSucceeds(publish(row.json));
 await assertFails(getDoc(doc(other,journal.path)));
 await assertFails(deleteDoc(journal));
 await assertSucceeds(getDocs(collection(db,'flixOperations')));
});
test('daily opt-in belongs to the administrator and notes queries are bounded',async()=>{
 const db=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore();
 const path='flixDailyOptIn/owner';
 await assertSucceeds(setDoc(doc(db,path),{enabled:true}));
 await assertFails(setDoc(doc(db,'flixDailyOptIn/ordinary'),{enabled:true}));
 await assertFails(getDoc(doc(other,path)));
 await assertFails(setDoc(doc(other,'flixDailyOptIn/ordinary'),{enabled:true}));
 await assertFails(getDocs(collection(db,'flixOperatorNotes')));
 await assertSucceeds(getDocs(query(collection(db,'flixOperatorNotes'),where('deferred','==',true),limit(50))));
 await assertSucceeds(deleteDoc(doc(db,path)));
});

import {sendTicket,reviewTicket} from './flix-studio-requests.mjs';
const studioUser=id=>env.authenticatedContext(id,{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
const adminDb=()=>env.authenticatedContext('owner').firestore();
const studioContext=(db,uid,channelId)=>({db,user:{uid},role:{channelId},active:()=>true});
const ownRequests=(db,key,value)=>query(collection(db,'flixStudioRequests'),where(key,'==',value),orderBy(documentId()),limit(20));
const roleRecord=channelId=>({enabled:true,channelId,name:'작가',updatedAt:serverTimestamp()});
test('studio tickets preserve concurrent requests, verify ownership at publication and never expose private text',async()=>{
 const channel='UC'+'e'.repeat(22),admin=adminDb(),creator=studioUser('studioA'),other=studioUser('studioB'),guest=env.unauthenticatedContext().firestore();
 await setDoc(doc(admin,'flixCreatorRoles','studioA'),roleRecord(channel));
 const base=JSON.parse(fs.readFileSync('public/flix/catalog.json'))[0];base.sourceChannelId=channel;base.hidden=false;
 const cat=doc(admin,'flixPublic','catalog'),rev=(await getDoc(cat)).data().revision;
 await setDoc(cat,{json:JSON.stringify([base]),revision:rev+1,updatedAt:serverTimestamp()});
 const ticket={kind:'story',workId:base.id,hook:'공개할 소개',point:'새로운 단서',cast:'윤서|주인공|기억을 찾는 수사관',body:'운영자 전용 메모'};
 const c=studioContext(creator,'studioA',channel),a=studioContext(admin,'owner');
 await assertFails(sendTicket(studioContext(other,'studioB',channel),ticket));
 // Pages opened before this update send no characters; too much text or another type is refused.
 const raw=change=>{const key=String(9999999999999-Date.now())+'-'+'C'.repeat(20),b=writeBatch(creator),d={uid:'studioA',channelId:channel,workId:base.id,kind:'story',body:'',hook:'소개',point:'',entry:'',news:'',answer1:'',answer2:'',state:'pending',reply:'',inbox:'',profile:'',createdAt:serverTimestamp(),updatedAt:serverTimestamp(),...change};b.set(doc(creator,'flixStudioReceipts','studioA'),{id:key,at:serverTimestamp()});b.set(doc(creator,'flixStudioRequests',key),d);return {done:b.commit(),key}};
 for(const cast of ['가'.repeat(621),['윤서'],null])await assertFails(raw({cast}).done);
 const before=raw({});await assertSucceeds(before.done);
 await env.withSecurityRulesDisabled(async c=>{await deleteDoc(doc(c.firestore(),'flixStudioRequests',before.key));await deleteDoc(doc(c.firestore(),'flixStudioReceipts','studioA'))});
 await assertSucceeds(sendTicket(c,ticket));
 await assertFails(sendTicket(c,ticket));
 const own=await assertSucceeds(getDocs(ownRequests(creator,'uid','studioA')));
 assert.equal(own.size,1);
 const path=own.docs[0].ref.path;
 await assertFails(getDoc(doc(guest,path)));
 await assertFails(getDoc(doc(other,path)));
 await assertFails(getDocs(ownRequests(other,'uid','studioA')));
 await assertFails(getDocs(query(collection(creator,'flixStudioRequests'),limit(20))));
 await assertFails(setDoc(doc(creator,path),{state:'published',updatedAt:serverTimestamp()},{merge:true}));
 await env.withSecurityRulesDisabled(async c=>deleteDoc(doc(c.firestore(),'flixStudioReceipts','studioA')));
 await assertSucceeds(sendTicket(c,{kind:'episode',workId:base.id,body:'두 번째 요청'}));
 assert.equal((await getDocs(ownRequests(creator,'uid','studioA'))).size,2);
 const first=await getDoc(doc(admin,path)),params={state:'published',reply:'승인',pick:'new',reason:'발상과 이야기'};
 await setDoc(doc(admin,'flixCreatorRoles','studioA'),roleRecord('UC'+'f'.repeat(22)));
 await assert.rejects(reviewTicket(a,first,params),/소유 관계/);
 await setDoc(doc(admin,'flixCreatorRoles','studioA'),roleRecord(channel));
 await assertSucceeds(reviewTicket(a,first,params));
 await assert.rejects(reviewTicket(a,first,params),/변경/);
 const live=(await getDoc(cat)).data();
 assert.equal(JSON.parse(live.json)[0].creatorStory.hook,ticket.hook);assert.equal(JSON.parse(live.json)[0].creatorStory.cast,ticket.cast);assert.ok(!live.json.includes(ticket.body));
 assert.equal((await getDoc(doc(admin,'flixOperations','v'+live.revision))).exists(),true);
 assert.equal((await getDoc(doc(creator,path))).data().state,'published');
});
test('character photos stay private until the operator publishes the request',async()=>{
 const channel='UC'+'p'.repeat(22),admin=adminDb(),creator=studioUser('photoA'),other=studioUser('photoB'),guest=env.unauthenticatedContext().firestore(),image='data:image/jpeg;base64,'+'A'.repeat(39000);
 await setDoc(doc(admin,'flixCreatorRoles','photoA'),roleRecord(channel));
 const base=JSON.parse(fs.readFileSync('public/flix/catalog.json'))[0];base.sourceChannelId=channel;base.hidden=false;
 const cat=doc(admin,'flixPublic','catalog'),rev=(await getDoc(cat)).data()?.revision||0;
 await setDoc(cat,{json:JSON.stringify([base]),revision:rev+1,updatedAt:serverTimestamp()});
 const input={kind:'story',workId:base.id,hook:'소개',cast:'윤서||\n도하||',photos:[image,'']},c=studioContext(creator,'photoA',channel),photo=(db,id)=>doc(db,'flixStudioPhotos',id);
 for(const photos of [['https://example.com/a.jpg'],['data:image/svg+xml;base64,AAAA'],[image+'A'.repeat(2000)],Array(7).fill(image),['',7]])await assertFails(sendTicket(c,{...input,photos}));
 await assertSucceeds(sendTicket(c,input));
 const id=(await getDocs(ownRequests(creator,'uid','photoA'))).docs[0].id;
 assert.deepEqual((await assertSucceeds(getDoc(photo(creator,id)))).data().photos,input.photos);await assertSucceeds(getDoc(photo(admin,id)));
 for(const db of [guest,other])await assertFails(getDoc(photo(db,id)));
 await assertFails(getDocs(query(collection(admin,'flixStudioPhotos'),limit(5))));
 // No photos without a new request of one's own, and no early or changed publication.
 const loose={uid:'photoA',photos:[image],public:false,createdAt:serverTimestamp()};
 await assertFails(setDoc(photo(creator,'9999999999998-'+'L'.repeat(20)),loose));await assertFails(setDoc(photo(creator,id),loose));await assertFails(setDoc(photo(creator,id),{public:true},{merge:true}));
 await assertFails(setDoc(photo(admin,id),{public:true},{merge:true}));await assertFails(deleteDoc(photo(creator,id)));
 await assertSucceeds(reviewTicket(studioContext(admin,'owner'),await getDoc(doc(admin,'flixStudioRequests',id)),{state:'published',reply:'승인',pick:'',reason:''}));
 assert.equal(JSON.parse((await getDoc(cat)).data().json)[0].creatorStory.photos,id);
 assert.deepEqual((await assertSucceeds(getDoc(photo(guest,id)))).data().photos,input.photos);
 await assertFails(setDoc(photo(admin,id),{photos:[]},{merge:true}));
});
test('the daily cleanup reads every page, waits a day after replacement and keeps what is in use',async()=>{
 const [{initializeApp,deleteApp},{getFirestore},{removeUnusedPhotos}]=await Promise.all([import('firebase-admin/app'),import('firebase-admin/firestore'),import('./flix-cast-photo-cleanup.mjs')]);
 const app=initializeApp({projectId:'demo-photo-cleanup'},'photo-cleanup'),db=getFirestore(app),now=Date.now(),photo=id=>db.doc('flixStudioPhotos/'+id),left=async()=>(await db.collection('flixStudioPhotos').get()).docs.map(d=>d.id);
 const catalog=(...works)=>db.doc('flixPublic/catalog').set({json:JSON.stringify(works.map(([photos,change])=>({id:photos,sourceChannelId:'here',creatorStory:{photos},...change})))});
 try{
  assert.equal(await removeUnusedPhotos(db,now),0);
  for(const [id,open] of [['a-used',true],['b-used',true],['c-used',true],['d-hidden',true],['e-open',false],['x-declined',false],['y-replaced',true],['z-withdrawn',true]])await photo(id).set({public:open,photos:['']});
  await assert.rejects(removeUnusedPhotos(db,now),/catalogue/);
  await db.doc('flixStudioRequests/e-open').set({state:'pending'});await db.doc('flixStudioRequests/x-declined').set({state:'declined'});await db.doc('flixCreatorConsent/gone').set({state:'withdrawn'});
  const current=[['a-used'],['b-used'],['c-used'],['d-hidden',{hidden:true}],['z-withdrawn',{hidden:true,sourceChannelId:'gone'}]];await catalog(...current);
  // Pages of two: the first ones hold only photos that stay.
  assert.equal(await removeUnusedPhotos(db,now,2),2);assert.deepEqual(await left(),['a-used','b-used','c-used','d-hidden','e-open','y-replaced']);
  // Undo within the day brings the photo back into use; the wait starts again when it is replaced later.
  await catalog(...current,['y-replaced']);assert.equal(await removeUnusedPhotos(db,now+90000000,2),0);
  await catalog(...current);assert.equal(await removeUnusedPhotos(db,now+180000000,2),0);assert.ok((await left()).includes('y-replaced'));
  assert.equal(await removeUnusedPhotos(db,now+180000000+86400000,2),1);assert.ok(!(await left()).includes('y-replaced'));
 }finally{await deleteApp(app)}
});
test('collaboration needs public opt-in, admin forwarding, designated creator response and isolated aggregates',async()=>{
 const ch='UC'+'k'.repeat(22),id='c'.repeat(36),admin=adminDb(),sender=studioUser('sender'),creator=studioUser('inbox'),outsider=studioUser('unrelated');
 await setDoc(doc(admin,'flixCreatorRoles','inbox'),roleRecord(ch));
 const profile={name:'작가',bio:'',tools:'',noteTitle:'',note:'',news:'',video:'',channel:'https://www.youtube.com/channel/'+ch,extra:{social:'',premiere:'신작',openFor:''},updatedAt:serverTimestamp()};
 await assertSucceeds(setDoc(doc(creator,'flixCreatorDrafts','inbox'),profile));
 const pub=doc(admin,'flixCreatorPublic',id);
 await setDoc(pub,{...profile,catalogName:'작가',sourceChannelId:ch});
 const send=()=>sendTicket(studioContext(sender,'sender',ch),{kind:'partner',profile:id,body:'상영 문의'});
 await assertFails(send());
 await setDoc(pub,{...profile,catalogName:'작가',sourceChannelId:ch,extra:{...profile.extra,openFor:'상영·제휴'}});
 await assertSucceeds(send());
 const request=(await getDocs(ownRequests(sender,'uid','sender'))).docs[0],ref=db=>doc(db,request.ref.path);
 await assertFails(getDoc(ref(creator)));
 await assertFails(getDocs(ownRequests(outsider,'inbox',ch)));
 await assertSucceeds(reviewTicket(studioContext(admin,'owner'),await getDoc(ref(admin)),{state:'forwarded',reply:'검토 부탁드립니다.'}));
 const inbox=await assertSucceeds(getDocs(ownRequests(creator,'inbox',ch)));assert.equal(inbox.size,1);
 await assertFails(setDoc(ref(sender),{state:'accepted',reply:'수락',updatedAt:serverTimestamp()},{merge:true}));
 await assertSucceeds(reviewTicket(studioContext(creator,'inbox',ch),inbox.docs[0],{state:'accepted',reply:'일정 확인 중'}));
 assert.equal((await getDoc(ref(sender))).data().state,'accepted');
 const report=db=>doc(db,'flixStudioReports',ch);
 await assertFails(setDoc(report(creator),{rows:[]}));
 await assertFails(getDoc(report(outsider)));await assertSucceeds(getDoc(report(creator)));
 await setDoc(doc(admin,'flixCreatorRoles','inbox'),{...roleRecord(ch),enabled:false});
 await assertFails(getDoc(report(creator)));await assertFails(getDoc(ref(creator)));
});
test('one anonymous reaction per browser and work, raw ballots stay private',async()=>{
 const browser=env.authenticatedContext('poll-browser',{firebase:{sign_in_provider:'anonymous'}}).firestore();
 const ref=db=>doc(db,'flixViewerReactions','poll-browser_work-one');
 const data={day:Math.floor((Date.now()+32400000)/86400000),uid:'poll-browser',workId:'work-one',answer:'mood',updatedAt:serverTimestamp()};
 await assertFails(setDoc(ref(browser),{...data,answer:'free text'}));
 await assertFails(setDoc(ref(browser),{...data,uid:'other'}));
 await assertFails(setDoc(ref(studioUser('poll-browser')),data));
 await assertSucceeds(setDoc(ref(browser),data));await assertFails(setDoc(ref(browser),data));
 await assertFails(getDoc(ref(studioUser('inbox'))));await assertFails(getDoc(ref(browser)));
});

import {refreshCounts} from './flix-admin-youtube-refresh.mjs';
const countRef=db=>doc(db,'flixPublic','recommendations');
const countLock=db=>doc(db,'flixAutomation','youtubeRefresh');
const countWorks=[{id:'fixture',title:'테스트',episodes:Array.from({length:405},(_,i)=>({videoId:String(i).padStart(11,'a')}))}];
async function setupCounts(){
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  await deleteDoc(countLock(db));
  await setDoc(doc(db,'flixPublic','catalog'),{revision:40,json:JSON.stringify(countWorks)});
  await setDoc(countRef(db),{ranked:['untouched'],youtubeStats:'old',version:'editorial-watch-v2'});
 });
}
const mockVideos=async url=>({ok:true,json:async()=>({items:new URL(url).searchParams.get('id').split(',').map(id=>({
 id,status:{privacyStatus:'public',embeddable:true},statistics:{viewCount:'1000',likeCount:'0'},
 contentDetails:{duration:'PT1M'},snippet:{title:'통계 원본',channelTitle:'예시',channelId:'UC'+'z'.repeat(22),description:'',publishedAt:'2026-12-03T10:00:00Z'}
}))})});
const countContext=(db,fetcher)=>({db,uid:'owner',works:countWorks,revision:40,active:()=>true,config:async()=>({publicApiKey:'test-only'}),fetcher});
test('admin count refresh uses 9 batches for 405 originals, deduplicates concurrent requests and leaves rankings alone',async()=>{
 await setupCounts();
 const first=adminDb(),second=adminDb(),ordinary=env.authenticatedContext('ordinary').firestore();
 let calls=0;
 const fetcher=async url=>{calls++;return mockVideos(url)};
 await assert.rejects(refreshCounts({...countContext(ordinary,fetcher),uid:'ordinary'}));
 assert.equal(calls,0);
 const responses=await Promise.all([refreshCounts(countContext(first,fetcher)),refreshCounts(countContext(second,fetcher))]);
 assert.equal(responses.filter(x=>x.skipped).length,1);
 assert.equal(calls,9);
 const rec=(await getDoc(countRef(first))).data();
 assert.deepEqual(rec.ranked,['untouched']);assert.equal(rec.version,'editorial-watch-v2');
 const result=JSON.parse(rec.youtubeStats);
 assert.equal(result.rows.length,405);assert.deepEqual(result.rows[0].slice(1),[1000,0]);
 assert.equal((await getDoc(countLock(first))).data().state,'done');
 assert.equal((await refreshCounts({...countContext(first,fetcher),automatic:true})).skipped,true);
 assert.equal(calls,9);
});
test('count publication requires a new admin reservation and a matching catalog, malformed and ranking writes stay denied',async()=>{
 await setupCounts();
 const db=adminDb(),guest=env.unauthenticatedContext().firestore(),member=env.authenticatedContext('member').firestore();
 const request={owner:'owner',state:'started',id:'count-reservation-0',startedAt:serverTimestamp(),revision:40};
 const json=JSON.stringify({at:Date.now(),rows:[['aaaaaaaaaaa',10,null]]});
 await assertFails(getDoc(countLock(guest)));
 await assertFails(getDoc(countLock(member)));
 await assertFails(setDoc(countLock(member),{...request,owner:'member'}));
 await assertFails(setDoc(countRef(db),{youtubeStats:json},{merge:true}));
 await assertFails(setDoc(countLock(db),{...request,revision:39}));
 await assertSucceeds(setDoc(countLock(db),request));
 await assertFails(setDoc(countLock(db),request));
 function save(fields){
  const batch=writeBatch(db);
  batch.update(countLock(db),{state:'done'});batch.update(countRef(db),fields);return batch.commit();
 }
 await assertFails(save({ranked:['forged'],youtubeStats:json}));
 await assertFails(save({youtubeStats:'{"rows": "bad data"}'}));
 await assertFails(save({youtubeStats:'x'.repeat(180001)}));
 await assertFails(setDoc(countRef(guest),{youtubeStats:json},{merge:true}));
 await assertFails(setDoc(countRef(member),{youtubeStats:json},{merge:true}));
 await assertSucceeds(save({youtubeStats:json}));
 await assertFails(setDoc(countRef(db),{youtubeStats:json+' '},{merge:true}));
});
test('a batch failure, newer server counts or a changed catalog cancels publication and does not publish partial rows',async()=>{
 for(const scenario of ['quota','server','revision']){
  await setupCounts();
  const db=adminDb();
  let n=0;
  const fetcher=async url=>{
   if(++n===2){
    if(scenario==='quota')return {ok:false,status:403};
    await env.withSecurityRulesDisabled(async ctx=>{
     if(scenario==='server')await setDoc(countRef(ctx.firestore()),{youtubeStats:'newer'},{merge:true});
     else await setDoc(doc(ctx.firestore(),'flixPublic','catalog'),{revision:41},{merge:true});
    });
   }
   return mockVideos(url);
  };
  await assert.rejects(refreshCounts(countContext(db,fetcher)));
  assert.equal((await getDoc(countRef(db))).data().youtubeStats,scenario==='server'?'newer':'old');
  assert.equal((await getDoc(countLock(db))).data().state,'failed');
  if(scenario==='quota')assert.equal(n,2);
 }
});

test('shared genre option settings public get only and revision-controlled admin writes',async()=>{const guest=env.unauthenticatedContext().firestore(),other=env.authenticatedContext('ordinary').firestore(),owner=env.authenticatedContext('owner').firestore(),ref=db=>doc(db,'flixPublic','genreSettings'),data=revision=>({json:'[{"label":"액션","name":"액션","state":"active"}]',revision,updatedAt:serverTimestamp()});await assertFails(setDoc(ref(guest),data(1)));await assertFails(setDoc(ref(other),data(1)));await assertSucceeds(setDoc(ref(owner),data(1)));assert.equal((await assertSucceeds(getDoc(ref(guest)))).data().revision,1);await assertFails(getDocs(collection(guest,'flixPublic')));await assertFails(setDoc(ref(owner),data(1)));await assertFails(setDoc(ref(owner),{...data(2),unexpected:true}));await assertFails(setDoc(ref(owner),{...data(2),json:'x'.repeat(50001)}));await assertSucceeds(setDoc(ref(owner),data(2)));await assertFails(deleteDoc(ref(owner)))});

test('daily new work counter is private, monotonic, and capped at three',async()=>{const owner=env.authenticatedContext('owner').firestore(),other=env.authenticatedContext('ordinary').firestore(),ref=db=>doc(db,'flixAutomation','newWorkBudget'),day=Math.floor((Date.now()+32400000)/86400000),data=used=>({day,used,updatedAt:serverTimestamp()});await assertFails(getDoc(ref(other)));await assertFails(setDoc(ref(other),data(1)));await assertFails(setDoc(ref(owner),data(4)));await assertSucceeds(setDoc(ref(owner),data(1)));await assertSucceeds(setDoc(ref(owner),data(3)));await assertFails(setDoc(ref(owner),data(2)));await assertFails(setDoc(ref(owner),data(4)));await assertFails(deleteDoc(ref(owner)));});

test('verified studio owner can withdraw a channel-only consent; other identities stay blocked',async()=>{
 const claims={email_verified:true,firebase:{sign_in_provider:'google.com'}},channel='UC'+'h'.repeat(22),other='UC'+'i'.repeat(22),now=Timestamp.now();
 const maker=env.authenticatedContext('handover-maker',claims).firestore(),stranger=env.authenticatedContext('handover-stranger',claims).firestore(),owner=env.authenticatedContext('owner').firestore();
 const ref=db=>doc(db,'flixCreatorConsent',channel),base={channelId:channel,uid:'channel:'+channel,name:'Handover',state:'agreed',termsVersion:1,agreedAt:now,updatedAt:now,processedAt:null};
 const seed=uid=>env.withSecurityRulesDisabled(async c=>{const db=c.firestore();
  await setDoc(doc(db,'flixCreatorRoles','handover-maker'),{channelId:channel,name:'Handover',enabled:true,updatedAt:now});
  await setDoc(doc(db,'flixCreatorRoles','handover-stranger'),{channelId:other,name:'Stranger',enabled:true,updatedAt:now});
  await setDoc(doc(db,'flixCreatorChannels',channel),{name:'Handover',url:'',ownerUid:'handover-maker',updatedAt:now});
  await setDoc(ref(db),{...base,uid})});
 const withdrawal={...base,uid:'handover-maker',state:'withdrawn',updatedAt:serverTimestamp()};
 for(const uid of ['someone-else','channel:'+other]){await seed(uid);await assertFails(setDoc(ref(maker),withdrawal));}
 await seed('channel:'+channel);
 await assertFails(setDoc(ref(stranger),{...withdrawal,uid:'handover-stranger',name:'Stranger'}));
 await assertFails(setDoc(ref(maker),{...withdrawal,uid:'channel:'+channel}));
 await assertSucceeds(setDoc(ref(maker),withdrawal));
 await assertFails(setDoc(ref(maker),{...withdrawal,state:'agreed',agreedAt:serverTimestamp()}));
 await assertSucceeds(setDoc(ref(owner),{processedAt:serverTimestamp()},{merge:true}));
 await assertSucceeds(setDoc(ref(maker),{...withdrawal,state:'agreed',agreedAt:serverTimestamp()}));
});
test('worker hold and administrator release work together under the deployed rules',async()=>{
 process.env.FIRESTORE_EMULATOR_HOST||='127.0.0.1:8080';
 const [{initializeApp,deleteApp},{getFirestore,FieldValue},{processRightsReports,releaseRightsHold}]=await Promise.all([import('firebase-admin/app'),import('firebase-admin/firestore'),import('./flix-rights-hold.mjs')]);
 const app=initializeApp({projectId:'demo-sosoking'},'rights-hold'),server=getFirestore(app);
 try{
  const channel='UC'+'holdchannel'.repeat(2),uid='hold-reporter',day=Math.floor((Date.now()+32400000)/86400000),id=uid+'_'+day+'_rights';
  const work=(name,videoId,extra={})=>({id:name,sourceChannelId:channel,title:name,creator:'Creator',genre:'판타지',language:'ko',description:'description',type:'드라마',status:'연재 중',episodes:[{number:1,title:'1화',videoId}],...extra});
  const items=[work('held-one','holdaaaaaaa'),work('held-old','holdbbbbbbb',{hidden:true})],json=JSON.stringify(items);
  await server.doc('flixPublic/catalog').set({json,revision:500,updatedAt:FieldValue.serverTimestamp()});
  const viewer=env.authenticatedContext(uid,{firebase:{sign_in_provider:'anonymous'}}).firestore(),owner=env.authenticatedContext('owner').firestore();
  await assertFails(setDoc(doc(viewer,'flixSubmissions',id),{uid,day,kind:'report_rights',channelId:channel,status:'pending',createdAt:serverTimestamp(),hold:{state:'review'}}));
  await assertSucceeds(setDoc(doc(viewer,'flixSubmissions',id),{uid,day,kind:'report_rights',channelId:channel,status:'pending',createdAt:serverTimestamp()}));
  await processRightsReports(server,()=>FieldValue.serverTimestamp());
  const report=(await getDoc(doc(owner,'flixSubmissions',id))).data();assert.equal(report.hold?.state,'held',JSON.stringify(report.hold));
  const live=(await getDoc(doc(owner,'flixPublic','catalog'))).data();
  assert.equal(live.revision,501);assert.ok(JSON.parse(live.json).every(w=>w.hidden));assert.deepEqual(report.hold.works,['held-one']);assert.equal(report.status,'pending');
  assert.equal((await getDoc(doc(owner,'flixOperations','v501'))).data().json,json);
  assert.deepEqual(await processRightsReports(server,()=>FieldValue.serverTimestamp()),{held:0,review:0});
  const restored=JSON.stringify(releaseRightsHold(JSON.parse(live.json),report.hold)),batch=writeBatch(owner);assert.equal(restored,json);
  batch.set(doc(owner,'flixOperations','v502'),{revision:502,json:live.json,createdAt:serverTimestamp(),owner:'owner',kind:'rights'});
  batch.set(doc(owner,'flixPublic','catalog'),{json:restored,revision:502,updatedAt:serverTimestamp()});
  batch.set(doc(owner,'flixAutomation','catalogSignal'),{revision:502,updatedAt:serverTimestamp()});
  batch.update(doc(owner,'flixSubmissions',id),{status:'declined',reviewedAt:serverTimestamp()});
  await assertSucceeds(batch.commit());
 }finally{await deleteApp(app)}
});
test('approving a reply-verified claim registers an unlisted channel in the same write',async()=>{
 const admin=env.authenticatedContext('owner').firestore(),uid='reply-claim',maker=env.authenticatedContext(uid,{email_verified:true,firebase:{sign_in_provider:'google.com'}}).firestore();
 const channel='UC'+'replyverify'.repeat(2),key='@reply-studio',claim=doc(admin,'flixCreatorClaims',uid);
 await assertSucceeds(setDoc(doc(maker,'flixCreatorClaims',uid),{key,url:'https://www.youtube.com/@reply-studio',code:'a1b2c3d4-0000-4000-8000-000000000000',state:'pending',updatedAt:serverTimestamp()}));
 const write=db=>{const b=writeBatch(db);
  b.set(doc(db,'flixCreatorChannels',channel),{name:'답글 스튜디오',url:'https://www.youtube.com/@reply-studio',ownerUid:uid,updatedAt:serverTimestamp()});
  for(const k of [key,channel])b.set(doc(db,'flixCreatorChannelKeys',k),{channelId:channel});
  b.set(doc(db,'flixCreatorRoles',uid),{channelId:channel,name:'답글 스튜디오',enabled:true,updatedAt:serverTimestamp()});
  b.set(doc(db,'flixCreatorClaims',uid),{state:'approved',updatedAt:serverTimestamp()},{merge:true});return b.commit()};
 await assertFails(write(maker));await assertSucceeds(write(admin));
 assert.equal((await getDoc(claim)).data().state,'approved');
});

test('a creator leaves only by themselves and only together with stopping publication',async()=>{
 const {leaveStudio}=await import('./flix-creator-leave.mjs'),google={email_verified:true,firebase:{sign_in_provider:'google.com'}};
 const uid='leaver',channel='UC'+'l'.repeat(22),publicId='abcdef12-0000-4000-8000-000000000001',otherPage='abcdef12-0000-4000-8000-000000000002';
 const maker=env.authenticatedContext(uid,google).firestore(),stranger=env.authenticatedContext('leave-stranger',google).firestore(),admin=env.authenticatedContext('owner').firestore();
 const seed=(role={})=>env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),now=Timestamp.now(),put=(name,id,data)=>setDoc(doc(db,name,id),data);
  await put('flixCreatorChannels',channel,{name:'떠나는 채널',url:'https://www.youtube.com/channel/'+channel,ownerUid:uid,updatedAt:now});
  await put('flixCreatorRoles',uid,{channelId:channel,name:'떠나는 채널',enabled:true,updatedAt:now,...role});
  await put('flixCreatorClaims',uid,{key:channel,url:'https://www.youtube.com/channel/'+channel,code:'a1b2c3d4-0000-4000-8000-000000000000',state:'approved',updatedAt:now});
  await put('flixCreatorDrafts',uid,{name:'소개',updatedAt:now});
  await put('flixCreatorReviews',uid,{publicId,approved:true,reviewedAt:now,sourceUpdatedAt:now});
  await put('flixCreatorPublic',publicId,{name:'소개'});await put('flixCreatorPublic',otherPage,{name:'다른 제작자'});
  await put('flixCreatorConsent',channel,{channelId:channel,uid,name:'떠나는 채널',state:'agreed',termsVersion:1,agreedAt:now,updatedAt:now,processedAt:null});
  await put('flixQuestionBoards',channel,{open:true,name:'떠나는 채널',updatedAt:now});
 });
 const role=db=>doc(db,'flixCreatorRoles',uid),off={enabled:false,updatedAt:serverTimestamp()};
 await seed();
 // No single step works alone, for the owner or anybody else.
 await assertFails(setDoc(role(maker),off,{merge:true}));await assertFails(setDoc(role(stranger),off,{merge:true}));
 await assertFails(deleteDoc(doc(maker,'flixCreatorClaims',uid)));await assertFails(deleteDoc(doc(maker,'flixCreatorDrafts',uid)));await assertFails(deleteDoc(doc(maker,'flixCreatorPublic',publicId)));
 // Another creator's page cannot be taken along.
 const withdraw=()=>({channelId:channel,uid,name:'떠나는 채널',state:'withdrawn',termsVersion:1,updatedAt:serverTimestamp(),processedAt:null});
 const greedy=writeBatch(maker);greedy.set(doc(maker,'flixCreatorConsent',channel),withdraw(),{merge:true});greedy.set(role(maker),off,{merge:true});greedy.delete(doc(maker,'flixCreatorPublic',otherPage));await assertFails(greedy.commit());
 await assert.rejects(leaveStudio(stranger,uid));
 await assertSucceeds(leaveStudio(maker,uid));
 const left=await Promise.all([['flixCreatorRoles',uid],['flixCreatorConsent',channel],['flixCreatorClaims',uid],['flixCreatorDrafts',uid]].map(([name,id])=>getDoc(doc(admin,name,id))));
 assert.deepEqual([left[0].data().enabled,left[1].data().state,left[1].data().processedAt,left[2].exists(),left[3].exists()],[false,'withdrawn',null,false,false]);
 assert.equal((await getDoc(doc(admin,'flixCreatorPublic',publicId))).exists(),false);assert.equal((await getDoc(doc(admin,'flixCreatorPublic',otherPage))).exists(),true);assert.equal((await getDoc(doc(admin,'flixQuestionBoards',channel))).data().open,false);
 await assertFails(setDoc(role(maker),{enabled:true,updatedAt:serverTimestamp()},{merge:true}));
 await assert.rejects(leaveStudio(maker,uid),/이미 종료/);
 // The channel can be verified again later through a new application.
 await assertSucceeds(setDoc(doc(maker,'flixCreatorClaims',uid),{key:channel,url:'https://www.youtube.com/channel/'+channel,code:'a1b2c3d4-0000-4000-8000-000000000001',state:'pending',updatedAt:serverTimestamp()}));
 // A studio the operator suspended cannot clear its own application record.
 await seed({enabled:false});await assertFails(deleteDoc(doc(maker,'flixCreatorClaims',uid)));await assert.rejects(leaveStudio(maker,uid),/이미 종료/);
 // Leaving also works before any consent was recorded and without a public page.
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();await setDoc(doc(db,'flixCreatorRoles',uid),{channelId:channel,name:'떠나는 채널',enabled:true,updatedAt:Timestamp.now()});for(const [name,id] of [['flixCreatorConsent',channel],['flixCreatorDrafts',uid],['flixCreatorReviews',uid],['flixQuestionBoards',channel]])await deleteDoc(doc(db,name,id))});
 await assertSucceeds(leaveStudio(maker,uid));assert.equal((await getDoc(doc(admin,'flixCreatorConsent',channel))).data().state,'withdrawn');
});

test('creator questions: opt-in board, private authorship, limits, answers, votes and review',async()=>{
 const {questionStore}=await import('./flix-question-store.mjs');
 const channel='UC'+'q'.repeat(22),google={email:'x@example.test',email_verified:true,firebase:{sign_in_provider:'google.com'}};
 const as=uid=>env.authenticatedContext(uid,google).firestore(),store=uid=>questionStore(as(uid),()=>uid);
 const guestDb=env.unauthenticatedContext().firestore(),guest=questionStore(guestDb,()=>null);
 await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'flixCreatorRoles','q-creator'),{channelId:channel,name:'채널',enabled:true,updatedAt:Timestamp.now()}));
 const input={nick:'별이',text:'다음 화는 언제 나오나요?'},creator=store('q-creator'),asker=store('q-asker'),owner=questionStore(env.authenticatedContext('owner').firestore(),()=>'owner');
 await assertFails(asker.ask(channel,'',input));
 await assertFails(asker.setBoard(channel,'가짜',true));await assertFails(creator.setBoard('UC'+'z'.repeat(22),'남의 채널',true));
 await assertSucceeds(creator.setBoard(channel,'채널',true));
 assert.deepEqual((await guest.boards()).map(b=>b.id),[channel]);
 const id=await assertSucceeds(asker.ask(channel,'some-work',input));
 // Public data has no account identifier; authorship stays private.
 const [shown]=(await guest.list(channel)).items;assert.equal(shown.id,id);assert.ok(!JSON.stringify(shown).includes('q-asker'));
 await assertFails(getDoc(doc(guestDb,'flixQuestionOwners',id)));await assertFails(getDoc(doc(as('q-other'),'flixQuestionOwners',id)));
 await assertFails(getDocs(collection(guestDb,'flixQuestions')));assert.deepEqual([...await asker.mine()],[id]);
 // Raw writes cannot bypass the pause, daily limit, text checks or initial state.
 await assert.rejects(asker.ask(channel,'',input),/잠시 후/);
 const raw=(uid,change={},slot={})=>{const db=as(uid),key=String(9999999999999-Date.now())+'-'+'R'.repeat(20),b=writeBatch(db);b.set(doc(db,'flixQuestionSlots',uid),{id:key,day:Math.floor((Date.now()+32400000)/86400000),count:1,at:serverTimestamp(),...slot});b.set(doc(db,'flixQuestionOwners',key),{uid,createdAt:serverTimestamp()});b.set(doc(db,'flixQuestions',key),{channelId:channel,workId:'',...input,answer:'',answeredAt:null,visible:true,review:false,cleared:false,likes:0,reports:0,createdAt:serverTimestamp(),...change});return b.commit()};
 await assertFails(raw('q-asker',{},{count:2}));
 for(const change of [{likes:9},{answer:'가짜 답변',answeredAt:serverTimestamp()},{cleared:true},{text:'www.spam 보러 오세요'},{text:'이 병신 같은 작품'},{nick:'제작자'},{nick:'운영자 별'},{uid:'q-raw'},{channelId:'UC'+'z'.repeat(22)}])await assertFails(raw('q-raw',change));
 await assertFails(raw('q-raw',{},{count:2}));
 await env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),'flixQuestionSlots','q-full'),{id:'x',day:Math.floor((Date.now()+32400000)/86400000),count:5,at:Timestamp.fromMillis(Date.now()-60000)}));
 await assertFails(raw('q-full',{},{count:6}));await assertFails(raw('q-full',{},{count:1}));await assert.rejects(store('q-full').ask(channel,'',input),/하루에 5개/);
 await assertSucceeds(raw('q-raw'));
 // Only the verified channel answers, and only the answer changes.
 await assertFails(asker.answer(id,'내가 답함'));await assertSucceeds(creator.answer(id,'다음 주 금요일입니다.'));
 await assertFails(updateDoc(doc(as('q-creator'),'flixQuestions',id),{text:'질문을 바꿈'}));await assertFails(updateDoc(doc(as('q-creator'),'flixQuestions',id),{likes:50}));
 // Counts move only together with a private vote, in both directions.
 assert.equal((await store('q-v1').vote(id,'like')).likes,1);assert.equal((await store('q-v1').vote(id,'like')).likes,0);assert.equal((await store('q-v1').vote(id,'like')).likes,1);
 await assertFails(updateDoc(doc(as('q-v2'),'flixQuestions',id),{likes:2}));
 await assertFails(setDoc(doc(as('q-v2'),'flixQuestionVotes',id+'_q-v2'),{like:true,report:false,day:Math.floor((Date.now()+32400000)/86400000),updatedAt:serverTimestamp()}));
 for(const uid of ['q-v1','q-v2'])await assertSucceeds(store(uid).vote(id,'report'));
 assert.equal((await guest.list(channel)).items.length,2);assert.equal((await store('q-v3').vote(id,'report')).visible,false);
 assert.ok(!(await guest.list(channel)).items.some(q=>q.id===id));await assertFails(getDoc(doc(guestDb,'flixQuestions',id)));
 await assertFails(asker.reported());await assertFails(asker.review(id,true));
 assert.deepEqual((await owner.reported()).map(q=>q.id),[id]);assert.equal((await assertSucceeds(getCountFromServer(query(collection(env.authenticatedContext('owner').firestore(),'flixQuestions'),where('review','==',true),limit(50))))).data().count,1);await assertSucceeds(owner.review(id,true));assert.equal((await owner.reported()).length,0);
 assert.equal((await store('q-v4').vote(id,'report')).visible,true);
 await assertFails(store('q-other').remove(id));
 // The author cannot erase the private authorship and leave the public question behind.
 await assertFails(deleteDoc(doc(as('q-asker'),'flixQuestionOwners',id)));await assertSucceeds(asker.remove(id));
 const [rest]=(await guest.list(channel)).items;await assertFails(store('q-other').hide(rest.id));await assertSucceeds(creator.hide(rest.id));assert.equal((await guest.list(channel)).items.length,0);
 await assertSucceeds(owner.setBoard(channel,'채널',false));assert.equal((await guest.boards()).length,0);await assertFails(raw('q-late'));
});
test('viewer plaza: one private anonymous ballot a month, counted only together with the public tally',async()=>{
 const {saveVote}=await import('./flix-plaza-vote.mjs'),{monthOf,dayOf}=await import('./flix-plaza-core.mjs');
 const month=monthOf(Date.now()),anonymous={firebase:{sign_in_provider:'anonymous'}},as=uid=>env.authenticatedContext(uid,anonymous).firestore(),guest=env.unauthenticatedContext().firestore();
 const tally=(db,name='plaza-'+month)=>doc(db,'flixPublic',name),ballot=(db,uid,m=month)=>doc(db,'flixPlazaVotes',m+'_'+uid),counts=async()=>(await getDoc(tally(guest))).data()?.counts;
 await assertSucceeds(getDoc(tally(guest)));
 await assertSucceeds(saveVote(as('p1'),'p1','work-a'));await assertSucceeds(saveVote(as('p2'),'p2','work-a'));assert.deepEqual(await counts(),{'work-a':2});
 // Repeating a choice changes nothing; a quick change of mind waits a few seconds.
 await saveVote(as('p1'),'p1','work-a');assert.deepEqual(await counts(),{'work-a':2});await assertFails(saveVote(as('p1'),'p1','work-b'));
 const raw=(uid,next,{work='work-c',db=as(uid),name,m=month,extra={},own=uid}={})=>{const b=writeBatch(db),updatedAt=serverTimestamp();b.set(tally(db,name),{counts:next,updatedAt,...extra});b.set(ballot(db,own,m),{workId:work,day:dayOf(Date.now()),updatedAt});return b.commit()};
 await assertFails(raw('p3',{'work-a':2,'work-c':2}));await assertFails(raw('p3',{'work-a':1,'work-c':1}));await assertFails(raw('p3',{'work-c':1}));await assertFails(raw('p3',{'work-a':2,'work-c':1,'work-d':1}));
 await assertFails(raw('p3',{'work-a':2,'BAD ID':1},{work:'BAD ID'}));await assertFails(raw('p3',{'work-a':2,'work-c':1},{extra:{note:'x'}}));
 await assertFails(raw('p3',{'work-a':2,'work-c':1},{own:'p4'}));await assertFails(raw('p3',{'work-c':1},{name:'plaza-2020-01',m:'2020-01'}));await assertFails(raw('p3',{'work-c':1},{name:'catalog'}));
 await assertFails(raw('p3',{'work-a':2,'work-c':1},{db:env.authenticatedContext('p3',{firebase:{sign_in_provider:'google.com'}}).firestore()}));await assertFails(raw('p3',{'work-a':2,'work-c':1},{db:guest}));
 await assertFails(setDoc(tally(as('p3')),{counts:{'work-a':3},updatedAt:serverTimestamp()}));await assertFails(setDoc(ballot(as('p3'),'p3'),{workId:'work-a',day:dayOf(Date.now()),updatedAt:serverTimestamp()}));
 await assertSucceeds(raw('p3',{'work-a':2,'work-c':1}));
 // A ballot is readable only by its own browser and cannot be removed or listed.
 await assertSucceeds(getDoc(ballot(as('p1'),'p1')));await assertFails(getDoc(ballot(as('p2'),'p1')));await assertFails(getDoc(ballot(guest,'p1')));await assertFails(getDocs(collection(as('p1'),'flixPlazaVotes')));await assertFails(deleteDoc(ballot(as('p1'),'p1')));await assertFails(deleteDoc(tally(as('p1'))));
 await env.withSecurityRulesDisabled(c=>updateDoc(ballot(c.firestore(),'p1'),{updatedAt:Timestamp.fromMillis(Date.now()-60000)}));
 await assertSucceeds(saveVote(as('p1'),'p1','work-b'));assert.deepEqual(await counts(),{'work-a':1,'work-c':1,'work-b':1});
 await env.withSecurityRulesDisabled(c=>updateDoc(ballot(c.firestore(),'p3'),{updatedAt:Timestamp.fromMillis(Date.now()-60000)}));
 await assertSucceeds(saveVote(as('p3'),'p3','work-a'));assert.deepEqual(await counts(),{'work-a':2,'work-b':1});
});
test('YouTube moves are write-once private rows and answer alerts belong to one verified creator',async()=>{
 const day=Math.floor((Date.now()+32400000)/86400000),anonymous={firebase:{sign_in_provider:'anonymous'}},browser=env.authenticatedContext('mover',anonymous).firestore();
 const row=(db,target,{uid='mover',d=day,extra={}}={})=>setDoc(doc(db,'flixYoutubeVisits',uid+'_'+d+'_'+target),{uid,day:d,target,updatedAt:serverTimestamp(),...extra});
 await assertSucceeds(row(browser,'work-one'));await assertSucceeds(row(browser,'UC'+'m'.repeat(22)));
 await assertFails(row(browser,'work-one'));await assertFails(row(browser,'BAD ID'));await assertFails(row(browser,'work-two',{d:day-1}));await assertFails(row(browser,'work-two',{uid:'other'}));await assertFails(row(browser,'work-two',{extra:{note:'x'}}));
 await assertFails(row(studioUser('mover'),'work-two'));await assertFails(row(env.unauthenticatedContext().firestore(),'work-two'));
 const saved=doc(browser,'flixYoutubeVisits','mover_'+day+'_work-one');await assertFails(getDoc(saved));await assertFails(deleteDoc(saved));await assertFails(getDocs(collection(browser,'flixYoutubeVisits')));
 const device=(db,uid='push-creator')=>doc(db,'flixCreatorPushSubscriptions',uid),mine=studioUser('push-creator'),data={token:'t'.repeat(40),updatedAt:serverTimestamp()};
 await assertSucceeds(setDoc(device(mine),data));await assertSucceeds(getDoc(device(mine)));
 await assertFails(setDoc(device(mine),{...data,note:'x'}));await assertFails(setDoc(device(mine),{...data,token:'short'}));await assertFails(setDoc(device(mine,'other'),data));
 await assertFails(getDoc(device(studioUser('someone'))));await assertFails(setDoc(device(browser,'mover'),data));await assertFails(getDocs(collection(mine,'flixCreatorPushSubscriptions')));
 await assertSucceeds(deleteDoc(device(mine)));
});
test('an answer to the oldest of many requests still reaches its creator',async()=>{
 const {loadCreatorNews}=await import('./flix-creator-news.mjs'),uid='busy-creator',channel='UC'+'b'.repeat(22);
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),batch=writeBatch(db);
  batch.set(doc(db,'flixCreatorRoles',uid),{enabled:true,name:'제작자',channelId:channel});
  for(let i=0;i<41;i++)batch.set(doc(db,'flixStudioRequests','90000000000'+String(i).padStart(2,'0')+'-'+'a'.repeat(20)),{uid,channelId:channel,inbox:'',kind:'fix',state:i===40?'completed':'pending',reply:i===40?'고쳤습니다.':'',updatedAt:Timestamp.now()});
  await batch.commit();
 });
 assert.deepEqual((await assertSucceeds(loadCreatorNews(studioUser(uid),uid,channel))).map(x=>x.text),['작품 정보 정정 · 처리 완료']);
});

test('a creator applies with own videos three times a day; only the operator answers',async()=>{
 const claims={email_verified:true,firebase:{sign_in_provider:'google.com'}},admin=env.authenticatedContext('owner').firestore(),maker=env.authenticatedContext('works-maker',claims).firestore(),other=env.authenticatedContext('works-other',claims).firestore(),guest=env.unauthenticatedContext().firestore();
 const channel='UC'+'w'.repeat(22),day=Math.floor((Date.now()+9*3600000)/86400000),id=n=>'works-maker_'+day+'_'+n,ref=(db,n=1)=>doc(db,'flixCreatorWorks',id(n)),consent=doc(maker,'flixCreatorConsent',channel);
 const agreed={channelId:channel,uid:'works-maker',name:'Works',state:'agreed',termsVersion:1,agreedAt:serverTimestamp(),updatedAt:serverTimestamp(),processedAt:null};
 const data={uid:'works-maker',channelId:channel,kind:'new',workId:'',title:'작품',form:'single',genre:'SF',description:'소개',videos:'abcdefghijk',state:'pending',reply:'',createdAt:serverTimestamp(),updatedAt:serverTimestamp()};
 await assertFails(setDoc(ref(maker),data));
 await setDoc(doc(admin,'flixCreatorRoles','works-maker'),{channelId:channel,name:'Works',enabled:true,updatedAt:serverTimestamp()});await setDoc(doc(admin,'flixCreatorChannels',channel),{name:'Works',url:'https://www.youtube.com/channel/'+channel,ownerUid:'works-maker',updatedAt:serverTimestamp()});
 await assertFails(setDoc(ref(maker),data));
 // The consent and the first application are saved together.
 const both=writeBatch(maker);both.set(consent,agreed);both.set(ref(maker),data);await assertSucceeds(both.commit());
 for(const change of [{state:'approved'},{reply:'x'},{videos:'short'},{videos:Array(31).fill('abcdefghijk').join(' ')},{channelId:'UC'+'v'.repeat(22)},{uid:'works-other'},{title:''},{title:'a'.repeat(121)},{description:''},{description:'a'.repeat(501)},{form:'x'},{kind:'episodes'},{kind:'episodes',workId:'Bad Id'},{workId:'other'},{extra:1},{createdAt:Timestamp.now()}])await assertFails(setDoc(ref(maker,2),{...data,...change}));
 await assertFails(setDoc(ref(maker,4),data));await assertFails(setDoc(doc(maker,'flixCreatorWorks','works-maker_'+(day-1)+'_1'),data));await assertFails(setDoc(doc(maker,'flixCreatorWorks','free'),data));await assertFails(setDoc(ref(other,2),data));await assertFails(setDoc(ref(guest,2),data));
 await assertSucceeds(setDoc(ref(maker,2),{...data,videos:Array(30).fill('abcdefghijk').join(' ')}));await assertSucceeds(setDoc(ref(maker,3),{...data,kind:'episodes',workId:'yt-abcdefghijk',form:'ongoing',genre:'',description:''}));
 const mine=(db,uid='works-maker')=>getDocs(query(collection(db,'flixCreatorWorks'),where('uid','==',uid),orderBy(documentId()),limit(30)));
 assert.equal((await assertSucceeds(mine(maker))).size,3);await assertSucceeds(getDocs(query(collection(admin,'flixCreatorWorks'),where('state','==','pending'),orderBy(documentId()),limit(30))));
 await assertFails(mine(other));await assertFails(getDoc(ref(other)));await assertFails(getDoc(ref(guest)));await assertFails(getDocs(query(collection(maker,'flixCreatorWorks'),limit(30))));await assertFails(getDocs(query(collection(admin,'flixCreatorWorks'),limit(31))));
 const answer=(db,n,change)=>setDoc(ref(db,n),{state:'approved',workId:'yt-abcdefghijk',reply:'',updatedAt:serverTimestamp(),...change},{merge:true});
 await assertFails(answer(maker,1));await assertFails(answer(maker,1,{state:'pending',title:'바꾼 이름'}));await assertFails(answer(admin,1,{title:'바꾼 이름'}));await assertFails(answer(admin,2,{state:'declined'}));await assertFails(answer(admin,1,{state:'pending'}));
 await assertSucceeds(answer(admin,1));await assertSucceeds(answer(admin,2,{state:'declined',workId:'',reply:'이유'}));await assertFails(answer(admin,1,{state:'declined',reply:'x'}));
 await assertFails(deleteDoc(ref(maker,1)));await assertFails(deleteDoc(ref(maker,2)));await assertFails(deleteDoc(ref(other,3)));await assertFails(deleteDoc(ref(admin,3)));await assertSucceeds(deleteDoc(ref(maker,3)));
 await assertSucceeds(setDoc(consent,{...(await getDoc(consent)).data(),state:'withdrawn',updatedAt:serverTimestamp(),processedAt:null}));await assertFails(setDoc(ref(maker,3),data));
});
