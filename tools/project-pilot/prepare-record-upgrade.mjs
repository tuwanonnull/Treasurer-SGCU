// Read-only preparation. Outputs private files; never activates a dataset or grants access.
import {readFile,mkdtemp,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {validateLiveBackup} from '../../functions/project-live/live-store.mjs';
import {prepareRecordUpgrade} from '../../functions/project-live/record-upgrade.mjs';
const [backupPath,fieldsPath,registryPath]=process.argv.slice(2);
if(!backupPath||!fieldsPath||!registryPath)throw Error('Usage: node prepare-record-upgrade.mjs legacy-backup.json source-fields.json registry.json (read-only; outputs /tmp). source-fields.json: {PROJECT68:id:{column:value,...,legacyFollowups:[{column,value}]}}. registry.json: {users:{uid:{id,role,name}},assignments:{projectId:assistantUid}}. Dates must be ISO Gregorian; money comes from latest backup.');
const [backupBytes,fieldBytes,registryBytes]=await Promise.all([backupPath,fieldsPath,registryPath].map(path=>readFile(path))),backup=JSON.parse(backupBytes),legacy=validateLiveBackup(backup),source=JSON.parse(fieldBytes),registry=JSON.parse(registryBytes),users=registry.users;
const {bundle,review}=prepareRecordUpgrade(backup,source,registry),records=bundle.payload.records;
const hash=bytes=>createHash('sha256').update(bytes).digest('hex'),directory=await mkdtemp(join(tmpdir(),'sgcu-record-upgrade-'));
const manifest={schemaVersion:2,active:false,writesPerformed:false,projectCount:records.length,legacyChecksum:backup.checksum,metadataSha256:hash(fieldBytes),registrySha256:hash(registryBytes),formulaChanges:[],auditCount:review.auditCount,unassignedProjects:records.filter(p=>!p.assigneeUid).map(p=>p.id),preparedAt:new Date().toISOString()};
await writeFile(join(directory,'candidate-backup.json'),JSON.stringify(bundle),{mode:0o600});
await writeFile(join(directory,'records.json'),JSON.stringify({records,users,sourceChecksum:backup.checksum}),{mode:0o600});await writeFile(join(directory,'review.json'),JSON.stringify(manifest,null,2),{mode:0o600});await writeFile(join(directory,'legacy-backup.json'),backupBytes,{mode:0o600});console.log(JSON.stringify({directory,projectCount:records.length,formulaChangeCount:0,active:false,writesPerformed:false}));
