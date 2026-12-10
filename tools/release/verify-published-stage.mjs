import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const sha=x=>createHash('sha256').update(x).digest('hex');
export async function verifyWebCompatibility(base,published){
 const original=JSON.parse(await readFile(path.join(base,'release-manifest.json'),'utf8')).manifest;
 const next=JSON.parse(await readFile(path.join(published,'release-manifest.json'),'utf8')).manifest;
 if(JSON.stringify(Object.keys(original.artifactFiles).sort())!==JSON.stringify(Object.keys(next.artifactFiles).sort()))throw Error('Web artifact scope changed');
 for(const [file,hash]of Object.entries(original.artifactFiles)){
  if(next.artifactFiles[file]===hash)continue;
  if(!/^sites\/(bootstrap|managed|grouped|rollback)\/(index\.html|build-info\.json)$/.test(file))throw Error('Published application code changed');
  const a=await readFile(path.join(base,file),'utf8'),b=await readFile(path.join(published,file),'utf8');
  if(file.endsWith('build-info.json')){
   const x=JSON.parse(a),y=JSON.parse(b);
   if(JSON.stringify(Object.keys(x).sort())!==JSON.stringify(['assetVersion','commit','dirty','version'])||JSON.stringify(Object.keys(y).sort())!==JSON.stringify(Object.keys(x).sort())||x.assetVersion!==y.assetVersion||!next.baseCommit.startsWith(y.commit))throw Error('Build metadata changed beyond release identity');
  }else{
   const normalize=s=>s.replace(/<span data-site-version title="Commit [0-9a-f]{7,40}">\d+\.\d+\.\d+<\/span>/g,'<span data-site-version>RELEASE</span>');
   if(normalize(a)!==normalize(b))throw Error('Published HTML changed beyond release identity');
  }
 }
 return true;
}
// The production custom domain adds Cloudflare's email protection to HTML.
// Undo only that known reversible transform; all remaining bytes must match.
function originalHtml(html){
 return html.replace(/<span class="__cf_email__" data-cfemail="([0-9a-f]+)">\[email&#160;protected\]<\/span>/g,(_,hex)=>{
  const bytes=Buffer.from(hex,'hex');return [...bytes.subarray(1)].map(b=>String.fromCharCode(b^bytes[0])).join('');
 }).replace(/<script data-cfasync="false" src="\/cdn-cgi\/scripts\/[0-9a-f]+\/cloudflare-static\/email-decode\.min\.js"><\/script>/g,'');
}
export async function verifyPublishedStage(candidate,stage){
 if(!['managed','grouped','rollback'].includes(stage))throw Error('Unsupported published stage');
 const files=['migration-release.json','build-info.json','js/core/app.config.js','index.html','js/core/app.migration-runtime.js'];
 const info=JSON.parse(await readFile(path.join(candidate,'sites',stage,'build-info.json'),'utf8'));
 const html=await readFile(path.join(candidate,'sites',stage,'index.html'),'utf8');
 for(const file of files){
 const normal=file.startsWith('js/')?'?v='+info.assetVersion:'';
 if(normal&&!html.includes('src="'+file+normal+'"'))throw Error('Versioned script reference missing');
 for(const suffix of [normal,normal+(normal?'&':'?')+'migrationCheck='+Date.now()]){
  let r;
  for(let attempt=0;attempt<3;attempt++){
   r=await fetch('https://treasurer.sgcu.in.th/'+file+suffix,{signal:AbortSignal.timeout(30000)});
   if(![502,503,504].includes(r.status)||attempt===2)break;
   await r.arrayBuffer();await new Promise(resolve=>setTimeout(resolve,2000));
  }
  if(!r.ok)throw Error('Published file HTTP '+r.status+': '+file);
  const live=await r.text(),expected=await readFile(path.join(candidate,'sites',stage,file),'utf8');
  if(sha(file.endsWith('.html')?originalHtml(live):live)!==sha(expected))throw Error('Published file differs: '+file);
 }
 }
 return {verified:true,stage,files,normalAndCacheBustedUrls:true,versionedAssetsVerified:true,cloudflareEmailTransformNormalized:true,checkedAt:new Date().toISOString()};
}
