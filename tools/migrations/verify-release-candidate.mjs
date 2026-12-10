import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import path from 'node:path';
import vm from 'node:vm';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {RELEASE_STAGES,RELEASE_FUNCTIONS} from './release-candidate.mjs';
const hash=data=>createHash('sha256').update(data).digest('hex');
async function inventory(dir,prefix='') {
 const result=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  if(entry.name==='node_modules')continue;
  if(entry.isSymbolicLink())throw Error('Artifact symlink refused');
  const name=path.posix.join(prefix,entry.name);
  if(entry.isDirectory())result.push(...await inventory(path.join(dir,entry.name),name));else if(entry.isFile())result.push(name);
 }
 return result;
}
export async function verifyRelease(folder,expectedDigest,{checkSource=false}={}) {
 if(!/^[0-9a-f]{64}$/.test(expectedDigest||''))throw Error('Expected release digest required');
 const {manifest,releaseDigest}=JSON.parse(await readFile(path.join(folder,'release-manifest.json'),'utf8'));
 if(releaseDigest!==expectedDigest||hash(JSON.stringify(manifest))!==expectedDigest)throw Error('Release manifest changed');
 if(manifest.format!=='sgcu-migration-release-candidate-v1'||manifest.project!=='departmentwebsite-5aec1'||manifest.readyToDeploy!==false||JSON.stringify(manifest.stages)!==JSON.stringify(RELEASE_STAGES)||JSON.stringify(manifest.functions)!==JSON.stringify(RELEASE_FUNCTIONS))throw Error('Release scope changed');
 const actual=['firebase.json','.firebaserc','firestore.rules','firestore.indexes.json'];
 for(const dir of ['functions','sites'])actual.push(...(await inventory(path.join(folder,dir))).map(f=>dir+'/'+f));
 if(JSON.stringify(actual.sort())!==JSON.stringify(Object.keys(manifest.artifactFiles).sort()))throw Error('Unexpected or missing artifact file');
 for(const [file,checksum]of Object.entries(manifest.artifactFiles)){
  if(file.startsWith('/')||file.split('/').some(s=>!s||s==='.'||s==='..'))throw Error('Invalid artifact path');
  if(hash(await readFile(path.join(folder,file)))!==checksum)throw Error('Artifact content changed');
 }
 for(const [stage,selected]of Object.entries(RELEASE_STAGES)){
  const c=vm.createContext({});vm.runInContext(await readFile(path.join(folder,'sites',stage,'js/core/app.config.js'),'utf8'),c,{timeout:1000});
  const f=c.SGCU_APP_CONFIG?.firestore;
  const marker=JSON.parse(await readFile(path.join(folder,'sites',stage,'migration-release.json'),'utf8'));
  if(marker.stage!==stage||marker.epoch!==selected.epoch||marker.layout!==selected.layout)throw Error('Published stage marker mismatch');
  for(const [key,keys]of Object.entries({serviceLayouts:['borrowing','rooms','budget'],peopleLayouts:['identity','personnel'],systemLayouts:['configuration','cache','audit','retention','notifications','analytics','migration-state']}))if(JSON.stringify(Object.keys(f?.[key]||{}).sort())!==JSON.stringify(keys.sort()))throw Error('Incomplete client layout selection');
  if(f?.layoutEpoch!==selected.epoch||f.contentLayout!==selected.layout||f.organizationLayout!==selected.layout||[...Object.values(f.serviceLayouts||{}),...Object.values(f.peopleLayouts||{}),...Object.values(f.systemLayouts||{})].some(v=>v!==selected.layout))throw Error('Client stage mismatch');
 }
 if(checkSource){const root=fileURLToPath(new URL('../../',import.meta.url));for(const [file,checksum]of Object.entries(manifest.sourceFiles))if(hash(await readFile(path.join(root,file)))!==checksum)throw Error('Workspace changed since candidate build');}
 return {releaseDigest,files:actual.length,stages:Object.keys(RELEASE_STAGES),functions:RELEASE_FUNCTIONS.length,verified:true,readyToDeploy:false};
}
if(process.argv[1]&&pathToFileURL(path.resolve(process.argv[1])).href===import.meta.url){
 try{const [folder,digest,...flags]=process.argv.slice(2);if(flags.some(f=>f!=='--check-source'))throw Error('Unknown flag');console.log(JSON.stringify(await verifyRelease(folder,digest,{checkSource:flags.includes('--check-source')})));}
 catch(error){console.error(error.message);process.exitCode=1;}
}
