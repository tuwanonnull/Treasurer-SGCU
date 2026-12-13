import assert from 'node:assert/strict';
import { readAccessRequestState, submitAccessRequest } from '../../web/js/integrations/app.auth-access-requests.js';
const user = { uid: 'guest', email: 'Guest@example.com', emailVerified: true };
let record = null, failed = false, writes = 0;
const snapshot = value => ({ exists: () => value !== null, data: () => value });
const read = async ref => { if (failed) throw Error('offline'); assert(ref.startsWith('authEmailAccess/')); return snapshot(record); };
const api = {
  doc: (_db, collection, id) => `${collection}/${id}`, getDocFromServer: read,
  isAllowedAuthEmail: email => email.endsWith('@chula.ac.th'),
  isTemporaryAuthAccessActive: data => data.active && data.endsAt > Date.now() && data.startsAt <= Date.now(),
  serverTimestamp: () => 'server',
  runTransaction: (_db, callback) => callback({ get: read, set: (_ref, data) => { record = { ...record, ...data }; writes++; } })
};
const fields = { name: ' Name ', organization: 'Org', reason: 'Work' };
assert.equal((await readAccessRequestState(api, {}, user)).status, 'new');
assert.equal((await submitAccessRequest(api, {}, user, fields)).status, 'pending');
assert.equal(record.email, 'guest@example.com');
assert.equal(record.name, 'Name');
await submitAccessRequest(api, {}, user, fields);
assert.equal(writes, 1);
record.status = 'rejected'; assert.equal((await readAccessRequestState(api, {}, user)).status, 'rejected');
record = null;
record = { active: true, startsAt: Date.now() - 10000, endsAt: Date.now() + 60000 };
assert.equal((await submitAccessRequest(api, {}, user, fields)).status, 'allowed');
assert.equal(writes, 1);
record.endsAt = Date.now() - 1;
assert.equal((await readAccessRequestState(api, {}, user)).status, 'expired');
failed = true;
await assert.rejects(readAccessRequestState(api, {}, user), /offline/);
await assert.rejects(submitAccessRequest(api, {}, user, fields), /offline/);
assert.equal(writes, 1);
assert.equal((await readAccessRequestState(api, {}, { ...user, email: 'member@chula.ac.th' })).status, 'allowed');
await assert.rejects(readAccessRequestState(api, {}, { ...user, emailVerified: false }));
await assert.rejects(submitAccessRequest(api, {}, user, { ...fields, reason: ' ' }));
console.log('Access request states: existing grants, expiry, duplicate prevention, verified identity, validation and read failures passed.');

failed = false;
for (const endsAt of [Date.now()-1000, new Date(Date.now()-1000), {seconds:Math.floor(Date.now()/1000)-1}, {toDate:()=>new Date(Date.now()-1000)}]) {
  record = {email:'guest@example.com',status:'approved',active:false,requestedAt:'previous-request',createdAt:'original',endsAt};
  assert.equal((await readAccessRequestState(api,{},user)).status,'expired');
  const before=writes;
  assert.equal((await submitAccessRequest(api,{},user,fields)).status,'pending');
  assert.equal(writes,before+1);
  assert.equal(record.active,false);
  assert.equal(record.createdAt,'original');
  assert.equal(record.requestedAt,'server');
  assert.equal(record.endsAt,endsAt,'applicant cannot extend the granted interval');
  await submitAccessRequest(api,{},user,fields);
  assert.equal(writes,before+1,'pending renewal cannot be submitted twice');
}
for(const status of ['pending','rejected']) {
 record={status,active:false,requestedAt:'old',endsAt:Date.now()-1000};
 const before=writes;
 assert.equal((await submitAccessRequest(api,{},user,fields)).status,status);
 assert.equal(writes,before);
}
record={status:'approved',active:false,requestedAt:'old',startsAt:Date.now()+1000,endsAt:Date.now()+60000};
assert.equal((await readAccessRequestState(api,{},user)).status,'approved');
record.endsAt='invalid';assert.equal((await readAccessRequestState(api,{},user)).status,'approved');
console.log('Expired access: reapplication after earlier approval, timestamp formats, unchanged interval, pending deduplication and rejected/future grants passed.');
