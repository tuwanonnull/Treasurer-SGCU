import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {manageAcademicYears} from '../../functions/academic-years.js';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Local emulator required');
const require=createRequire(new URL('../../functions/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');const {getFirestore,FieldValue}=require('firebase-admin/firestore');
// Keep destructive test cleanup isolated from preview fixtures and production.
const app=initializeApp({projectId:'demo-document-signers-tests'},'academic-year-test'),db=getFirestore(app);
const users={admin:{uid:'admin',email:'admin@example.com',emailVerified:true},head:{uid:'head',email:'head@example.com',emailVerified:true}};
const auth={getUser:async id=>users[id],verifyIdToken:async id=>({...users[id],email_verified:true})};
const call=(id,input)=>manageAcademicYears('Bearer '+id,input,{auth,db,timestamp:()=>FieldValue.serverTimestamp()});
const signers={viceRectorName:'รองอธิการบดี',treasurerName:'เหรัญญิก',treasurerPhone:'0812345678',presidentName:'นายก',approvalMeetingBody:'สภานิสิต'};
try{
 await db.doc('systemAccess/administrators').set({members:[{uid:'admin',email:users.admin.email}]});
 await db.doc('staffProfiles/'+users.head.email).set({positions:[{name:'เหรัญญิก',code:'SGCU69.10.00.01-001'}]});
 await assert.rejects(call('head',{action:'saveDraft',year:'2568',version:0,signers}),{status:403});
 await db.doc('appSettings/global').set({enabled:true,config:{other:'keep',documents:{signersByAcademicYear:{'2568':signers}}}});
 await call('head',{action:'saveDraft',year:'2569',version:0,signers});
 const results=await Promise.allSettled([call('head',{action:'open',year:'2569',version:1,reviewed:true}),call('admin',{action:'saveDraft',year:'2569',version:1,signers:{...signers,treasurerName:'new'}})]);
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
 const record=await call('head',{action:'get',year:'2569'});
 assert.equal(record.version,2);
 if(record.status==='draft')await call('head',{action:'open',year:'2569',version:2,reviewed:true});
 const published=await call('head',{action:'getSigners',year:'2569'});assert.ok(published.signers);
 await call('head',{action:'saveSigners',year:'2569',revision:published.revision,signers:{...signers,treasurerName:'updated'}});
 const settings=(await db.doc('appSettings/global').get()).data();assert.deepEqual(settings.config.documents.signersByAcademicYear['2568'],signers);assert.equal(settings.config.other,'keep');assert.equal(settings.enabled,true);
 await assert.rejects(call('head',{action:'saveSigners',year:'2569',revision:published.revision,signers}),{status:409});
 const beforeParts=await call('head',{action:'getSigners',year:'2569'});
 const nameParts={treasurerName:{prefix:'นาย',firstName:'ทดสอบ',lastName:'ตัวอย่าง'}};
 const structured={...beforeParts.signers,treasurerName:'นายทดสอบ ตัวอย่าง'};
 await call('head',{action:'saveSigners',year:'2569',revision:beforeParts.revision,signers:structured,nameParts});
 const reread=await call('head',{action:'getSigners',year:'2569'});
 assert.deepEqual(reread.nameParts,nameParts);
 await assert.rejects(call('head',{action:'saveSigners',year:'2569',revision:reread.revision,signers,nameParts}),{status:400});
 assert.equal((await call('head',{action:'getSigners',year:'2569'})).revision,reread.revision);
 await call('head',{action:'saveSigners',year:'2569',revision:reread.revision,signers:structured,nameParts:{}});
 const cleared=await call('head',{action:'getSigners',year:'2569'});
 assert.deepEqual(cleared.nameParts,{});
 const persisted=(await db.doc('appSettings/global').get()).data();
 assert.equal(persisted.config.documents.signersByAcademicYear['2569'].nameParts,undefined);
 assert.deepEqual(persisted.config.documents.signersByAcademicYear['2568'],signers);
 assert.equal((await db.collection('academicYearAudit').where('action','==','open').get()).size,1);
 await db.doc('staffProfiles/'+users.head.email).update({positions:[{name:'เหรัญญิก',code:'SGCU68.10.00.01-001'}]});
 assert.equal((await call('head',{action:'get',year:'2569'})).canManage,false);
 console.log('Year transactions: wrong-year denial, concurrent review/open conflict, single audit event and changed assignment checks passed.');
}finally{
 await db.doc('appSettings/global').delete();await db.recursiveDelete(db.collection('academicYears'));await db.recursiveDelete(db.collection('academicYearAudit'));await db.doc('staffProfiles/'+users.head.email).delete();await db.doc('systemAccess/administrators').delete();await deleteApp(app);
}
