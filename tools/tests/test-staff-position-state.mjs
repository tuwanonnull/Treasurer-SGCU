import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createAcademicYearTestRuntime} from '../lib/academic-year-test-runtime.mjs';
import {mutateStaffYears} from '../../functions/staff-year-mutations.js';
const source=await readFile('web/js/features/staff/app.staff-access.parts/access-and-position-policy.js.inc','utf8');
const start=source.indexOf('  const toPositionEntry ='),end=source.indexOf('  const sameStringList =',start);
const context=vm.createContext({normalizePositionText:s=>String(s).trim(),normalizeCode2:s=>String(s),normalizeAllowedPages:p=>p||[],readAllowedPagesInput:p=>p.allowedPages||[],normalizeConfiguredAllowedPages:p=>p||[]});
vm.runInContext(source.slice(start,end)+'\nglobalThis.readPositions=extractExistingPositionsFromProfile;globalThis.buildProfile=buildProfileFieldsFromPositions;',context);
const clone=x=>JSON.parse(JSON.stringify(x));
for(const state of [{revoked:true},{revokedAt:{seconds:123,nanoseconds:0}},{active:false}]){
 const original={name:'เหรัญญิก',code:'SGCU68.10.00.01-001',academicYear:'2568',allowedPages:[],...state};
 const normalized=clone(context.buildProfile(context.readPositions({positions:[original]})));
 for(const [key,value] of Object.entries(state))assert.deepEqual(normalized.positions[0][key],value,'Browser normalization must retain '+key);
 const legacy=clone(context.readPositions({position:original.name,positionCode:original.code,academicYear:'2568',...state}));
 for(const [key,value] of Object.entries(state))assert.deepEqual(legacy[0][key],value,'Legacy normalization must retain '+key);
 const f=createAcademicYearTestRuntime(),path='staffProfiles/member@example.com';f.records.set(path,{positions:[original]});
 // A routine edit by an administrator must not silently restore annual grants.
 normalized.positions[0].name='หัวหน้าสตาฟ';
 await mutateStaffYears('Bearer admin',{operations:[{path,type:'set',expected:clone(f.records.get(path)),data:normalized}]},{auth:f.auth,db:f.db,timestamp:()=>123});
 for(const field of ['borrowAcademicYears','budgetAcademicYears','headAcademicYears'])assert.deepEqual(f.records.get(path)[field],[]);
}
console.log('Actual browser normalization preserves revoked/inactive state for array and legacy positions; routine edits do not restore annual grants.');
