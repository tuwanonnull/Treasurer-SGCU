import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import test from "node:test";

const read = path => fs.readFileSync(new URL("../../web/js/" + path, import.meta.url), "utf8");
const context = vm.createContext({});
const sorting = read("features/project/app.sorting-auth.js");
const helpers = read("core/app.helpers.js");
for (const source of [
  read("core/app.student-id.js"),
  helpers.slice(helpers.indexOf("function parseProjectDate"), helpers.indexOf("function getCloseDurationDays")),
  sorting.slice(sorting.indexOf("function retentionPositionIsActive"), sorting.indexOf("function resolveStaffDivisionCodesYY")),
  sorting.slice(sorting.indexOf("function getProjectDaysToDeadline"), sorting.indexOf("function buildProjectOpsRows")),
  read("features/project/app.project-work.js")
]) vm.runInContext(source, context);

const reviewer = (nick, id) => ["", "นาย", "ก", "ข", nick, id];
const index = context.projectReviewerIndex([[], reviewer("หนึ่ง","123 45678 90"), reviewer("ซ้ำ","1111111111"), reviewer("ซ้ำ","2222222222")]);
const own = {email:"1234567890@student.chula.ac.th"};
const head = {...own, allProjectWork:true};
const project = {code:"SG-01", year:"2569", name:"ตัวอย่าง", closeChecker:"หนึ่ง", daysToDeadline:-2,
  advanceStatus:"ยังไม่เริ่มดำเนินการ", lastWorkDate:"01/01/2560", closeDueDate:"15/01/2560"};
test("CONTACT matches the signed-in local part and leaves ambiguous names unassigned", () => {
  assert.equal(index.get("หนึ่ง"),"1234567890");
  assert.equal(index.get("ซ้ำ"),"");
  for (const email of ["", "12345@x","alias+1234567890@x","other@example.com"]) {
    assert.equal(context.buildProjectWorkRows([project],index,{email}).length,0);
  }
  const nextYear = context.projectReviewerIndex([[],reviewer("หนึ่ง","2222222222")]);
  assert.equal(context.buildProjectWorkRows([{...project,year:"2570"}],nextYear,own).length,0);
});
test("each overdue project counts once and clears only after its final issue resolves", () => {
  const rows = context.buildProjectWorkRows([project,project],index,own);
  assert.equal(rows.length,1);
  assert.deepEqual(Array.from(rows[0].issues,i=>i.type),["advance","transfer","close"]);
  const resolved = {...project,daysToDeadline:0,advanceStatus:"จ่ายเงินแล้ว"};
  assert.deepEqual(Array.from(context.buildProjectWorkRows([resolved],index,own)[0].issues,i=>i.type),["close"]);
  assert.equal(context.buildProjectWorkRows([{...resolved,statusClose:"ส่งกิจการนิสิตเรียบร้อย"}],index,own).length,0);
});
test("unassigned and unmatched projects go to the two management positions", () => {
  for (const name of ["เหรัญญิก","เลขานุการฝ่ายเหรัญญิก"]) assert.ok(context.managesAllProjectWork({position:name}));
  assert.ok(context.managesAllProjectWork({positions:[{code:"SGCU69.10.00.03-001"}]}));
  for (const profile of [{position:"แอดมินระบบ",role:"0"}, {position:"ผู้ช่วยเหรัญญิก"},
    {position:"เหรัญญิก",positions:[{name:"เหรัญญิก",active:false}]}]) assert.equal(context.managesAllProjectWork(profile),false);
  const ambiguous = {...project,closeChecker:"ซ้ำ"};
  assert.equal(context.buildProjectWorkRows([ambiguous],index,own).length,0);
  for (const item of [ambiguous,project]) assert.equal(context.buildProjectWorkRows([item],index,head,new Set())[0].note,"ยังระบุผู้รับผิดชอบไม่ได้");
});
