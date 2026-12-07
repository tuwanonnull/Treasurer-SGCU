import assert from 'node:assert/strict';
import test from 'node:test';
import {deriveBudgetAcademicYears} from '../borrow-year-access.js';
import {mutateStaffYears} from '../staff-year-mutations.js';
import {createAcademicYearTestRuntime} from '../../tools/lib/academic-year-test-runtime.mjs';
test('budget authority follows the matching annual position, not a page granted in another year',()=>{
 const positions=[{code:'SGCU68.10.01.04-001',allowedPages:['budget-approval-staff']},{code:'SGCU69.10.01.04-001',allowedPages:['borrow-assets-staff']},{code:'SGCU70.10.00.01-001',revoked:true},{code:'SGCU71.10.00.01-001',academicYear:'2572'}];
 assert.deepEqual(deriveBudgetAcademicYears(positions),['2568']);
 assert.deepEqual(deriveBudgetAcademicYears([{name:'เหรัญญิก',academicYear:'2569'}]),['2569']);
});
test('staff service derives budget authority and removes it on position revocation; client cannot forge it',async()=>{
 const f=createAcademicYearTestRuntime(),path='staffProfiles/budget@example.com';
 const call=data=>mutateStaffYears('Bearer admin',{operations:[{path,type:'set',expected:structuredClone(f.records.get(path)||null),data}]},{auth:f.auth,db:f.db,timestamp:()=>123});
 await call({positions:[{name:'สตาฟ',code:'SGCU68.10.01.04-001',allowedPages:['budget-approval-staff']},{name:'สตาฟ',code:'SGCU69.10.01.04-001',allowedPages:['borrow-assets-staff']}]});
 assert.deepEqual(f.records.get(path).budgetAcademicYears,['2568']);assert.deepEqual(f.records.get(path).borrowAcademicYears,['2569']);
 await assert.rejects(call({budgetAcademicYears:['2569']}),{status:400});
 await call({positions:[]});assert.deepEqual(f.records.get(path).budgetAcademicYears,[]);
});
