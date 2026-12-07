import assert from 'node:assert/strict';
import test from 'node:test';
import {deriveBorrowAcademicYears} from '../borrow-year-access.js';
import {mutateStaffYears} from '../staff-year-mutations.js';
import {createAcademicYearTestRuntime} from '../../tools/lib/academic-year-test-runtime.mjs';
test('borrow access derives only from active positions with matching years and page access',()=>{
 const positions=[{code:'SGCU68.10.00.01-001'},{code:'SGCU69.10.01.04-001',allowedPages:['borrow-assets-staff']},{code:'SGCU70.10.01.04-001',allowedPages:['other']},{code:'SGCU71.10.00.01-001',active:false},{code:'SGCU72.10.00.01-001',revoked:true},{code:'SGCU73.10.00.01-001',academicYear:'2574'}];
 assert.deepEqual(deriveBorrowAcademicYears(positions),['2568','2569']);
 assert.deepEqual(deriveBorrowAcademicYears(Array.from({length:30},(_,i)=>i===29?positions[1]:positions[0])),['2568','2569']);
});
test('annual staff service refreshes derived access on revocation and rejects client forgery',async()=>{
 const f=createAcademicYearTestRuntime(),path='staffProfiles/member@example.com';
 const call=data=>mutateStaffYears('Bearer admin',{operations:[{path,type:'set',expected:structuredClone(f.records.get(path)||null),data}]},{auth:f.auth,db:f.db,timestamp:()=>123});
 await call({positions:[{name:'เหรัญญิก',code:'SGCU68.10.00.01-001',allowedPages:[]}]});
 assert.deepEqual(f.records.get(path).borrowAcademicYears,['2568']);
 await assert.rejects(call({borrowAcademicYears:['2569']}),{status:400});
 await call({positions:[]});assert.deepEqual(f.records.get(path).borrowAcademicYears,[]);
});
