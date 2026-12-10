import {mkdir,readFile,writeFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createClient,copyPlan,verifyPlan,assertSourceUnchanged} from './firestore-transfer-rest.mjs';
import {validateBackup,buildPlan,validatePlan,jsonText} from './typed-backup.mjs';
import {observedDatasetYears} from './database-layout.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const [command,...args]=process.argv.slice(2);
const allowed={export:['project','roots','out'],plan:['project','backup','cohort','mode','out'],copy:['project','backup','plan'],verify:['project','plan']};
const options={};
if(!allowed[command])throw Error('Commands: export, plan, copy, verify');
for(let i=0;i<args.length;i+=2){const key=args[i]?.replace(/^--/,'');if(!args[i]?.startsWith('--')||!allowed[command].includes(key)||!args[i+1]||Object.hasOwn(options,key))throw Error('Invalid arguments');options[key]=args[i+1];}
const load=async p=>JSON.parse(await readFile(p,'utf8'));
async function save(p,value) {
  if(!p)throw Error('Specify --out within .local/database-transfer');
  const base=path.join(root,'.local/database-transfer');await mkdir(base,{recursive:true,mode:0o700});
  const dest=path.resolve(p);
  if(!dest.startsWith(base+path.sep))throw Error('Private output directory required');
  await mkdir(path.dirname(dest),{recursive:true,mode:0o700});
  if(!(await realpath(path.dirname(dest))).startsWith((await realpath(base))+path.sep)&&await realpath(path.dirname(dest))!==await realpath(base))throw Error('Output escapes private directory');
  await writeFile(dest,jsonText(value,2),{mode:0o600,flag:'wx'});
}
try {
  if(command==='export') {
    if(!options.out)throw Error('Specify --out');
    const client=await createClient({project:options.project});
    const roots=options.roots==='all'?await client.collections():options.roots?.split(',');
    if(!roots?.length||roots.some(r=>!r||r.includes('/')))throw Error('Specify --roots all or comma-separated root names');
    const backup=await client.exportRoots(roots);await save(options.out,backup);
    console.log(JSON.stringify({command,documents:backup.payload.documents.length,missingParents:backup.payload.missingParents.length,consistentSnapshot:false,output:options.out,firestoreWrites:0}));
  }else if(command==='plan') {
    const backup=validateBackup(await load(options.backup));
    const plan=buildPlan(backup,{targetProject:options.project,mode:options.mode||'copy',cohort:options.cohort,datasetYears:observedDatasetYears});
    await save(options.out,plan);console.log(JSON.stringify({command,records:plan.payload.records.length,output:options.out,firestoreWrites:0,readyForProductionWrites:false}));
  }else {
    if(!options.project?.startsWith('demo-')||!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''))throw Error('Writes/verification require explicit loopback emulator and demo project');
    const plan=validatePlan(await load(options.plan));
    const client=await createClient({project:options.project});
    if(command==='verify')console.log(JSON.stringify({command,...await verifyPlan(client,plan)}));
    else {
      const backup=validateBackup(await load(options.backup));
      if(backup.checksum!==plan.payload.backupChecksum)throw Error('Wrong backup for plan');
      if(plan.payload.mode==='copy')await assertSourceUnchanged(client,backup);
      const result=await copyPlan(client,plan);
      if(plan.payload.mode==='copy')await assertSourceUnchanged(client,backup);
      console.log(JSON.stringify({command,...result,productionWrites:0}));
    }
  }
}catch(error){
  // SDK and HTTP errors must never expose credentials or document contents.
  const message=String(error.message||'');
  const safe=/^(Firestore HTTP \d+|Source changed; export again|Existing target is changed or owned by another run|Target verification mismatch|Backup checksum\/format mismatch|Plan checksum\/format mismatch|Wrong backup for plan|Cross-database reference requires explicit review|Unsupported Firestore type|Dataset year requires verified binding|Unmapped document path|Destination collision|Writes[^\n]*|Production[^\n]*|Private output directory required|Output escapes private directory|Emulator[^\n]*|Copy requires[^\n]*|Empty cohort|Specify --[^\n]*)$/;
  console.error(safe.test(message)?message:'Transfer stopped; inspect local arguments, credentials and emulator. No production writes are supported.');process.exitCode=1;
}
