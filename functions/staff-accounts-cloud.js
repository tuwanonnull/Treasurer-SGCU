import {getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onSchedule} from 'firebase-functions/v2/scheduler';
import {reconcileStaffAccounts} from './staff-accounts.js';
if(!getApps().length)initializeApp();
// Firestore's asia-southeast3 location does not currently support Eventarc triggers.
// Fingerprints make this a changed-account sweep, including source deletions.
export const syncStaffAccounts=onSchedule({schedule:'every 5 minutes',region:'asia-southeast1',timeoutSeconds:300,maxInstances:1},async()=>{
 await reconcileStaffAccounts({db:getFirestore(),auth:getAuth(),timestamp:()=>FieldValue.serverTimestamp()});
});
