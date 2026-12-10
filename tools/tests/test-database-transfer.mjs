import test from 'node:test';
import assert from 'node:assert/strict';
import {sealBackup,validateBackup,buildPlan,digest,fieldDigest,jsonText,validateFields} from '../migrations/typed-backup.mjs';
import {createClient} from '../migrations/firestore-transfer-rest.mjs';
const project='demo-database-transfer';
const fields={large:{integerValue:'9223372036854775807'},small:{integerValue:'-9223372036854775808'},time:{timestampValue:'2026-12-10T00:00:00.123456789Z'},bytes:{bytesValue:'AAH/'},geo:{geoPointValue:{latitude:13.7,longitude:100.5}},nested:{mapValue:{fields:{list:{arrayValue:{values:[{doubleValue:'NaN'},{doubleValue:'Infinity'},{nullValue:null},{booleanValue:false}]}}}}}};
const doc=(p,f=fields)=>({path:p,fields:f,createTime:'2026-12-10T00:00:00Z',updateTime:'2026-12-10T00:00:00Z'});
const backup=docs=>sealBackup({project,roots:[...new Set(docs.map(d=>d.path.split('/')[0]))],documents:docs,startedAt:'2026-12-10T00:00:00Z',finishedAt:'2026-12-10T00:00:00Z'});
test('typed backup preserves nanoseconds, int64 and special values after JSON roundtrip',()=>{
 const b=backup([doc('newsItems/a')]);assert.deepEqual(validateBackup(JSON.parse(JSON.stringify(b))),b);
 assert.equal(buildPlan(b,{targetProject:project}).payload.records[0].hash,fieldDigest(fields));
});
test('protobuf empty values and timestamp spellings compare equally; negative zero survives serialization',()=>{
 assert.equal(fieldDigest({a:{mapValue:{}},b:{arrayValue:{}},t:{timestampValue:'2026-12-10T00:00:00Z'}}),fieldDigest({a:{mapValue:{fields:{}}},b:{arrayValue:{values:[]}},t:{timestampValue:'2026-12-10T00:00:00.000000000Z'}}));
 const f={zero:{doubleValue:-0}};assert.equal(fieldDigest(f),fieldDigest(JSON.parse(jsonText(f))));assert.notEqual(fieldDigest(f),fieldDigest({zero:{doubleValue:0}}));
});
test('tampering, duplicate records and unsupported types are rejected',()=>{
 const b=backup([doc('newsItems/a')]);b.payload.documents[0].fields.large.integerValue='1';assert.throws(()=>validateBackup(b),/checksum/);
 assert.throws(()=>backup([doc('newsItems/a'),doc('newsItems/a')]),/Duplicate/);
 assert.throws(()=>validateFields({a:{futureValue:'x'}}),/Unsupported/);
 assert.throws(()=>validateFields({a:{integerValue:9223372036854775807}}),/int64/);
});
test('reference transforms are typed and cross-cohort IDs remain at their source',()=>{
 const name=p=>`projects/${project}/databases/(default)/documents/${p}`;
 const b=backup([doc('newsItems/a',{link:{referenceValue:name('downloadDocuments/b')},staff:{referenceValue:name('staffProfiles/u')},note:{stringValue:'staffProfiles/u'}}),doc('downloadDocuments/b'),doc('staffProfiles/u')]);
 const p=buildPlan(b,{targetProject:project,cohort:'content'});
 const actual=p.payload.records.find(r=>r.source==='newsItems/a').fields;
 assert.equal(actual.link.referenceValue,name('content/main/documents/b'));assert.equal(actual.staff.referenceValue,name('staffProfiles/u'));assert.equal(actual.note.stringValue,'staffProfiles/u');
});
test('cross-database and unknown descendant references fail before writing',()=>{
 const b=backup([doc('newsItems/a',{ref:{referenceValue:'projects/other-project/databases/(default)/documents/x/y'}})]);
 assert.throws(()=>buildPlan(b,{targetProject:project}),/Cross-database/);
 assert.throws(()=>buildPlan(backup([doc('newsItems/a/unknown/x')]),{targetProject:project}),/Unmapped/);
});
test('emulator boundary rejects production projects and nonloopback hosts',async()=>{
 await assert.rejects(createClient({project:'departmentwebsite-5aec1',emulator:'127.0.0.1:8298'}),/Emulator/);
 await assert.rejects(createClient({project,emulator:'example.com:8298'}),/Emulator/);
 assert.throws(()=>buildPlan(backup([doc('newsItems/a')]),{targetProject:'departmentwebsite-5aec1'}),/emulator-only/);
});
