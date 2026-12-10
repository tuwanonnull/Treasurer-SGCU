import {readdir,copyFile,mkdir,readFile,writeFile,symlink,lstat} from 'node:fs/promises';
import path from 'node:path';
const target='.local/people-runtime-rehearsal/functions';await mkdir(target,{recursive:true});
for(const name of await readdir('functions'))if(name.endsWith('.js')&&name!=='index.js')await copyFile('functions/'+name,target+'/'+name);
await writeFile(target+'/index.js',"export {budgetRequests} from './budget-requests-cloud.js';\nexport {staffYears} from './staff-year-mutations-cloud.js';\nexport {systemAdmins} from './system-admin-cloud.js';\nexport {authDirectory} from './auth-directory-cloud.js';\nexport {academicYears} from './academic-years-cloud.js';\nexport {budgetRounds} from './budget-rounds-cloud.js';\n");
const pkg=JSON.parse(await readFile('functions/package.json','utf8'));await writeFile(target+'/package.json',JSON.stringify({...pkg,main:'index.js'},null,2)+'\n');
try{if(!(await lstat(target+'/node_modules')).isSymbolicLink())throw Error('Unexpected modules directory');}catch(e){if(e.code!=='ENOENT')throw e;await symlink(path.resolve('functions/node_modules'),target+'/node_modules','dir');}
console.log('Prepared actual people endpoints for local Functions runtime; no schedules or deployment.');
