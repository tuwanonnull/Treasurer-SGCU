import assert from 'node:assert/strict';
import test from 'node:test';
import {mutateStaffYears} from '../staff-year-mutations.js';
import {createAcademicYearTestRuntime} from '../../tools/lib/academic-year-test-runtime.mjs';
const position=(year,name='ผู้ช่วยเหรัญญิก',id=year)=>({name,code:`SGCU${year.slice(-2)}.10.01.04-001`,academicYear:year,yy:'01',zz:'04',allowedPages:['borrow-assets-staff'],sourceApplicationId:id});
function fixture(){const f=createAcademicYearTestRuntime();return {...f,op:(path,data,type='set')=>({path,type,...(data?{data}:{}),expected:structuredClone(f.records.get(path)||null)}),mutate:(actor,operations)=>mutateStaffYears('Bearer '+actor,{operations},{auth:f.auth,db:f.db,timestamp:()=>123})};}
test('own-year assignments, preservation of other years and forged mirror flags',async()=>{
 const f=fixture(),path='staffProfiles/member@example.com';
 await f.mutate('head68',[f.op(path,{email:'member@example.com',positions:[position('2568')]})]);
 await f.mutate('head69',[f.op(path,{positions:[...f.records.get(path).positions,position('2569')]})]);
 const both=f.records.get(path).positions;
 await assert.rejects(f.mutate('head68',[f.op(path,{positions:[position('2568')]})]),{status:403});
 await assert.rejects(f.mutate('head68',[f.op(path,{positions:[position('2568'),{...position('2569'),name:'หัวหน้าสตาฟ'}]})]),{status:403});
 await f.mutate('head68',[f.op(path,{positions:both.filter(p=>p.academicYear==='2569'),role:'0',positionCode:'SGCU68.10.00.01-001'})]);
 assert.equal(f.records.get(path).positions.length,1);assert.equal(f.records.get(path).positions[0].academicYear,'2569');assert.equal(f.records.get(path).role,'1');
});
test('cannot grant self another year, spoof year, or chain elevation inside a batch',async()=>{
 const f=fixture(),path='staffProfiles/'+f.users.head68.email,original=f.records.get(path);
 const future={...position('2569','หัวหน้าสตาฟ'),code:'SGCU69.10.00.01-001'};
 await assert.rejects(f.mutate('head68',[f.op(path,{positions:[...original.positions,future]})]),{status:403});
 await assert.rejects(f.mutate('head68',[f.op(path,{positions:[{...future,academicYear:'2568'}]})]),{status:400});
 await assert.rejects(f.mutate('head68',[f.op(path,{positions:[future]}),f.op('staffProfiles/new@example.com',{positions:[future]})]),{status:403});
 assert.deepEqual(f.records.get(path),original);
 await assert.rejects(f.mutate('admin',[f.op(path,{systemPosition:{id:'system-admin'}})]),{status:400});
});
test('profile and review commit atomically, reject another year and stale reads',async()=>{
 const f=fixture(),path='staffProfiles/new@example.com',request='staffApplications/request';
 f.records.set(request,{applicantEmail:'new@example.com',academicYear:'2569',status:'pending'});
 await assert.rejects(f.mutate('head68',[f.op(path,{positions:[position('2568')]}),f.op(request,{status:'approved'})]),{status:403});
 assert.equal(f.records.has(path),false);assert.equal(f.records.get(request).status,'pending');
 const ops=[f.op(path,{positions:[position('2569','ผู้ช่วยเหรัญญิก','request')]}),f.op(request,{status:'approved',approvedPositionCode:position('2569').code})];
 await f.mutate('head69',ops);await assert.rejects(f.mutate('head69',ops),{status:409});
 assert.equal(f.records.get(request).status,'approved');
});
test('system admins manage all years; former heads, ordinary staff and missing-year legacy fail closed',async()=>{
 const f=fixture(),path='staffProfiles/new@example.com';
 await f.mutate('admin',[f.op(path,{positions:[position('2568'),position('2569')]})]);
 await assert.rejects(f.mutate('staff',[f.op(path,{positions:[]})]),{status:403});
 await assert.rejects(f.mutate('head68',[f.op(path,null,'delete')]),{status:403});
 await f.mutate('admin',[f.op('staffProfiles/'+f.users.head68.email,{positions:[]})]);
 await assert.rejects(f.mutate('head68',[f.op(path,{positions:[position('2568')]})]),{status:403});
 f.records.set('staffApplications/legacy',{applicantEmail:'legacy@example.com',status:'pending'});
 await assert.rejects(f.mutate('head69',[f.op('staffApplications/legacy',{academicYear:'2569',status:'approved'})]),{status:403});
 await f.mutate('admin',[f.op('staffApplications/legacy',{academicYear:'2568',status:'pending'})]);
 assert.equal(f.records.get('staffApplications/legacy').academicYear,'2568');
});

test('status-only approval cannot create a misleading approved application',async()=>{
 const f=fixture();f.records.set('staffApplications/request',{applicantEmail:'new@example.com',academicYear:'2569',status:'pending'});
 await assert.rejects(f.mutate('head69',[f.op('staffApplications/request',{status:'approved',approvedPositionCode:position('2569').code})]),{status:409});
 assert.equal(f.records.get('staffApplications/request').status,'pending');
});

test('revoked flag blocks actor authority and cannot be cleared by another year head',async()=>{
 const f=fixture(),actorPath='staffProfiles/'+f.users.head68.email;
 const profile=f.records.get(actorPath);f.records.set(actorPath,{...profile,positions:profile.positions.map(p=>({...p,revoked:true}))});
 await assert.rejects(f.mutate('head68',[f.op('staffProfiles/new@example.com',{positions:[position('2568')]})]),{status:403});
 const path='staffProfiles/member@example.com',revoked={...position('2568'),revoked:true};
 f.records.set(path,{positions:[revoked,position('2569')]});
 await assert.rejects(f.mutate('head69',[f.op(path,{positions:[{...revoked,revoked:false},position('2569')]})]),{status:403});
 await f.mutate('admin',[f.op(path,{positions:[{...revoked,name:'ชื่อแก้ไข'},position('2569')]})]);
 assert.equal(f.records.get(path).positions[0].revoked,true);
 assert.deepEqual(f.records.get(path).borrowAcademicYears,['2569']);
 await f.mutate('admin',[f.op(path,{positions:[{...f.records.get(path).positions[0],revoked:false},position('2569')]})]);
 assert.deepEqual(f.records.get(path).borrowAcademicYears,['2568','2569']);
});

test('routine legacy profile edits preserve revocation and cannot rebuild grants',async()=>{
 for(const flag of [{revoked:true},{revokedAt:123},{active:false}]){
  const f=fixture(),path='staffProfiles/legacy@example.com';
  f.records.set(path,{position:'เหรัญญิก',positionCode:'SGCU69.10.00.01-001',...flag});
  await f.mutate('admin',[f.op(path,{name:'แก้ข้อมูลทั่วไป'})]);
  assert.deepEqual(f.records.get(path).headAcademicYears,[]);
  for(const [key,value] of Object.entries(flag))assert.equal(f.records.get(path).positions[0][key],value);
 }
});
