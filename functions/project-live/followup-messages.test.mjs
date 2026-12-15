import test from 'node:test';
import assert from 'node:assert/strict';
import {followupMessages} from './followup-messages.mjs';
import {seedRecord,recordView,makeFollowup} from './record-model.mjs';
const fields={B:'SGCU68-001',C:'โครงการตัวอย่าง',E:'ชมรมตัวอย่าง',AZ:'รอส่งเอกสารปิดโครง',AQ:'2026-11-01'};
const get=(overrides={})=>followupMessages({fields,remainingDays:14,assistantName:'สมชาย',...overrides});
test('initial closure wording and paragraph breaks match the supplied formula',()=>{
 assert.equal(get().AP,'สวัสดีครับ/ค่ะ ผู้ประสานงาน ชมรมตัวอย่าง จากฝ่ายเหรัญญิก องค์การบริหารสโมสรนิสิตจุฬาฯ\n\nเนื่องจากท่านได้จัด SGCU68-001 โครงการตัวอย่าง เสร็จสิ้นเป็นที่เรียบร้อยแล้ว กรุณาจัดส่งเอกสารปิดโครงการ ณ โต๊ะเหรัญญิก ห้ององค์การบริหารสโมสรนิสิตจุฬาฯ ภายในกำหนด\n\nขอบคุณครับ/ค่ะ สมชาย (ผู้ช่วยเหรัญญิก)');
 assert.equal(get().AV,'');assert.match(get({closureFollowed:true}).AP,/ไปแล้วนั้น ปัจจุบันยังมิได้รับเอกสารดังกล่าว/);
 assert.equal(get({revisionFollowed:true}).AP,get().AP);
});
test('eligibility respects day boundary, overdue dates, closure status and revision date',()=>{
 assert.equal(get({remainingDays:15}).AP,'');assert.ok(get({remainingDays:14}).AP);assert.ok(get({remainingDays:-30}).AP);
 assert.equal(get({remainingDays:null}).AP,'');assert.equal(get({fields:{...fields,AZ:'ผ่านเหรัญญิก'}}).AP,'');
 for(const AZ of ['ส่งให้ชมรมกลับเพื่อแก้ไข','ชมรมรับเอกสารแก้ไข']){
  const first=get({fields:{...fields,AZ}}),repeat=get({fields:{...fields,AZ},revisionFollowed:true});
  assert.equal(first.AP,'');assert.match(first.AV,/ให้แก้ไขไปแล้วนั้น/);assert.match(repeat.AV,/ขออนุญาตติดตามเอกสารปิดโครงการ/);
  assert.equal(get({fields:{...fields,AZ,AQ:''}}).AV,'');assert.equal(get({fields:{...fields,AZ},remainingDays:15}).AV,'');
  assert.equal(get({fields:{...fields,AZ},closureFollowed:true}).AV,first.AV);
 }
});
test('record view resolves assistant names and distinguishes legacy and new followup kinds',()=>{
 const users={assistant:{id:'assistant',role:'assistant',name:'ชื่อผู้ช่วยจริง'}};
 const p=seedRecord({id:'PROJECT68:0',code:fields.B,name:fields.C,organization:fields.E,money:{O:0,V:0,AJ:0},statuses:{AZ:fields.AZ}},{M:'2026-11-01',AI:'assistant',AQ:'2026-11-02'},users);
 const now=new Date('2026-11-01T17:00:00Z');
 const view=recordView(p,users.assistant,users,now);assert.equal(view.derived.AW,13);assert.match(view.derived.AP,/ชื่อผู้ช่วยจริง \(ผู้ช่วยเหรัญญิก\)/);assert.doesNotMatch(view.derived.AP,/assistant/);
 const revision=makeFollowup(p,users.assistant,{kind:'revision',date:'2026-11-02',note:''},now);
 assert.equal(recordView(p,users.assistant,users,now,[revision]).derived.AP,view.derived.AP);
 const closure=makeFollowup(p,users.assistant,{kind:'closure',date:'2026-11-02',note:''},now);
 assert.match(recordView(p,users.assistant,users,now,[closure]).derived.AP,/ไปแล้วนั้น/);
 p.legacyFollowups=[{column:'AL',value:'TRUE'}];assert.match(recordView(p,users.assistant,users,now).derived.AP,/ไปแล้วนั้น/);
 p.fields.AZ='ชมรมรับเอกสารแก้ไข';p.legacyFollowups=[{column:'AR',value:'TRUE'}];assert.match(recordView(p,users.assistant,users,now).derived.AV,/อีกครั้ง/);
 p.fields.M='';assert.equal(recordView(p,users.assistant,users,now).derived.AV,'');
});
