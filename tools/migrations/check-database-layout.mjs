import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {mapDocument,assertUniqueTargets,observedDatasetYears,layoutVersion,mappings} from './database-layout.mjs';
const [input]=process.argv.slice(2);
if(!input)throw Error('Pass the private recursive inventory.json path');
const report=JSON.parse(await readFile(input,'utf8'));
if(report.project!=='departmentwebsite-5aec1'||report.scope!=='recursive-metadata'||report.completeForScope!==true)throw Error('Complete recursive inventory required');
const entries=[],issues=[];
for(const collection of report.collections) {
  let id='inventory-shape-probe';
  if(['projectLiveConfig','projectAccess','projectBackupStatus'].includes(collection.path))id='2568';
  if(['projectDatasets','projectRecordDatasets'].includes(collection.path)) {
    const bindings=Object.keys(observedDatasetYears).filter(p=>p.startsWith(collection.path+'/'));
    if(!bindings.length){issues.push({path:collection.path,reason:'Verified dataset binding required'});continue;}
    id=bindings[0].split('/')[1];
  }
  try { entries.push({...mapDocument(collection.path+'/'+id,{datasetYears:observedDatasetYears}),count:collection.count,missingParentDocuments:collection.missingParentDocuments||0}); }
  catch(error){issues.push({path:collection.path,reason:error.message});}
}
try{assertUniqueTargets(entries);}catch(error){issues.push({reason:error.message});}
const summary={layoutVersion,sourceInventory:path.basename(path.dirname(input)),scope:'collection-path coverage; synthetic document IDs; not content/reference validation',mappingRules:mappings.length,rootCollections:new Set(report.collections.map(c=>c.path.split('/')[0])).size,collectionPaths:report.collections.length,mappedCollectionPaths:entries.length,representedDocuments:entries.reduce((n,e)=>n+e.count,0),issues:issues.length,readyForProductionWrites:false};
const output=path.join(path.dirname(input),'layout-check.json');
await writeFile(output,JSON.stringify({summary,issues,entries},null,2),{mode:0o600});
console.log(JSON.stringify({...summary,output}));
if(issues.length)process.exitCode=1;
