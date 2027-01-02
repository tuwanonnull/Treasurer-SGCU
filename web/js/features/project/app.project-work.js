// The dashboard and staff queue use the same workbook identity and deadlines.
const projectSheetStatusInstructions = {
  advance: 'เปลี่ยนคอลัมน์ Y ในชีทหลักเป็น “สำรองจ่ายก่อน”',
  transfer: 'เปลี่ยนคอลัมน์ Q ในชีทหลักเป็น “ไม่เข้ากระบวนการโอนงบประมาณ”'
};

function projectStudentId(email) {
  return String(email || "").trim().match(/^(\d{10})@[^@\s]+$/)?.[1] || "";
}

function projectReviewerIndex(rows) {
  const index = new Map();
  for (const row of rows.slice(1)) {
    const id = normalizeStudentId(row[5]);
    const firstLast = [row[2], row[3]].filter(Boolean).join(" ");
    const aliases = [row[4], firstLast, [row[1], firstLast].filter(Boolean).join(" ")];
    for (const alias of new Set(aliases.map(normalizeProjectReviewer).filter(Boolean))) {
      // Keep an ambiguous name unresolved, even when a later row has a valid ID.
      index.set(alias, index.has(alias) ? "" : /^\d{10}$/.test(id) ? id : "");
    }
  }
  return index;
}

function normalizeProjectReviewer(name) {
  return String(name || "").normalize("NFC").replace(/[\s\u200B]+/g, "").trim();
}

function managesAllProjectWork(profile) {
  if (!profile || profile.retentionNoActivePositions) return false;
  const positions = profile.positions?.length ? profile.positions : [profile];
  return positions.some(position => Boolean(projectWorkManagementTitle(position)));
}

function projectWorkManagementTitle(position) {
  if (!retentionPositionIsActive(position)) return "";
  const title = String(position.name || position.position || "").trim();
  if (["เหรัญญิก", "เลขานุการฝ่ายเหรัญญิก"].includes(title)) return title;
  const code = String(position.code || position.positionCode || "");
  const match = code.match(/^SGCU\d{2}\.10\.00\.(01|03)-\d{3}$/i);
  const level = match?.[1] || (String(position.yy || position.divisionCodeYY) === "00"
    ? String(position.zz || position.levelCodeZZ) : "");
  return { "01":"เหรัญญิก", "03":"เลขานุการฝ่ายเหรัญญิก" }[level] || "";
}

function projectClosureDays(project, today = new Date()) {
  if (isProjectClosed(project) || isProjectTerminalWithoutClosure(project) ||
      String(project.statusMain || "").replace(/[\s\u200B]+/g, "").includes("ยกเลิกโครงการ")) return null;
  const dueDate = parseProjectDate(project.closeDueDateObj || project.closeDueDate);
  return dueDate ? Math.floor((today - dueDate) / 86400000) : null;
}

function buildProjectWorkRows(projects, reviewers, access, staffIds, viewerId = projectStudentId(access.email)) {
  const byCode = new Map();
  for (const project of projects) {
    const owner = reviewers.get(normalizeProjectReviewer(project.closeChecker));
    if (!access.allProjectWork && (!owner || owner !== viewerId)) continue;
    const closeDays = projectClosureDays(project);
    const issues = [
      {type:"advance", label:"อัปเดตสถานะเอกสารยืมรองจ่าย", instruction:projectSheetStatusInstructions.advance, days:getAdvanceCheckMeta(project)?.remainingDays},
      {type:"transfer", label:"อัปเดตสถานะเอกสารโอนงบประมาณ", instruction:projectSheetStatusInstructions.transfer, days:getTransferCheckMeta(project)?.remainingDays},
      {type:"close", label:"ติดตามการปิดโครงการ", days:closeDays > 0 ? -closeDays : null}
    ].filter(issue => issue.days < 0);
    if (!issues.length) continue;
    const code = project.code.trim();
    const id = JSON.stringify([project.year, code]);
    const row = byCode.get(id) || {
      id:"project-" + id, service:"project", mode:"staff", bucket:"action",
      year:project.year, requestNo:code, title:project.name, org:project.orgName || "—",
      status:"พ้นกำหนด", issues:[], note:""
    };
    if (!owner || (staffIds && !staffIds.has(owner))) row.note = "ยังระบุผู้รับผิดชอบไม่ได้";
    for (const issue of issues) {
      const existing = row.issues.find(item => item.type === issue.type);
      if (existing) existing.days = Math.min(existing.days, issue.days);
      else row.issues.push(issue);
    }
    byCode.set(id, row);
  }
  for (const row of byCode.values()) {
    row.due = Math.min(...row.issues.map(issue => issue.days));
  }
  return [...byCode.values()];
}
