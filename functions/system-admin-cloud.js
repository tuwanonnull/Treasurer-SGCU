const migrationDb=()=>{if(!getApps().length)initializeApp();return getFirestore();};
const onRequest=(options,handler)=>firebaseOnRequest(options,migrationHttp(migrationDb,handler));
import {migrationHttp,withMigrationLease} from './migration-runtime.js';
import {systemDatabase} from './system-layout.js';
import {peopleDatabase} from './people-layout.js';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore } from 'firebase-admin/firestore';
import { onRequest as firebaseOnRequest } from 'firebase-functions/v2/https';
import { manageSystemAdmins } from './system-admin.js';
if (!getApps().length) initializeApp();
export const systemAdmins = onRequest({ region: 'asia-southeast1', maxInstances: 2, concurrency: 10, timeoutSeconds: 30 }, async (req, res) => {
  res.set('Access-Control-Allow-Origin', req.get('origin') || '*');
  res.set('Vary', 'Origin');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-SGCU-Layout-Epoch');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.set('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') return res.status(204).send('');
  if (req.method !== 'POST') return res.status(405).json({ error: 'รองรับ POST เท่านั้น' });
  if (!req.is('application/json') || (req.rawBody?.length || 0) > 4096) return res.status(400).json({ error: 'คำขอไม่ถูกต้อง' });
  try {
    res.json(await manageSystemAdmins(req.get('authorization'), req.body, {
      auth: getAuth(), db: await systemDatabase(await peopleDatabase(getFirestore())), timestamp: () => FieldValue.serverTimestamp()
    }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.status ? error.message : 'จัดการตำแหน่งแอดมินระบบไม่สำเร็จ' });
  }
});
