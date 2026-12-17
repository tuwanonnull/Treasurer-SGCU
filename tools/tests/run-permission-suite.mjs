import {spawnSync} from 'node:child_process';
if(!/^127\.0\.0\.1:\d+$/.test(process.env.FIRESTORE_EMULATOR_HOST||'') || process.env.GCLOUD_PROJECT!=='demo-budget-meeting')throw Error('Dedicated local demo emulator required');
for(const [file,env] of [
 ['test-permission-matrix-rules.mjs',{}],
 ['test-permission-matrix-rules.mjs',{PERMISSION_LAYOUT:'legacy'}],
 ['test-booking-staff-permission-rules.mjs',{AUDIT_GROUPED:'1'}],
 ['test-booking-staff-permission-rules.mjs',{AUDIT_GROUPED:'1',STAFF_TEMPORARY:'1'}],
 ['test-application-permission-rules.mjs',{AUDIT_GROUPED:'1',AUDIT_TEMPORARY:'1'}],
 ['test-audit-atomic-rules.mjs',{AUDIT_GROUPED:'1',AUDIT_TEMPORARY:'1'}],
 ['test-borrow-temporary-rules.mjs',{}],
 ['test-auth-access-runtime.mjs',{}]
]) {
 const result=spawnSync(process.execPath,['tools/tests/'+file],{stdio:'inherit',env:{...process.env,...env}});
 if(result.status!==0)throw Error('Permission regression failed: '+file);
}
