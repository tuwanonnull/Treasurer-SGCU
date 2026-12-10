const migrationDb=()=>{if(!getApps().length)initializeApp();return getFirestore();};
const onRequest=(options,handler)=>firebaseOnRequest(options,migrationHttp(migrationDb,handler));
import {migrationHttp,withMigrationLease} from './migration-runtime.js';
import {systemDatabase} from './system-layout.js';
import {peopleDatabase,peopleLogicalPath} from './people-layout.js';
import {getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onRequest as firebaseOnRequest} from 'firebase-functions/v2/https';
import {syncStaffAccount} from './staff-accounts.js';
import {assignStaffPosition} from './staff-direct-assignment.js';
import {mutateStaffYears} from './staff-year-mutations.js';
if(!getApps().length)initializeApp();
export const staffYears=onRequest({region:'asia-southeast1',maxInstances:2,concurrency:10,timeoutSeconds:60},async(req,res)=>{
 res.set('Access-Control-Allow-Origin',req.get('origin')||'*');res.set('Vary','Origin');res.set('Access-Control-Allow-Headers','Authorization, Content-Type, X-SGCU-Layout-Epoch');res.set('Access-Control-Allow-Methods','POST, OPTIONS');res.set('Cache-Control','no-store');
 if(req.method==='OPTIONS')return res.status(204).send('');
 if(req.method!=='POST')return res.status(405).json({error:'รองรับ POST เท่านั้น'});
 if(!req.is('application/json')||(req.rawBody?.length||0)>512000)return res.status(400).json({error:'คำขอไม่ถูกต้องหรือใหญ่เกินไป'});
 try{
  const runtime={auth:getAuth(),db:await systemDatabase(await peopleDatabase(getFirestore())),timestamp:()=>FieldValue.serverTimestamp()};
  const result=await (req.body?.action==='assign'?assignStaffPosition:mutateStaffYears)(req.get('authorization'),req.body,runtime);
  const emails=new Set(req.body?.action==='assign'?[result.email]:req.body.operations.map(op=>peopleLogicalPath(op.path).startsWith('staffProfiles/')?peopleLogicalPath(op.path).slice('staffProfiles/'.length):op.expected?.applicantEmail).filter(Boolean));
  // Bound post-commit work for bulk operations; the sweep handles the rest.
  for(const email of [...emails].slice(0,3)){try{await syncStaffAccount({...runtime,email});}catch(error){console.error('Account view sync deferred to scheduled reconciliation',error.code||error.message);}}
  res.json(result);
 }
 catch(error){res.status(error.status||500).json({error:error.status?error.message:'บันทึกตำแหน่งรายปีไม่สำเร็จ'});}
});
