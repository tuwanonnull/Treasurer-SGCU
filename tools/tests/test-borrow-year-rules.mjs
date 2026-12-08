import assert from 'node:assert/strict';
import {deriveBorrowAcademicYears} from '../../functions/borrow-year-access.js';
const host=process.env.FIRESTORE_EMULATOR_HOST;if(!/^127\.0\.0\.1:\d+$/.test(host||''))throw Error('Local emulator required');
const project='demo-budget-meeting',root=`projects/${project}/databases/(default)/documents`,base=`http://${host}/v1/${root}`;
const token=email=>[{alg:'none',typ:'JWT'},{aud:project,iss:`https://securetoken.google.com/${project}`,sub:email,user_id:email,email,email_verified:true,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,firebase:{sign_in_provider:'google.com'}}].map(x=>Buffer.from(JSON.stringify(x)).toString('base64url')).join('.')+'.';
const value=v=>v===null?{nullValue:null}:Array.isArray(v)?{arrayValue:{values:v.map(value)}}:typeof v==='boolean'?{booleanValue:v}:typeof v==='number'?{integerValue:String(v)}:typeof v==='object'?{mapValue:{fields:fields(v)}}:{stringValue:v};
const fields=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,value(v)]));
const write=(path,data,mask)=>({update:{name:`${root}/${path}`,fields:fields(path.startsWith("staffProfiles/") && data.positions ? {...data,borrowAcademicYears:deriveBorrowAcademicYears(data.positions)} : data)},...(mask?{updateMask:{fieldPaths:mask}}:{})});
async function commit(who,writes,status=200){const r=await fetch(`${base}:commit`,{method:'POST',headers:{Authorization:`Bearer ${who==='owner'?'owner':token(who)}`,'Content-Type':'application/json'},body:JSON.stringify({writes})});assert.equal(r.status,status,await r.text());}
const head='borrow-head@chula.ac.th',other='borrow-other@chula.ac.th',admin='borrow-admin@chula.ac.th',user='borrow-user@chula.ac.th';
const pos=y=>({name:'เหรัญญิก',code:`SGCU${y}.10.00.01-001`,allowedPages:['borrow-assets-staff']});
await commit('owner',[write('systemAccess/status',{initialized:true}),write(`staffProfiles/${head}`,{role:'0',positions:[pos('68')]}),write(`staffProfiles/${other}`,{role:'0',positions:[pos('69')]}),write(`systemAdminGrants/${admin}`,{uid:admin,email:admin,active:true})]);
const request=(pickupDate,academicYear)=>({requesterEmail:user,status:'pending',borrowProjectId:'',borrowProjectName:'',pickupDate,academicYear});
await commit(user,[write('borrowAssetRequests/boundary-may',request('2026-05-31','2568'))]);
await commit(user,[write('borrowAssetRequests/boundary-june',request('2026-06-01','2569'))]);
await commit(user,[write('borrowAssetRequests/forged',request('2026-06-01','2568'))],403);
await commit(head,[write('borrowAssetRequests/boundary-may',{status:'approved'},['status'])]);
await commit(other,[write('borrowAssetRequests/boundary-may',{status:'rejected'},['status'])],403);
await commit(head,[write('borrowAssetRequests/boundary-may',{pickupDate:'2026-06-01',academicYear:'2569'},['pickupDate','academicYear'])],403);
await commit(admin,[write('borrowAssetRequests/boundary-may',{pickupDate:'2026-06-01',academicYear:'2569'},['pickupDate','academicYear'])]);
await commit(head,[{delete:`${root}/borrowAssetRequests/boundary-june`}],403);
await commit(other,[write('borrowAssetRequests/boundary-june',{status:'approved'},['status'])]);
const r=await fetch(`${base}/borrowAssetRequests/boundary-june`,{headers:{Authorization:`Bearer ${token(head)}`}});assert.equal(r.status,200,'cross-year reads preserved');
// A denied annual request must also roll back its stock reservation transaction.
await commit('owner',[write('borrowAssetStockReservations/year-test',{reserved:2})]);
await commit(head,[write('borrowAssetStockReservations/year-test',{reserved:3}),write('borrowAssetRequests/boundary-june',{status:'received'},['status'])],403);
const stock=await fetch(`${base}/borrowAssetStockReservations/year-test`,{headers:{Authorization:'Bearer owner'}});
assert.equal((await stock.json()).fields.reserved.integerValue,'2');
await commit(head,[write(`staffProfiles/${head}`,{borrowAcademicYears:['2568','2569']},['borrowAcademicYears'])],403);
// Linked requests use their project year even when pickup is in the next year.
await commit('owner',[write('borrowProjects/old-year',{name:'Old project',academicYear:'2568',active:true})]);
const linked={...request('2026-10-05','2568'),borrowProjectId:'old-year',borrowProjectName:'Old project',projectName:'องค์การบริหารสโมสรนิสิต'};
await commit(user,[write('borrowAssetRequests/linked-year',linked)]);
await commit(head,[write('borrowAssetRequests/linked-year',{status:'approved'},['status'])]);
await commit(other,[write('borrowAssetRequests/linked-year',{status:'received'},['status'])],403);
await commit(head,[write('borrowAssetRequests/linked-year',{borrowProjectId:'',academicYear:'2569'},['borrowProjectId','academicYear'])],403);
await commit('owner',[{delete:`${root}/borrowProjects/old-year`}]);
await commit(head,[write('borrowAssetRequests/linked-year',{status:'received'},['status'])]);
await commit(admin,[write('borrowAssetRequests/linked-year',{academicYear:'2569'},['academicYear'])],403);
// Code/year conflict and disabled profile cannot operate; late positions remain supported.
await commit('owner',[write(`staffProfiles/${head}`,{role:'0',positions:[{...pos('69'),academicYear:'2568'}]})]);
await commit(head,[write('borrowAssetRequests/boundary-june',{status:'rejected'},['status'])],403);
await commit('owner',[write(`staffProfiles/${head}`,{role:'0',positions:Array.from({length:30},(_,i)=>pos(i===29?'69':'68'))})]);
await commit(head,[write('borrowAssetRequests/boundary-june',{status:'rejected'},['status'])]);
await commit('owner',[write(`staffProfiles/${head}`,{disabled:true},['disabled'])]);
await commit(head,[write('borrowAssetRequests/boundary-june',{status:'approved'},['status'])],403);
// Legacy single-position records must honor every revocation marker too.
const legacy={role:'0',position:'เหรัญญิก',positionCode:'SGCU69.10.00.01-001'};
await commit('owner',[write(`staffProfiles/${head}`,legacy)]);
await commit(head,[write('borrowAssetRequests/boundary-june',{status:'approved'},['status'])]);
for(const flag of [{revoked:true},{revokedAt:123},{active:false}]){
 await commit('owner',[write(`staffProfiles/${head}`,{...legacy,...flag})]);
 await commit(head,[write('borrowAssetRequests/boundary-june',{status:'rejected'},['status'])],403);
}
console.log('Borrow annual rules: June boundary, forgery, old/new year checks, delete, cross-year reads, conflict, 30th assignment and disabled actor passed.');
