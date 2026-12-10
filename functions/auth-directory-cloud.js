const migrationDb=()=>{if(!getApps().length)initializeApp();return getFirestore();};
const onRequest=(options,handler)=>firebaseOnRequest(options,migrationHttp(migrationDb,handler));
import {migrationHttp,withMigrationLease} from './migration-runtime.js';
import {systemDatabase} from './system-layout.js';
import {peopleDatabase} from './people-layout.js';
import { readSystemAdminAccess } from './system-admin-access.js';
import { getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { onRequest as firebaseOnRequest } from 'firebase-functions/v2/https';
import { readAuthDirectory } from './auth-directory.js';
if (!getApps().length) initializeApp();
const rawDb = getFirestore();
function applyCors(req, res) {
  res.set('Access-Control-Allow-Origin', req.get('origin') || '*');
  res.set('Vary', 'Origin');
  res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type, X-SGCU-Layout-Epoch');
  res.set('Access-Control-Allow-Methods', 'POST, OPTIONS');
  if (req.method === 'OPTIONS') { res.status(204).send(''); return true; }
  return false;
}

// Read-only Auth directory. Only the explicit public fields are serialized.
export const authDirectory = onRequest({ region: 'asia-southeast1', maxInstances: 2, concurrency: 10, timeoutSeconds: 30 }, async (req, res) => {
  if (applyCors(req, res)) return;
  res.set('Cache-Control', 'no-store');
  try {
    if (req.method !== 'POST') return res.status(405).json({ error: 'รองรับ POST เท่านั้น' });
    if (!req.is('application/json') || (req.rawBody?.length || 0) > 8192) return res.status(400).json({ error: 'คำขอไม่ถูกต้อง' });
    const db=await systemDatabase(await peopleDatabase(rawDb));
    const result = await readAuthDirectory(req.get('authorization'), req.body, {
      getSystemAccess: (uid, email) => readSystemAdminAccess(db, uid, email),
      auth: getAuth(), getProfile: async email => (await db.collection('staffProfiles').doc(email).get()).data(),
      getAccess: async email => (await db.collection('authEmailAccess').doc(email).get()).data(),
      getCatalog: async () => (await db.collection('staffPositionCatalog').get()).docs.map(doc => doc.data())
    });
    res.json(result);
  } catch (error) {
    const status = error.status || 500;
    res.status(status).json({ error: status === 500 ? 'โหลดรายชื่อบัญชีไม่สำเร็จ กรุณาลองใหม่' : error.message });
  }
});
