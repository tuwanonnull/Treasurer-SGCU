const migrationDb=()=>{if(!getApps().length)initializeApp();return getFirestore();};
const onSchedule=(options,handler)=>firebaseOnSchedule(options,(...args)=>withMigrationLease(migrationDb(),'scheduled',()=>handler(...args)));
import {migrationHttp,withMigrationLease} from './migration-runtime.js';
import {systemDatabase} from './system-layout.js';
import {peopleDatabase} from './people-layout.js';
import {getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onSchedule as firebaseOnSchedule} from 'firebase-functions/v2/scheduler';
import {reconcileStaffAccounts} from './staff-accounts.js';
if(!getApps().length)initializeApp();
// Firestore's asia-southeast3 location does not currently support Eventarc triggers.
// Fingerprints make this a changed-account sweep, including source deletions.
export const syncStaffAccounts=onSchedule({schedule:'every 5 minutes',region:'asia-southeast1',timeoutSeconds:300,maxInstances:1},async()=>{
 await reconcileStaffAccounts({db:await systemDatabase(await peopleDatabase(getFirestore())),auth:getAuth(),timestamp:()=>FieldValue.serverTimestamp()});
});
