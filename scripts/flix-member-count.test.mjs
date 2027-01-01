import {test} from 'node:test';import assert from 'node:assert/strict';
import {countMembers,memberCountDue} from './flix-member-count.mjs';
const now=Date.parse('2027-01-01T00:00:00Z'),user=(days,extra={})=>({uid:'secret',email:'someone@example.com',disabled:false,providerData:[{providerId:'google.com'}],metadata:{creationTime:new Date(now-days*86400000).toUTCString()},...extra});
test('only active Google accounts are members, across every page, and only totals are returned',async()=>{
 const pages={first:{users:[user(1),user(30),user(1,{providerData:[]})],pageToken:'next'},next:{users:[user(6),user(8),user(1,{disabled:true})]}},asked=[];
 const r=await countMembers({listUsers:async(size,token)=>{asked.push(token);return pages[token||'first']}},now);
 assert.deepEqual(r,{total:4,week:2,at:now});assert.deepEqual(asked,[undefined,'next']);
});
test('members are counted once an hour and again when the stored time is missing or wrong',()=>{
 assert.equal(memberCountDue(undefined,now),true);assert.equal(memberCountDue(now-3599999,now),false);assert.equal(memberCountDue(now-3600000,now),true);assert.equal(memberCountDue(now+1000,now),true);
});
