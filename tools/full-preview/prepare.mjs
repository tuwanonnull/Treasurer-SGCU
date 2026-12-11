import {mkdir,readdir,copyFile,cp,readFile,writeFile,symlink,lstat} from 'node:fs/promises';
import path from 'node:path';
const target=path.resolve('.local/full-site-preview/functions');await mkdir(target,{recursive:true});
for(const name of await readdir('functions'))if(name.endsWith('.js')&&name!=='index.js')await copyFile('functions/'+name,target+'/'+name);
await cp('functions/project-live',target+'/project-live',{recursive:true});
const exports={budgetRequests:'budget-requests',staffYears:'staff-year-mutations',systemAdmins:'system-admin',authDirectory:'auth-directory',academicYears:'academic-years',budgetRounds:'budget-rounds',retention:'retention'};
await writeFile(target+'/index.js',Object.entries(exports).map(([name,file])=>`export {${name}} from './${file}-cloud.js';`).join('\n'));
await copyFile('functions/package.json',target+'/package.json');
try{await lstat(target+'/node_modules');}catch(e){if(e.code!=='ENOENT')throw e;await symlink(path.resolve('functions/node_modules'),target+'/node_modules','dir');}
await copyFile('firestore.rules','.local/full-site-preview/firestore.rules');
await writeFile('.local/full-site-preview/firebase.json',JSON.stringify({functions:{source:"functions"},firestore:{rules:"firestore.rules"},emulators:{auth:{host:'127.0.0.1',port:9120},firestore:{host:'127.0.0.1',port:8320,websocketPort:9160},functions:{host:'127.0.0.1',port:5020},hub:{host:'127.0.0.1',port:4420},logging:{host:'127.0.0.1',port:4520},ui:{enabled:false},singleProjectMode:true}},null,2));
console.log('Prepared isolated full-site demo. No scheduled jobs or production connections.');

const vendor=path.resolve('.local/full-site-preview/vendor');await mkdir(vendor,{recursive:true});
for(const name of ['firebase-app.js','firebase-auth.js','firebase-firestore.js','firebase-analytics.js','chart.js','papa.js']){
 const source=path.resolve('.local/organization-sdk-rehearsal/vendor',name);
 try{await copyFile(source,vendor+'/'+name);}catch(error){
  if(error.code!=='ENOENT')throw error;
  const url=name==='chart.js'?'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js':name==='papa.js'?'https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js':'https://www.gstatic.com/firebasejs/10.12.2/'+name;
  const response=await fetch(url);if(!response.ok)throw Error('Could not load preview dependency '+name);
  await writeFile(vendor+'/'+name,(await response.text()).replaceAll('https://www.gstatic.com/firebasejs/10.12.2/','/vendor/'));
 }
}
