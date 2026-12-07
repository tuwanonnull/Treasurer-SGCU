import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {manageSystemAdmins} from '../../functions/system-admin.js';
if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST || '')) throw Error('Local emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getFirestore,Timestamp}=require('firebase-admin/firestore');
const app=initializeApp({projectId:'demo-budget-meeting'},'admin-history-test'),db=getFirestore(app);
const users={admin:{uid:'audit-admin',email:'audit-admin@example.com',emailVerified:true},other:{uid:'audit-other',email:'audit-other@example.com',emailVerified:true}};
const auth={verifyIdToken:async id=>({...users[id],email_verified:true}),getUser:async uid=>Object.values(users).find(u=>u.uid===uid)};
const call=(user,input)=>manageSystemAdmins('Bearer '+user,input,{auth,db});
try {
 await db.recursiveDelete(db.collection('systemAdminAudit'));
 await db.doc('systemAccess/administrators').set({members:[{uid:users.admin.uid,email:users.admin.email}]});
 assert.deepEqual(await call('admin',{action:'history'}),{events:[],nextCursor:null});
 const batch=db.batch();
 for(let i=0;i<45;i++)batch.set(db.doc('systemAdminAudit/event-'+String(i).padStart(3,'0')),{action:'invite',actorEmail:users.admin.email,targetEmail:`target-${i}@example.com`,at:new Timestamp(1700000000,123456789),internal:'not exposed'});
 await batch.commit();
 await assert.rejects(call('other',{action:'history'}),{status:403});
 await assert.rejects(call('admin',{action:'history',cursor:'bad/path'}),{status:400});
 await assert.rejects(call('admin',{action:'history',cursor:'missing'}),{status:400});
 await assert.rejects(call('admin',{action:'history',limit:1000}),{status:400});
 const first=await call('admin',{action:'history'});assert.equal(first.events.length,20);assert.ok(first.nextCursor);
 assert.equal(first.events[0].id,'event-044');assert.equal(first.events[0].internal,undefined);
 await db.doc('systemAdminAudit/newer').set({action:'revoke',actorEmail:users.admin.email,targetEmail:'new@example.com',at:new Timestamp(1800000000,0)});
 const second=await call('admin',{action:'history',cursor:first.nextCursor});
 const third=await call('admin',{action:'history',cursor:second.nextCursor});
 assert.equal(second.events.length,20);assert.equal(third.events.length,5);assert.equal(third.nextCursor,null);
 const ids=[...first.events,...second.events,...third.events].map(e=>e.id);
 assert.equal(new Set(ids).size,45);assert.equal(ids.includes('newer'),false);
 assert.equal((await call('admin',{action:'history'})).events[0].id,'newer');
 await db.doc('systemAccess/administrators').set({members:[]});
 await assert.rejects(call('admin',{action:'history',cursor:first.nextCursor}),{status:403});
 console.log('Admin history: bounded pagination with timestamp ties, concurrent insert, DTO privacy, malformed cursor, empty state and revoked access passed.');
} finally {
 await db.recursiveDelete(db.collection('systemAdminAudit'));await db.doc('systemAccess/administrators').delete();await deleteApp(app);
}
