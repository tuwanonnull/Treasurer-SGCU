// Uses real source data only inside a fresh loopback demo Firestore database.
import {readFile,writeFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {createClient,copyPlan,assertSourceUnchanged} from './firestore-transfer-rest.mjs';
import {validateBackup,buildPlan,fieldDigest} from './typed-backup.mjs';
import {inspectSource} from './production-preparation.mjs';
const [backupPath,inventoryPath]=process.argv.slice(2);
try {
 if (!backupPath || !inventoryPath || process.argv.length!==4) throw Error('arguments');
 const base=await realpath('.local/database-transfer');
 const source=await realpath(backupPath);
 if (!source.startsWith(base+path.sep)) throw Error('private source');
 if (!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'')) throw Error('loopback only');
 const backup=validateBackup(JSON.parse(await readFile(source,'utf8')));
 const inventory=JSON.parse(await readFile(inventoryPath,'utf8'));
 const report=inspectSource(backup,inventory);
 const project=`demo-source-${Date.now()}`;
 const client=await createClient({project});
 if ((await client.collections()).length) throw Error('fresh database required');
 const restore=buildPlan(backup,{targetProject:project,mode:'restore'});
 console.log(JSON.stringify({stage:'restore',documents:restore.payload.records.length}));
 const restored=await copyPlan(client,restore); // copyPlan performs full verification before returning complete.
 if (!restored.complete) throw Error('restore incomplete');
 const baseline=await client.exportRoots(backup.payload.roots);
 if (JSON.stringify(baseline.payload.missingParents)!==JSON.stringify(backup.payload.missingParents)) throw Error('missing parent mismatch');
 const expected=new Map(restore.payload.records.map(r=>[r.target,r.hash]));
 if (baseline.payload.documents.length!==expected.size || baseline.payload.documents.some(d=>expected.get(d.path)!==fieldDigest(d.fields))) throw Error('restore content mismatch');
 const copy=buildPlan(baseline,{targetProject:project,datasetYears:report.datasetYears});
 console.log(JSON.stringify({stage:'grouped-copy',documents:copy.payload.records.length}));
 const partial=await copyPlan(client,copy,{stopAfter:17});
 if (copy.payload.records.length>17 && partial.complete!==false) throw Error('interruption not exercised');
 const resumed=await copyPlan(client,copy);
 if (!resumed.complete) throw Error('copy incomplete'); // Full target verification is part of copyPlan.
 await assertSourceUnchanged(client,baseline);
 const result={backupChecksum:backup.checksum,project,restored:restore.payload.records.length,grouped:copy.payload.records.length,
  resumed:resumed.resumed,missingParents:baseline.payload.missingParents.length,sourceUnchanged:true,
  typedContentVerified:true,scope:'Actual Firestore export restore and grouped copy only; no Auth/Storage/workflow execution',productionWrites:0};
 await writeFile(path.join(path.dirname(source),'restore-result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify(result));
} catch {
 console.error('Real-source rehearsal stopped; review private source, preflight and emulator. No production writes.');process.exitCode=1;
}
