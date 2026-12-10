import {mkdir,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const dir='.local/organization-sdk-rehearsal/vendor';
await mkdir(dir,{recursive:true});
const version='10.12.2',base=`https://www.gstatic.com/firebasejs/${version}/`,manifest={version,files:{}};
const assets=Object.fromEntries(['firebase-app.js','firebase-auth.js','firebase-firestore.js'].map(name=>[name,base+name]));
if(process.argv.includes('--full-site'))Object.assign(assets,{'firebase-analytics.js':base+'firebase-analytics.js','chart.js':'https://cdn.jsdelivr.net/npm/chart.js@4.4.0/dist/chart.umd.min.js','papa.js':'https://cdn.jsdelivr.net/npm/papaparse@5.4.1/papaparse.min.js'});
for(const [name,url] of Object.entries(assets)){
 const response=await fetch(url,{signal:AbortSignal.timeout(30000)});
 if(!response.ok)throw Error('SDK download failed: '+response.status);
 const original=await response.text(),code=original.replaceAll(base,'/vendor/');
 await writeFile(dir+'/'+name,code);
 manifest.files[name]={url,originalSha256:createHash('sha256').update(original).digest('hex'),localSha256:createHash('sha256').update(code).digest('hex')};
}
await writeFile(dir+'/manifest.json',JSON.stringify(manifest,null,2)+'\n');
console.log('Prepared Firebase browser SDK 10.12.2 locally; only import URLs rewritten.');
