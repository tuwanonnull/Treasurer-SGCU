import assert from 'node:assert/strict';
import test from 'node:test';
import { manageSystemAdmins, INITIAL_ADMIN_EMAIL } from '../system-admin.js';
function fixture() {
  const users = {
    primary: { uid:'primary', email:INITIAL_ADMIN_EMAIL, emailVerified:true },
    backup: { uid:'backup', email:'backup@example.com', emailVerified:true },
    head: { uid:'head', email:'head@student.chula.ac.th', emailVerified:true }
  };
  const records = new Map(); let sequence = 0, queue = Promise.resolve();
  const snapshot = key => ({ exists:records.has(key), data:()=>structuredClone(records.get(key)) });
  const db = {
    collection: collection => ({ doc: (id = String(++sequence)) => ({ key:`${collection}/${id}`, get:async()=>snapshot(`${collection}/${id}`) }) }),
    runTransaction: callback => {
      // Serialize transactions to model contention on the shared membership document.
      const result = queue.then(async () => {
        const writes = []; let writing = false;
        const result = await callback({
          get:async ref=>{ assert.equal(writing,false,'Firestore reads must precede writes'); return snapshot(ref.key); },
          set:(ref,value,options)=>{writing=true;writes.push(()=>records.set(ref.key,options?.merge?{...records.get(ref.key),...value}:value));},
          create:(ref,value)=>{writing=true;writes.push(()=>{assert.equal(records.has(ref.key),false);records.set(ref.key,value);});}
        });
        writes.forEach(write=>write()); return result;
      });
      queue = result.catch(()=>{}); return result;
    }
  };
  const auth = {
    verifyIdToken:async (id, revoked)=>{assert.equal(revoked,true);const user=users[id];if(!user)throw Error();return {uid:user.uid,email:user.email,email_verified:user.emailVerified};},
    getUser:async uid=>users[uid],
    getUserByEmail:async email=>{const user=Object.values(users).find(u=>u.email===email);if(!user)throw Object.assign(Error(),{code:'auth/user-not-found'});return user;}
  };
  return { users,records,call:(uid,input)=>manageSystemAdmins(`Bearer ${uid}`,input,{auth,db,timestamp:()=>123}) };
}
test('only verified initial account can initialize; reads do not initialize',async()=>{
  const f=fixture();assert.deepEqual(await f.call('primary',{action:'list'}),{initialized:false,members:[]});assert.equal(f.records.size,0);
  await assert.rejects(f.call('head',{action:'initialize'}),{status:403});
  f.users.primary.emailVerified=false;await assert.rejects(f.call('primary',{action:'initialize'}),{status:403});
  f.users.primary.emailVerified=true;await f.call('primary',{action:'initialize'});
  await assert.rejects(f.call('primary',{action:'initialize'}),{status:409});
  assert.equal(f.records.get(`staffProfiles/${INITIAL_ADMIN_EMAIL}`).systemPosition.id,'system-admin');
});
test('head cannot grant; invalid or unverified target cannot receive role',async()=>{
  const f=fixture();await f.call('primary',{action:'initialize'});
  await assert.rejects(f.call('head',{action:'grant',email:f.users.backup.email}),{status:403});
  await assert.rejects(f.call('primary',{action:'grant',email:'missing@example.com'}),{status:400});
  f.users.backup.emailVerified=false;await assert.rejects(f.call('primary',{action:'grant',email:f.users.backup.email}),{status:400});
  assert.equal(f.records.get('systemAccess/administrators').members.length,1);
});
test('last admin protected; grant/revoke preserve annual positions and audit atomically',async()=>{
  const f=fixture();await f.call('primary',{action:'initialize'});
  await assert.rejects(f.call('primary',{action:'revoke',email:INITIAL_ADMIN_EMAIL}),{status:409});
  const key=`staffProfiles/${f.users.backup.email}`;
  f.records.set(key,{positions:[{name:'เหรัญญิก',academicYear:'2568'}]});
  await f.call('primary',{action:'grant',email:f.users.backup.email});
  await assert.rejects(f.call('primary',{action:'grant',email:f.users.backup.email}),{status:409});
  await f.call('backup',{action:'revoke',email:INITIAL_ADMIN_EMAIL});
  await assert.rejects(f.call('primary',{action:'list'}),{status:403});
  assert.deepEqual(f.records.get(key).positions,[{name:'เหรัญญิก',academicYear:'2568'}]);
  assert.equal([...f.records.keys()].filter(key=>key.startsWith('systemAdminAudit/')).length,3);
});
test('concurrent self-removals cannot remove both administrators',async()=>{
  const f=fixture();await f.call('primary',{action:'initialize'});await f.call('primary',{action:'grant',email:f.users.backup.email});
  const results=await Promise.allSettled([
    f.call('primary',{action:'revoke',email:INITIAL_ADMIN_EMAIL}),f.call('backup',{action:'revoke',email:f.users.backup.email})
  ]);
  assert.equal(results.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(f.records.get('systemAccess/administrators').members.length,1);
});
test('revoking a deleted Auth account remains possible',async()=>{
  const f=fixture();await f.call('primary',{action:'initialize'});await f.call('primary',{action:'grant',email:f.users.backup.email});
  const email=f.users.backup.email;delete f.users.backup;
  await f.call('primary',{action:'revoke',email});
  assert.equal(f.records.get(`staffProfiles/${email}`).systemPosition,null);
});

test('missing registry after migration does not restore bootstrap privilege', async () => {
 const f=fixture();await f.call('primary',{action:'initialize'});
 f.records.delete('systemAccess/administrators');
 await assert.rejects(f.call('primary',{action:'initialize'}),{status:403});
});
