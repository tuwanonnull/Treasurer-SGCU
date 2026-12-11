import test from 'node:test';
import assert from 'node:assert/strict';
import { readAuthDirectory, canReadAuthDirectory, authDirectoryRow } from '../auth-directory.js';
const caller = {uid:'admin',email:'tuwanon.kimchiang@gmail.com',emailVerified:true};
const record = (uid,email='member@chula.ac.th') => ({uid,email,displayName:'สมาชิก',providerData:[{providerId:'google.com'}],metadata:{creationTime:'2026-10-01T00:00:00Z',lastSignInTime:'2026-11-20T00:00:00Z'},passwordHash:'SECRET',passwordSalt:'SECRET',customClaims:{admin:true},tokensValidAfterTime:'SECRET'});
function deps(overrides={}) {
 return {auth:{verifyIdToken:async(_token,revoked)=>{assert.equal(revoked,true);return caller;},getUser:async()=>caller,listUsers:async()=>({users:[record('a')]}) ,...overrides},getProfile:async()=>null};
}
test('only approved directory grants; no broad staff fallback',()=>{
 assert.equal(canReadAuthDirectory('x@chula.ac.th',null),false);
 for(const page of ['system-data-staff','activity-log-staff']) assert.equal(canReadAuthDirectory('x@chula.ac.th',{allowedPages:[page]}),false);
 assert.equal(canReadAuthDirectory('x@chula.ac.th',{allowedPages:['dashboard-staff']}),false);
 assert.equal(canReadAuthDirectory('x@chula.ac.th',{allowedPages:['visitor-stats-staff']}),true);
 assert.equal(canReadAuthDirectory('x@chula.ac.th',{positions:[{permissions:{allowedPages:['visitor-stats-staff']}}]}),true);
 assert.equal(canReadAuthDirectory('x@chula.ac.th',{disabled:true,allowedPages:['visitor-stats-staff']}),false);
});
test('reject missing, revoked, disabled and unauthorized callers before listing',async()=>{
 await assert.rejects(readAuthDirectory('',{},deps()),{status:401});
 await assert.rejects(readAuthDirectory('Bearer token',{},deps({verifyIdToken:async()=>{throw Error();}})),{status:401});
 await assert.rejects(readAuthDirectory('Bearer token',{},deps({getUser:async()=>({...caller,disabled:true})})),{status:403});
 const unauthorized={...caller,email:'x@chula.ac.th'};
 await assert.rejects(readAuthDirectory('Bearer token',{},deps({verifyIdToken:async()=>unauthorized,getUser:async()=>unauthorized,listUsers:()=>assert.fail('Must not list')})),{status:403});
});
test('DTO excludes secrets and returns Auth metadata',async()=>{
 const row=authDirectoryRow(record('a'));
 assert.equal(row.createdAt,'2026-10-01T00:00:00Z');assert.equal(row.lastSignInAt,'2026-11-20T00:00:00Z');
 assert.equal(JSON.stringify(row).includes('SECRET'),false);assert.equal('customClaims' in row,false);
 const result=await readAuthDirectory('Bearer token',{},deps());assert.equal(result.rows.length,1);
});
test('search advances through unmatched batches; provider/status filters and cursor are preserved',async()=>{
 const calls=[];
 const result=await readAuthDirectory('Bearer token',{search:'target',provider:'google.com',status:'disabled'},deps({listUsers:async(size,cursor)=>{
  calls.push([size,cursor]);return cursor?{users:[{...record('target'),disabled:true}],pageToken:undefined}:{users:[record('other')],pageToken:'next'};
 }}));
 assert.equal(result.rows.length,1);assert.equal(result.cursor,null);assert.deepEqual(calls,[[50,undefined],[50,'next']]);
});
test('bounded scan and malformed filters',async()=>{
 let count=0;const result=await readAuthDirectory('Bearer token',{search:'unmatched'},deps({listUsers:async()=>({users:[record('other')],pageToken:String(++count)})}));
 assert.equal(count,10);assert.equal(result.more,true);assert.equal(result.rows.length,0);
 await assert.rejects(readAuthDirectory('Bearer token',{status:'invalid'},deps()),{status:400});
});
test('live position catalog grants and revocations override embedded position permissions',()=>{
 const profile={positions:[{name:'ตรวจระบบ',allowedPages:['visitor-stats-staff']}]};
 assert.equal(canReadAuthDirectory('x@chula.ac.th',profile,[{name:'ตรวจระบบ',allowedPages:[]}]),false);
 assert.equal(canReadAuthDirectory('x@chula.ac.th',{positions:[{name:'ตรวจระบบ'}]},[{name:'ตรวจระบบ',allowedPages:['visitor-stats-staff']}]),true);
});
test('temporary accounts require a current approved access interval',async()=>{
 const user={...caller,email:'temporary@example.com'};
 const d=deps({verifyIdToken:async()=>user,getUser:async()=>user});d.getProfile=async()=>({allowedPages:['visitor-stats-staff']});
 await assert.rejects(readAuthDirectory('Bearer token',{},d),{status:403});
 const now=Date.now();d.now=now;d.getAccess=async()=>({email:user.email,active:true,status:'approved',startsAt:new Date(now-1000).toISOString(),endsAt:new Date(now+1000).toISOString()});
 assert.equal((await readAuthDirectory('Bearer token',{},d)).rows.length,1);
 d.now=now+1000;await assert.rejects(readAuthDirectory('Bearer token',{},d),{status:403});
});

test('date filtering includes the Bangkok end date and page reads stay at most 50',async()=>{
 const users=[record('before'),record('start'),record('end'),record('after')];
 ['2026-11-28T16:59:59Z','2026-11-28T17:00:00Z','2026-11-29T16:59:59Z','2026-11-29T17:00:00Z'].forEach((date,i)=>users[i].metadata.lastSignInTime=date);
 const result=await readAuthDirectory('Bearer token',{startDate:'2026-11-29',endDate:'2026-11-29'},deps({listUsers:async size=>{assert.equal(size,50);return {users};}}));
 assert.deepEqual(result.rows.map(row=>row.uid),['start','end']);
 await assert.rejects(readAuthDirectory('Bearer token',{pageSize:51},deps()),{status:400});
 await assert.rejects(readAuthDirectory('Bearer token',{startDate:'2026-02-30'},deps()),{status:400});
});
test('filtered pages fill exactly 50 without skipping the next Auth cursor',async()=>{
 let calls=0;
 const result=await readAuthDirectory('Bearer token',{search:'match'},deps({listUsers:async size=>{
  calls++;assert.equal(size,calls===1?50:25);
  return {users:Array.from({length:size},(_,i)=>record(`${calls}-${i}`,calls===1&&i<25?'other@example.com':'match@example.com')),pageToken:`cursor-${calls}`};
 }}));
 assert.equal(result.rows.length,50);assert.equal(result.cursor,'cursor-2');assert.equal(calls,2);
});
test('external system admin can read directory; revoked initial email loses its override',async()=>{
 const external={uid:'backup',email:'backup@example.com',emailVerified:true};
 const directory={...deps({verifyIdToken:async()=>external,getUser:async()=>external}),getSystemAccess:async()=>({initialized:true,active:true})};
 assert.equal((await readAuthDirectory('Bearer token',{},directory)).rows.length,1);
 directory.getSystemAccess=async()=>({initialized:true,active:false});
 await assert.rejects(readAuthDirectory('Bearer token',{},directory),{status:403});
 await assert.rejects(readAuthDirectory('Bearer token',{}, {...deps(),getSystemAccess:directory.getSystemAccess}),{status:403});
});
