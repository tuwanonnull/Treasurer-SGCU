import {copyFile,mkdir,readFile,writeFile,symlink,lstat,readlink} from 'node:fs/promises';
import path from 'node:path';
// Copy the actual endpoint and dependencies; isolate unrelated schedules/secrets.
const target='.local/budget-runtime-rehearsal/functions';
await mkdir(target,{recursive:true});
for(const name of ['budget-requests-cloud.js','budget-requests-http.js','budget-requests.js','organization-layout.js','service-layout.js','people-layout.js','migration-runtime.js','system-layout.js','system-admin-access.js'])await copyFile('functions/'+name,target+'/'+name);
const pkg=JSON.parse(await readFile('functions/package.json','utf8'));
await writeFile(target+'/package.json',JSON.stringify({...pkg,main:'budget-requests-cloud.js'},null,2)+'\n');
const modules=path.resolve('functions/node_modules'),link=target+'/node_modules';
try{const info=await lstat(link);if(!info.isSymbolicLink()||await readlink(link)!==modules)throw Error('Unexpected rehearsal node_modules');}
catch(error){if(error.code!=='ENOENT')throw error;await symlink(modules,link,'dir');}
console.log('Prepared isolated budget endpoint from current workspace (no deployment).');
