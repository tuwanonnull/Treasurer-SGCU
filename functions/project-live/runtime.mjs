import {systemDatabase} from '../system-layout.js';
import {peopleDatabase} from '../people-layout.js';
import {projectDatabase} from './layout.mjs';
import {readSystemAdminAccess} from '../system-admin-access.js';
import {validateRecordBackup} from './record-store.mjs';
import {validateLiveBackup} from './live-store.mjs';
import {acceptBaseline} from './approved-baseline.mjs';
import {sha256} from './production-candidate.mjs';
import {isDeepStrictEqual} from 'node:util';
import {randomUUID} from 'node:crypto';
const sourceCache=new Map();
export async function createProjectRuntime({db,auth,bucket}){
  db=await projectDatabase(await systemDatabase(await peopleDatabase(db)));
  const loadOptions=async()=>{
    const config=(await db.collection('projectLiveConfig').doc('2568').get()).data();
    if(!config || !/^project-live\/sources\/[a-f0-9]{64}\.json$/.test(config.sourceObject) || !/^[a-f0-9]{64}$/.test(config.sourceObjectSha256))throw Error('Project source configuration unavailable');
    let source=sourceCache.get(config.sourceObjectSha256);
    if(!source){
      const [bytes]=await bucket.file(config.sourceObject).download();
      if(sha256(bytes)!==config.sourceObjectSha256)throw Error('Source object integrity mismatch');
      source=JSON.parse(bytes);if(!isDeepStrictEqual(acceptBaseline(source.candidate),source.acceptance))throw Error('Source approval mismatch');
      sourceCache.clear();sourceCache.set(config.sourceObjectSha256,source);
    }
    const access = await readSystemAdminAccess(db, '');
    return {...structuredClone(source),users:{...access.actors,...config.users},datasetId:config.datasetId,recordSchemaVersion:config.recordSchemaVersion,db};
  };
  const saveBackup=async(bundle,kind='scheduled')=>{
    const validate=bundle.format==='SGCU-record-backup'?validateRecordBackup:validateLiveBackup;
    const p=validate(bundle),object=`project-live/backups/${p.datasetId}/${kind}-${randomUUID()}.json`;
    const file=bucket.file(object);
    await file.save(JSON.stringify(bundle),{resumable:false,preconditionOpts:{ifGenerationMatch:0},metadata:{contentType:'application/json',cacheControl:'private, no-store'}});
    const [bytes]=await file.download(),disk=JSON.parse(bytes);validate(disk);
    if(disk.checksum!==bundle.checksum)throw Error('Offsite backup changed after upload');
    const status={object,backupAt:p.createdAt,datasetId:p.datasetId,auditCount:p.auditOrder?.length??p.audit.length,checksum:bundle.checksum,verified:true,failed:false};
    await db.collection('projectBackupStatus').doc('2568').set(status);
    return status;
  };
  return {db,auth,loadOptions,saveBackup};
}
