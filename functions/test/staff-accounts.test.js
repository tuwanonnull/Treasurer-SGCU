import test from 'node:test';
import assert from 'node:assert/strict';
import {buildStaffAccount} from '../staff-accounts.js';
const user={uid:'u1',email:'person@example.com',displayName:'Person'};
const position=(year,id)=>({name:'Assistant',code:`SGCU${year.slice(-2)}.10.01.04-001`,academicYear:year,sourceApplicationId:id,allowedPages:['borrow-assets-staff']});
test('one UID retains multiple years/positions and original requests',()=>{
 const positions=[position('2568','a'),position('2569','b')];
 const applications=positions.map((p,i)=>({id:p.sourceApplicationId,data:{applicantUid:'u1',applicantEmail:user.email,status:'approved',requestedPosition:'Original '+i,approvedPosition:p.name}}));
 const model=buildStaffAccount({user,profile:{positions},applications});
 assert.equal(model.account.uid,'u1');assert.equal(model.positions.size,2);assert.equal(model.requests.size,2);
 assert.deepEqual([...model.positions.values()].map(p=>p.academicYear),['2568','2569']);
 assert.equal(model.requests.get('a').requestedPosition,'Original 0');
 const renamed=buildStaffAccount({user,profile:{positions:[{...positions[0],name:'New name',code:'SGCU68.10.02.04-002'},positions[1]]}});
 assert.deepEqual([...model.positions.keys()],[...renamed.positions.keys()]);
});
test('refuses identity, year and position-key collisions',()=>{
 assert.throws(()=>buildStaffAccount({user,applications:[{id:'a',data:{applicantEmail:user.email,applicantUid:'someone-else'}}]}),/uid-conflict/);
 assert.throws(()=>buildStaffAccount({user,profile:{email:'other@example.com'}}),/email-conflict/);
 assert.throws(()=>buildStaffAccount({user,profile:{positions:[{...position('2568','a'),academicYear:'2569'}]}}),/year-conflict/);
 assert.throws(()=>buildStaffAccount({user,profile:{positions:[position('2568','a'),position('2569','a')]}}),/duplicate/);
});
test('never resurrects grants from approved request history; preserves revoked state',()=>{
 const model=buildStaffAccount({user,profile:{positions:[]},applications:[{id:'a',data:{applicantEmail:user.email,status:'approved'}}]});
 assert.equal(model.positions.size,0);assert.equal(model.requests.size,1);
 const inactive=buildStaffAccount({user,profile:{positions:[{...position('2568','a'),revoked:true}]}});
 assert.equal([...inactive.positions.values()][0].assignmentState,'inactive');
});
test('legacy single position keeps original code and inferred year without guessing missing year',()=>{
 const model=buildStaffAccount({user,profile:{position:'Legacy',positionCode:'SGCU68.10.01.04-001'}});
 assert.equal([...model.positions.values()][0].academicYear,'2568');
 const unknown=buildStaffAccount({user,profile:{positions:[{name:'Unknown',sourceApplicationId:'old'}]}});
 assert.equal([...unknown.positions.values()][0].academicYear,null);
});
