const approvalDetailModalEl = document.getElementById('staffApprovalDetailModal');
const approvalDetailBodyEl = document.getElementById('staffApprovalDetailBody');
let currentApprovalDetailRequestKey = '';
const currentOrgRepresentativeAcademicYear = '2569';
const firestore = null;
const toSafeText = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const normalizeApplicationStatus = value => ['approved','rejected'].includes(value) ? value : 'pending';
const getOrgRepresentativeApplicant = item => item.applicant;
const getResolvedOrgRepresentativeOrganization = item => item.organization;
const sortOrgRepresentativeApplications = items => [...items];
const getMissingOrgRepresentativeRoles = items => ['ประธาน','รองประธาน','เลขา','เหรัญญิก'].filter(role => !items.some(item => item.representativeRole === role)).map(label => ({label}));
const readLoginProfiles = () => ({});
const normalizeAccountEmail = value => value.toLowerCase();
const deriveAcademicProfile = () => ({});
const getMeaningfulProfileValue = (...values) => values.find(Boolean) || '';
const formatDateTime = value => value || '-';
const escapeHtml = toSafeText;
// SHARED_EMPTY_STATE
const openDialog = modal => { modal.classList.add('show'); modal.setAttribute('aria-hidden','false'); };
const organization = { organizationName: 'ฝ่ายกิจกรรมนิสิต (ตัวอย่าง)', organizationType: 'องค์การบริหารสโมสรนิสิต' };
const applications = ['ประธาน','รองประธาน','เลขา','เหรัญญิก'].map((role, index) => ({
  id: `sample-${index}`, status: ['approved','pending','rejected','approved'][index], representativeRole: role,
  applicant: { displayName: ['ตัวอย่าง ใจดี','ทดสอบ พร้อมพัฒนา','สมมติ รักการเรียน','ตัวอย่าง ดูแลการเงิน'][index], email: `sample${index + 1}@student.example.com`, studentId: `669000000${index}`, faculty: 'คณะวิศวกรรมศาสตร์', year: '4', phone: '080-000-0000', lineId: `sample_${index + 1}` },
  organization, createdAt: '30 พ.ย. 2569 10:30', reviewedAt: index === 1 ? '' : '30 พ.ย. 2569 11:00', reviewedByEmail: index === 1 ? '' : 'reviewer@example.com', evidenceNote: 'ได้รับมอบหมายให้เป็นตัวแทนองค์กรประจำปีการศึกษา 2569', reviewedNote: index === 2 ? 'โปรดตรวจสอบข้อมูลตำแหน่งและส่งคำขอใหม่' : ''
}));
const currentOrgRepresentativeOrganizations = [{ key:'sample', orgName: organization.organizationName, orgType: organization.organizationType, applications, approved: applications.filter(item => item.status === 'approved') }];
// PRODUCTION_RENDERERS
let selectedId = sessionStorage.getItem('representativePreviewSelected') || applications[0].id;
const scenario = document.getElementById('previewScenario');
scenario.value = sessionStorage.getItem('representativePreviewScenario') || 'populated';
function render() {
  const entry = currentOrgRepresentativeOrganizations[0];
  entry.applications = scenario.value === 'empty' ? [] : scenario.value === 'missing'
    ? [{...applications[0], applicant: {displayName: 'ตัวอย่าง ข้อมูลไม่ครบ'}, evidenceNote: '', reviewedNote: '', reviewedByEmail: '', reviewedAt: ''}]
    : applications;
  entry.approved = entry.applications.filter(item => item.status === 'approved');
  openOrgRepresentativeOrganizationModal('sample', selectedId);
}
scenario.onchange = () => { sessionStorage.setItem('representativePreviewScenario', scenario.value); render(); };
const theme = document.getElementById('previewTheme');
theme.value = sessionStorage.getItem('representativePreviewTheme') || 'light';
document.documentElement.dataset.theme = theme.value;
theme.onchange = () => { document.documentElement.dataset.theme = theme.value; sessionStorage.setItem('representativePreviewTheme', theme.value); };
approvalDetailBodyEl.addEventListener('click', event => {
  const person = event.target.closest('[data-role="select-org-representative"]');
  if (person) { selectedId = person.dataset.orgRepresentativeId; sessionStorage.setItem('representativePreviewSelected', selectedId); render(); }
});
approvalDetailBodyEl.addEventListener('change', event => {
  if (event.target.matches('[data-role="org-representative-status-select"]')) {
    const value = event.target.value;
    if (value !== 'remove') applications.find(item => item.id === selectedId).status = value;
    render();
  }
});
document.getElementById('staffApprovalDetailClose').onclick = () => { approvalDetailModalEl.classList.remove('show'); approvalDetailModalEl.setAttribute('aria-hidden','true'); };
document.getElementById('previewOpen').onclick = render;
render();
let revision;
setInterval(async () => {
  try {
    const response = await fetch('/version');
    if (!response.ok) throw new Error('Unavailable');
    const next = await response.text();
    if (revision && revision !== next) location.reload();
    revision = next;
  } catch { document.getElementById('previewSync').textContent = 'ขาดการเชื่อมต่อกับหน้าเทส'; }
}, 1500);

new ResizeObserver(([entry]) => {
  document.documentElement.style.setProperty('--preview-toolbar-height', `${entry.target.getBoundingClientRect().height}px`);
}).observe(document.querySelector('.preview-toolbar'));
