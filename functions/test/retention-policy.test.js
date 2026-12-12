import test from 'node:test';
import assert from 'node:assert/strict';
import {addMonths,recordDeadline,staffDeadline,canRenew,isTreasurer,DAY} from '../retention-policy.js';
const t=value=>Date.parse(value),cfg={legacyStartedAt:'2026-12-10T00:00:00+07:00'};
test('calendar months clamp month-end and leap days in Bangkok',()=>{
 assert.equal(new Date(addMonths('2024-02-29T23:00:00+07:00',24)).toISOString(),'2026-02-28T16:00:00.000Z');
 assert.equal(new Date(addMonths('2024-01-31T00:00:00+07:00',15)).toISOString(),'2025-04-29T17:00:00.000Z');
});
test('unfinished, review holds and future bookings cannot expire',()=>{
 const now=t('2030-01-01');
 assert.equal(recordDeadline('borrowAssetRequests',{status:'received',updatedAt:'2020-01-01'},cfg,now).state,'hold');
 assert.equal(recordDeadline('borrowAssetRequests',{status:'returned',updatedAt:'2020-01-01',retentionHold:true},cfg,now).state,'hold');
 assert.equal(recordDeadline('meetingRoomBookings',{status:'approved',date:'2031-01-01',endTime:'12:00'},cfg,now).state,'hold');
 assert.equal(recordDeadline('budgetApprovalRequests',{status:'approved',reviewedAt:'2020-01-01'},cfg,now).state,'hold');
});
test('closed records use completion; legacy uses immutable release date',()=>{
 const d={status:'returned',createdAt:'2020-01-01',updatedAt:'2026-12-10T00:00:00+07:00'};
 const deadline=addMonths(cfg.legacyStartedAt,15);
 assert.equal(recordDeadline('borrowAssetRequests',d,cfg,deadline-1).state,'keep');
 assert.equal(recordDeadline('borrowAssetRequests',d,cfg,deadline).state,'delete');
 assert.equal(recordDeadline('budgetMeetings',{status:'closed'},cfg,deadline).anchor,t(cfg.legacyStartedAt));
 assert.equal(recordDeadline('budgetMeetings',{status:'closed'},{},deadline).state,'hold');
});
test('staff warning, suspension, grace and final notice boundaries',()=>{
 const p={code:'SGCU69.10.01.04-001'},a={createdAt:'2024-12-10T00:00:00+07:00'},expiry=addMonths(a.createdAt,24);
 assert.equal(staffDeadline(p,a,{},cfg,expiry-30*DAY-1).state,'keep');
 assert.equal(staffDeadline(p,a,{},cfg,expiry-30*DAY).state,'warning');
 assert.equal(staffDeadline(p,a,{},cfg,expiry).state,'suspended');
 assert.equal(staffDeadline(p,a,{},cfg,expiry+23*DAY).finalWarning,true);
 assert.equal(staffDeadline(p,a,{},cfg,expiry+30*DAY).state,'delete');
 assert.equal(staffDeadline(p,a,{retentionHold:true},cfg,expiry+30*DAY).state,'hold');
});
test('treasurer exemption includes old revoked positions, never assistant treasurer',()=>{
 assert.equal(staffDeadline({name:'เหรัญญิก',active:false},null,{},cfg,t('2040-01-01')).state,'exempt');
 assert.equal(isTreasurer({name:'ผู้ช่วยเหรัญญิก',code:'SGCU69.10.01.04-001'}),false);
 assert.equal(canRenew({positions:[{name:'เหรัญญิก',code:'SGCU68.10.00.01-001'}]},'2568'),true);
 assert.equal(canRenew({positions:[{name:'เหรัญญิก',code:'SGCU69.10.00.01-001'}]},'2568'),false);
 assert.equal(canRenew({positions:[{name:'หัวหน้าสตาฟ',code:'SGCU68.10.01.02-001'}]},'2568'),false);
 assert.equal(canRenew({positions:[{name:'เหรัญญิก',active:false,code:'SGCU68.10.00.01-001'}]},'2568'),false);
});
test('head-staff name never gains the treasurer exemption from a shared legacy code',()=>{
 assert.equal(isTreasurer({name:'หัวหน้าสตาฟ',code:'SGCU68.10.00.01-001'}),false);
});

 test('account mirror marks expired and suspended staff inactive',async()=>{
  const {buildStaffAccount}=await import('../staff-accounts.js');
  const model=buildStaffAccount({user:{uid:'u',email:'u@example.com'},profile:{positions:[{code:'SGCU68.10.01.04-001',retentionSuspended:true},{code:'SGCU69.10.01.04-001',retentionExpiresAt:new Date(0)}]}});
  assert.deepEqual([...model.positions.values()].map(p=>p.assignmentState),['inactive','inactive']);
 });

test('overview counts deadlines within 30 days and excludes active work and exemptions',async()=>{
 const {summarizeDeadlines}=await import('../retention-service.js');
 const now=t('2026-12-13T00:00:00+07:00'),summary={upcoming:{},review:{}};
 summarizeDeadlines(summary,'staffProfiles',{rows:[
  {state:'suspended',deleteAt:now+30*DAY},{state:'suspended',deleteAt:now+DAY},
  {state:'warning',deleteAt:now+30*DAY+1},{state:'exempt'},{state:'delete',deleteAt:now},
  {state:'hold',reason:'review-hold',deleteAt:now+DAY}
 ]},now);
 for(const reason of ['unfinished','closure-required'])summarizeDeadlines(summary,'budgetApprovalRequests',{state:'hold',reason},now);
 assert.deepEqual(summary,{upcoming:{staffProfiles:{count:2,first:now+DAY}},review:{staffProfiles:1,budgetApprovalRequests:1}});
});
