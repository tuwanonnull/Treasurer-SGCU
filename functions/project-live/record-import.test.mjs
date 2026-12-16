import test from 'node:test';
import assert from 'node:assert/strict';
import {previewRecordImport,createImportedRecord} from './record-import.mjs';
import {calculateRecord} from './record-model.mjs';
const row=(B='new',fields={})=>({rowNumber:2,fields:{B,C:'ทดสอบ',O:'1250.50',...fields}});
test('valid 100-row import normalizes money, creates complete records and no unrequested loans',()=>{
 const result=previewRecordImport(Array.from({length:100},(_,i)=>({...row('P'+i),rowNumber:i+2})),[],'dataset');
 assert.equal(result.canImport,true);assert.equal(result.count,100);
 const record=createImportedRecord(result.rows[0].fields,{});assert.equal(record.fields.O,'1250.50');assert.equal(record.fields.V,'');assert.equal(record.assigneeUid,null);
 const money=calculateRecord(record.fields,new Date(),record.financeBasis).money;assert.equal(money.O,125050);assert.equal(money.AE,null);
});
test('duplicate codes in file and database are blocked case-insensitively',()=>{
 const result=previewRecordImport([row('Same'),{...row(' SAME '),rowNumber:3}],['same'],'dataset');assert.equal(result.canImport,false);assert.equal(result.errors.length,4);
});
test('validation reports row and field errors without accepting unsupported fields',()=>{
 const result=previewRecordImport([row('',{H:'invalid',O:'-1',L:'2025-02-29',D:'javascript:alert(1)'})],[],'dataset');assert.equal(result.canImport,false);assert.deepEqual(new Set(result.errors.map(e=>e.column)),new Set(['B','D','H','L','O']));
 assert.throws(()=>previewRecordImport([row('x',{AJ:'100'})],[],'d'));
 assert.throws(()=>previewRecordImport(Array.from({length:101},()=>row()),[],'d'));
});
test('review hash binds normalized content and dataset',()=>{
 const a=previewRecordImport([row()],[],'a');assert.notEqual(a.previewHash,previewRecordImport([row()],[],'b').previewHash);assert.notEqual(a.previewHash,previewRecordImport([row('changed')],[],'a').previewHash);
});
