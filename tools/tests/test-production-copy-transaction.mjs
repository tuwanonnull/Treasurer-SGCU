import test from 'node:test';
import assert from 'node:assert/strict';
import {transactionalCopyCommit} from '../migrations/transactional-copy-commit.mjs';
const operations=[{verify:'control',currentDocument:{updateTime:'v1'}},{verify:'source',currentDocument:{updateTime:'v2'}},{update:{name:'target',fields:{}},currentDocument:{exists:false}}];
test('transaction reads unordered source/control versions and submits only documented create writes',async()=>{
 const calls=[];
 await transactionalCopyCommit(async(method,body)=>{calls.push({method,body});if(method==='beginTransaction')return {transaction:'tx'};if(method==='batchGet')return [{found:{name:'source',updateTime:'v2'}},{found:{name:'control',updateTime:'v1'}}];return {};},operations);
 assert.deepEqual(calls.map(c=>c.method),['beginTransaction','batchGet','commit']);assert.deepEqual(calls[0].body,{options:{readWrite:{}}});assert.equal(calls[2].body.transaction,'tx');assert.deepEqual(calls[2].body.writes,[operations[2]]);
});
test('changed or missing reads roll back without submitting destination writes',async()=>{
 for(const rows of [[],[{found:{name:'control',updateTime:'changed'}},{found:{name:'source',updateTime:'v2'}}]]){
  const calls=[];await assert.rejects(transactionalCopyCommit(async method=>{calls.push(method);return method==='beginTransaction'?{transaction:'tx'}:method==='batchGet'?rows:{};},operations),/changed/);
  assert.deepEqual(calls,['beginTransaction','batchGet','rollback']);
 }
});
test('overwrites and deletes are rejected before opening a transaction',async()=>{
 let called=false;
 for(const write of [{delete:'target'},{update:{name:'target'},currentDocument:{exists:true}}])await assert.rejects(transactionalCopyCommit(async()=>{called=true;},[operations[0],write]),/Invalid/);
 assert.equal(called,false);
});
