import assert from 'node:assert/strict';
import test from 'node:test';
import {academicYearPeriod,canManageAcademicYear} from '../academic-years.js';
import {createAcademicYearTestRuntime} from '../../tools/lib/academic-year-test-runtime.mjs';
const signers={viceRectorName:'รองอธิการบดีทดสอบ',treasurerName:'เหรัญญิกทดสอบ',treasurerPhone:'0812345678',presidentName:'นายกทดสอบ',approvalMeetingBody:'สภานิสิต'};
test('academic year covers June through May; assignments require an unambiguous year',()=>{
 assert.deepEqual(academicYearPeriod('2569'),{startsOn:'2026-06-01',endsOn:'2027-05-31',timeZone:'Asia/Bangkok'});
 assert.equal(canManageAcademicYear({positions:[{name:'เหรัญญิก',code:'SGCU68.10.00.01-001'}]},'2569'),false);
 assert.equal(canManageAcademicYear({positions:[{name:'เหรัญญิก',code:'SGCU68.10.00.01-001',academicYear:'2569'}]},'2569'),false);
 assert.equal(canManageAcademicYear({role:'0',position:'เหรัญญิก'},'2569'),false);
 assert.equal(canManageAcademicYear({positions:[{name:'เลขานุการฝ่ายเหรัญญิก',code:'SGCU69.10.00.03-001'}]},'2569'),false);
 assert.equal(canManageAcademicYear({positions:[{name:'หัวหน้าสตาฟ',academicYear:'2569'}]},'2569'),true);
});
test('staff can read cross-year but only target-year heads or system admins can prepare it',async()=>{
 const f=createAcademicYearTestRuntime();
 assert.equal((await f.call('staff',{action:'get',year:'2568'})).canManage,false);
 await assert.rejects(f.call('outsider',{action:'get',year:'2568'}),{status:403});
 await assert.rejects(f.call('head68',{action:'saveDraft',year:'2569',version:0,signers}),{status:403});
 await assert.rejects(f.call('staff',{action:'saveDraft',year:'2569',version:0,signers}),{status:403});
 assert.equal((await f.call('admin',{action:'saveDraft',year:'2570',version:0,signers})).status,'draft');
 assert.equal((await f.call('head69',{action:'saveDraft',year:'2569',version:0,signers})).version,1);
});
test('manual opening requires saved review, rejects stale data, retries safely, leaves old year intact',async()=>{
 const f=createAcademicYearTestRuntime();
 const old=await f.call('head68',{action:'saveDraft',year:'2568',version:0,signers});
 await assert.rejects(f.call('head69',{action:'open',year:'2569',version:0,reviewed:true}),{status:409});
 await f.call('head69',{action:'saveDraft',year:'2569',version:0,signers});
 await assert.rejects(f.call('head69',{action:'open',year:'2569',version:1,reviewed:false}),{status:400});
 await f.call('admin',{action:'saveDraft',year:'2569',version:1,signers:{...signers,treasurerName:'เปลี่ยนชื่อแล้ว'}});
 await assert.rejects(f.call('head69',{action:'open',year:'2569',version:1,reviewed:true}),{status:409});
 const opened=await f.call('head69',{action:'open',year:'2569',version:2,reviewed:true});
 assert.equal(opened.status,'open');assert.equal(opened.signers.treasurerName,'เปลี่ยนชื่อแล้ว');
 assert.deepEqual(await f.call('head69',{action:'open',year:'2569',version:2,reviewed:true}),opened);
 await assert.rejects(f.call('head69',{action:'saveDraft',year:'2569',version:3,signers}),{status:409});
 assert.deepEqual(await f.call('head68',{action:'get',year:'2568'}),old);
 assert.equal([...f.records.values()].filter(v=>v.action==='open').length,1);
});
test('disabled/revoked authority and conflicting writes fail closed',async()=>{
 const f=createAcademicYearTestRuntime();
 const results=await Promise.allSettled([f.call('admin',{action:'saveDraft',year:'2569',version:0,signers}),f.call('head69',{action:'saveDraft',year:'2569',version:0,signers})]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 f.records.set('staffProfiles/'+f.users.head69.email,{active:false,positions:[{name:'เหรัญญิก',academicYear:'2569'}]});
 await assert.rejects(f.call('head69',{action:'open',year:'2569',version:1,reviewed:true}),{status:403});
 f.records.set('systemAccess/administrators',{members:[]});
 await assert.rejects(f.call('admin',{action:'open',year:'2569',version:1,reviewed:true}),{status:403});
 await assert.rejects(f.call('head68',{action:'saveDraft',year:'2568',version:0,signers:{...signers,treasurerPhone:'123'}}),{status:400});
});
test('signer edits are year-scoped, reject stale revisions and preserve other settings',async()=>{
 const f=createAcademicYearTestRuntime();
 f.records.set('appSettings/global',{enabled:true,config:{other:'preserved',documents:{signersByAcademicYear:{'2568':signers}}}});
 const row=await f.call('head69',{action:'getSigners',year:'2569'});assert.equal(row.signers,null);
 await assert.rejects(f.call('head68',{action:'saveSigners',year:'2569',revision:row.revision,signers}),{status:403});
 await f.call('head69',{action:'saveSigners',year:'2569',revision:row.revision,signers:{...signers,treasurerPhone:'081-234-5678'}});
 const settings=f.records.get('appSettings/global');assert.equal(settings.enabled,true);assert.equal(settings.config.other,'preserved');assert.deepEqual(settings.config.documents.signersByAcademicYear['2568'],signers);
 await assert.rejects(f.call('head69',{action:'saveSigners',year:'2569',revision:row.revision,signers}),{status:409});
 const next=await f.call('admin',{action:'getSigners',year:'2569'});
 await f.call('admin',{action:'saveSigners',year:'2569',revision:next.revision,signers:{...signers,treasurerName:'ใหม่'}});
 assert.equal((await f.call('staff',{action:'getSigners',year:'2569'})).canManage,false);
});
test('opening publishes only reviewed year; intervening signer edit requires re-review',async()=>{
 const f=createAcademicYearTestRuntime();
 await f.call('head69',{action:'saveDraft',year:'2569',version:0,signers});
 const row=await f.call('head69',{action:'getSigners',year:'2569'});
 await f.call('head69',{action:'saveSigners',year:'2569',revision:row.revision,signers:{...signers,treasurerName:'เปลี่ยน'}});
 await assert.rejects(f.call('head69',{action:'open',year:'2569',version:1,reviewed:true}),{status:409});
 await f.call('head69',{action:'saveDraft',year:'2569',version:1,signers});
 await f.call('head69',{action:'open',year:'2569',version:2,reviewed:true});
 assert.deepEqual((await f.call('head69',{action:'getSigners',year:'2569'})).signers,signers);
});

test('revoked position flags immediately block year opening and signer changes',async()=>{
 for(const revoked of [{revoked:true},{revokedAt:123},{active:false}]){
  const f=createAcademicYearTestRuntime();
  await f.call('head69',{action:'saveDraft',year:'2569',version:0,signers});
  const row=await f.call('head69',{action:'getSigners',year:'2569'});
  const path='staffProfiles/'+f.users.head69.email,profile=f.records.get(path);
  f.records.set(path,{...profile,positions:profile.positions.map(p=>({...p,...revoked}))});
  assert.equal((await f.call('head69',{action:'get',year:'2569'})).canManage,false);
  await assert.rejects(f.call('head69',{action:'open',year:'2569',version:1,reviewed:true}),{status:403});
  await assert.rejects(f.call('head69',{action:'saveSigners',year:'2569',revision:row.revision,signers}),{status:403});
 }
});

test('prepare takes current document signers and rejects stale signer review',async()=>{
 const f=createAcademicYearTestRuntime();
 let row=await f.call('head69',{action:'get',year:'2569'});
 await assert.rejects(f.call('head69',{action:'prepare',year:'2569',version:0,revision:row.revision}),{status:400});
 await f.call('head69',{action:'saveSigners',year:'2569',revision:row.revision,signers});
 await assert.rejects(f.call('head69',{action:'prepare',year:'2569',version:0,revision:row.revision}),{status:409});
 row=await f.call('head69',{action:'get',year:'2569'});
 await assert.rejects(f.call('head68',{action:'prepare',year:'2569',version:0,revision:row.revision}),{status:403});
 const draft=await f.call('head69',{action:'prepare',year:'2569',version:0,revision:row.revision});
 assert.deepEqual(draft.signers,signers);assert.equal(draft.reviewReady,true);
 await f.call('head69',{action:'saveSigners',year:'2569',revision:row.revision,signers:{...signers,treasurerName:'ล่าสุด'}});
 assert.equal((await f.call('head69',{action:'get',year:'2569'})).reviewReady,false);
 await assert.rejects(f.call('head69',{action:'open',year:'2569',version:1,reviewed:true}),{status:409});
 row=await f.call('head69',{action:'get',year:'2569'});
 await f.call('head69',{action:'prepare',year:'2569',version:1,revision:row.revision});
 await f.call('head69',{action:'open',year:'2569',version:2,reviewed:true});
 assert.equal((await f.call('head69',{action:'getSigners',year:'2569'})).signers.treasurerName,'ล่าสุด');
});

test('legacy single-position authority honors revoked flags and timestamps',()=>{
 for(const flag of [{revoked:true},{revokedAt:123},{active:false}])assert.equal(canManageAcademicYear({position:'เหรัญญิก',positionCode:'SGCU69.10.00.01-001',...flag},'2569'),false);
});

test('structured names replace only the saved year; legacy names remain until a successful save',async()=>{
 const f=createAcademicYearTestRuntime(),old={...signers,viceRectorName:'ศ.ดร. ชื่อเดิม หลายคำ'},settings={enabled:true,other:42,config:{other:'keep',documents:{other:'keep',signersByAcademicYear:{'2568':old,'2569':old}}}};
 f.records.set('appSettings/global',structuredClone(settings));
 const before=await f.call('head69',{action:'getSigners',year:'2569'});
 assert.deepEqual(before.signers,old);assert.deepEqual(before.nameParts,{});assert.deepEqual(f.records.get('appSettings/global'),settings);
 const nameParts={viceRectorName:{prefix:'รศ. ดร.',firstName:'กมล',lastName:'ใจดี'},presidentName:{prefix:'นาย',firstName:'สมชาย',lastName:'ใจดี'},treasurerName:{prefix:'',firstName:'สมศรี',lastName:'ใจดี'}};
 const next={...signers,viceRectorName:'รศ. ดร.กมล ใจดี',presidentName:'นายสมชาย ใจดี',treasurerName:'สมศรี ใจดี'};
 await assert.rejects(f.call('head68',{action:'saveSigners',year:'2569',revision:before.revision,signers:next,nameParts}),{status:403});
 assert.deepEqual(f.records.get('appSettings/global'),settings);
 const saved=await f.call('head69',{action:'saveSigners',year:'2569',revision:before.revision,signers:next,nameParts});
 assert.deepEqual(saved.nameParts,nameParts);assert.deepEqual(saved.signers,next);
 assert.deepEqual(await f.call('head69',{action:'getSigners',year:'2569'}),saved);
 const actual=f.records.get('appSettings/global');assert.deepEqual(actual.config.documents.signersByAcademicYear['2568'],old);assert.equal(actual.config.other,'keep');assert.equal(actual.config.documents.other,'keep');assert.equal(actual.other,42);
 const audit=[...f.records.values()].find(row=>row.action==='saveSigners');assert.deepEqual(audit.previousSigners,old);assert.deepEqual(audit.previousNameParts,{});assert.deepEqual(audit.nameParts,nameParts);
});

test('structured name validation and revision reject mismatches and same-full-name stale edits',async()=>{
 const f=createAcademicYearTestRuntime(),initial=await f.call('head69',{action:'getSigners',year:'2569'});
 const nameParts={treasurerName:{prefix:'นาย',firstName:'กมล',lastName:'ใจดี'}},next={...signers,treasurerName:'นายกมล ใจดี'};
 for(const parts of [{treasurerName:{prefix:'นาย',firstName:'อื่น',lastName:'ใจดี'}},{treasurerName:{prefix:'นาย',firstName:'กมล',lastName:''}},{treasurerName:{prefix:'นาย',firstName:'กมล',lastName:'ใจดี',role:'admin'}},{unknown:{prefix:'',firstName:'กมล',lastName:'ใจดี'}}]){
  await assert.rejects(f.call('head69',{action:'saveSigners',year:'2569',revision:initial.revision,signers:next,nameParts:parts}),{status:400});
 }
 assert.equal(f.records.has('appSettings/global'),false);
 const saved=await f.call('head69',{action:'saveSigners',year:'2569',revision:initial.revision,signers:next,nameParts});
 const sameNameDifferentParts={treasurerName:{prefix:'',firstName:'นายกมล',lastName:'ใจดี'}};
 const changed=await f.call('head69',{action:'saveSigners',year:'2569',revision:saved.revision,signers:next,nameParts:sameNameDifferentParts});assert.notEqual(saved.revision,changed.revision);
 await assert.rejects(f.call('head69',{action:'saveSigners',year:'2569',revision:saved.revision,signers:next,nameParts}),{status:409});
 const noParts=await f.call('head69',{action:'saveSigners',year:'2569',revision:changed.revision,signers:next,nameParts:{}});assert.deepEqual(noParts.nameParts,{});
 assert.equal(f.records.get('appSettings/global').config.documents.signersByAcademicYear['2569'].nameParts,undefined);
});

test('older clients can still edit full names without leaving stale structured names',async()=>{
 const f=createAcademicYearTestRuntime(),initial=await f.call('head69',{action:'getSigners',year:'2569'});
 const nameParts={treasurerName:{prefix:'นาย',firstName:'กมล',lastName:'ใจดี'}},next={...signers,treasurerName:'นายกมล ใจดี'};
 const saved=await f.call('head69',{action:'saveSigners',year:'2569',revision:initial.revision,signers:next,nameParts});
 const phoneEdit=await f.call('head69',{action:'saveSigners',year:'2569',revision:saved.revision,signers:{...next,treasurerPhone:'0899999999'}});assert.deepEqual(phoneEdit.nameParts,nameParts);
 const prepared=await f.call('head69',{action:'prepare',year:'2569',version:0,revision:phoneEdit.revision});assert.equal(prepared.reviewReady,true);
 await f.call('head69',{action:'open',year:'2569',version:prepared.version,reviewed:true});
 const opened=await f.call('head69',{action:'getSigners',year:'2569'});assert.deepEqual(opened.nameParts,nameParts);
 const oldEdit=await f.call('head69',{action:'saveSigners',year:'2569',revision:opened.revision,signers:{...next,treasurerName:'ชื่อใหม่ นามสกุลใหม่'}});assert.deepEqual(oldEdit.nameParts,{});
});
