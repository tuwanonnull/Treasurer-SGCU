import {createRequire} from 'node:module';
import {mkdir,writeFile,readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {syncStaffAccount} from '../../functions/staff-accounts.js';
const root=fileURLToPath(new URL('../../',import.meta.url)).replace(/\/$/,'');
const require=createRequire(root+'/functions/package.json');
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore,FieldValue}=require('firebase-admin/firestore');
const args=process.argv.slice(2),apply=args.includes('--apply'),verify=args.includes('--verify');
const project=args.find(a=>a.startsWith('--project='))?.slice(10);
if(!project)throw Error('Specify --project=ID; default is a read-only dry run. Optional --apply.');
const emulator=!!process.env.FIRESTORE_EMULATOR_HOST;
if(emulator&&!project.startsWith('demo-'))throw Error('Emulator requires a demo project');
if(!emulator&&project!=='departmentwebsite-5aec1')throw Error('Unexpected production project');
let credential;
if(!emulator){
 const config=JSON.parse(await readFile(root+'/.firebaserc','utf8'));
 if(config.projects.default!==project)throw Error('Project configuration mismatch');
 const cli=require(path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools/lib/auth.js'));
 const account=cli.getProjectDefaultAccount(root);
 if(!account?.tokens?.refresh_token)throw Error('Firebase CLI sign-in required');
 credential={async getAccessToken(){const token=await cli.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform']);return {access_token:token.access_token,expires_in:Math.max(60,Math.floor((token.expires_at-Date.now())/1000)||3000)}}};
}
const app=initializeApp({projectId:project,...(credential?{credential}:{})},'staff-account-migration');
let db;
if(emulator)db=getFirestore(app);else {
 const {Firestore}=require('@google-cloud/firestore');const {AuthClient,GoogleAuth}=require('google-auth-library');
 class CliCredentialClient extends AuthClient {async getAccessToken(){return {token:(await credential.getAccessToken()).access_token}} async getRequestHeaders(){return {Authorization:'Bearer '+(await this.getAccessToken()).token}}}
 db=new Firestore({projectId:project,auth:new GoogleAuth({projectId:project,authClient:new CliCredentialClient()})});
}
const auth=getAuth(app);
const folder=path.join(root,'.local/staff-account-migration',new Date().toISOString().replace(/[:.]/g,'-'));
await mkdir(folder,{recursive:true,mode:0o700});
const encode=value=>{
 if(value && typeof value.toDate==='function' && typeof value.seconds==='number')return {$firestoreTimestamp:{seconds:value.seconds,nanoseconds:value.nanoseconds}};
 if(Array.isArray(value))return value.map(encode);
 if(value&&typeof value==='object')return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,encode(v)]));
 return value;
};
async function save(name,value){await writeFile(path.join(folder,name),JSON.stringify(encode(value),null,2),{mode:0o600,flag:'wx'});}
try{
 const collections={};
 for(const name of ['staffProfiles','staffApplications','staffAccounts']){
  const snap=await db.collection(name).get();collections[name]=snap.docs.map(d=>({id:d.id,data:d.data(),updateTime:d.updateTime}));
 }
 // Snapshot is saved before any write; original collections are never deleted.
 await save('legacy-backup.json',{project,collections,createdAt:new Date().toISOString()});
 for(const account of collections.staffAccounts){
  for(const child of ['positions','applications']){const snap=await db.collection('staffAccounts').doc(account.id).collection(child).get();await save(account.id+'-'+child+'.json',snap.docs.map(d=>({id:d.id,data:d.data(),updateTime:d.updateTime})));}
 }
 const emails=new Set([...collections.staffProfiles.map(d=>d.id),...collections.staffApplications.map(d=>d.data.applicantEmail)].filter(Boolean));
 const results=[],issues=[];
 for(const email of emails){
  try{results.push({email,...await syncStaffAccount({db,auth,email,timestamp:()=>FieldValue.serverTimestamp(),dryRun:true,verify})});}
  catch(error){issues.push({email,reason:error.code||error.message});}
 }
 if(results.reduce((n,r)=>n+r.applications,0)!==collections.staffApplications.length)issues.push({reason:'unmatched-application-coverage'});
 if(new Set(results.map(r=>r.uid)).size!==results.length)issues.push({reason:'multiple-emails-map-to-one-uid'});
 const report={project,apply,sourceCounts:Object.fromEntries(Object.entries(collections).map(([k,v])=>[k,v.length])),accounts:results,issues,writes:0};
 await save('preflight.json',report);
 if(apply&&issues.length)throw Error('Migration blocked: review identity/data issues in private preflight report');
 if(apply){
  // Revalidate live source data transactionally for each account before writing.
  for(const {email} of results){const result=await syncStaffAccount({db,auth,email,timestamp:()=>FieldValue.serverTimestamp()});report.writes+=result.writes;await syncStaffAccount({db,auth,email,dryRun:true,verify:true});}
  await save('applied.json',report);
 }
 console.log(JSON.stringify({project,mode:apply?'apply':verify?'verify':'dry-run',sourceCounts:report.sourceCounts,accounts:results.length,issues:issues.length,writes:report.writes,reportFolder:folder}));
}finally{await db.terminate();await deleteApp(app);}
