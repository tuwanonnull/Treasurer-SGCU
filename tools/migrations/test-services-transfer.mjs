import assert from 'node:assert/strict';
import {SERVICE_PATHS} from '../../functions/service-layout.js';
import {createClient,copyPlan,verifyPlan,assertSourceUnchanged} from './firestore-transfer-rest.mjs';
import {buildPlan} from './typed-backup.mjs';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8302')throw Error('Dedicated emulator required');
const project='demo-services-transfer',c=await createClient({project}),full=p=>c.database+'/documents/'+p;
const roots=Object.keys(SERVICE_PATHS);
const docs=roots.map(root=>({path:root+'/fixture',fields:{title:{stringValue:'จำลอง'},large:{integerValue:'9223372036854775807'},at:{timestampValue:'2026-12-10T00:00:00.123456789Z'},ref:{referenceValue:full('borrowProjects/fixture')}}}));
for(const child of ['voters','participation','ballots'])docs.push({path:'budgetMeetingPolls/fixture/'+child+'/SGCU-01.00',fields:{value:{stringValue:child}}});
for(const d of docs)await c.commit([{update:{name:full(d.path),fields:d.fields},currentDocument:{exists:false}}]);
const backup=await c.exportRoots(roots);assert.equal(backup.payload.documents.length,15);
for(const cohort of ['borrowing','rooms','budget']){
 const plan=buildPlan(backup,{targetProject:project,cohort});
 assert.equal((await copyPlan(c,plan,{stopAfter:1})).complete,false);
 assert.equal((await copyPlan(c,plan)).complete,true);
 assert.equal((await copyPlan(c,plan)).copied,0);
 assert.equal((await verifyPlan(c,plan)).verified,plan.payload.records.length);
}
await assertSourceUnchanged(c,backup);
assert.equal((await c.get('services/budget/requests/fixture')).fields.ref.referenceValue,full('borrowProjects/fixture'));
assert.equal((await c.get('services/borrowing/requests/fixture')).fields.ref.referenceValue,full('services/borrowing/projects/fixture'));
const restored=await createClient({project:'demo-services-restored'}),plan=buildPlan(backup,{targetProject:restored.project,mode:'restore'});
await copyPlan(restored,plan);assert.equal((await verifyPlan(restored,plan)).verified,15);
console.log('Services transfer: 12 roots + 3 poll children, typed values, references, interruption/resume, idempotency, unchanged source and isolated restore passed.');
