// Create-only copy engine. No control initialization, selector switch or deletion.
import {mappings,domains,mapDocument} from './database-layout.mjs';
import {digest,fieldDigest,validateBackup,buildPlan,sealBackup,validateFields,jsonText} from './typed-backup.mjs';
import {assertSourceUnchanged} from './firestore-transfer-rest.mjs';
export const LEGACY_ROOTS=[...new Set(mappings.map(r=>r.source.split('/')[0]))].sort();
const cohorts=[...new Set(mappings.map(r=>r.cohort))].sort();
const controlPath='system/migrations/control/runtime';
const fail=(ok,message)=>{if(!ok)throw Error(message);};
export async function frozenControl(client,releaseDigest) {
 fail(/^[a-f0-9]{64}$/.test(releaseDigest||''),'Release digest required');
 const doc=await client.get(controlPath),f=doc?.fields;
 const epoch=Number(f?.epoch?.integerValue),layouts=f?.layouts?.mapValue?.fields;
 fail(doc?.updateTime&&Number.isSafeInteger(epoch)&&epoch>0&&f.writesPaused?.booleanValue===true&&f.releaseDigest?.stringValue===releaseDigest,'Frozen control for this release required');
 fail(layouts&&JSON.stringify(Object.keys(layouts).sort())===JSON.stringify(cohorts)&&cohorts.every(c=>layouts[c].stringValue==='legacy'),'Whole-layout legacy freeze required');
 fail((await client.listDocuments('system/migrations/leases')).length===0,'Workers still active');
 return {epoch,updateTime:doc.updateTime,releaseDigest};
}
export async function frozenSnapshot(client,releaseDigest) {
 const before=await frozenControl(client,releaseDigest);
 for(const root of await client.collections())fail(LEGACY_ROOTS.includes(root)||domains.includes(root),'Unknown root requires review');
 const backup=await client.exportRoots(LEGACY_ROOTS);
 const after=await frozenControl(client,releaseDigest);fail(digest(before)===digest(after),'Control changed during export');
 const payload={format:'sgcu-frozen-source-v1',control:before,backup};return {payload,checksum:digest(payload)};
}
export function datasetBindings(backup) {
 const result={},paths=new Set(backup.payload.documents.map(d=>d.path));
 for(const d of backup.payload.documents.filter(d=>/^projectLiveConfig\/[^/]+$/.test(d.path))){
  const year=d.path.split('/')[1],id=d.fields.datasetId?.stringValue,v=d.fields.recordSchemaVersion;
  const schema=v?(v.integerValue??v.doubleValue):1;
  fail(/^25\d{2}$/.test(year)&&typeof id==='string'&&id&&!id.includes('/')&&[1,2,'1','2'].includes(schema),'Unverified dataset selector');
  const key=(Number(schema)===2?'projectRecordDatasets/':'projectDatasets/')+id;
  fail(paths.has(key)&&(!result[key]||result[key]===year),'Missing or conflicting dataset binding');result[key]=year;
 }
 return result;
}
export function executablePlan(snapshot,{releaseDigest,datasetYears,backupReceipt}) {
 fail(snapshot?.payload?.format==='sgcu-frozen-source-v1'&&snapshot.checksum===digest(snapshot.payload),'Frozen snapshot checksum mismatch');
 const {backup,control}=snapshot.payload;validateBackup(backup);
 const verifiedBindings=datasetBindings(backup);if(datasetYears)fail(digest(datasetYears)===digest(verifiedBindings),'Dataset bindings differ from frozen selectors');datasetYears=verifiedBindings;
 fail(control.releaseDigest===releaseDigest&&JSON.stringify(backup.payload.roots)===JSON.stringify(LEGACY_ROOTS),'Wrong release or incomplete root scope');
 const project=backup.payload.database.split('/')[1];
 fail(backupReceipt?.sourceChecksum===backup.checksum&&backupReceipt.downloadedAndVerified===true&&backupReceipt.privateBucket===true&&backupReceipt.project===project&&backupReceipt.bucket===`sgcu-project-private-${project}`&&backupReceipt.archiveSha256===backupReceipt.object?.split('/').at(-1)?.replace('.tar.gz','')&&/^database-migration\/backups\/[a-f0-9]{64}\.tar\.gz$/.test(backupReceipt.object||'')&&/^\d+$/.test(backupReceipt.generation||''),'Verified off-device frozen backup required');
 const targetProject='demo-copy-preparation',restore=buildPlan(backup,{targetProject,mode:'restore'}),original=new Map(backup.payload.documents.map(d=>[d.path,d]));
 const rebased=sealBackup({project:targetProject,roots:backup.payload.roots,missingParents:backup.payload.missingParents,startedAt:backup.payload.startedAt,finishedAt:backup.payload.finishedAt,
 documents:restore.payload.records.map(r=>({path:r.target,fields:r.fields,createTime:original.get(r.source).createTime,updateTime:r.sourceUpdateTime}))});
 const copy=buildPlan(rebased,{targetProject,datasetYears});const prefix=rebased.payload.database+'/documents/';
 const visit=v=>'referenceValue'in v?{referenceValue:(fail(v.referenceValue.startsWith(prefix),'Foreign reference'),backup.payload.database+'/documents/'+v.referenceValue.slice(prefix.length))}:'arrayValue'in v?{arrayValue:{values:(v.arrayValue.values||[]).map(visit)}}:'mapValue'in v?{mapValue:{fields:Object.fromEntries(Object.entries(v.mapValue.fields||{}).map(([k,x])=>[k,visit(x)]))}}:structuredClone(v);
 const records=copy.payload.records.map(r=>{const fields=Object.fromEntries(Object.entries(r.fields).map(([k,v])=>[k,visit(v)]));return {source:r.source,target:r.target,sourceUpdateTime:r.sourceUpdateTime,fields,hash:fieldDigest(fields),cohort:r.cohort};});
 const payload={format:'sgcu-production-copy-v1',database:backup.payload.database,releaseDigest,control,snapshotChecksum:snapshot.checksum,backupChecksum:backup.checksum,backupReceipt,datasetYears,records};
 return {payload,checksum:digest(payload)};
}
function validateExecution(plan,snapshot,expectedChecksum) {
 fail(plan?.payload?.format==='sgcu-production-copy-v1'&&plan.checksum===expectedChecksum&&plan.checksum===digest(plan.payload),'Executable plan digest mismatch');
 const rebuilt=executablePlan(snapshot,{releaseDigest:plan.payload.releaseDigest,datasetYears:plan.payload.datasetYears,backupReceipt:plan.payload.backupReceipt});
 fail(rebuilt.checksum===plan.checksum,'Plan does not match frozen source');
 for(const r of plan.payload.records){validateFields(r.fields);fail(mapDocument(r.source,{datasetYears:plan.payload.datasetYears}).target===r.target&&fieldDigest(r.fields)===r.hash,'Invalid mapped target');}
}
const metadata=doc=>{
 if(/^system\/migrations\/(control|layout|leases|runs|cutovers)\//.test(doc.path))return true;
 const category=['identity/main','personnel/main','organizations/main','content/main','services/borrowing','services/rooms','services/budget','system/configuration','system/cache','system/audit','system/retention','system/notifications','system/analytics','system/migrations'].includes(doc.path)||/^projects\/25\d{2}$/.test(doc.path);
 if(category){fail(doc.fields.kind?.stringValue==='category'&&Object.keys(doc.fields).every(k=>['kind','label','layoutVersion'].includes(k)),'Unexpected category contents');return true;}return false;
};
async function targetState(client,plan) {
 const docs=await client.verificationDocuments(domains);
 const expected=new Set(plan.payload.records.map(r=>r.target)),result=new Map();
 for(const doc of docs){if(metadata(doc))continue;fail(expected.has(doc.path),'Unexpected grouped data');result.set(doc.path,doc);}
 return result;
}
export async function applyExecutablePlan(client,commit,plan,snapshot,{expectedChecksum,stopAfter=Infinity}={}) {
 validateExecution(plan,snapshot,expectedChecksum);fail(client.database===plan.payload.database,'Wrong database');
 const control=await frozenControl(client,plan.payload.releaseDigest);fail(digest(control)===digest(plan.payload.control),'Frozen control changed; re-plan required');
 for(const root of await client.collections())fail(LEGACY_ROOTS.includes(root)||domains.includes(root),'Unknown root requires review');
 await assertSourceUnchanged(client,snapshot.payload.backup);
 const targets=await targetState(client,plan),journal=`system/migrations/runs/${plan.checksum}/receipts`,receipts=new Map((await client.listDocuments(journal)).map(d=>[d.name.split('/').at(-1),d]));
 const name=p=>client.database+'/documents/'+p;
 let copied=0,resumed=0,pending=[];
 const writesFor=rows=>[{verify:name(controlPath),currentDocument:{updateTime:control.updateTime}},...rows.flatMap(r=>[
  {verify:name(r.source),currentDocument:{updateTime:r.sourceUpdateTime}},
  {update:{name:name(r.target),fields:r.fields},currentDocument:{exists:false}},
  {update:{name:name(journal+'/'+digest(r.target)),fields:{planChecksum:{stringValue:plan.checksum},hash:{stringValue:r.hash}}},currentDocument:{exists:false}}
 ])];
 const flush=async()=>{if(!pending.length)return;await commit(writesFor(pending));copied+=pending.length;pending=[];};
 const validReceipts=new Set(plan.payload.records.map(r=>digest(r.target)));fail([...receipts.keys()].every(k=>validReceipts.has(k)),'Unknown receipt');
 for(const r of plan.payload.records){
  const target=targets.get(r.target),receipt=receipts.get(digest(r.target));
  if(target||receipt){fail(target&&receipt&&receipt.fields?.planChecksum?.stringValue===plan.checksum&&receipt.fields?.hash?.stringValue===r.hash&&fieldDigest(target.fields||{})===r.hash,'Existing target is changed or unowned');resumed++;continue;}
  if(copied+pending.length>=stopAfter){await flush();return {complete:false,copied,resumed};}
  const next=[...pending,r];if(pending.length&&(next.length>20||Buffer.byteLength(jsonText({writes:writesFor(next)}))>4*1024*1024))await flush();
  pending.push(r);fail(Buffer.byteLength(jsonText({writes:writesFor(pending)}))<=4*1024*1024,'Document too large for migration batch');
 }
 await flush();
 const actual=await targetState(client,plan);fail(actual.size===plan.payload.records.length,'Target count mismatch');for(const r of plan.payload.records)fail(fieldDigest(actual.get(r.target)?.fields||{})===r.hash,'Target content mismatch');
 await assertSourceUnchanged(client,snapshot.payload.backup);
 for(const root of await client.collections())fail(LEGACY_ROOTS.includes(root)||domains.includes(root),'Unknown root requires review');
 fail(digest(await frozenControl(client,plan.payload.releaseDigest))===digest(control),'Control changed during verification');
 return {complete:true,copied,resumed,verified:actual.size,sourceUnchanged:true,stillFrozen:true};
}
