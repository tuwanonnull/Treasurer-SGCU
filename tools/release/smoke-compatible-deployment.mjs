// Read-only probes: OPTIONS on HTTP handlers and GET on public pushConfig.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {createClient} from '../migrations/firestore-transfer-rest.mjs';
const [capture,overlay]=process.argv.slice(2);
try {
 if(process.argv.length!==4||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Invalid arguments');
 const state=JSON.parse(await readFile(path.join(capture,'deployment-state.json'),'utf8'));
 if(state.project!=='departmentwebsite-5aec1')throw Error('Wrong project');
 const scheduled=new Set(['sendMeetingReminders','syncStaffAccounts','projectLiveBackup']);
 const origin='https://treasurer.sgcu.in.th';const results=[];
 for(const f of state.functions){
  const id=f.name.split('/').at(-1);if(scheduled.has(id))continue;
  const region=f.name.split('/')[3];
  const url=`https://${region}-departmentwebsite-5aec1.cloudfunctions.net/${id}`;
  const response=await fetch(url,{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'authorization,content-type,x-sgcu-layout-epoch'},signal:AbortSignal.timeout(60000)});
  const allowOrigin=response.headers.get('access-control-allow-origin');
  const headers=(response.headers.get('access-control-allow-headers')||'').toLowerCase().split(',').map(s=>s.trim());
  if(!response.ok||![origin,'*'].includes(allowOrigin)||!headers.includes('x-sgcu-layout-epoch'))throw Error(`CORS verification failed for ${id}: ${response.status}`);
  results.push({function:id,status:response.status,epochHeaderAllowed:true});
  if(id==='pushConfig'){
   const get=await fetch(url,{headers:{Origin:origin},signal:AbortSignal.timeout(60000)});
   if(!get.ok||(await get.json()).applicationServerKey!==f.serviceConfig.environmentVariables.WEB_PUSH_VAPID_PUBLIC_KEY)throw Error('Public push configuration mismatch');
  }
 }
 if(results.length!==12)throw Error('HTTP scope changed');
 const client=await createClient({project:state.project});
 const migrationCollections=await client.collections('system/migrations');
 if(migrationCollections.length)throw Error('Migration control appeared; review before continuing');
 const receipt={verified:true,checkedAt:new Date().toISOString(),httpEndpoints:results,publicPushConfigurationUnchanged:true,migrationControlAbsent:true,firestoreWrites:0};
 await writeFile(path.join(overlay,'smoke-result.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({verified:true,httpEndpoints:results.length,publicPushConfigurationUnchanged:true,migrationControlAbsent:true,firestoreWrites:0}));
}catch(error){console.error(error.message);process.exitCode=1;}
