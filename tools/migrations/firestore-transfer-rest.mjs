import {createRequire} from 'node:module';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {databaseName,sealBackup,digest,fieldDigest,jsonText,validatePlan} from './typed-backup.mjs';

const escapePath=p=>p.split('/').map(encodeURIComponent).join('/');
export async function createClient({project,emulator=process.env.FIRESTORE_EMULATOR_HOST}) {
  const database=databaseName(project);let token;
  if(emulator) {
    if(!/^127\.0\.0\.1:\d+$/.test(emulator)||!project.startsWith('demo-'))throw Error('Emulator requires 127.0.0.1 and demo project');
    token='owner'; // Emulator Admin SDK equivalent, never sent to a real endpoint.
  } else {
    if(project!=='departmentwebsite-5aec1')throw Error('Unexpected production project');
    const require=createRequire(new URL('../../functions/package.json',import.meta.url));
    const cli=require(path.join(process.env.FIREBASE_TOOLS_DIR||path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools'),'lib/auth.js'));
    const account=cli.getProjectDefaultAccount(fileURLToPath(new URL('../../',import.meta.url)).replace(/\/$/,''));
    if(!account?.tokens?.refresh_token)throw Error('Firebase CLI sign-in required');
    token=(await cli.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform'])).access_token;
  }
  const base=`${emulator?'http://'+emulator:'https://firestore.googleapis.com'}/v1/${database}/documents`;
  let activeReads=0;const readQueue=[];
  async function readSlot() {
    if(activeReads<8){activeReads++;return;}
    await new Promise(resolve=>readQueue.push(resolve));
  }
  function releaseRead(){const next=readQueue.shift();if(next)next();else activeReads--;}
  async function request(suffix,{body,allow404=false}={}) {
    await readSlot();
    try {
    if(body&&!emulator&&!suffix.endsWith(':listCollectionIds'))throw Error('Production write/transaction refused');
    const res=await fetch(base+suffix,{method:body?'POST':'GET',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body?{body:jsonText(body)}:{}),signal:AbortSignal.timeout(30000)});
    if(allow404&&res.status===404)return null;
    if(!res.ok)throw Error(`Firestore HTTP ${res.status}`);return await res.json();
    } finally {releaseRead();}
  }
  async function collections(parent='') {
    const ids=[];let pageToken;
    do {const page=await request(`${parent?'/'+escapePath(parent):''}:listCollectionIds`,{body:{pageSize:1000,...(pageToken?{pageToken}:{})}});ids.push(...(page.collectionIds||[]));pageToken=page.nextPageToken;}while(pageToken);return ids;
  }
  async function scanRoots(roots,{skipJournal=false}={}) {
    const startedAt=new Date().toISOString(),documents=[],missingParents=[];
    async function scan(collection) {
      // Verification plans reserve this journal namespace. Receipts are not
      // business targets; traversing them adds one metadata RPC per receipt.
      if(skipJournal&&collection==='system/migrations/runs')return;
      let pageToken;
      do {
        const query=new URLSearchParams({pageSize:'300',showMissing:'true'});if(pageToken)query.set('pageToken',pageToken);
        const page=await request('/'+escapePath(collection)+'?'+query);
        const pageDocuments=page.documents||[];
        for(let offset=0;offset<pageDocuments.length;offset+=8) {
        await Promise.all(pageDocuments.slice(offset,offset+8).map(async doc=>{
          const relative=doc.name.slice(database.length+'/documents/'.length);
          if(doc.updateTime)documents.push({path:relative,fields:doc.fields||{},createTime:doc.createTime,updateTime:doc.updateTime});else missingParents.push(relative);
          for(const child of await collections(relative))await scan(relative+'/'+child);
        }));
        }
        pageToken=page.nextPageToken;
      }while(pageToken);
    }
    for(const root of roots)await scan(root);
    return {project,roots,documents,missingParents,startedAt,finishedAt:new Date().toISOString()};
  }
  const exportRoots=async roots=>sealBackup(await scanRoots(roots));
  const verificationDocuments=async(roots,{skipJournal=true}={})=>(await scanRoots(roots,{skipJournal})).documents;
  async function listDocuments(collection) {
    if(typeof collection!=='string'||collection.split('/').length%2!==1||collection.split('/').some(s=>!s||s==='.'||s==='..'))throw Error('Invalid collection path');
    const documents=[];let pageToken;
    do {const query=new URLSearchParams({pageSize:'300'});if(pageToken)query.set('pageToken',pageToken);const page=await request('/'+escapePath(collection)+'?'+query);documents.push(...(page.documents||[]));pageToken=page.nextPageToken;}while(pageToken);
    return documents;
  }
  const get=p=>request('/'+escapePath(p),{allow404:true});
  async function commit(writes) {
    if(!emulator||!project.startsWith('demo-'))throw Error('Production writes prohibited');
    return request(':commit',{body:{writes}});
  }
  return {project,database,emulator:!!emulator,collections,exportRoots,verificationDocuments,listDocuments,get,commit};
}

export async function assertSourceUnchanged(client,backup) {
  if(client.database!==backup.payload.database)throw Error('Source database mismatch');
  const fresh=await client.exportRoots(backup.payload.roots);
  const state=b=>b.payload.documents.map(d=>[d.path,d.updateTime,fieldDigest(d.fields)]).sort((a,b)=>a[0].localeCompare(b[0]));
  if(digest(state(fresh))!==digest(state(backup))||digest(fresh.payload.missingParents)!==digest(backup.payload.missingParents))throw Error('Source changed; export again');
}
export async function verifyPlan(client,plan) {
  validatePlan(plan);if(client.database!==plan.payload.targetDatabase||!client.emulator)throw Error('Emulator target required');
  let verified=0;
  for(const r of plan.payload.records){const actual=await client.get(r.target);if(!actual||fieldDigest(actual.fields||{})!==r.hash)throw Error('Target verification mismatch');verified++;}
  await assertNoUnexpectedTargets(client,plan);
  return {verified};
}
async function assertNoUnexpectedTargets(client,plan) {
  const expected=new Set(plan.payload.records.map(r=>r.target));
  const parents=[...new Set([...expected].map(p=>p.split('/').slice(0,-1).join('/')))];
  const roots=[...new Set([...expected].map(p=>p.split('/')[0]))];
  if(plan.payload.records.some(r=>r.target.startsWith('system/migrations/runs/')))throw Error('Reserved migration journal path');
  const skipJournal=!parents.some(p=>'system/migrations/runs'.startsWith(p+'/'));
  const documents=client.verificationDocuments?await client.verificationDocuments(roots,{skipJournal}):(await client.exportRoots(roots)).payload.documents;
  for(const doc of documents) {
    if(parents.some(p=>doc.path.startsWith(p+'/'))&&!expected.has(doc.path))throw Error('Unexpected target document in cohort scope');
  }
}
export async function copyPlan(client,plan,{stopAfter=Infinity}={}) {
  validatePlan(plan);if(!client.emulator||client.database!==plan.payload.targetDatabase)throw Error('Emulator target required');
  await assertNoUnexpectedTargets(client,plan);
  const name=p=>client.database+'/documents/'+p;
  const run=`system/migrations/runs/${plan.checksum}`;
  let copied=0,resumed=0;
  const existingRun=await client.get(run);
  const runFields={planChecksum:{stringValue:plan.checksum},backupChecksum:{stringValue:plan.payload.backupChecksum},mode:{stringValue:plan.payload.mode},status:{stringValue:'copying'}};
  if(!existingRun)await client.commit([{update:{name:name(run),fields:runFields},currentDocument:{exists:false}}]);
  else if(existingRun.fields?.planChecksum?.stringValue!==plan.checksum)throw Error('Run ownership mismatch');
  for(const r of plan.payload.records) {
    const receipt=`${run}/receipts/${digest(r.target)}`;
    const [actual,record]=await Promise.all([client.get(r.target),client.get(receipt)]);
    if(actual||record) {
      if(!actual||!record||record.fields?.hash?.stringValue!==r.hash||fieldDigest(actual.fields||{})!==r.hash)throw Error('Existing target is changed or owned by another run');
      resumed++;continue;
    }
    if(copied>=stopAfter)return {copied,resumed,complete:false};
    const writes=[];
    if(plan.payload.mode==='copy') {
      if(plan.payload.sourceDatabase!==client.database)throw Error('Copy source mismatch');
      writes.push({verify:name(r.source),currentDocument:{updateTime:r.sourceUpdateTime}});
    }
    writes.push({update:{name:name(r.target),fields:r.fields},currentDocument:{exists:false}},
      {update:{name:name(receipt),fields:{hash:{stringValue:r.hash},source:{stringValue:r.source}}},currentDocument:{exists:false}});
    await client.commit(writes);copied++;
  }
  await verifyPlan(client,plan);
  const current=await client.get(run);
  await client.commit([{update:{name:name(run),fields:{...runFields,status:{stringValue:'target-verified'}}},currentDocument:{updateTime:current.updateTime}}]);
  return {copied,resumed,complete:true};
}
