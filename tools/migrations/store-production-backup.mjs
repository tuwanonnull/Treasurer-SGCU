// Create-only backup object in the existing private project bucket. No Firestore writes.
import {readFile,writeFile,realpath,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {validateBackup,digest} from './typed-backup.mjs';
const project='departmentwebsite-5aec1';
const bucket=`sgcu-project-private-${project}`;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
try {
 if (process.argv.length!==3 || process.env.FIRESTORE_EMULATOR_HOST) throw Error('arguments/environment');
 const base=await realpath('.local/database-transfer');
 const folder=await realpath(process.argv[2]);
 if(!folder.startsWith(base+path.sep))throw Error('private folder required');
 const readPrivate=async name=>{
  const file=await realpath(path.join(folder,name));
  if(path.dirname(file)!==folder || ((await stat(file)).mode&0o077))throw Error('private file required');
  return readFile(file);
 };
 const source=validateBackup(JSON.parse(await readPrivate('source.json')));
 const restore=JSON.parse(await readPrivate('restore-result.json'));
 const proof=JSON.parse(await readPrivate('bundle-proof.json'));
 const archive=await readPrivate('backup-bundle.tar.gz');
 let frozen=false;
 try {
  const snapshot=JSON.parse(await readPrivate('frozen-source.json'));
  if(snapshot.payload?.format!=='sgcu-frozen-source-v1'||snapshot.checksum!==digest(snapshot.payload)||snapshot.payload.backup.checksum!==source.checksum||proof.frozenSnapshotChecksum!==snapshot.checksum)throw Error('frozen proof mismatch');
  frozen=true;
 }catch(error){if(error.code!=='ENOENT')throw error;}
 if(source.payload.database!==`projects/${project}/databases/(default)` || restore.backupChecksum!==source.checksum || restore.restored!==source.payload.documents.length || restore.grouped!==restore.restored || restore.sourceUnchanged!==true || restore.typedContentVerified!==true || restore.productionWrites!==0 || proof.sourceChecksum!==source.checksum || proof.archiveSha256!==sha(archive) || proof.archiveVerified!==true)throw Error('backup proof mismatch');
 const root=fileURLToPath(new URL('../../',import.meta.url)).replace(/\/$/,'');
 if(JSON.parse(await readFile(path.join(root,'.firebaserc'),'utf8')).projects.default!==project)throw Error('project mismatch');
 const require=createRequire(new URL('../../functions/package.json',import.meta.url));
 const cli=require(path.join(process.env.FIREBASE_TOOLS_DIR||path.resolve(path.dirname(process.execPath),'../lib/node_modules/firebase-tools'),'lib/auth.js'));
 const account=cli.getProjectDefaultAccount(root);
 if(!account?.tokens?.refresh_token)throw Error('sign-in required');
 const token=(await cli.getAccessToken(account.tokens.refresh_token,['https://www.googleapis.com/auth/cloud-platform'])).access_token;
 const headers={Authorization:`Bearer ${token}`};
 const metadataUrl=`https://storage.googleapis.com/storage/v1/b/${bucket}`;
 const configResponse=await fetch(metadataUrl+'?fields=name,iamConfiguration,location',{headers,signal:AbortSignal.timeout(30000)});
 if(!configResponse.ok)throw Error('bucket unavailable');
 const config=await configResponse.json();
 if(config.name!==bucket || config.iamConfiguration?.publicAccessPrevention!=='enforced')throw Error('private bucket required');
 const object=`database-migration/backups/${proof.archiveSha256}.tar.gz`;
 const query=new URLSearchParams({uploadType:'media',ifGenerationMatch:'0',name:object});
 const upload=await fetch(`https://storage.googleapis.com/upload/storage/v1/b/${bucket}/o?${query}`,{method:'POST',headers:{...headers,'Content-Type':'application/gzip'},body:archive,signal:AbortSignal.timeout(120000)});
 if(!upload.ok && upload.status!==412)throw Error('create-only upload failed');
 const objectUrl=`${metadataUrl}/o/${encodeURIComponent(object)}`;
 const metadataResponse=await fetch(objectUrl,{headers,signal:AbortSignal.timeout(30000)});
 if(!metadataResponse.ok)throw Error('object unavailable');
 const metadata=await metadataResponse.json();
 if(metadata.bucket!==bucket || metadata.name!==object || !/^\d+$/.test(metadata.generation||''))throw Error('object identity mismatch');
 const downloaded=await fetch(objectUrl+'?'+new URLSearchParams({alt:'media',generation:metadata.generation}),{headers,signal:AbortSignal.timeout(120000)});
 if(!downloaded.ok)throw Error('readback failed');
 const bytes=Buffer.from(await downloaded.arrayBuffer());
 if(bytes.length!==archive.length || sha(bytes)!==proof.archiveSha256)throw Error('readback mismatch');
 const receipt={project,bucket,object,generation:metadata.generation,bytes:bytes.length,archiveSha256:proof.archiveSha256,sourceChecksum:source.checksum,
  downloadedAndVerified:true,privateBucket:true,existingObjectReused:upload.status===412,verifiedAt:new Date().toISOString(),
  scope:frozen?'Firestore frozen snapshot and restore evidence; excludes Auth and Storage bodies':'Firestore live-read export and rehearsal evidence; not a frozen snapshot, Auth export or Storage archive',frozenSnapshotVerified:frozen,firestoreWrites:0};
 await writeFile(path.join(folder,'off-device-backup.json'),JSON.stringify(receipt,null,2)+'\n',{mode:0o600,flag:'wx'});
 console.log(JSON.stringify({bucket,bytes:receipt.bytes,downloadedAndVerified:true,firestoreWrites:0,receipt:path.join(folder,'off-device-backup.json')}));
} catch {
 console.error('Backup upload/verification stopped; review private evidence, bucket access and credentials. No overwrite/delete or Firestore writes are supported.');process.exitCode=1;
}
