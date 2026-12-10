import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
if(process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8187'||process.env.GCLOUD_PROJECT!=='demo-project-pilot')throw Error('Project demo emulators required');
const base='http://127.0.0.1:8187/v1/projects/demo-project-pilot/databases/(default)/documents';
await mkdir('.local/projects-rehearsal',{recursive:true});const results=[];
for(const layout of ['legacy','grouped-v1'])for(const name of ['test-project-record-store.mjs','test-project-live-web.mjs']){
 assert((await fetch('http://127.0.0.1:8187/emulator/v1/projects/demo-project-pilot/databases/(default)/documents',{method:'DELETE'})).ok);
 assert((await fetch(base+'/system/migrations/layout/projects',{method:'PATCH',headers:{Authorization:'Bearer owner','Content-Type':'application/json'},body:JSON.stringify({fields:{activeLayout:{stringValue:layout},writesPaused:{booleanValue:false}}})})).ok);
 let source=await readFile('tools/tests/'+name,'utf8');
 // Resolve repository-relative resources before copying the harness, preserving its assertions.
 const original=new URL('../tests/'+name,import.meta.url);
 source=source.replace(/from (['"])(\.\.?\/[^'"]+)\1/g,(_,q,spec)=>'from '+q+new URL(spec,original).href+q)
  .replace(/new URL\((['"])(\.\.?\/[^'"]+)\1,\s*import.meta.url\)/g,(_,q,spec)=>'new URL('+q+new URL(spec,original).href+q+')');
 source="import {projectDatabase} from '../../functions/project-live/layout.mjs';\n"+source;
 if(name.includes('record-store'))source=source.replace('db=identity.db,','db=await projectDatabase(identity.db),').replaceAll('identity.grantRef(',"((id,year)=>db.collection('projectAccess').doc(String(year)).collection('members').doc(id))(");
 else {
  source=source.replace('const db=new Proxy(realDb,','const db=await projectDatabase(new Proxy(realDb,').replace("mapped.has(name)?`${name}-test-${suffix}`:name", "name").replace("v.bind(target):v;}});","v.bind(target):v;}}));");
  source=source.replace("chromium.launch({channel:'chrome',headless:true})","chromium.launch({headless:true})");
  source=source.replace("  const css=await readFile", "  const hubScript=await readFile('web/js/features/project/app.project-hub.js','utf8');\n  const css=await readFile");
  source=source.replace("window.SGCU_APP_CONFIG={projectLive:{apiUrl:'/api'}}", "window.sgcuSystemAdminAccess={isAdmin:()=>true};window.SGCU_APP_CONFIG={projectLive:{apiUrl:'/api'}}");
  source=source.replace('<script>${detailsScript}</script>', '<script>${hubScript}</script><script>${detailsScript}</script>');
  source=source.replace("  await ui('data').waitFor", "  for(const [i,digit]of [...'002568'].entries())await page.locator('[data-project-hub-digit]').nth(i).fill(digit);await page.locator('[data-project-hub-entry] button[type=submit]').click();\n  await ui('data').waitFor");

 }
 const file='.local/projects-rehearsal/'+name;await writeFile(file,source);
 const args=[file,...(name.includes('live-web')?['.local/projects-rehearsal/source','--browser']:[])];
 const code=await new Promise((resolve,reject)=>{const child=spawn(process.execPath,args,{stdio:'inherit',env:process.env});child.on('error',reject);child.on('exit',resolve);});
 assert.equal(code,0,layout+' '+name);results.push({layout,test:name,status:'passed'});
}
await writeFile('.local/projects-rehearsal/suites.json',JSON.stringify(results,null,2)+'\n');console.log(JSON.stringify({projectSuites:results.length}));
