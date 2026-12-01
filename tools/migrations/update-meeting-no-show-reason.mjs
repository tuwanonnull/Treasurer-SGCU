import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const project = 'departmentwebsite-5aec1';
const before = '[NO_SHOW] ไม่มาใช้ห้องตามเวลาจอง';
const after = '[NO_SHOW] ไม่พบการเข้าใช้ห้องตามวันและเวลาที่จอง';
const base = `projects/${project}/databases/(default)/documents`;
const args = process.argv.slice(2);
if (process.env.FIRESTORE_EMULATOR_HOST) throw Error('Unexpected emulator configuration');
const config = JSON.parse(await fs.readFile('.firebaserc', 'utf8'));
if (config.projects.default !== project) throw Error('Unexpected project');
const root = path.join(execFileSync('npm', ['root', '-g'], { encoding: 'utf8' }).trim(), 'firebase-tools/lib');
const require = createRequire(import.meta.url);
const { configstore } = require(path.join(root, 'configstore.js'));
await require(path.join(root, 'requireAuth.js')).requireAuth({project, user: configstore.get('user'), tokens: configstore.get('tokens')});
const { Client } = require(path.join(root, 'apiv2.js'));
const api = new Client({auth: true, apiVersion: 'v1', urlPrefix: 'https://firestore.googleapis.com'});
if (!args.includes('--apply')) {
  const response = await api.post(`${base}:runQuery`, {structuredQuery: {
    from: [{collectionId: 'meetingRoomBookings'}],
    where: {fieldFilter: {field: {fieldPath: 'rejectionReason'}, op: 'EQUAL', value: {stringValue: before}}}
  }}, {skipLog: {body: true, resBody: true}});
  const documents = response.body.flatMap(row => row.document ? [row.document] : []);
  const valid = documents.length === 3 && documents.every(doc => ['rejected','no_show'].includes(doc.fields.status?.stringValue));
  const directory = '.local/meeting-no-show-reason';
  await fs.mkdir(directory, {recursive: true, mode: 0o700});
  const backup = path.join(directory, `${Date.now()}.json`);
  await fs.writeFile(backup, JSON.stringify({project, before, after, documents}, null, 2), {mode: 0o600, flag: 'wx'});
  console.log(JSON.stringify({matched: documents.length, ready: valid, backup, records: documents.map(doc => ({id: doc.name.split('/').at(-1), status: doc.fields.status?.stringValue, date: doc.fields.date?.stringValue})), writesPerformed: 0}));
  if (!valid) process.exitCode = 2;
} else {
  const planPath = args[args.indexOf('--plan') + 1];
  if (!planPath || !path.resolve(planPath).startsWith(path.resolve('.local/meeting-no-show-reason') + path.sep)) throw Error('A reviewed local plan is required');
  const plan = JSON.parse(await fs.readFile(planPath, 'utf8'));
  if (plan.project !== project || plan.before !== before || plan.after !== after || plan.documents.length !== 3) throw Error('Plan mismatch');
  const writes = plan.documents.map(doc => {
    if (!doc.name.startsWith(`${base}/meetingRoomBookings/`) || doc.name.slice(`${base}/meetingRoomBookings/`.length).includes('/') || !doc.updateTime || doc.fields.rejectionReason?.stringValue !== before || !['rejected','no_show'].includes(doc.fields.status?.stringValue)) throw Error('Unexpected document');
    return {update: {name: doc.name, fields: {rejectionReason: {stringValue: after}}}, updateMask: {fieldPaths: ['rejectionReason']}, currentDocument: {updateTime: doc.updateTime}};
  });
  await api.post(`${base}:commit`, {writes}, {skipLog: {body: true, resBody: true}});
  const canonical = value => JSON.stringify(value, (_key, item) => item && typeof item === 'object' && !Array.isArray(item) ? Object.fromEntries(Object.entries(item).sort(([a],[b])=>a.localeCompare(b))) : item);
  for (const doc of plan.documents) {
    const result = await api.get(doc.name, {skipLog: {resBody: true}});
    const expected = {...doc.fields, rejectionReason: {stringValue: after}};
    if (canonical(result.body.fields) !== canonical(expected)) throw Error('Verification mismatch; inspect backup and live document');
  }
  console.log(JSON.stringify({updated: 3, verified: true, onlyFieldChanged: 'rejectionReason', backup: planPath}));
}
