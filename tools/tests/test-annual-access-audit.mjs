import assert from 'node:assert/strict';
import {auditAnnualAccess} from '../release/annual-access-audit.mjs';
const row=(id,data)=>({id,data});
const collections={staffProfiles:[row('valid',{positions:[{code:'SGCU68.10.00.01-001'}]}),row('unknown',{role:'0'}),row('conflict',{positions:[{code:'SGCU68.10.00.01-001',academicYear:'2569'}]})],borrowAssetRequests:[row('may',{pickupDate:'2026-05-31',academicYear:'2569'}),row('june',{pickupDate:'2026-06-01',academicYear:'2569'}),row('bad',{pickupDate:'2026-02-31'})],budgetMeetings:[row('no-guess',{title:'ปี 2569',createdAt:'2026-06-01',status:'active'}),row('explicit',{academicYear:'2568'})],budgetMeetingPolls:[row('linked',{meetingId:'explicit'})]};
const before=structuredClone(collections),report=auditAnnualAccess(collections);assert.deepEqual(collections,before);assert.equal(report.mode,'read-only');assert.equal(report.ready,false);assert.equal(report.plans.length,1);assert.deepEqual(report.plans[0].fields.budgetAcademicYears,['2568']);assert.equal(report.issues.find(i=>i.id==='may').candidateYear,'2568');assert(!report.issues.some(i=>i.id==='june'));assert(!report.issues.find(i=>i.id==='no-guess').candidateYear);assert.equal(report.issues.find(i=>i.id==='linked').candidateYear,'2568');assert.equal(auditAnnualAccess({}, {complete:false}).ready,false);
console.log('Annual audit: read-only analysis, explicit-year evidence, June boundary, invalid dates, conflicting positions and incomplete scan fail closed passed.');
for(const flag of [{revoked:true},{revokedAt:123},{active:false}]){
 const legacy=auditAnnualAccess({staffProfiles:[row('legacy',{position:'เหรัญญิก',positionCode:'SGCU69.10.00.01-001',...flag})]});
 assert.equal(legacy.issues.length,0);
 assert.deepEqual(legacy.plans[0].fields,{borrowAcademicYears:[],budgetAcademicYears:[],headAcademicYears:[]});
}
