import test from 'node:test';
import assert from 'node:assert/strict';
import {assignStaffPosition} from '../staff-direct-assignment.js';
import {createAcademicYearTestRuntime} from '../../tools/lib/academic-year-test-runtime.mjs';
function fixture(){
 const f=createAcademicYearTestRuntime();
 f.auth.getUserByEmail=async email=>{const user=Object.values(f.users).find(u=>u.email===email);if(!user)throw Object.assign(Error('missing'),{code:'auth/user-not-found'});return user};
 f.records.set('staffPositionCatalog/assistant',{name:'ผู้ช่วยเหรัญญิก',divisionCodeYY:'01',levelCodeZZ:'04',allowedPages:['borrow-assets-staff']});
 const input={action:'assign',email:'outsider@example.com',academicYear:'2569',positionId:'assistant',requestId:'direct-00000000-0000-0000-0000-000000000001'};
 return {...f,input,call:(actor,changes={})=>assignStaffPosition('Bearer '+actor,{...input,...changes},{...f,timestamp:()=>123})};
}
test('direct assignment creates linked history and audit, preserves existing positions, and retries once',async()=>{
 const f=fixture();const old={name:'เก่า',code:'SGCU68.10.02.04-003',academicYear:'2568',allowedPages:['login'],sourceApplicationId:'old'};
 f.records.set('staffProfiles/outsider@example.com',{positions:[old],name:'ชื่อเดิม'});
 const result=await f.call('head69');assert.equal(result.code,'SGCU69.10.01.04-001');
 const profile=f.records.get('staffProfiles/outsider@example.com');assert.deepEqual(profile.positions[0],{...old,yy:'02',zz:'04'});assert.equal(profile.positions.length,2);
 assert.equal(profile.positions[1].sourceApplicationId,f.input.requestId);
 assert.equal(f.records.get('staffApplications/'+f.input.requestId).source,'direct-assignment');
 assert.equal([...f.records].filter(([key])=>key.startsWith('staffYearAudit/')).length,1);
 assert.equal((await f.call('head69')).replayed,true);
 assert.equal(f.records.get('staffPositionCodeCounters/69-10-01-04').lastSeq,1);
 await assert.rejects(f.call('head69',{requestId:'direct-00000000-0000-0000-0000-000000000002'}),{status:409});
});
test('annual authorization and identity failures leave no assignment',async()=>{
 for(const actor of ['head68','staff','outsider']){const f=fixture();await assert.rejects(f.call(actor),{status:403});assert.equal(f.records.has('staffProfiles/outsider@example.com'),false)}
 const f=fixture();await assert.rejects(f.call('admin',{email:'missing@example.com'}),{status:404});
 f.users.outsider.disabled=true;await assert.rejects(f.call('admin'),{status:409});
 f.users.outsider.disabled=false;f.users.outsider.emailVerified=false;await assert.rejects(f.call('admin'),{status:409});
});
test('server catalog controls permissions and counter continues across users',async()=>{
 const f=fixture();await assert.rejects(f.call('admin',{allowedPages:['system-data-staff']}),{status:400});
 await assert.rejects(f.call('admin',{positionId:'missing'}),{status:400});
 await f.call('admin');
 const second=await f.call('admin',{email:'head68@example.com',requestId:'direct-00000000-0000-0000-0000-000000000002'});
 assert.equal(second.code,'SGCU69.10.01.04-002');
 assert.deepEqual(f.records.get('staffProfiles/outsider@example.com').positions[0].allowedPages,['borrow-assets-staff']);
 await assert.rejects(f.call('admin',{email:'staff@example.com'}),{status:409});
});
