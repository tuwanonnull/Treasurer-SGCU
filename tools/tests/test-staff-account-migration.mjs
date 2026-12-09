import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {syncStaffAccount,reconcileStaffAccounts} from '../../functions/staff-accounts.js';
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const host=process.env.FIRESTORE_EMULATOR_HOST;
if(!host||!/^127\.0\.0\.1:\d+$/.test(host))throw Error('Local Firestore emulator required');
const project='demo-staff-accounts',app=initializeApp({projectId:project}),db=getFirestore(app);
const email='migration-test@student.chula.ac.th',uid='migration-test-owner';
const auth={getUserByEmail:async value=>{assert.equal(value,email);return {uid,email}}};
const sync=dryRun=>syncStaffAccount({db,auth,email,timestamp:()=>FieldValue.serverTimestamp(),dryRun});
const profile=db.doc('staffProfiles/'+email),account=db.doc('staffAccounts/'+uid);
const p=(year,id)=>({name:'Assistant',code:`SGCU${year.slice(-2)}.10.01.04-001`,academicYear:year,sourceApplicationId:id,allowedPages:['borrow-assets-staff']});
const application=id=>db.doc('staffApplications/'+id);
const token=who=>[ {alg:'none',typ:'JWT'}, {iss:`https://securetoken.google.com/${project}`,aud:project,sub:who,user_id:who,email:who===uid?email:'other@student.chula.ac.th',email_verified:true,iat:Math.floor(Date.now()/1000),exp:Math.floor(Date.now()/1000)+3600,firebase:{sign_in_provider:'google.com'}}].map(v=>Buffer.from(JSON.stringify(v)).toString('base64url')).join('.')+'.';
async function request(path,who,method='GET'){
 return fetch(`http://${host}/v1/projects/${project}/databases/(default)/documents/${path}`,{method,headers:{...(who?{Authorization:'Bearer '+token(who)}:{}),'Content-Type':'application/json'},...(method==='PATCH'?{body:JSON.stringify({fields:{uid:{stringValue:who}}})}:{})});
}
try{
 await profile.set({email,positions:[p('2568','migration-a'),p('2569','migration-b')]});
 for(const [id,year] of [['migration-a','2568'],['migration-b','2569']])await application(id).set({applicantUid:uid,applicantEmail:email,academicYear:year,status:'approved',requestedPosition:'Original',createdAt:FieldValue.serverTimestamp()});
 await sync(true);assert.equal((await account.get()).exists,false);
 await sync(false);assert.equal((await account.collection('positions').get()).size,2);assert.equal((await account.collection('applications').get()).size,2);
 await sync(false);assert.equal((await account.collection('positions').get()).size,2);
 await profile.update({positions:[p('2569','migration-b')]});await application('migration-a').update({status:'rejected'});await sync(false);
 const assignments=(await account.collection('positions').get()).docs.map(d=>d.data());
 assert.equal(assignments.find(p=>p.academicYear==='2568').assignmentState,'removed');assert.equal(assignments.find(p=>p.academicYear==='2569').assignmentState,'active');
 await application('migration-a').delete();await sync(false);assert.equal((await account.collection('applications').doc('migration-a').get()).data().deletedFromLegacy,true);
 // Delivery of a stale event just re-reads current source state.
 await sync(false);assert.equal((await account.collection('applications').doc('migration-a').get()).data().deletedFromLegacy,true);
 await application('migration-b').update({applicantUid:'wrong-user'});await assert.rejects(sync(false),/uid-conflict/);assert.equal((await account.collection('applications').doc('migration-b').get()).data().applicantUid,uid);
 for(const path of ['staffAccounts/'+uid,'staffAccounts/'+uid+'/applications/migration-b']){
  assert.equal((await request(path,uid)).status,200,'owner read');
  assert.equal((await request(path,'outsider')).status,403,'outsider denied');
  assert.equal((await request(path,null)).status,403,'anonymous denied');
  assert.equal((await request(path,uid,'PATCH')).status,403,'owner cannot forge grants');
 }
 await application('migration-b').update({applicantUid:uid});
 const runtime={db,auth,timestamp:()=>FieldValue.serverTimestamp()};
 assert.equal((await reconcileStaffAccounts(runtime)).changedAccounts,1);
 assert.equal((await reconcileStaffAccounts(runtime)).changedAccounts,0);
 await application('migration-b').delete();
 assert.equal((await reconcileStaffAccounts(runtime)).changedAccounts,1);
 assert.equal((await account.collection('applications').doc('migration-b').get()).data().deletedFromLegacy,true);
 console.log('Account migration: dry-run, multi-year retention, retry, removal history, identity conflict and rules passed');
}finally{await db.terminate();await deleteApp(app);}
