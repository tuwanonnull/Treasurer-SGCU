import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
const sha=x=>createHash('sha256').update(x).digest('hex');
// The production custom domain adds Cloudflare's email protection to HTML.
// Undo only that known reversible transform; all remaining bytes must match.
function originalHtml(html){
 return html.replace(/<span class="__cf_email__" data-cfemail="([0-9a-f]+)">\[email&#160;protected\]<\/span>/g,(_,hex)=>{
  const bytes=Buffer.from(hex,'hex');return [...bytes.subarray(1)].map(b=>String.fromCharCode(b^bytes[0])).join('');
 }).replace(/<script data-cfasync="false" src="\/cdn-cgi\/scripts\/[0-9a-f]+\/cloudflare-static\/email-decode\.min\.js"><\/script>/g,'');
}
export async function verifyPublishedStage(candidate,stage){
 if(!['managed','grouped','rollback'].includes(stage))throw Error('Unsupported published stage');
 const files=['migration-release.json','js/core/app.config.js','index.html','js/core/app.migration-runtime.js'];
 for(const file of files){
  const r=await fetch('https://treasurer.sgcu.in.th/'+file+'?migrationCheck='+Date.now(),{signal:AbortSignal.timeout(30000)});
  if(!r.ok)throw Error('Published file HTTP '+r.status);
  const live=await r.text(),expected=await readFile(path.join(candidate,'sites',stage,file),'utf8');
  if(sha(file.endsWith('.html')?originalHtml(live):live)!==sha(expected))throw Error('Published file differs: '+file);
 }
 return {verified:true,stage,files,cloudflareEmailTransformNormalized:true,checkedAt:new Date().toISOString()};
}
