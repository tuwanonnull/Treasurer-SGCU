import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mutateStaffYears} from '../../functions/staff-year-mutations.js';
import {manageAcademicYears} from '../../functions/academic-years.js';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));const {initializeApp,deleteApp}=require('firebase-admin/app');const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-budget-meeting'},'staff-year-test'),db=getFirestore(app);
const users=Object.fromEntries(['admin','head68','head69'].map(id=>[id,{uid:id,email:id+'@example.com',emailVerified:true}]));
const auth={getUser:async id=>users[id],verifyIdToken:async id=>({...users[id],email_verified:true})};
const options={auth,db,timestamp:()=>FieldValue.serverTimestamp()};
const op=async(path,data)=>({path,type:'set',data,expected:(await db.doc(path).get()).data()||null});
const call=(actor,operations)=>mutateStaffYears('Bearer '+actor,{operations},options);
const p=year=>({name:'ผู้ช่วยเหรัญญิก',code:`SGCU${year.slice(-2)}.10.01.04-001`,yy:'01',zz:'04',allowedPages:[],academicYear:year,sourceApplicationId:'request'+year});
try{
 await db.doc('systemAccess/administrators').set({members:[{uid:'admin',email:users.admin.email}]});
 for(const year of ['2568','2569'])await db.doc('staffProfiles/head'+year.slice(-2)+'@example.com').set({positions:[{name:'เหรัญญิก',code:`SGCU${year.slice(-2)}.10.00.01-001`}]});
 const path='staffProfiles/member@example.com';
 await db.doc('staffApplications/request2568').set({applicantEmail:'member@example.com',academicYear:'2568',status:'pending'});
 const changes=[await op(path,{positions:[p('2568')]}),await op('staffApplications/request2568',{status:'approved',approvedPositionCode:p('2568').code})];
 await assert.rejects(call('head69',changes),{status:403});assert.equal((await db.doc(path).get()).exists,false);
 await call('head68',changes);
 const before=(await db.doc(path).get()).data();
 const updates=await Promise.allSettled([call('head68',[await op(path,{positions:[{...p('2568'),name:'A'}]})]),call('head68',[await op(path,{positions:[{...p('2568'),name:'B'}]})])]);
 assert.equal(updates.filter(r=>r.status==='fulfilled').length,1);
 await call('admin',[await op(path,{positions:[...before.positions,p('2569')]})]);
 await assert.rejects(call('head68',[await op('staffProfiles/'+users.head68.email,{positions:[{name:'เหรัญญิก',code:'SGCU69.10.00.01-001',allowedPages:[]}]})]),{status:403});
 assert.equal((await manageAcademicYears('Bearer head68',{action:'getSigners',year:'2569'},options)).canManage,false);
 await assert.rejects(call('head68',[await op(path,{positions:[p('2568')]})]),{status:403});
 await call('head68',[await op(path,{positions:[p('2569')]}),await op('staffApplications/request2568',{status:'rejected',approvedPositionCode:''})]);
 assert.equal((await db.doc(path).get()).data().positions[0].academicYear,'2569');
 assert.equal((await db.doc('staffApplications/request2568').get()).data().status,'rejected');
 console.log('Staff year transactions: atomic approval, concurrent edit conflict, self-escalation denied, signer boundary intact and other-year preservation passed.');
}finally{
 for(const name of ['staffProfiles','staffApplications','staffYearAudit','systemAccess'])await db.recursiveDelete(db.collection(name));await deleteApp(app);
}
