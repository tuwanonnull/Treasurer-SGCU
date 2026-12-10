import {getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {onRequest} from 'firebase-functions/v2/https';
import {onSchedule} from 'firebase-functions/v2/scheduler';
import {manageRetention,sweepRetention} from './retention-service.js';
if(!getApps().length)initializeApp();
export const retention=onRequest({region:'asia-southeast1',maxInstances:2,timeoutSeconds:60},async(req,res)=>{
  res.set('Access-Control-Allow-Origin',req.get('origin')||'*');res.set('Vary','Origin');res.set('Access-Control-Allow-Headers','Authorization, Content-Type');res.set('Access-Control-Allow-Methods','POST, OPTIONS');res.set('Cache-Control','no-store');
  if(req.method==='OPTIONS')return res.status(204).send('');
  if(req.method!=='POST')return res.status(405).json({error:'รองรับ POST เท่านั้น'});
  if(!req.is('application/json')||(req.rawBody?.length||0)>16000)return res.status(400).json({error:'คำขอไม่ถูกต้อง'});
  try{res.json(await manageRetention(req.get('authorization'),req.body,{db:getFirestore(),auth:getAuth()}));}
  catch(error){res.status(error.status||500).json({error:error.status?error.message:'ดำเนินการไม่สำเร็จ'});}
});
export const expireRetainedData=onSchedule({schedule:'every 24 hours',timeZone:'Asia/Bangkok',region:'asia-southeast1',maxInstances:1,timeoutSeconds:540,retryCount:1},async()=>{
  const result=await sweepRetention({db:getFirestore()});
  if(result.failed)throw Error(`Retention failed for ${result.failed} records; inspect retentionAudit`);
});
