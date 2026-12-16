import test from 'node:test';
import assert from 'node:assert/strict';
import {COLUMNS,parseCSV,extractImportRows,importDate} from '../../web/js/features/project/project-import-file.mjs';
const values=['0001','ชื่อ, โครงการ','https://example.com','ชมรม','กีฬา','','อนุมัติโครงการ','สามัญ','1','2','16/12/2569','2026-12-31','กองทุน','1,250.50'];
test('CSV handles BOM, quotes, newlines and rejects malformed quoting',()=>{
 assert.deepEqual(parseCSV('\uFEFFB,C\r\n"001","หนึ่ง,\nสอง"\r\n'),[['B','C'],['001','หนึ่ง,\nสอง']]);assert.throws(()=>parseCSV('"unclosed'));assert.throws(()=>parseCSV('"x"bad'));
});
test('full sheet and B–O-only exports produce the same fields and preserve code zeros',()=>{
 const a=extractImportRows([COLUMNS,values]),b=extractImportRows([['A',...COLUMNS],['1',...values]]);assert.deepEqual(a,b);assert.equal(a.rows[0].fields.B,'0001');assert.equal(a.rows[0].fields.O,'1250.50');assert.equal(a.rows[0].fields.L,'2026-12-16');
});
test('missing separator, shifted headers and too many rows cannot silently import',()=>{
 assert.throws(()=>extractImportRows([COLUMNS.filter(c=>c!=='G'),values]));const shifted=[...COLUMNS];shifted[13]='P';assert.throws(()=>extractImportRows([shifted,values]));
 const bad=[...values];bad[5]='data';assert.equal(extractImportRows([COLUMNS,bad]).errors[0].column,'G');
 assert.throws(()=>extractImportRows([COLUMNS,...Array.from({length:101},()=>values)]));
});
test('Thai, ISO and Excel dates are normalized; nonexistent dates are rejected',()=>{
 assert.equal(importDate('16/12/2569'),'2026-12-16');assert.equal(importDate('2569-12-16'),'2026-12-16');assert.equal(importDate('1'),'1900-01-01');assert.equal(importDate('61'),'1900-03-01');assert.equal(importDate('1',true),'1904-01-02');assert.throws(()=>importDate('60'));assert.throws(()=>importDate('31/02/2569'));
});
