// Read-only Firestore export; bounded parallel roots, no mutation API.
import {mkdir,realpath,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createClient} from './firestore-transfer-rest.mjs';
import {sealBackup,jsonText} from './typed-backup.mjs';
try {
 const [output]=process.argv.slice(2);
 if (!output || process.argv.length!==3 || process.env.FIRESTORE_EMULATOR_HOST) throw Error('arguments/environment');
 await mkdir('.local/database-transfer',{recursive:true,mode:0o700});
 const base=await realpath('.local/database-transfer');
 const dest=path.resolve(output);
 if (!dest.startsWith(base+path.sep)) throw Error('private output required');
 await mkdir(path.dirname(dest),{recursive:true,mode:0o700});
 const parent=await realpath(path.dirname(dest));
 if (parent!==base && !parent.startsWith(base+path.sep)) throw Error('private output required');
 const client=await createClient({project:'departmentwebsite-5aec1',emulator:undefined});
 const startedAt=new Date().toISOString();
 const roots=(await client.collections()).sort();
 const parts=[];let next=0;
 await Promise.all(Array.from({length:Math.min(8,roots.length)},async()=>{
  while(next<roots.length) {
   const root=roots[next++];
   parts.push(await client.exportRoots([root]));
   console.log(JSON.stringify({completedRoots:parts.length,totalRoots:roots.length,documentsRead:parts.reduce((n,b)=>n+b.payload.documents.length,0)}));
  }
 }));
 if (JSON.stringify((await client.collections()).sort())!==JSON.stringify(roots)) throw Error('root set changed');
 const backup=sealBackup({project:client.project,roots,documents:parts.flatMap(b=>b.payload.documents),missingParents:parts.flatMap(b=>b.payload.missingParents),startedAt,finishedAt:new Date().toISOString()});
 await writeFile(dest,jsonText(backup,2),{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({documents:backup.payload.documents.length,missingParents:backup.payload.missingParents.length,checksum:backup.checksum,consistentSnapshot:false,firestoreWrites:0,output:dest}));
} catch {
 console.error('Export stopped; inspect private destination, credentials/network and root stability. No production writes.');process.exitCode=1;
}
