// Read-only count of committed destination receipts, without document contents.
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import path from 'node:path';
const [folder]=process.argv.slice(2),project='departmentwebsite-5aec1';
if(process.argv.length!==3||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Invalid arguments');
const plan=JSON.parse(await readFile(path.join(folder,'frozen/copy-plan.json'),'utf8'));
if(!/^[a-f0-9]{64}$/.test(plan.checksum)||plan.payload.database!==`projects/${project}/databases/(default)`)throw Error('Wrong plan');
const require=createRequire(import.meta.url),auth=require(path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools/lib/auth.js'));
const account=auth.getProjectDefaultAccount(process.cwd()),token=(await auth.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform'])).access_token;
const r=await fetch(`https://firestore.googleapis.com/v1/${plan.payload.database}/documents/system/migrations/runs/${plan.checksum}:runAggregationQuery`,{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({structuredAggregationQuery:{structuredQuery:{from:[{collectionId:'receipts'}]},aggregations:[{alias:'copied',count:{}}]}}),signal:AbortSignal.timeout(30000)});
if(!r.ok)throw Error('Progress read HTTP '+r.status);
const rows=await r.json();const copied=Number(rows.find(x=>x.result)?.result.aggregateFields.copied.integerValue);
if(!Number.isSafeInteger(copied)||copied<0||copied>plan.payload.records.length)throw Error('Unexpected count');
console.log(JSON.stringify({copied,total:plan.payload.records.length,checkedAt:new Date().toISOString(),firestoreWrites:0}));
