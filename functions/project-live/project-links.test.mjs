import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProjectLinks} from './project-links.mjs';
import {seedRecord,previewRecord,applyRecord,validateRecordState} from './record-model.mjs';
const links=JSON.stringify([{type:'project',title:'โครงการฉบับอนุมัติ',url:'https://example.com/project'},{type:'date-change',title:'เปลี่ยนวันจัด',url:'https://example.com/date'},{type:'purchase-change',title:'',url:'https://example.com/purchase'},{type:'other',title:'เอกสารประกอบ',url:'https://example.com/other'}]);
test('legacy URLs and typed document links remain valid through save and backup validation',()=>{
 assert.equal(normalizeProjectLinks('https://example.com/old'),'https://example.com/old');
 assert.equal(normalizeProjectLinks(links),links);assert.equal(normalizeProjectLinks('[]'),'');
 const users={head:{id:'head',role:'head'},secretary:{id:'secretary',role:'secretary'}};
 const p=seedRecord({id:'PROJECT68:0',code:'TEST',name:'ทดสอบ',money:{O:100,V:0,AJ:0},statuses:{}},{D:'https://example.com/old'},users);
 assert.equal(previewRecord(p,users.secretary,{D:links},users).mode,'review');
 const result=previewRecord(p,users.head,{D:links},users),saved=applyRecord(p,result,users.head);assert.equal(saved.fields.D,links);validateRecordState(saved,users);
 assert.equal(previewRecord(saved,users.head,{D:''},users).fields.D,'');
});
test('reject invalid document URLs, types, extra fields, oversized or malformed lists',()=>{
 for(const url of ['javascript:alert(1)','data:text/html,hello','https://user:pass@example.com/','not a url',''])assert.throws(()=>normalizeProjectLinks(JSON.stringify([{type:'project',title:'',url}])));
 for(const value of ['[',JSON.stringify([{type:'unknown',title:'',url:'https://example.com'}]),JSON.stringify([{type:'project',title:'',url:'https://example.com',extra:true}]),JSON.stringify(Array.from({length:21},()=>({type:'other',title:'',url:'https://example.com'})))])assert.throws(()=>normalizeProjectLinks(value));
});
