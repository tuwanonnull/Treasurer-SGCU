import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { randomUUID } from 'node:crypto';
import { manageSystemAdmins, INITIAL_ADMIN_EMAIL } from '../../functions/system-admin.js';
import { readSystemAdminAccess } from '../../functions/system-admin-access.js';
import { createProjectService } from '../../functions/project-live/service.mjs';
import { initializeRecordDataset, createRecordStore, validateRecordBackup } from '../../functions/project-live/record-store.mjs';
import { seedRecord } from '../../functions/project-live/record-model.mjs';
import { STATUS_GROUPS } from '../../functions/project-live/statuses.mjs';
if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw Error('Local emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-budget-meeting'},'admin-integration-'+randomUUID()),db=getFirestore(app);
const suffix=randomUUID(),primary={uid:'primary-'+suffix,email:INITIAL_ADMIN_EMAIL,emailVerified:true},backup={uid:'backup-'+suffix,email:'backup-'+suffix+'@example.com',emailVerified:true};
const accounts={[primary.uid]:primary,[backup.uid]:backup};
const auth={getUser:async uid=>accounts[uid],getUserByEmail:async email=>Object.values(accounts).find(user=>user.email===email),verifyIdToken:async uid=>({...accounts[uid],email_verified:true})};
const call=(user,action,email,extra={})=>manageSystemAdmins('Bearer '+user.uid,{action,...(email?{email}:{}),...extra},{auth,db,timestamp:()=>FieldValue.serverTimestamp()});
const datasetId='year2568-admin-integration-'+suffix,head={id:'head-'+suffix,role:'head',name:'เหรัญญิก'};
try {
 await db.recursiveDelete(db.collection('systemAccess'));
 await db.doc(`staffProfiles/${primary.email}`).delete();
 await call(primary,'initialize');await call(primary,'invite',backup.email);
 const invitation=await call(backup,'invitation');
 await call(backup,'acceptInvite',null,{invitationId:invitation.invitationId,profile:{firstName:'Test',lastName:'Admin',nickname:'Test',phone:'0812345678'}});
 const access=await readSystemAdminAccess(db,backup.uid,backup.email);
 assert.equal(access.active,true);
 assert.equal((await db.doc(`systemAdminGrants/${backup.uid}`).get()).data().active,true);
 const users={...access.actors,[head.id]:head};
 const source={id:'PROJECT68:admin-test',code:'ADMIN-TEST',name:'ทดสอบ',organization:'ชมรม',organizationGroup:'กีฬา',money:{O:100000,V:0,AJ:50000},formulaInputs:{advanceRate:'80',transferDirection:''},statuses:Object.fromEntries(STATUS_GROUPS.map(g=>[g.column,g.values[0]]))};
 await initializeRecordDataset({db,datasetId,records:[seedRecord(source,{},users)],users,sourceChecksum:'test'});
 await db.doc(`projectRecordDatasets/${datasetId}`).update({active:true});
 const options={db,datasetId,users,recordSchemaVersion:2};
 const service=createProjectService({db,auth,loadOptions:async()=>options,saveBackup:async()=>{throw Error('unused');}});
 const query=()=>service.handle({authorization:'Bearer '+backup.uid,method:'GET',action:''});
 const first=await query();assert.equal(first.user.role,'admin');
 await service.handle({authorization:'Bearer '+backup.uid,method:'POST',action:'record-save',body:{projectId:first.projects[0].id,version:first.projects[0].version,changes:{C:'แก้ไขโดยแอดมินสำรอง'},reason:'ทดสอบ'}});
 const store=await createRecordStore(options);validateRecordBackup(await store.backup(backup.uid));
 // Real Firestore retries contend on the shared registry, not a simulated lock.
 const outcomes=await Promise.allSettled([call(primary,'revoke',primary.email),call(backup,'revoke',backup.email)]);
 assert.equal(outcomes.filter(result=>result.status==='fulfilled').length,1);
 const registry=(await db.doc('systemAccess/administrators').get()).data();assert.equal(registry.members.length,1);
 assert.equal(Object.keys(registry.actors).length,2,'Historical actors are retained');
 const removed=registry.members[0].uid===primary.uid?backup:primary;
 const survivor=registry.members[0].uid===primary.uid?primary:backup;
 await assert.rejects(call(removed,'list'),e=>e.status===403);
 await assert.rejects(service.handle({authorization:'Bearer '+removed.uid,method:'GET',action:''}),e=>e.status===403);
 await assert.rejects(store.query(removed.uid),e=>e.status===403,'A previously created store must recheck revoked grants');
 validateRecordBackup(await store.backup(survivor.uid));
 console.log('Real transactions: concurrent removals preserve one admin; new admin can edit projects; revoked cached actor/store denied; backups retain actor history.');
} finally {
 await db.recursiveDelete(db.collection('projectRecordDatasets').doc(datasetId));
 for(const user of [primary,backup]){await db.doc(`systemAdminInvitations/${user.email}`).delete();await db.doc(`userProfiles/${user.uid}`).delete();await db.doc(`staffProfiles/${user.email}`).delete();await db.doc(`systemAdminGrants/${user.uid}`).delete();}
 await db.recursiveDelete(db.collection('systemAccess'));
 await deleteApp(app);
}
