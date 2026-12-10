// Offline review document only. Its format is deliberately rejected by copy tools.
import {readFile,writeFile,mkdir,realpath} from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {validateBackup,buildPlan,sealBackup,fieldDigest,digest,jsonText} from './typed-backup.mjs';
import {mappings} from './database-layout.mjs';
import {inspectSource} from './production-preparation.mjs';
import {verifyRelease} from './verify-release-candidate.mjs';
export function copyReview(backup,inventory,releaseDigest) {
 validateBackup(backup);if(!/^[0-9a-f]{64}$/.test(releaseDigest||''))throw Error('Release digest required');
 const evidence=inspectSource(backup,inventory),project='demo-copy-review';
 const restore=buildPlan(backup,{targetProject:project,mode:'restore'});
 const originals=new Map(backup.payload.documents.map(d=>[d.path,d]));
 const rebased=sealBackup({project,roots:backup.payload.roots,missingParents:backup.payload.missingParents,startedAt:backup.payload.startedAt,finishedAt:backup.payload.finishedAt,
 documents:restore.payload.records.map(r=>({path:r.target,fields:r.fields,createTime:originals.get(r.source).createTime,updateTime:r.sourceUpdateTime}))});
 const plan=buildPlan(rebased,{targetProject:project,datasetYears:evidence.datasetYears});
 const from=rebased.payload.database+'/documents/',to=backup.payload.database+'/documents/';
 const reference=value=>{if(!value.startsWith(from))throw Error('Unexpected review reference');return to+value.slice(from.length);};
 const visit=v=>'referenceValue'in v?{referenceValue:reference(v.referenceValue)}:'mapValue'in v?{mapValue:{fields:Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,visit(x)]))}}:'arrayValue'in v?{arrayValue:{values:(v.arrayValue.values||[]).map(visit)}}:structuredClone(v);
 const records=plan.payload.records.map(r=>{const fields=Object.fromEntries(Object.entries(r.fields).map(([k,v])=>[k,visit(v)]));return {...r,fields,hash:fieldDigest(fields),references:r.references.map(x=>({before:reference(x.before),after:reference(x.after)}))};});
 const payload={format:'sgcu-production-copy-review-v1',releaseDigest,backupChecksum:backup.checksum,database:backup.payload.database,
 readyToApply:false,consistentSnapshot:false,requiredExportRoots:[...new Set(mappings.map(m=>m.source.split('/')[0]))].sort(),
 sourceRoots:backup.payload.roots,datasetYears:evidence.datasetYears,records,
 prerequisites:['Reviewed release published and endpoints/indexes verified','All writers frozen and leases drained','Fresh export of all mapped roots including empty roots','Fresh off-device backup verified','New executable plan bound to frozen source and active control epoch']};
 return {payload,checksum:digest(payload)};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{
  const [source,inventory,candidate,releaseDigest,output]=process.argv.slice(2);if(process.argv.length!==7)throw Error('Five arguments required');
  await verifyRelease(candidate,releaseDigest);
  const base=await realpath('.local/database-transfer'),sourcePath=await realpath(source),target=path.resolve(output);
  if(!sourcePath.startsWith(base+path.sep)||!target.startsWith(base+path.sep))throw Error('Private transfer directory required');
  await mkdir(path.dirname(target),{recursive:true,mode:0o700});
  if(!(await realpath(path.dirname(target))).startsWith(base+path.sep))throw Error('Output escapes private directory');
  const result=copyReview(JSON.parse(await readFile(sourcePath,'utf8')),JSON.parse(await readFile(inventory,'utf8')),releaseDigest);
  await writeFile(target,jsonText(result,2)+'\n',{mode:0o600,flag:'wx'});
  console.log(JSON.stringify({records:result.payload.records.length,checksum:result.checksum,releaseDigest,readyToApply:false,output:target}));
 }catch{console.error('Copy review stopped; inspect private evidence and release digest. This tool never writes Firestore.');process.exitCode=1;}
}
