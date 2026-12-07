import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('../../web/js/features/budget/app.budget-staff.js',import.meta.url),'utf8');
const fn=source.slice(source.indexOf('  const saveDeadline ='),source.indexOf('  const getRowsForBudgetRound'));
for(const deny of [false,true]){
 let sent,filled=0,nativeWrites=0;const messages=[];
 const round={id:'old',year:'2568',roundNo:'1',deadline:'2026-12-31',deadlineTime:'23:59',budgetCeiling:100,budgetGroupCeilings:{}};
 const context=vm.createContext({
 getFirestore:()=>({db:{},doc(){},setDoc(){nativeWrites++},serverTimestamp(){}}),
 roundYearInputEl:{value:'2568'},roundNoInputEl:{value:'1'},deadlineInputEl:{value:'2026-12-31'},deadlineTimeInputEl:{value:'23:59'},ceilingInputEl:{value:'200',focus(){}},
 normalizeAcademicYearText:String,normalizeRoundName:String,buildBudgetRoundId:(y,r)=>y+'-'+r,toDateOnlyText:String,toTimeOnlyText:String,readMoneyInput:Number,
 getCurrentBudgetAcademicYear:()=> '2569',getNonCurrentBudgetRounds:()=>[round],
 editingBudgetRoundId:'old',editingBudgetRoundSnapshot:round,budgetActiveRounds:[round,{...round,id:'new',year:'2569'}],
 readBudgetGroupCeilingsFromInputs:()=>({ok:true,value:{}}),validateBudgetGroupCeilingTotal:()=>({ok:true}),
 deadlineSaveBtnEl:{disabled:false},roundAddBtnEl:{disabled:false},actionMessageEl:{},setMessage:(el,message)=>messages.push(message),
 mutateBudgetRoundOnServer:async input=>{sent=input;if(deny)throw Error('ไม่มีสิทธิ์จัดการรอบของปีนี้');return {round:input.round,syncedRequestCount:0}},
 fillRoundSettings:()=>filled++,updateSummary(){},syncRoundStatus(){}
 });
 await vm.runInContext(fn+'\nsaveDeadline();',context);
 assert.equal(sent.round.year,'2568');assert.equal(sent.expectedRound,round);assert.equal(nativeWrites,0);assert.equal(context.budgetActiveRounds.find(r=>r.id==='new').budgetCeiling,100);
 assert.equal(context.deadlineSaveBtnEl.disabled,false);assert.equal(context.roundAddBtnEl.disabled,false);
 assert.equal(filled,deny?0:1);assert.match(messages.at(-1),deny?/ไม่มีสิทธิ์/:/เรียบร้อย/);
 if(deny)assert.equal(context.budgetActiveRounds[0].budgetCeiling,100);
}
console.log('Budget round UI: old years retained, revision submitted, sibling year preserved, no native write/fake success fallback, controls restored passed.');
