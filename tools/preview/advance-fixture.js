const pdfRootEl = document.getElementById('pdfRoot');
const orgFilters = [{ name: 'องค์การบริหารสโมสรนิสิต', accountNo: '000-000000-0' }, { name: 'ชมรมตัวอย่าง', accountNo: '000-000000-0' }];
const project = { code: 'TEST-ADVANCE', year: '2569', name: 'โครงการตัวอย่างยืมรองจ่าย', orgName: 'องค์การบริหารสโมสรนิสิต', orgGroup: 'องค์การบริหารสโมสรนิสิต', approveDate: '2026-11-01', lastWorkDate: '2026-12-01', evidenceDueDate: '2026-12-15', budget: 10000, advancePercent: 80, councilSessionText: '1/2569' };
globalThis.SGCU_APP_CONFIG = { documents: { signersByAcademicYear: { '2569': { treasurerName: 'เหรัญญิกตัวอย่าง', treasurerPhone: '0800000000', presidentName: 'ประธานตัวอย่าง', viceRectorName: 'ผู้อนุมัติตัวอย่าง', approvalMeetingBody: 'สภานิสิต' } } } };
function mountDemo() {
  const club = document.getElementById('demoOrg').value === 'club';
  project.orgName = club ? 'ชมรมตัวอย่าง' : 'องค์การบริหารสโมสรนิสิต';
  project.orgGroup = club ? 'ชมรมฝ่ายกีฬา' : 'องค์การบริหารสโมสรนิสิต';
  mountAdvanceLoanForm(document.getElementById('projectDocumentPanel'), project);
}
document.getElementById('demoOrg').onchange = mountDemo;
mountDemo();
document.getElementById('fillSample').onclick = () => {
  const form = document.querySelector('.project-document-form');
  const values = { name: 'นายตัวอย่าง ประธานโครงการ', phone: '0800000000', headName: 'ประธานชมรมตัวอย่าง', clubTreasurer: 'เหรัญญิกชมรมตัวอย่าง', advisor: 'อาจารย์ตัวอย่าง' };
  form.querySelectorAll('input').forEach(input => { input.value = values[input.name] || ''; });
  form.querySelector('input').dispatchEvent(new Event('input', { bubbles: true }));
};
document.getElementById('resetSample').onclick = mountDemo;
