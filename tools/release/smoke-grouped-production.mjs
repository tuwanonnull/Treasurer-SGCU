// Read-only business probes. Managed HTTP probes create/release normal leases.
import {readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fieldDigest} from '../migrations/typed-backup.mjs';
import {verifyPublishedStage,verifyWebCompatibility} from './verify-published-stage.mjs';
import {verifyRelease} from '../migrations/verify-release-candidate.mjs';
import {createClient} from '../migrations/firestore-transfer-rest.mjs';
const [mode,folder]=process.argv.slice(2);
try{
 if(process.argv.length!==4||!['staged','open'].includes(mode))throw Error('Invalid arguments');
 const config=JSON.parse(await readFile(path.join(folder,'control-config.json'),'utf8'));
 const copy=JSON.parse(await readFile(path.join(folder,'frozen/copy-plan.json'),'utf8'));
 const client=await createClient({project:'departmentwebsite-5aec1'}),control=await client.get('system/migrations/control/runtime');
 if(control.fields.epoch.integerValue!=='2'||control.fields.writesPaused.booleanValue!==(mode==='staged'))throw Error('Wrong grouped state');
 const publicRecord=copy.payload.records.find(r=>r.source.startsWith('newsItems/')&&r.fields.status?.stringValue==='published');
 const privateRecord=copy.payload.records.find(r=>r.source.startsWith('staffProfiles/'));
 if(!publicRecord||!privateRecord)throw Error('Smoke fixtures unavailable');
 const read=async p=>fetch('https://firestore.googleapis.com/v1/'+client.database+'/documents/'+p,{signal:AbortSignal.timeout(30000)});
 const grouped=await read(publicRecord.target);if(grouped.status!==200||fieldDigest((await grouped.json()).fields)!==publicRecord.hash)throw Error('Public grouped content mismatch');
 const old=await read(publicRecord.source),privateRead=await read(privateRecord.target);
 if(old.status!==403||privateRead.status!==403)throw Error('Legacy/private access not blocked');
 const url='https://us-central1-departmentwebsite-5aec1.cloudfunctions.net/pushConfig',statuses=[];
 for(const epoch of ['2','1']){
  const r=await fetch(url,{headers:{'X-SGCU-Layout-Epoch':epoch,Origin:'https://treasurer.sgcu.in.th'},signal:AbortSignal.timeout(30000)});
  const expected=mode==='staged'?503:epoch==='2'?200:409;if(r.status!==expected)throw Error('HTTP state mismatch');statuses.push({epoch,status:r.status});
 }
 if(mode==='open'){
  await verifyRelease(config.publishedCandidate,config.publishedReleaseDigest);
  await verifyWebCompatibility(config.candidate,config.publishedCandidate);
  await verifyPublishedStage(config.publishedCandidate,'grouped');
  const unauthorized=await fetch('https://asia-southeast1-departmentwebsite-5aec1.cloudfunctions.net/authDirectory',{method:'POST',headers:{'X-SGCU-Layout-Epoch':'2','Content-Type':'application/json',Origin:'https://treasurer.sgcu.in.th'},body:'{}',signal:AbortSignal.timeout(30000)});
  if(unauthorized.status!==401)throw Error('Unauthenticated admin endpoint not rejected');
 }
 const activeLeases=(await client.listDocuments('system/migrations/leases')).length;
 if(mode==='staged'&&activeLeases)throw Error('Workers active during staged freeze');
 // Open production may have legitimate concurrent requests; zero leases is a
 // cutover precondition, not an availability requirement after reopening.
 const result={passed:true,mode,checkedAt:new Date().toISOString(),publicGroupedRead:200,legacyRead:403,privateRead:403,http:statuses,activeLeases,businessWrites:0};
 await writeFile(path.join(folder,mode+'-smoke.json'),JSON.stringify(result,null,2)+'\n',{mode:0o600,flag:'wx'});console.log(JSON.stringify(result));
}catch(error){console.error('Grouped smoke stopped: '+error.message);process.exitCode=1;}
