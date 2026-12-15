import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {validateLiveBackup} from './live-store.mjs';
import {validateRecordBackup} from './record-store.mjs';
import {seedRecord,calculateRecord} from './record-model.mjs';
import {RECORD_FIELDS} from './record-policy.mjs';
const check=(ok,message)=>{if(!ok)throw Error(message);};
const hash=value=>createHash('sha256').update(value).digest('hex');
export function prepareRecordUpgrade(backup,metadata,registry){
 const legacy=validateLiveBackup(backup),users=registry.users,records=[],eventById=new Map();
 for(const [uid,user]of Object.entries(legacy.users))check(isDeepStrictEqual(users[uid],user),'Historical accounts must be preserved');
 check(Object.values(users).filter(u=>u.role==='head').length===1,'One head account required');
 const imported=new Set(['B','C','E','F','H','O','Q','U','V','Y','AI','AJ','AZ','BA']);
 for(const checkpoint of legacy.checkpoints){
  check(checkpoint.requests.length===0,'Legacy requests need explicit migration before upgrade');
  const p=checkpoint.data.projects[0],fields=metadata[p.id];check(fields,'Missing project metadata');
  for(const field of RECORD_FIELDS)check(imported.has(field.column)||Object.hasOwn(fields,field.column),'Incomplete project metadata: '+field.column);
  check(Array.isArray(fields.legacyFollowups)&&fields.referenceFields&&['BH','BI','BJ','BK'].every(c=>Object.hasOwn(fields.referenceFields,c)),'Missing reference history');
  const assignee=registry.assignments?.[p.id]||'';check(!assignee||users[assignee]?.role==='assistant','Unverified assistant assignment');
  const record=seedRecord(p,{...fields,AI:assignee},users);
  check(isDeepStrictEqual(calculateRecord(record.fields,undefined,record.financeBasis).money,p.money),'Financial reconciliation failed: '+p.id);
  for(const event of checkpoint.audit){
   check(!eventById.has(event.id),'Duplicate historical event');eventById.set(event.id,structuredClone(event));
   for(const column of ['H','Q','Y','AZ','BA'])if(event.beforeStatuses&&event.afterStatuses&&['status','approve'].includes(event.action)&&event.beforeStatuses[column]!==event.afterStatuses[column])record.statusEditors[column]=[...new Set([...(record.statusEditors[column]||[]),event.actor])];
  }
  records.push(record);
 }
 check(Object.keys(metadata).length===records.length,'Unexpected project metadata');
 const audit=legacy.auditOrder.map(id=>{check(eventById.has(id),'Missing audit event');return eventById.get(id);});
 const payload={datasetId:legacy.datasetId,createdAt:new Date().toISOString(),users:structuredClone(users),records,requests:[],followups:[],audit};
 const bundle={format:'SGCU-record-backup',version:2,checksum:hash(JSON.stringify(payload)),payload};validateRecordBackup(bundle);
 return {bundle,review:{projectCount:records.length,auditCount:audit.length,formulaChanges:0,sourceChecksum:backup.checksum,unassignedCount:records.filter(p=>!p.assigneeUid).length}};
}

// Only switch between verified datasets when the legacy revision is still current.
// Old requests read the legacy active flag in their transaction and will then fail safely.
export async function activateRecordUpgrade({db,previousDatasetId,datasetId,legacyChecksum,expectedSequence,expectedNewOverview,bundle}){
 check(previousDatasetId!==datasetId,'Upgrade requires a new dataset');validateRecordBackup(bundle);
 const configRef=db.collection('projectLiveConfig').doc('2568'),oldRef=db.collection('projectDatasets').doc(previousDatasetId),nextRef=db.collection('projectRecordDatasets').doc(datasetId);
 return db.runTransaction(async tx=>{
  const [config,old,next,oldView,newView,members]=await Promise.all([tx.get(configRef),tx.get(oldRef),tx.get(nextRef),tx.get(oldRef.collection('views').doc('overview')),tx.get(nextRef.collection('views').doc('overview')),tx.get(db.collection('projectAccess').doc('2568').collection('members'))]);
  check(config.data()?.datasetId===previousDatasetId&&(config.data()?.recordSchemaVersion??1)===1,'Runtime changed; prepare a fresh upgrade');
  check(old.data()?.active===true&&old.data()?.schema==='live-head-v1'&&oldView.data()?.sequence===expectedSequence,'Live data changed; prepare a fresh backup');
  check(next.data()?.active===false&&next.data()?.status==='ready'&&next.data()?.sourceChecksum===bundle.checksum&&next.data()?.projectCount===bundle.payload.records.length,'New dataset is not the verified candidate');
  check(newView.data()?.sequence===bundle.payload.audit.length&&newView.data()?.payload===expectedNewOverview,'Candidate changed after verification');
  const head=Object.values(bundle.payload.users).find(u=>u.role==='head');
  check(members.docs.some(d=>d.id===head?.id&&d.data().datasetId===previousDatasetId),'Existing head grant missing');
  for(const member of members.docs)if(member.data().datasetId===previousDatasetId){check(bundle.payload.users[member.id],'Unknown legacy member');tx.update(member.ref,{datasetId});}
  tx.update(oldRef,{active:false});tx.update(nextRef,{active:true,upgradedFrom:previousDatasetId,legacyChecksum});
  tx.update(configRef,{datasetId,recordSchemaVersion:2,users:bundle.payload.users});
  return {datasetId,recordSchemaVersion:2,projectCount:bundle.payload.records.length};
 });
}
