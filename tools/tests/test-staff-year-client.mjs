import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {createAcademicYearTestRuntime} from '../lib/academic-year-test-runtime.mjs';
import {mutateStaffYears} from '../../functions/staff-year-mutations.js';
const source=await readFile('web/js/features/staff/app.staff-access.parts/approval-actions.js.inc','utf8');
const begin=source.indexOf('  const updateApplicationStatus ='),end=source.indexOf('\n  const ',begin+8);
const adapter=await readFile('web/js/features/staff/app.staff-year-store.js','utf8');
for(const actor of ['head68','head69']){
 const f=createAcademicYearTestRuntime(),email='member@example.com';
 f.records.set('staffApplications/request',{applicantEmail:email,academicYear:'2568',status:'pending'});
 const ref=(collection,id)=>({path:collection+'/'+id});
 const snap=ref=>({ref,exists:()=>f.records.has(ref.path),data:()=>structuredClone(f.records.get(ref.path))});
 const base={db:{},doc:(_,collection,id)=>ref(collection,id),getDoc:async ref=>snap(ref),getDocFromServer:async ref=>snap(ref),serverTimestamp:()=>({}),writeBatch:()=>{throw Error('Unprotected batch must not be used')}};
 const user={...f.users[actor],getIdToken:async()=>actor},cache=[];
 const window={sgcuAuth:{auth:{currentUser:user,app:{options:{projectId:'demo-budget-meeting'}}}},sgcuAuditLog:{write:()=>{}},confirm:()=>true};
 let requests=0;
 const fetch=async(_,options)=>{requests++;try{const result=await mutateStaffYears(options.headers.Authorization,JSON.parse(options.body),{auth:f.auth,db:f.db,timestamp:()=>123});return {ok:true,json:async()=>result}}catch(error){return {ok:false,status:error.status,json:async()=>({error:error.message})}}};
 const context=vm.createContext({window,fetch,setTimeout,clearTimeout,AbortController,console:{error(){},warn(){}},Date,Map,WeakMap,WeakSet,Object,Error});vm.runInContext(adapter,context);
 const firestore=context.window.sgcuStaffYearStore(base);
 const row={getAttribute:key=>({'data-application-id':'request','data-applicant-email':email,'data-applicant-name':'Member','data-applicant-nick':'M'}[key]),querySelector:()=>({value:'ผู้ช่วยเหรัญญิก'}),querySelectorAll:()=>[]};
 Object.assign(context,{firestore,resolveStore:()=>true,isSuperStaff:()=>true,setMessage:()=>{},approvalMessageEl:{},approvalBodyEl:{querySelectorAll:()=>[]},normalizePositionText:x=>x,readCurrentUser:()=>user,currentPendingApplications:[{id:'request',applicantEmail:email,applicantName:'Member',applicantNick:'M',academicYear:'2568',requestedPosition:'ผู้ช่วยเหรัญญิก'}],getStaffApplicationYear:x=>x.academicYear,
 buildApprovedPositionCode:async(_,year)=>({code:`SGCU${year.slice(-2)}.10.01.04-001`,xx:year.slice(-2),yy:'01',zz:'04',aaa:'001'}),findPositionAccessMeta:()=>({allowedPages:['borrow-assets-staff']}),normalizeAllowedPages:x=>x,readAllowedPagesInput:x=>x.allowedPages,extractExistingPositionsFromProfile:p=>p.positions||[],buildProfileFieldsFromPositions:positions=>({positions,role:'1',position:positions[0]?.name||'',positionCode:positions[0]?.code||'',positionCodeYY:'01',divisionCodeYY:'01'}),refreshLocalStaffCache:()=>cache.push('updated'),clearLocalStaffCache:()=>cache.push('cleared'),ensurePositionExists:async()=>{},COLLECTION_PROFILES:'staffProfiles',COLLECTION_APPLICATIONS:'staffApplications'});
 vm.runInContext(source.slice(begin,end),context);
 await vm.runInContext("updateApplicationStatus('request','approve',{position:'ผู้ช่วยเหรัญญิก',academicYear:'2568'})",context);
 assert.equal(requests,1,'Profile and approval must use a single server request');
 if(actor==='head68'){assert.equal(f.records.get('staffApplications/request').status,'approved');assert.equal(f.records.get('staffProfiles/'+email).positions[0].academicYear,'2568');assert.equal(cache.length,1)}
 else{assert.equal(f.records.get('staffApplications/request').status,'pending');assert.equal(f.records.has('staffProfiles/'+email),false);assert.equal(cache.length,0,'No optimistic privilege cache after failed transaction')}
}
console.log('Actual approval action + annual adapter: atomic request, correct year, cross-year rollback and cache only after commit passed.');
