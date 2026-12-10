import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {createClient} from './firestore-transfer-rest.mjs';
import {transactionalCopyCommit} from './transactional-copy-commit.mjs';
import {frozenSnapshot,executablePlan,applyExecutablePlan,LEGACY_ROOTS} from './production-copy.mjs';
import {mappings} from './database-layout.mjs';
import {digest,jsonText} from './typed-backup.mjs';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8307')throw Error('Dedicated loopback emulator required');
const release='a'.repeat(64),cohorts=[...new Set(mappings.map(m=>m.cohort))];
let sequence=0;
const make=async(count=25)=>{
 const client=await createClient({project:`demo-production-copy-${Date.now()}-${sequence++}`}),name=p=>client.database+'/documents/'+p;
 const fields={epoch:{integerValue:'1'},writesPaused:{booleanValue:true},releaseDigest:{stringValue:release},layouts:{mapValue:{fields:Object.fromEntries(cohorts.map(c=>[c,{stringValue:'legacy'}]))}}};
 await client.commit([{update:{name:name('system/migrations/control/runtime'),fields},currentDocument:{exists:false}},...Array.from({length:count},(_,i)=>({update:{name:name('newsItems/'+String(i).padStart(3,'0')),fields:{number:{integerValue:'9223372036854775807'},link:{referenceValue:name('staffProfiles/missing')}}},currentDocument:{exists:false}}))]);
 const snapshot=await frozenSnapshot(client,release);
 const receipt={project:client.project,archiveSha256:'b'.repeat(64),sourceChecksum:snapshot.payload.backup.checksum,downloadedAndVerified:true,privateBucket:true,bucket:'sgcu-project-private-'+client.project,object:'database-migration/backups/'+('b'.repeat(64))+'.tar.gz',generation:'1'};
 const plan=executablePlan(snapshot,{releaseDigest:release,backupReceipt:receipt});
 return {client,name,snapshot,plan,receipt};
};
const main=await make();let batches=[];
const txCommit=client=>operations=>transactionalCopyCommit(async(method,body)=>{
 if(method==='commit')assert(body.writes.every(w=>!w.verify&&!w.delete&&w.currentDocument.exists===false));
 const response=await fetch(`http://127.0.0.1:8307/v1/${client.database}/documents:${method}`,{method:'POST',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:jsonText(body)});assert(response.ok,method+' HTTP '+response.status);return response.json();
},operations);
const commit=async writes=>{batches.push(writes);return txCommit(main.client)(writes);};
assert.equal(main.snapshot.payload.backup.payload.roots.length,LEGACY_ROOTS.length);
assert.deepEqual(await applyExecutablePlan(main.client,commit,main.plan,main.snapshot,{expectedChecksum:main.plan.checksum,stopAfter:17}),{complete:false,copied:17,resumed:0});
const resumed=await applyExecutablePlan(main.client,commit,main.plan,main.snapshot,{expectedChecksum:main.plan.checksum});assert.equal(resumed.resumed,17);assert.equal(resumed.verified,25);
assert.equal((await applyExecutablePlan(main.client,commit,main.plan,main.snapshot,{expectedChecksum:main.plan.checksum})).copied,0);
assert(batches.every(b=>b.length<=61&&b.every(w=>!w.delete)));
assert.equal((await main.client.get('content/main/news/000')).fields.link.referenceValue,main.name('personnel/main/legacyProfiles/missing'));
const deny=async variant=>{const f=await make(2);let writes=0;await variant(f);await assert.rejects(applyExecutablePlan(f.client,async w=>{writes++;return txCommit(f.client)(w);},f.plan,f.snapshot,{expectedChecksum:f.plan.checksum}));assert.equal(writes,0);};
await deny(async f=>f.client.commit([{update:{name:f.name('system/migrations/leases/busy'),fields:{kind:{stringValue:'job'}}}}]));
await deny(async f=>f.client.commit([{update:{name:f.name('newsItems/000'),fields:{changed:{booleanValue:true}}}}]));
await deny(async f=>f.client.commit([{update:{name:f.name('content/main/news/000'),fields:{foreign:{booleanValue:true}}}}]));
await deny(async f=>{const doc=await f.client.get('system/migrations/control/runtime');await f.client.commit([{update:{name:doc.name,fields:{...doc.fields,writesPaused:{booleanValue:false}}}}]);});
await deny(async f=>f.client.commit([{update:{name:f.name('unexpectedRoot/new'),fields:{x:{integerValue:'1'}}}}]));
await assert.rejects(applyExecutablePlan(main.client,commit,main.plan,main.snapshot,{expectedChecksum:'0'.repeat(64)}));
assert.throws(()=>executablePlan(main.snapshot,{releaseDigest:release,backupReceipt:{...main.receipt,sourceChecksum:'wrong'}}));
const tampered=structuredClone(main.plan);tampered.payload.records[0].fields.number.integerValue='1';tampered.payload.records[0].hash=digest({});tampered.checksum=digest(tampered.payload);
await assert.rejects(applyExecutablePlan(main.client,commit,tampered,main.snapshot,{expectedChecksum:tampered.checksum}));
// A source mutation after the full preflight rejects the entire multi-record commit.
const race=await make(3);let raced=false;
await assert.rejects(applyExecutablePlan(race.client,async writes=>{
 if(!raced){raced=true;await race.client.commit([{update:{name:race.name('newsItems/001'),fields:{changed:{booleanValue:true}}}}]);}
 return txCommit(race.client)(writes);
},race.plan,race.snapshot,{expectedChecksum:race.plan.checksum}));
assert.equal(await race.client.get('content/main/news/000'),null);assert.equal((await race.client.listDocuments(`system/migrations/runs/${race.plan.checksum}/receipts`)).length,0);
// Exercise the byte limit independently of the 20-record limit.
const large=await make(6);for(let i=0;i<6;i++)await large.client.commit([{update:{name:large.name('newsItems/'+String(i).padStart(3,'0')),fields:{text:{stringValue:'x'.repeat(750000)}}}}]);
large.snapshot=await frozenSnapshot(large.client,release);large.receipt.sourceChecksum=large.snapshot.payload.backup.checksum;large.plan=executablePlan(large.snapshot,{releaseDigest:release,backupReceipt:large.receipt});let largeBatches=0;
await applyExecutablePlan(large.client,async writes=>{largeBatches++;assert(Buffer.byteLength(jsonText({writes}))<=4*1024*1024);return txCommit(large.client)(writes);},large.plan,large.snapshot,{expectedChecksum:large.plan.checksum});assert(largeBatches>=2);
const full=await make();const counts=[];await applyExecutablePlan(full.client,async w=>{counts.push((w.length-1)/3);return txCommit(full.client)(w);},full.plan,full.snapshot,{expectedChecksum:full.plan.checksum});assert.deepEqual(counts,[20,5]);
const result={documentedRestTransactions:true,batchRecords:counts,resumeFrom:17,verified:25,repeatWrites:0,freezeRequired:true,leasesRequired:true,backupBound:true,sourceRaceAtomic:true,unexpectedRootDenied:true,foreignTargetDenied:true,byteLimitVerified:true,productionWrites:0};
await writeFile('.local/production-copy-test-result.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
