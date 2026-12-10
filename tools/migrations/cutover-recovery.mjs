import {verifyPlan,assertSourceUnchanged} from './firestore-transfer-rest.mjs';
import {createRequire} from 'node:module';
import {mappings,mapDocument,domains} from './database-layout.mjs';
import {digest,fieldDigest,validateBackup,validateFields,parseReference} from './typed-backup.mjs';
import {MIGRATION_CONTROL,MIGRATION_LEASES,migrationState} from '../../functions/migration-runtime.js';
const fail=(ok,message)=>{if(!ok)throw Error(message);};
export const cohorts=[...new Set(mappings.map(r=>r.cohort))];
export async function controlDatabase(client){
 fail(client.emulator&&client.project.startsWith('demo-')&&/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''),'Demo emulator only');
 const require=createRequire(new URL('../../functions/package.json',import.meta.url));const {initializeApp}=require('firebase-admin/app'),{getFirestore}=require('firebase-admin/firestore');
 return getFirestore(initializeApp({projectId:client.project},'cutover-'+client.project+'-'+Date.now()));
}
const assertDemo=db=>fail(/^demo-/.test(db.projectId||'')&&/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||''),'Demo database required');
export async function freeze(db){assertDemo(db);
 await db.runTransaction(async tx=>{const ref=db.doc(MIGRATION_CONTROL),s=migrationState(await tx.get(ref));tx.set(ref,{epoch:s.epoch||1,writesPaused:true,...(s.layouts?{layouts:s.layouts}:{})});});
 return {drained:(await db.collection(MIGRATION_LEASES).get()).empty};
}
export async function requireDrained(db){assertDemo(db);
 return db.runTransaction(async tx=>{const s=migrationState(await tx.get(db.doc(MIGRATION_CONTROL))),leases=await tx.get(db.collection(MIGRATION_LEASES));fail(s.managed&&s.writesPaused,'Runtime must be frozen');fail(leases.empty,'Workers still active; do not switch');return s;});
}
async function activateGrouped(db,{expectedEpoch}){
 return db.runTransaction(async tx=>{const ref=db.doc(MIGRATION_CONTROL),s=migrationState(await tx.get(ref)),leases=await tx.get(db.collection(MIGRATION_LEASES));fail(s.writesPaused&&s.epoch===expectedEpoch&&leases.empty,'Not frozen, stale epoch or workers active');for(const cohort of cohorts)tx.set(db.doc('system/migrations/layout/'+cohort),{activeLayout:'grouped-v1',writesPaused:false});tx.set(ref,{epoch:s.epoch+1,writesPaused:false,layouts:Object.fromEntries(cohorts.map(c=>[c,'grouped-v1']))});return s.epoch+1;});
}
const controlPath=p=>/^system\/migrations\/(control|layout|leases|runs|cutovers)\//.test(p);
const category=p=>['identity/main','personnel/main','organizations/main','content/main','services/borrowing','services/rooms','services/budget','system/configuration','system/cache','system/audit','system/retention','system/notifications','system/analytics','system/migrations'].includes(p)||/^projects\/25\d{2}$/.test(p);
export function reversePath(path,{datasetRoots={},datasetYears={}}={}){
 const parts=path.split('/'),matches=[];
 for(const r of mappings){const pattern=r.target.split('/');if(pattern.length!==parts.length)continue;const values={};if(!pattern.every((s,i)=>{if(!s.startsWith('{'))return s===parts[i];const k=s.slice(1,-1);if(values[k]&&values[k]!==parts[i])return false;values[k]=parts[i];return true;}))continue;
  if(values.datasetId&&(datasetRoots[values.datasetId]!==r.source.split('/')[0]||datasetYears[r.source.split('/')[0]+'/'+values.datasetId]!==values.year))continue;
  matches.push(r.source.split('/').map(s=>s.startsWith('{')?values[s.slice(1,-1)]:s).join('/'));
 }
 fail(matches.length===1,'Unknown or ambiguous grouped path: '+path);return matches[0];
}
const business=backup=>backup.payload.documents.filter(d=>{if(controlPath(d.path))return false;if(category(d.path)){fail(d.fields.kind?.stringValue==='category'&&Object.keys(d.fields).every(k=>['kind','label','layoutVersion'].includes(k)),'Unexpected category contents');return false;}return true;});
const fingerprint=docs=>digest(docs.map(d=>[d.path,d.updateTime,fieldDigest(d.fields)]).sort((a,b)=>a[0].localeCompare(b[0])));
export async function groupedSnapshot(client){const backup=await client.exportRoots(domains);return {...backup,business:business(backup)};}
export function recoveryPlan(baseline,current,{datasetRoots={},datasetYears={}}={}){
 validateBackup(baseline);validateBackup(current);fail(baseline.payload.database===current.payload.database,'Database mismatch');
 const options={datasetRoots,datasetYears},database=baseline.payload.database,old=new Map(baseline.payload.documents.map(d=>[d.path,d])),desired=new Map();
 const reverseRef=value=>{const ref=parseReference(value);fail(ref.database===database,'Cross-database reference');let path;try{path=reversePath(ref.path,options);}catch(error){mapDocument(ref.path,{datasetYears});path=ref.path;}return database+'/documents/'+path;};
 const visit=v=>'referenceValue'in v?{referenceValue:reverseRef(v.referenceValue)}:'mapValue'in v?{mapValue:{fields:Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,visit(x)]))}}:'arrayValue'in v?{arrayValue:{values:(v.arrayValue.values||[]).map(visit)}}:structuredClone(v);
 for(const d of business(current)){
  const target=reversePath(d.path,options);fail(!desired.has(target),'Reverse collision');const fields=Object.fromEntries(Object.entries(d.fields).map(([k,v])=>[k,visit(v)]));
  if(/^staffAccounts\/[^/]+$/.test(target)&&fields.legacyProfilePath){const path=fields.legacyProfilePath.stringValue;fail(typeof path==='string','Invalid live profile path');fields.legacyProfilePath={stringValue:/^staffProfiles\/[^/]+$/.test(path)?path:reversePath(path,options)};}
  validateFields(fields);desired.set(target,{source:d.path,target,sourceUpdateTime:d.updateTime,fields,hash:fieldDigest(fields),beforeUpdateTime:old.get(target)?.updateTime||null});
 }
 for(const [target,d]of old)if(!desired.has(target)){const source=mapDocument(target,{datasetYears}).target;desired.set(target,{source,target,deleted:true,beforeUpdateTime:d.updateTime});}
 const payload={format:'sgcu-recovery-v1',database,roots:baseline.payload.roots,sourceFingerprint:fingerprint(business(current)),records:[...desired.values()],datasetRoots,datasetYears};return {payload,checksum:digest(payload)};
}
export async function applyRecovery(client,db,plan,{stopAfter=Infinity}={}){
 fail(client.emulator&&plan.payload?.format==='sgcu-recovery-v1'&&plan.checksum===digest(plan.payload)&&plan.payload.database===client.database,'Invalid demo recovery plan');
 const targets=new Set();for(const r of plan.payload.records){fail(!targets.has(r.target)&&mapDocument(r.target,{datasetYears:plan.payload.datasetYears}).target===r.source,'Invalid recovery scope');targets.add(r.target);if(!r.deleted){validateFields(r.fields);fail(fieldDigest(r.fields)===r.hash,'Recovery field checksum mismatch');}}await requireDrained(db);
 fail(fingerprint((await groupedSnapshot(client)).business)===plan.payload.sourceFingerprint,'Active data changed; rebuild recovery plan');
 const expected=new Set(plan.payload.records.map(r=>r.target));for(const d of (await client.exportRoots(plan.payload.roots)).payload.documents)fail(expected.has(d.path),'Unexpected legacy writer');
 let applied=0,resumed=0;const name=p=>client.database+'/documents/'+p;
 for(const r of plan.payload.records){
  const receipt='system/migrations/cutovers/'+plan.checksum+'/receipts/'+digest(r.target),prior=await client.get(receipt),actual=await client.get(r.target);
  if(prior){fail(prior.fields?.plan?.stringValue===plan.checksum&&(r.deleted?!actual:actual&&fieldDigest(actual.fields||{})===r.hash),'Recovery target changed');resumed++;continue;}
  if(applied>=stopAfter)return {complete:false,applied,resumed};
  const condition=r.beforeUpdateTime?{updateTime:r.beforeUpdateTime}:{exists:false};
  const writes=[{verify:name(r.source),currentDocument:r.deleted?{exists:false}:{updateTime:r.sourceUpdateTime}},r.deleted?{delete:name(r.target),currentDocument:condition}:{update:{name:name(r.target),fields:r.fields},currentDocument:condition},{update:{name:name(receipt),fields:{plan:{stringValue:plan.checksum}}},currentDocument:{exists:false}}];
  await client.commit(writes);applied++;
 }
 const actual=(await client.exportRoots(plan.payload.roots)).payload.documents,desired=plan.payload.records.filter(r=>!r.deleted);fail(actual.length===desired.length,'Recovery count mismatch');for(const r of desired){const d=actual.find(d=>d.path===r.target);fail(d&&fieldDigest(d.fields)===r.hash,'Recovery content mismatch');}
 fail(fingerprint((await groupedSnapshot(client)).business)===plan.payload.sourceFingerprint,'Active data changed during recovery');return {complete:true,applied,resumed};
}

export async function finishCutover(client,db,baseline,plan){
 fail(plan.payload.cohort==='all','Whole-layout rehearsal required');const roots=[...new Set(mappings.map(r=>r.source.split('/')[0]))];fail(roots.every(r=>baseline.payload.roots.includes(r))&&baseline.payload.roots.length===roots.length,'All legacy roots required');for(const root of await client.collections())fail(roots.includes(root)||domains.includes(root),'Unknown root requires review');const state=await requireDrained(db);
 await assertSourceUnchanged(client,baseline);await verifyPlan(client,plan);
 return activateGrouped(db,{expectedEpoch:state.epoch});
}
export async function finishRecovery(client,db,plan){
 const state=await requireDrained(db);await applyRecovery(client,db,plan);
 // Recovery mirror is verified, but remains inactive. Roll back only to a layout-compatible app release.
 return activateGrouped(db,{expectedEpoch:state.epoch});
}
export async function createCategoryDocuments(client,{years=[]}={}){
 fail(client.emulator&&client.project.startsWith('demo-'),'Demo emulator required');
 fail(years.every(y=>/^25\d{2}$/.test(y)),'Verified years required');
 const paths=['identity/main','personnel/main','organizations/main','content/main','services/borrowing','services/rooms','services/budget','system/configuration','system/cache','system/audit','system/retention','system/notifications','system/analytics','system/migrations',...years.map(y=>'projects/'+y)];
 const labels={'identity/main':'บัญชีและสิทธิ์','personnel/main':'บุคลากร','organizations/main':'องค์กร','content/main':'เนื้อหาเว็บไซต์','services/borrowing':'ยืม–คืนพัสดุ','services/rooms':'ห้องประชุม','services/budget':'งบประมาณ','system/configuration':'ค่าตั้งค่า','system/cache':'แคช','system/audit':'ประวัติการทำงาน','system/retention':'อายุข้อมูล','system/notifications':'การแจ้งเตือน','system/analytics':'สถิติ','system/migrations':'สถานะการย้ายข้อมูล'};
 for(const path of paths){const fields={kind:{stringValue:'category'},label:{stringValue:labels[path]||'โครงการปี '+path.split('/').at(-1)},layoutVersion:{integerValue:'1'}},existing=await client.get(path);if(existing){fail(fieldDigest(existing.fields||{})===fieldDigest(fields),'Category already contains other data');continue;}await client.commit([{update:{name:client.database+'/documents/'+path,fields},currentDocument:{exists:false}}]);}
}
