import assert from 'node:assert/strict';
import {deriveBorrowAcademicYears} from '../../functions/borrow-year-access.js';
const host=process.env.FIRESTORE_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(host||''))throw Error('Local emulator required');
const project='demo-budget-meeting',root=`projects/${project}/databases/(default)/documents`,base=`http://${host}/v1/${root}`;
const token=email=>[{alg:'none',typ:'JWT'},{aud:project,iss:`https://securetoken.google.com/${project}`,sub:email,user_id:email,email,email_verified:true,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,firebase:{sign_in_provider:'google.com'}}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.';
const value=v=>v===null?{nullValue:null}:Array.isArray(v)?{arrayValue:{values:v.map(value)}}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:typeof v==='object'?{mapValue:{fields:fields(v)}}:{stringValue:v};
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,value(v)]));
const write=(path,data,mask)=>({update:{name:`${root}/${path}`,fields:fields(data)},...(mask?{updateMask:{fieldPaths:mask}}:{})});
async function commit(who,writes,status=200){const r=await fetch(`${base}:commit`,{method:'POST',headers:{Authorization:`Bearer ${who==='owner'?'owner':token(who)}`,'Content-Type':'application/json'},body:JSON.stringify({writes})});assert.equal(r.status,status,await r.text());}

const head='budget-head@chula.ac.th',other='budget-other@chula.ac.th',admin='budget-admin@chula.ac.th',user='budget-user@chula.ac.th';
await commit('owner',[write(`staffProfiles/${head}`,{role:'0',budgetAcademicYears:['2568'],headAcademicYears:['2568']}),write(`staffProfiles/${other}`,{role:'0',budgetAcademicYears:['2569'],headAcademicYears:['2569']}),write(`systemAdminGrants/${admin}`,{uid:admin,email:admin,active:true})]);
const path='budgetApprovalRequests/annual-test',record={budgetRoundYear:'2568',status:'pending',requesterEmail:user};
await commit(head,[write(path,record)]);
await commit(other,[write(path,{status:'approved'},['status'])],403);
await commit(head,[write(path,{status:'approved'},['status'])]);
await commit(head,[write(path,{budgetRoundYear:'2569'},['budgetRoundYear'])],403);
await commit(admin,[write(path,{budgetRoundYear:'2569'},['budgetRoundYear'])]);
await commit(head,[{delete:`${root}/${path}`}],403);
await commit(other,[write(path,{status:'pending'},['status'])]);
await commit(user,[write(path,{projectName:'bypass'},['projectName'])],403);
await commit(user,[{delete:`${root}/${path}`}],403);
await commit(user,[write('budgetApprovalRequests/client-forged',{...record,status:'pending'})],403);
await commit(head,[write(`staffProfiles/${head}`,{budgetAcademicYears:['2569']},['budgetAcademicYears'])],403);
const rep='organizationRepresentativeApplications/budget-rep';
await commit('owner',[write(rep,{academicYear:'2569',applicantUid:user,applicantEmail:user,status:'pending'})]);
await commit(head,[write(rep,{status:'approved'},['status'])],403);
await commit(other,[write(rep,{status:'approved'},['status'])]);
const read=await fetch(`${base}/${path}`,{headers:{Authorization:'Bearer '+token(head)}});assert.equal(read.status,200);
console.log('Budget rules: own-year authority, cross-year read, edit/delete/year-move denial, direct user bypass and representative approval year passed.');

for(const who of [head,other,admin]){
 await commit(who,[write('budgetApprovalSettings/global',{budgetCeiling:100})],403);
 await commit(who,[{delete:`${root}/budgetApprovalSettings/global`}],403);
}
await commit(head,[write('budgetApprovalSettings/project-code-counter:2568:test',{academicYear:'2568',lastSequence:1})]);
await commit(other,[write('budgetApprovalSettings/project-code-counter:2568:test',{lastSequence:2},['lastSequence'])],403);
await commit(head,[write('budgetApprovalSettings/project-code-counter:2568:test',{academicYear:'2569'},['academicYear'])],403);
console.log('Global round settings client bypass denied even for admins; project-code counters preserve annual authority.');
