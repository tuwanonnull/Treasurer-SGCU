import assert from 'node:assert/strict';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {stat} from 'node:fs/promises';
import {createClient,copyPlan,verifyPlan,assertSourceUnchanged} from './firestore-transfer-rest.mjs';
import {buildPlan,digest} from './typed-backup.mjs';
const project='demo-database-transfer';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Loopback emulator required');
const c=await createClient({project});
const full=p=>c.database+'/documents/'+p;
const seed=async(path,fields)=>c.commit([{update:{name:full(path),fields},currentDocument:{exists:false}}]);
const fields={title:{stringValue:'Fixture'},large:{integerValue:'9223372036854775807'},at:{timestampValue:'2026-12-10T00:00:00.123456789Z'},empty:{mapValue:{}},array:{arrayValue:{}},bytes:{bytesValue:'AAH/'},point:{geoPointValue:{latitude:13.7,longitude:100.5}},nan:{doubleValue:'NaN'},zero:{doubleValue:'-0'}};
await seed('newsItems/a',fields);
await seed('downloadDocuments/b',{ref:{referenceValue:full('newsItems/a')}});
await seed('site_page_visitors/home/unique/2026-12-10/browsers/b',{seen:{booleanValue:true}});
const b=await c.exportRoots(['newsItems','downloadDocuments','site_page_visitors']);
assert(b.payload.missingParents.includes('site_page_visitors/home'));
const p=buildPlan(b,{targetProject:project,cohort:'content'});
await assertSourceUnchanged(c,b);
assert.deepEqual(await copyPlan(c,p,{stopAfter:1}),{copied:1,resumed:0,complete:false});
assert.deepEqual(await copyPlan(c,p),{copied:1,resumed:1,complete:true});
assert.deepEqual(await copyPlan(c,p),{copied:0,resumed:2,complete:true});
assert.equal((await verifyPlan(c,p)).verified,2);
await assertSourceUnchanged(c,b);
const analytics=buildPlan(b,{targetProject:project,cohort:'analytics'});
await copyPlan(c,analytics);assert.equal((await verifyPlan(c,analytics)).verified,1);
const restored=await createClient({project:'demo-database-restore'});
const restorePlan=buildPlan(b,{targetProject:restored.project,mode:'restore'});
await copyPlan(restored,restorePlan);assert.equal((await verifyPlan(restored,restorePlan)).verified,3);
assert.equal((await restored.get('downloadDocuments/b')).fields.ref.referenceValue,restored.database+'/documents/newsItems/a');
assert.equal(digest((await c.get('newsItems/a')).fields),digest(b.payload.documents.find(d=>d.path==='newsItems/a').fields));
// Exercise actual CLI files and safe defaults, not just library entrypoints.
const cli=async args=>JSON.parse((await promisify(execFile)(process.execPath,['tools/migrations/transfer-database.mjs',...args],{env:process.env})).stdout.trim());
const folder=`.local/database-transfer/test-${Date.now()}`,backupFile=folder+'/backup.json',planFile=folder+'/restore-plan.json';
assert.equal((await cli(['export','--project',project,'--roots','newsItems,downloadDocuments','--out',backupFile])).documents,2);
assert.equal((await stat(backupFile)).mode&0o777,0o600);
assert.equal((await cli(['plan','--project','demo-database-cli','--backup',backupFile,'--mode','restore','--out',planFile])).records,2);
assert.equal((await cli(['copy','--project','demo-database-cli','--backup',backupFile,'--plan',planFile])).copied,2);
assert.equal((await cli(['verify','--project','demo-database-cli','--plan',planFile])).verified,2);
await assert.rejects(cli(['copy','--project','departmentwebsite-5aec1','--backup',backupFile,'--plan',planFile]));
// Isolate foreign target data so later scope checks remain independent.
const foreign=await createClient({project:'demo-database-conflict'});
await foreign.commit(['newsItems/conflict','content/main/news/conflict'].map(p=>({update:{name:foreign.database+'/documents/'+p,fields:{x:{integerValue:'1'}}},currentDocument:{exists:false}})));
const conflict=buildPlan(await foreign.exportRoots(['newsItems']),{targetProject:foreign.project});
await assert.rejects(copyPlan(foreign,conflict),/owned by another run/);
// A change after planning must fail the atomic source precondition too.
const race=await createClient({project:'demo-database-race'});
const raceName=race.database+'/documents/newsItems/a';
await race.commit([{update:{name:raceName,fields:{x:{integerValue:'1'}}},currentDocument:{exists:false}}]);
const racePlan=buildPlan(await race.exportRoots(['newsItems']),{targetProject:race.project});
await race.commit([{update:{name:raceName,fields:{x:{integerValue:'2'}}}}]);
await assert.rejects(copyPlan(race,racePlan),/Firestore HTTP/);
assert.equal(await race.get('content/main/news/a'),null);
// Source changes invalidate even a resumed plan.
await c.commit([{update:{name:full('newsItems/a'),fields:{title:{stringValue:'Changed'}}}}]);
await assert.rejects(assertSourceUnchanged(c,b),/Source changed/);
const stale=buildPlan(b,{targetProject:project,cohort:'content'});
// Tampered destination cannot be accepted on resume.
await c.commit([{update:{name:full('content/main/news/a'),fields:{title:{stringValue:'Tampered'}}}}]);
await assert.rejects(copyPlan(c,stale),/changed or owned/);
await seed('content/main/news/unexpected',{extra:{booleanValue:true}});
await assert.rejects(copyPlan(c,p),/Unexpected target/);
console.log(JSON.stringify({emulatorOnly:true,checks:['typed export','missing parents','interruption/resume','repeat run','reference mapping','restore','source change','existing target','target tampering'],productionWrites:0}));

// Business verification skips only reserved receipts; full backups still include
// them, and unknown descendants under a migrated business collection still fail.
const scoped=await createClient({project:'demo-database-scoped-verification'});
const scopedName=p=>scoped.database+'/documents/'+p;
await scoped.commit([{update:{name:scopedName('appSettings/a'),fields:{value:{integerValue:'1'}}},currentDocument:{exists:false}}]);
const scopedPlan=buildPlan(await scoped.exportRoots(['appSettings']),{targetProject:scoped.project});
await copyPlan(scoped,scopedPlan);
await scoped.commit([{update:{name:scopedName('system/migrations/runs/foreign/receipts/r'),fields:{journal:{booleanValue:true}}},currentDocument:{exists:false}}]);
assert.equal((await verifyPlan(scoped,scopedPlan)).verified,1);
assert((await scoped.exportRoots(['system'])).payload.documents.some(d=>d.path==='system/migrations/runs/foreign/receipts/r'));
await scoped.commit([{update:{name:scopedName('system/configuration/settings/a/unknown/x'),fields:{extra:{booleanValue:true}}},currentDocument:{exists:false}}]);
await assert.rejects(verifyPlan(scoped,scopedPlan),/Unexpected target/);
console.log(JSON.stringify({scopedVerification:true,fullBackupIncludesJournal:true,unknownDescendantsDenied:true}));
