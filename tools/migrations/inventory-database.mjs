import {createRequire} from 'node:module';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';

// Read-only: POST is limited to Firestore's collection listing and count APIs.
// Reports can contain private paths and remain outside Git under .local/.
const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(new URL('../../functions/package.json', import.meta.url));
const args = process.argv.slice(2);
if (args.some(a => !['--nested','--cloud'].includes(a))) throw Error('Usage: node tools/migrations/inventory-database.mjs [--nested] [--cloud]');
const project = JSON.parse(await readFile(path.join(root, '.firebaserc'), 'utf8')).projects.default;
if (project !== 'departmentwebsite-5aec1' || process.env.FIRESTORE_EMULATOR_HOST) throw Error('Unexpected project/environment');
const base = `https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/documents`;
const folder = path.join(root, '.local/database-inventory', new Date().toISOString().replace(/[:.]/g, '-'));
await mkdir(folder, {recursive: true, mode: 0o700});
const report = {project, startedAt: new Date().toISOString(), scope: args.includes('--nested') ? 'recursive-metadata' : 'root-counts', consistentSnapshot: false, firestoreWrites: 0, requests: 0, collections: [], observations: {}, errors: []};
let token;
let active = 0;
const waiting = [];
async function request(url, body) {
  if (++report.requests > 20000) throw Error('Request budget exceeded');
  if (body && !url.endsWith(':listCollectionIds') && !url.endsWith(':runAggregationQuery')) throw Error('Write request refused');
  if (active >= 8) await new Promise(resolve => waiting.push(resolve));
  active++;
  try {
  const response = await fetch(url, {method: body ? 'POST' : 'GET', headers: {Authorization: `Bearer ${token}`, ...(body ? {'Content-Type':'application/json'} : {})}, ...(body ? {body: JSON.stringify(body)} : {}), signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw Error(`HTTP ${response.status}`);
  return await response.json();
  } finally { active--; waiting.shift()?.(); }
}
const escaped = p => p.split('/').map(encodeURIComponent).join('/');
async function listCollections(parent = '') {
  const ids = []; let pageToken;
  do {
    const page = await request(`${base}${parent ? '/'+escaped(parent) : ''}:listCollectionIds`, {pageSize: 1000, ...(pageToken ? {pageToken} : {})});
    ids.push(...(page.collectionIds || [])); pageToken = page.nextPageToken;
  } while (pageToken);
  return ids;
}
async function inspectCollection(parent, id) {
  const collectionPath = [parent,id].filter(Boolean).join('/');
  const counts = await request(`${base}${parent ? '/'+escaped(parent) : ''}:runAggregationQuery`, {structuredAggregationQuery: {structuredQuery: {from:[{collectionId:id}]}, aggregations:[{alias:'total',count:{}}]}});
  const rawCount = counts.find(r => r.result?.aggregateFields?.total)?.result.aggregateFields.total.integerValue;
  if (rawCount === undefined) throw Error('Missing aggregate count');
  const row = {path:collectionPath, count:Number(rawCount)};
  report.collections.push(row);
  if (!args.includes('--nested')) return;
  let pageToken; row.missingParentDocuments = 0;
  do {
    const url = new URL(`${base}/${escaped(collectionPath)}`);
    url.searchParams.set('pageSize','300');
    url.searchParams.set('showMissing','true');
    // Project only a synthetic field; never request business fields.
    url.searchParams.set('mask.fieldPaths','inventoryMetadataProjectionUnused');
    if (pageToken) url.searchParams.set('pageToken',pageToken);
    const page = await request(url.toString());
    const documents = page.documents || [];
    for (let offset=0; offset<documents.length; offset+=8) {
    const results = await Promise.allSettled(documents.slice(offset,offset+8).map(async doc => {
      if (!doc.createTime && !doc.updateTime) row.missingParentDocuments++;
      const relative = doc.name.split('/documents/')[1];
      if (!relative) throw Error('Invalid document path');
      for (const child of await listCollections(relative)) await inspectCollection(relative,child);
    }));
    const failure=results.find(r=>r.status==='rejected');
    if(failure) throw failure.reason;
    }
    pageToken = page.nextPageToken;
  } while (pageToken);
}
function decode(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('nullValue' in v) return null;
  return '[complex value omitted]';
}
async function observation(document, fields) {
  const url = new URL(`${base}/${escaped(document)}`);
  fields.forEach(f => url.searchParams.append('mask.fieldPaths', f));
  try {
    const d = await request(url.toString());
    report.observations[document] = Object.fromEntries(Object.entries(d.fields || {}).map(([k,v])=>[k,decode(v)]));
  } catch (e) { report.observations[document] = {error: e.message}; }
}
async function cloudInventory() {
  report.cloud = {};
  const jobs = [
    ['functionsV2',`https://cloudfunctions.googleapis.com/v2/projects/${project}/locations/-/functions`,'functions',f=>({name:f.name,state:f.state,updatedAt:f.updateTime,runtime:f.buildConfig?.runtime})],
    ['functionsV1',`https://cloudfunctions.googleapis.com/v1/projects/${project}/locations/-/functions`,'functions',f=>({name:f.name,status:f.status,updatedAt:f.updateTime,runtime:f.runtime})],
    ['scheduler',`https://cloudscheduler.googleapis.com/v1/projects/${project}/locations/asia-southeast1/jobs`,'jobs',j=>({name:j.name,state:j.state,schedule:j.schedule,timeZone:j.timeZone,lastAttemptTime:j.lastAttemptTime,status:j.status?.code??null})],
    ['schedulerUsCentral1',`https://cloudscheduler.googleapis.com/v1/projects/${project}/locations/us-central1/jobs`,'jobs',j=>({name:j.name,state:j.state,schedule:j.schedule,timeZone:j.timeZone,lastAttemptTime:j.lastAttemptTime,status:j.status?.code??null})],
    ['buckets',`https://storage.googleapis.com/storage/v1/b?project=${project}`,'items',b=>({name:b.name,location:b.location,storageClass:b.storageClass,versioning:b.versioning,retentionPolicy:b.retentionPolicy,lifecycle:b.lifecycle,softDeletePolicy:b.softDeletePolicy,publicAccessPrevention:b.iamConfiguration?.publicAccessPrevention})],
    ['indexes',`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/collectionGroups/-/indexes`,'indexes',i=>({name:i.name,state:i.state,queryScope:i.queryScope,fields:i.fields})],
    ['backupSchedules',`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)/backupSchedules`,'backupSchedules',b=>b],
  ];
  for(const [key,address,field,projectRow] of jobs) {
    const result={items:[],complete:false};report.cloud[key]=result;
    try {
      let pageToken;
      do {
        const url=new URL(address);if(pageToken)url.searchParams.set('pageToken',pageToken);
        const page=await request(url.toString());
        result.items.push(...(page[field]||[]).map(projectRow));
        if(page.unreachable?.length)result.unreachable=page.unreachable;
        pageToken=page.nextPageToken;
      } while(pageToken);
      result.complete=!result.unreachable?.length;
    }catch(e){result.error=/^HTTP \d+$/.test(e.message)?e.message:'Read unavailable';}
  }
  try {
    const d=await request(`https://firestore.googleapis.com/v1/projects/${project}/databases/(default)`);
    report.cloud.database={location:d.locationId,type:d.type,pointInTimeRecoveryEnablement:d.pointInTimeRecoveryEnablement,earliestVersionTime:d.earliestVersionTime,deleteProtectionState:d.deleteProtectionState};
  }catch(e){report.cloud.database={error:/^HTTP \d+$/.test(e.message)?e.message:'Read unavailable'};}
  try {
    const release=await request(`https://firebaserules.googleapis.com/v1/projects/${project}/releases/cloud.firestore`);
    const rules=await request(`https://firebaserules.googleapis.com/v1/${release.rulesetName}`);
    const local=await readFile(path.join(root,'firestore.rules'),'utf8');
    const files=rules.source?.files||[];
    report.cloud.rules={ruleset:release.rulesetName,updatedAt:release.updateTime,matchesLocal:files.some(f=>f.content===local),files:files.map(f=>({name:f.name,sha256:createHash('sha256').update(f.content).digest('hex')}))};
    const firestoreSource=files.find(f=>f.name==='firestore.rules');
    if(firestoreSource)await writeFile(path.join(folder,'deployed-firestore.rules'),firestoreSource.content,{mode:0o600,flag:'wx'});
  }catch(e){report.cloud.rules={error:/^HTTP \d+$/.test(e.message)?e.message:'Read unavailable'};}
  // Application objects only; managed Cloud Functions source/upload buckets are infrastructure.
  const bucket=`sgcu-project-private-${project}`;
  const objects={bucket,scope:'current live object metadata; no contents or deleted versions',count:0,bytes:0,prefixes:{},complete:false};
  report.cloud.applicationObjects=objects;
  try {
    let pageToken;
    do {
      const url=new URL(`https://storage.googleapis.com/storage/v1/b/${bucket}/o`);
      url.searchParams.set('maxResults','1000');url.searchParams.set('fields','items(name,size,timeCreated,updated),nextPageToken');
      if(pageToken)url.searchParams.set('pageToken',pageToken);
      const page=await request(url.toString());
      for(const o of page.items||[]){const prefix=o.name.split('/').slice(0,2).join('/');objects.count++;objects.bytes+=Number(o.size||0);objects.prefixes[prefix]=(objects.prefixes[prefix]||0)+1;}
      pageToken=page.nextPageToken;
    }while(pageToken);
    objects.complete=true;
  }catch(e){objects.error=/^HTTP \d+$/.test(e.message)?e.message:'Read unavailable';}
}
try {
  const cli = require(path.join(process.env.FIREBASE_TOOLS_DIR || path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools'),'lib/auth.js'));
  const account = cli.getProjectDefaultAccount(root.replace(/\/$/,''));
  if (!account?.tokens?.refresh_token) throw Error('Firebase CLI sign-in required');
  token = (await cli.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform'])).access_token;
  for (const id of await listCollections()) {
    await inspectCollection('',id);
    if (args.includes('--nested')) console.log(JSON.stringify({completedRootCollection:id,requests:report.requests}));
  }
  await observation('retentionSettings/policy',['mode','version','legacyStartedAt','mainCommit']);
  await observation('projectLiveConfig/2568',['datasetId','recordSchemaVersion']);
  await observation('projectBackupStatus/2568',['datasetId','backupAt','verified','failed','failureAt']);
  if(args.includes('--cloud'))await cloudInventory();
  report.completeForScope = true;
} catch (e) {
  // Never print SDK/auth errors: they can include request credentials.
  report.completeForScope = false;
  report.errors.push(/^(HTTP \d+|Request budget exceeded|Missing aggregate count|Invalid document path|Firebase CLI sign-in required)$/.test(e.message) ? e.message : 'Read unavailable; check credentials/network');
  process.exitCode = 1;
} finally {
  report.finishedAt = new Date().toISOString();
  await writeFile(path.join(folder,'inventory.json'), JSON.stringify(report,null,2), {mode:0o600,flag:'wx'});
  console.log(JSON.stringify({project,scope:report.scope,complete:report.completeForScope,collections:report.collections.length,documents:report.collections.reduce((n,c)=>n+c.count,0),requests:report.requests,errors:report.errors,output:folder}));
}
