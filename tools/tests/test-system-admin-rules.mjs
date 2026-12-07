import assert from 'node:assert/strict';
const host=process.env.FIRESTORE_EMULATOR_HOST;
if (!/^127\.0\.0\.1:\d+$/.test(host||'')) throw Error('Run with a local Firestore emulator');
const project='demo-budget-meeting',root=`projects/${project}/databases/(default)/documents`,base=`http://${host}/v1/${root}`;
const admin='tuwanon.kimchiang@gmail.com',head='system-admin-test@chula.ac.th';
const token=email=>[ {alg:'none',typ:'JWT'}, {aud:project,iss:`https://securetoken.google.com/${project}`,sub:email,user_id:email,email,email_verified:true,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,firebase:{sign_in_provider:'google.com'}} ].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.';
const value=v=>v===null?{nullValue:null}:typeof v==='boolean'?{booleanValue:v}:typeof v==='object'?{mapValue:{fields:fields(v)}}:{stringValue:v};
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,value(v)]));
const write=(path,data,mask)=>({update:{name:`${root}/${path}`,fields:fields(data)},...(mask?{updateMask:{fieldPaths:mask}}:{})});
async function commit(who,writes,status=200){const r=await fetch(`${base}:commit`,{method:'POST',headers:{Authorization:`Bearer ${who==='owner'?'owner':token(who)}`,'Content-Type':'application/json'},body:JSON.stringify({writes})});assert.equal(r.status,status,await r.text());}
await commit('owner',[write(`staffProfiles/${head}`,{email:head,role:'0'})]);
await commit(head,[write('staffProfiles/ordinary@chula.ac.th',{email:'ordinary@chula.ac.th',role:'1'})],403);
for(const who of [head,admin]){
 await commit(who,[write('staffProfiles/forged@chula.ac.th',{email:'forged@chula.ac.th',systemPosition:{id:'system-admin'}})],403);
 await commit(who,[write('systemAccess/administrators',{members:'forged'})],403);
 await commit(who,[write('systemAdminAudit/forged',{action:'grant'})],403);
}
await commit('owner',[write(`staffProfiles/${admin}`,{email:admin,systemPosition:{id:'system-admin',uid:admin,scope:'system'}})]);
for(const who of [head,admin]){
 await commit(who,[write(`staffProfiles/${admin}`,{systemPosition:null},['systemPosition'])],403);
 await commit(who,[write(`staffProfiles/${admin}`,{disabled:true},['disabled'])],403);
 await commit(who,[{delete:`${root}/staffProfiles/${admin}`}],403);
 await commit(who,[write(`staffProfiles/${admin}`,{nick:'Nickname'},['nick'])],403);
}
console.log('System position rules: direct assignment, removal, disabling, deletion and registry/audit writes denied; all staff writes now require the annual service.');
// Migration ends all email-only overrides; grants are bound to UID and email.
const backup='backup-admin@example.com';
await commit('owner',[write('systemAccess/status',{initialized:true}),write(`systemAdminGrants/${backup}`,{uid:backup,email:backup,active:true})]);
await commit(backup,[write('appSettings/admin-test',{enabled:true})]);
await commit(admin,[write('appSettings/admin-test',{enabled:false})],403);
await commit(head,[write('staffPositionCatalog/system-admin',{name:'แอดมินระบบ'})],403);
await commit(head,[write(`systemAdminGrants/${head}`,{uid:head,email:head,active:true})],403);
await commit('owner',[write(`systemAdminGrants/${backup}`,{active:false},['active'])]);
await commit(backup,[write('appSettings/admin-test',{enabled:false})],403);
console.log('Dynamic admin grant, legacy override removal, reserved role and revoked external account rules passed.');
// Pending invitations never confer app access and are writable only by the service.
const invited='pending-admin@example.com';
await commit('owner',[write(`systemAdminInvitations/${invited}`,{email:invited,status:'pending',invitationId:'test'})]);
await commit(invited,[write('appSettings/invite-test',{enabled:true})],403);
await commit(invited,[write(`systemAdminGrants/${invited}`,{uid:invited,email:invited,active:true})],403);
for(const who of [invited,head,admin]) await commit(who,[write(`systemAdminInvitations/${invited}`,{status:'accepted'},['status'])],403);
console.log('Pending invitation grants no access; client acceptance and forged grant denied.');
// Even privileged clients must use the year-scoped service to change signers.
await commit('owner',[write('appSettings/global',{enabled:true,config:{documents:{signersByAcademicYear:{'2568':{treasurerName:'old'}}},other:'keep'}})]);
await commit(head,[write('appSettings/global',{enabled:false},['enabled'])]);
await commit(head,[write('appSettings/global',{config:{documents:{signersByAcademicYear:{'2569':{treasurerName:'forged'}}}}},['config.documents.signersByAcademicYear'])],403);
await commit(head,[write('appSettings/global',{config:{}},['config'])],403);
await commit(head,[{delete:`${root}/appSettings/global`}],403);
await commit('owner',[write(`systemAdminGrants/${admin}`,{uid:admin,email:admin,active:true})]);
await commit(admin,[write('appSettings/global',{config:{documents:{signersByAcademicYear:{}}}},['config.documents.signersByAcademicYear'])],403);
console.log('Direct signer changes, map replacement and deletion denied; unrelated settings remain editable.');

await commit('owner',[write('staffApplications/annual-request',{applicantEmail:head,academicYear:'2568',status:'pending'})]);
await commit(head,[write('staffApplications/annual-request',{status:'approved'},['status'])],403);
await commit(head,[write(`staffProfiles/${head}`,{positionCode:'SGCU69.10.00.01-001'},['positionCode'])],403);
await commit(admin,[write(`staffProfiles/${head}`,{role:'0'},['role'])],403);
console.log('Direct year-assignment escalation and application review bypass denied for heads and admins.');
