// Build the committed stage; publishing remains a separate GitHub Actions job.
import {readFile,writeFile,appendFile,rm,cp} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {publishingPolicy} from './release-candidate.mjs';
import {verifyRelease} from './verify-release-candidate.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const policy=publishingPolicy(JSON.parse(await readFile(path.join(root,'deployment/migration-stage.json'),'utf8')));
const label='pages-'+Date.now();
const output=execFileSync(process.execPath,['tools/migrations/build-release-candidate.mjs',label],{cwd:root,encoding:'utf8'});
const result=JSON.parse(output.trim());await verifyRelease(result.output,result.releaseDigest,{checkSource:true});
const dist=path.join(root,'dist');await rm(dist,{recursive:true,force:true});await cp(path.join(result.output,'sites',policy.stage),dist,{recursive:true});
const report={stage:policy.stage,epoch:policy.epoch,layout:policy.layout,publishEnabled:policy.publishEnabled,releaseDigest:result.releaseDigest,candidate:result.output};
await writeFile(path.join(root,'.local/pages-release.json'),JSON.stringify(report,null,2)+'\n');
if(process.env.GITHUB_OUTPUT)await appendFile(process.env.GITHUB_OUTPUT,`publish_enabled=${policy.publishEnabled}\nrelease_digest=${result.releaseDigest}\n`);
console.log(JSON.stringify(report));
