import {readFile,writeFile,mkdir,readdir,copyFile,rename,realpath} from 'node:fs/promises';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import {releaseConfig,releaseFunctionsIndex,RELEASE_FUNCTIONS,RELEASE_STAGES} from './release-candidate.mjs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const label=process.argv[2]||'candidate-'+Date.now();
const preview=process.argv[3]==='--preview';
if(preview&&!/^preview-\d{13}-[a-f0-9]{16}$/.test(label))throw Error('Invalid preview label');
if(process.argv.length>(preview?4:3)||!/^[a-z0-9-]+$/.test(label))throw Error('Use a new lowercase candidate label');
const base=path.join(root,preview?'.local/site-previews':'.local/database-releases');await mkdir(base,{recursive:true,mode:0o700});
if(await realpath(base)!==path.resolve(base))throw Error('Symlink release directory refused');
const workspace=path.join(base,label);
if(preview&&await realpath(workspace)!==workspace)throw Error('Symlink preview workspace refused');
const out=preview?path.join(workspace,'candidate'):workspace;await mkdir(out,{mode:0o700});
const work=path.join(out,'.build');await mkdir(work,{mode:0o700});
const hash=data=>createHash('sha256').update(data).digest('hex');
const inputs={};
async function files(dir,prefix='') {
 const result=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  if(['node_modules','.DS_Store','.git','.local'].includes(entry.name)||entry.name.startsWith('.env')||entry.name.startsWith('.secret'))continue;
  if(entry.isSymbolicLink())throw Error('Source symlink refused');
  const relative=path.posix.join(prefix,entry.name);
  if(entry.isDirectory())result.push(...await files(path.join(dir,entry.name),relative));else if(entry.isFile())result.push(relative);
 }
 return result.sort();
}
async function capture(relative,destination=relative){
 const bytes=await readFile(path.join(root,relative));inputs[relative]=hash(bytes);
 const target=path.join(work,destination);await mkdir(path.dirname(target),{recursive:true});await writeFile(target,bytes);
}
for(const relative of await files(path.join(root,'web')))await capture('web/'+relative);
for(const relative of await files(path.join(root,'functions'))){
 if((/\.(js|mjs)$/.test(relative)&&!/(^|\/)(test[^/]*\/)|\.test\./.test(relative))||['package.json','package-lock.json'].includes(relative))await capture('functions/'+relative);
}
for(const folder of ['tools/build','tools/lib','tools/migrations'])for(const relative of await files(path.join(root,folder)))if(relative.endsWith('.mjs'))await capture(folder+'/'+relative);
for(const file of ['package.json','firestore.rules','firestore.grouped.indexes.json','deployment/migration-stage.json','.github/workflows/deploy-pages.yml'])await capture(file);
const sourceConfig=await readFile(path.join(work,'web/js/core/app.config.js'),'utf8');
await writeFile(path.join(work,'functions/index.js'),releaseFunctionsIndex(await readFile(path.join(work,'functions/index.js'),'utf8')));
execFileSync(process.execPath,['tools/migrations/prepare-cutover-rehearsal.mjs','--with-content'],{cwd:work,stdio:'pipe'});
await copyFile(path.join(work,'.local/cutover-rehearsal/firestore.rules'),path.join(out,'firestore.rules'));
await copyFile(path.join(work,'firestore.grouped.indexes.json'),path.join(out,'firestore.indexes.json'));
await mkdir(path.join(out,'sites'));
for(const stage of Object.keys(RELEASE_STAGES)){
 await writeFile(path.join(work,'web/js/core/app.config.js'),releaseConfig(sourceConfig,stage));
 execFileSync(process.execPath,['tools/build/build-static.mjs'],{cwd:work,stdio:'pipe'});
 await writeFile(path.join(work,'dist','migration-release.json'),JSON.stringify({stage,...RELEASE_STAGES[stage]})+'\n');
 await rename(path.join(work,'dist'),path.join(out,'sites',stage));
}
await rename(path.join(work,'functions'),path.join(out,'functions'));
await writeFile(path.join(out,'firebase.json'),JSON.stringify({functions:{source:'functions'},firestore:{rules:'firestore.rules',indexes:'firestore.indexes.json'}},null,2)+'\n');
await writeFile(path.join(out,'.firebaserc'),JSON.stringify({projects:{default:'departmentwebsite-5aec1'}},null,2)+'\n');
const artifactFiles={};
for(const directory of ['functions','sites'])for(const file of await files(path.join(out,directory)))artifactFiles[directory+'/'+file]=hash(await readFile(path.join(out,directory,file)));
for(const file of ['firebase.json','.firebaserc','firestore.rules','firestore.indexes.json'])artifactFiles[file]=hash(await readFile(path.join(out,file)));
for(const [file,checksum]of Object.entries(inputs))if(hash(await readFile(path.join(root,file)))!==checksum)throw Error('Source changed during build; discard candidate');
const manifest={format:'sgcu-migration-release-candidate-v1',project:'departmentwebsite-5aec1',baseCommit:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
 sourceIdentity:'file hashes include uncommitted inputs; baseCommit is not the migration release commit',sourceFiles:inputs,artifactFiles,
 stages:RELEASE_STAGES,functions:RELEASE_FUNCTIONS,excludedFunctions:['retention','expireRetainedData'],
 publishing:{web:'GitHub Pages; existing push-to-main workflow must be coordinated before cutover',firebaseHosting:false},
 readyToDeploy:false,productionWrites:0};
const releaseDigest=hash(JSON.stringify(manifest));
await writeFile(path.join(out,'release-manifest.json'),JSON.stringify({manifest,releaseDigest},null,2)+'\n',{mode:0o600,flag:'wx'});
console.log(JSON.stringify({output:out,releaseDigest,artifacts:Object.keys(artifactFiles).length,stages:Object.keys(RELEASE_STAGES),functions:RELEASE_FUNCTIONS.length,readyToDeploy:false}));
