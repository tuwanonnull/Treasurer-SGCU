import test from 'node:test';
import assert from 'node:assert/strict';
import {calculateMoney} from './finance.mjs';
import {seedRecord,calculateRecord,previewRecord,applyRecord,validateRecordState} from './record-model.mjs';
import {validateRecordBackup} from './record-store.mjs';
import {createHash} from 'node:crypto';
const users={head:{id:'head',role:'head',name:'Head'}};
function source(overrides={}){const p={id:'PROJECT68:test',year:2568,code:'TEST',name:'Project',organization:'Org',organizationGroup:'Group',money:{O:100000,V:null,AJ:null},statuses:{H:'อนุมัติโครงการ',Q:'',Y:'',AZ:'',BA:''},formulaInputs:{version:1,advanceRate:'80',hasLoanDocument:false,transferDirection:''},...overrides};p.money=calculateMoney(p);return p;}
test('imported records preserve blanks and all original financial branches',()=>{
 for(const approved of [true,false])for(const hasLoanDocument of [true,false])for(const rate of ['80','50.125',null])for(const Y of ['','โครงการรับเงินแล้ว','ผู้ช่วยตรวจสอบ'])for(const AJ of [null,0,50000]){
  const p=source({money:{O:100000,V:null,AJ},statuses:{H:approved?'อนุมัติโครงการ':'',Q:'',Y,AZ:'',BA:''},formulaInputs:{version:1,hasLoanDocument,advanceRate:rate,transferDirection:''}});
  // The display field can be rounded while the original formula retains its exact rate.
  const record=seedRecord(p,{AD:rate===null?'':String(Math.round(Number(rate)*100)/100),Z:'original'},users);
  assert.deepEqual(calculateRecord(record.fields,undefined,record.financeBasis).money,p.money);validateRecordState(record,users);
 }
});
test('editing imported inputs recalculates with original rules and survives backup validation',()=>{
 const p=source({money:{O:100000,V:20000,AJ:40000},statuses:{H:'อนุมัติโครงการ',Q:'กระบวนการโอนงบประมาณมีผลบังคับใช้',Y:'โครงการรับเงินแล้ว',AZ:'',BA:''},formulaInputs:{version:1,hasLoanDocument:false,advanceRate:'80',transferDirection:'ลด'}});
 const record=seedRecord(p,{},users),preview=previewRecord(record,users.head,{O:'2000',AD:'50'},users);
 const expected=calculateMoney({...p,formulaInputs:{...p.formulaInputs,advanceRate:'50'}},{...p.money,O:200000});assert.deepEqual(preview.after,expected);
 const next=applyRecord(record,preview,users.head),payload={datasetId:'year2568-test',createdAt:new Date().toISOString(),users,records:[next],requests:[],followups:[],audit:[]};
 const bundle={format:'SGCU-record-backup',version:2,payload,checksum:createHash('sha256').update(JSON.stringify(payload)).digest('hex')};assert.equal(validateRecordBackup(bundle).records[0].financeBasis.version,1);
 const invalid=structuredClone(record);invalid.financeBasis.hasLoanDocument='true';assert.throws(()=>validateRecordState(invalid,users));
});

test('explicit rate edits replace the imported precision basis',()=>{
 const p=source({formulaInputs:{version:1,hasLoanDocument:false,advanceRate:'50.125',transferDirection:''}}),record=seedRecord(p,{AD:'50.13'},users);
 const changed=applyRecord(record,previewRecord(record,users.head,{AD:'60'},users),users.head);
 const back=previewRecord(changed,users.head,{AD:'50.13'},users);
 assert.equal(back.after.AE,50130);assert.equal(changed.financeBasis.advanceRate,'60.00');
});
