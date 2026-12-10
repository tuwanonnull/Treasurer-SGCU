// Create a durable, readable run summary above the existing receipt collection.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {cloud,project} from './migration-cloud.mjs';
import {createClient} from '../migrations/firestore-transfer-rest.mjs';
import {fieldDigest} from '../migrations/typed-backup.mjs';
const [folder]=process.argv.slice(2);
try{
 if(process.argv.length!==3)throw Error('Private run folder required');
 const read=async f=>JSON.parse(await readFile(path.join(folder,f),'utf8'));
 const config=await read('control-config.json'),copy=await read('frozen/copy-result.json'),backup=await read('frozen/off-device-backup.json'),opened=await read('open-grouped-result.json'),smoke=await read('open-smoke.json'),jobs=await read('schedulers-resume-result.json');
 if(!copy.complete||copy.copied+copy.resumed!==copy.verified||!smoke.passed||smoke.mode!=='open'||jobs.jobs.length!==3||jobs.jobs.some(j=>j.state!=='ENABLED')||!backup.downloadedAndVerified||!backup.frozenSnapshotVerified)throw Error('Cutover evidence incomplete');
 const client=await createClient({project}),control=await client.get('system/migrations/control/runtime');
 if(control?.updateTime!==opened.controlUpdateTime||control.fields.epoch.integerValue!=='2'||control.fields.writesPaused.booleanValue!==false||control.fields.copyPlanDigest.stringValue!==copy.planDigest||control.fields.releaseDigest.stringValue!==config.releaseDigest)throw Error('Active control differs');
 const fields={status:{stringValue:'complete'},layout:{stringValue:'grouped-v1'},epoch:{integerValue:'2'},records:{integerValue:String(copy.verified)},releaseDigest:{stringValue:config.releaseDigest},copyPlanDigest:{stringValue:copy.planDigest},sourceChecksum:{stringValue:backup.sourceChecksum},backupBucket:{stringValue:backup.bucket},backupObject:{stringValue:backup.object},backupGeneration:{stringValue:backup.generation},completedAt:{timestampValue:opened.controlUpdateTime},legacyRetentionDays:{integerValue:'14'},legacyCleanupNotBefore:control.fields.legacyCleanupNotBefore,sourcePreserved:{booleanValue:true},legacyDeleted:{booleanValue:false}};
 const target='system/migrations/runs/'+copy.planDigest,existing=await client.get(target);
 if(existing){if(fieldDigest(existing.fields)!==fieldDigest(fields))throw Error('Existing summary differs');}
 else await(await cloud())(`https://firestore.googleapis.com/v1/${client.database}/documents:commit`,{writes:[{update:{name:client.database+'/documents/'+target,fields},currentDocument:{exists:false}}]});
 if(fieldDigest((await client.get(target)).fields)!==fieldDigest(fields))throw Error('Run summary readback failed');
 const result={recorded:true,records:copy.verified,path:target,legacyCleanupNotBefore:control.fields.legacyCleanupNotBefore.timestampValue,businessWrites:0};
 await writeFile(path.join(folder,'cutover-summary-result.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(JSON.stringify(result));
}catch(error){console.error('Cutover summary stopped: '+error.message);process.exitCode=1;}
