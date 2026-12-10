import {readFile,writeFile,realpath} from 'node:fs/promises';
import path from 'node:path';
import {inspectSource,prepareIndexes} from './production-preparation.mjs';
import {digest} from './typed-backup.mjs';
const [backupPath,inventoryPath]=process.argv.slice(2);
try {
 if (!backupPath || !inventoryPath || process.argv.length!==4) throw Error('arguments');
 const base=await realpath('.local/database-transfer');
 const source=await realpath(backupPath);
 if (!source.startsWith(base+path.sep)) throw Error('private source');
 const backup=JSON.parse(await readFile(source,'utf8'));
 const inventory=JSON.parse(await readFile(inventoryPath,'utf8'));
 const sourceReport=inspectSource(backup,inventory);
 const config=JSON.parse(await readFile('firestore.indexes.json','utf8'));
 const indexes=prepareIndexes(config);
 const deployed=inventory.cloud?.indexes;
 const signature=i=>digest({collectionGroup:i.collectionGroup,queryScope:i.queryScope,fields:i.fields});
 const live=deployed?.items?.map(i=>({...i,collectionGroup:i.name.split('/collectionGroups/')[1]?.split('/')[0]})) || [];
 const local=new Set(config.indexes.map(signature));
 const current=new Set(live.map(signature));
 const indexEvidence={complete:deployed?.complete===true,allReady:live.every(i=>i.state==='READY'),
  deployedCount:live.length,localCount:config.indexes.length,
  deployedAbsentLocally:live.filter(i=>!local.has(signature(i))).length,
  localAbsentDeployed:config.indexes.filter(i=>!current.has(signature(i))).length,
  proposedCount:indexes.indexes.length,additionalCount:indexes.indexes.length-config.indexes.length};
 const report={...sourceReport,indexEvidence,inventoryFinishedAt:inventory.finishedAt,
  cloudRules:inventory.cloud?.rules,outputScope:'Offline evidence and proposed indexes; not a production execution plan'};
 const folder=path.dirname(source);
 await writeFile(path.join(folder,'preflight.json'),JSON.stringify(report,null,2)+'\n',{mode:0o600,flag:'wx'});
 await writeFile(path.join(folder,'proposed-indexes.json'),JSON.stringify(indexes,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({documents:report.documents,missingParents:report.missingParents,contentMappingValidated:report.contentMappingValidated,indexEvidence,productionWrites:0,output:folder}));
} catch {
 console.error('Preparation stopped; inspect private inputs, mapping/bindings and index evidence. No production writes.');process.exitCode=1;
}
