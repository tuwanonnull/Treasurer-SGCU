const migrationDb=()=>{if(!getApps().length)initializeApp();return getFirestore();};
const onRequest=(options,handler)=>firebaseOnRequest(options,migrationHttp(migrationDb,handler));
import {migrationHttp,withMigrationLease} from './migration-runtime.js';
import {systemDatabase} from './system-layout.js';
import {peopleDatabase} from './people-layout.js';
import {getApps,initializeApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore,FieldValue} from 'firebase-admin/firestore';
import {onRequest as firebaseOnRequest} from 'firebase-functions/v2/https';
import {createBudgetRequestHandler} from './budget-requests-http.js';
if(!getApps().length)initializeApp();
export const budgetRequests=onRequest({region:'asia-southeast1',maxInstances:2,concurrency:10,timeoutSeconds:60},
 createBudgetRequestHandler(async()=>({auth:getAuth(),db:await systemDatabase(await peopleDatabase(getFirestore())),timestamp:()=>FieldValue.serverTimestamp()})));
