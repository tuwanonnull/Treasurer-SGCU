mountProjectDocuments(document.getElementById('projectDocumentPanel'), {
  code: 'TEST-001',
  approveDate: '2026-01-01',
  lastWorkDate: '2026-12-31',
  name: 'โครงการทดสอบเอกสาร',
  orgName: 'องค์การบริหารสโมสรนิสิต',
  orgGroup: 'องค์การบริหารสโมสรนิสิต'
});
document.querySelector('[data-receipt-type="voucher"]').click();
document.getElementById('fillSample').onclick = () => {
  const form = document.querySelector('.project-document-form:not([hidden])');
  if (!form) return;
  const values = { date: '2026-11-13', itemDate: '2026-11-13', person: 'นายตัวอย่าง ทดสอบ', payer: 'นางสาวตัวอย่าง ทดสอบ', place: 'ร้านค้าตัวอย่าง', house: '123', road: 'ถนนตัวอย่าง', subdistrict: 'แขวงตัวอย่าง', district: 'เขตตัวอย่าง', province: 'กรุงเทพมหานคร', phone: '0800000000', position: 'ผู้รับผิดชอบโครงการ', description: 'ค่าวัสดุสำหรับกิจกรรม (ข้อมูลสมมติ)', amount: '1250.50', note: 'ใช้ในกิจกรรมตัวอย่าง' };
  form.querySelectorAll('input').forEach(input => { if (Object.hasOwn(values, input.name)) input.value = values[input.name]; });
  form.querySelector('[name="amount"]').dispatchEvent(new Event('input', { bubbles: true }));
};
document.getElementById('resetSample').onclick = () => location.reload();
