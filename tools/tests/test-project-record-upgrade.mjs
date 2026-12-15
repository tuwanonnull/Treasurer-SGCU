import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {randomUUID} from 'node:crypto';
import {createEmulatorIdentity} from '../project-pilot/firebase-identity.mjs';
import {prepareRecordUpgrade,activateRecordUpgrade} from '../../functions/project-live/record-upgrade.mjs';
import {restoreRecordBackup,createRecordStore,validateRecordBackup} from '../../functions/project-live/record-store.mjs';
import {projectDatabase} from '../../functions/project-live/layout.mjs';
const [backupFile,metadataFile,registryFile]=process.argv.slice(2);
assert.ok(backupFile&&metadataFile&&registryFile,'Provide private legacy backup, metadata and registry paths');
const [legacy,metadata,registry]=await Promise.all([backupFile,metadataFile,registryFile].map(async file=>JSON.parse(await readFile(file,'utf8'))));
const {bundle,review}=prepareRecordUpgrade(legacy,metadata,registry);
const identity=createEmulatorIdentity(),datasetId='year2568-upgrade-test-'+randomUUID();
await identity.db.doc('system/migrations/layout/projects').set({activeLayout:'grouped-v1',writesPaused:false});
const db=await projectDatabase(identity.db),root=db.collection('projectRecordDatasets').doc(datasetId),head=Object.values(registry.users).find(u=>u.role==='head'),grant=db.collection('projectAccess').doc('2568').collection('members').doc(head.id);
try{
 await restoreRecordBackup({bundle,db,datasetId});const store=await createRecordStore({db,datasetId,users:registry.users});
 const previousDatasetId='year2568-legacy-test-'+randomUUID(),previous=db.collection('projectDatasets').doc(previousDatasetId),config=db.collection('projectLiveConfig').doc('2568');
 await previous.set({active:true,schema:'live-head-v1'});await previous.collection('views').doc('overview').set({sequence:legacy.payload.auditOrder.length});await config.set({datasetId:previousDatasetId});
 await grant.set({uid:head.id,academicYear:2568,active:true,projectRole:'head',datasetId:previousDatasetId});
 await assert.rejects(store.query(head.id),e=>e.status===403);
 const activation={db,previousDatasetId,datasetId,legacyChecksum:legacy.checksum,expectedSequence:legacy.payload.auditOrder.length,expectedNewOverview:(await root.collection('views').doc('overview').get()).data().payload,bundle};
 await assert.rejects(activateRecordUpgrade({...activation,expectedSequence:-1}),/Live data changed/);
 assert.equal((await config.get()).data().datasetId,previousDatasetId);
 await activateRecordUpgrade(activation);assert.equal((await previous.get()).data().active,false);assert.equal((await grant.get()).data().datasetId,datasetId);
 await identity.db.recursiveDelete(identity.db.doc('projects/2568/datasets/'+previousDatasetId));await config.delete();
 const expected=new Map(legacy.payload.checkpoints.map(c=>[c.data.projects[0].id,c.data.projects[0]])),loaded=[];
 for(let offset=0;offset<review.projectCount;offset+=25){const page=await store.query(head.id,new URLSearchParams({offset}));assert.equal(page.recordSchemaVersion,2);loaded.push(...page.projects);}
 assert.equal(loaded.length,expected.size);
 for(const record of loaded){const previous=expected.get(record.id);assert.deepEqual(record.money,previous.money);assert.deepEqual(record.statuses,previous.statuses);assert.equal(record.name,previous.name.trim());assert.equal(record.responsibleName,previous.responsibleName||'');}
 assert.deepEqual((await store.history(head.id)).audit,bundle.payload.audit.slice().reverse());
 const before=loaded[0],change={C:before.name+' (local rehearsal)'};
 await store.mutate(head.id,'record-preview',{projectId:before.id,version:before.version,changes:change});
 await store.mutate(head.id,'record-save',{projectId:before.id,version:before.version,changes:change,reason:''});
 await assert.rejects(store.mutate(head.id,'record-save',{projectId:before.id,version:before.version,changes:change,reason:''}),e=>e.status===409);
 const saved=(await store.query(head.id,new URLSearchParams({q:before.code}))).projects.find(p=>p.id===before.id);assert.equal(saved.name,change.C);assert.deepEqual(saved.money,before.money);
 const backup=await store.backup(head.id);assert.equal(validateRecordBackup(backup).records.length,expected.size);assert.equal(backup.payload.audit.length,bundle.payload.audit.length+1);
 const broken=structuredClone(metadata);delete broken[before.id];assert.throws(()=>prepareRecordUpgrade(legacy,broken,registry));
 console.log(JSON.stringify({passed:true,projects:loaded.length,originalHistory:bundle.payload.audit.length,financialDifferences:0,checks:['inactive-denial','grouped-layout','all-projects','history','edit-save','stale-version','backup','missing-metadata']}));
}finally{await identity.db.recursiveDelete(identity.db.doc('projects/2568/datasets/'+datasetId));await grant.delete();await identity.close();}
