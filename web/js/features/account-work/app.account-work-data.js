/* Real data adapter. No write APIs, admin credentials, or persistent record cache. */
(() => {
 window.sgcuWorkLive = true;
 const $ = id => document.getElementById(id);
 $('work-panel').dataset.live = 'true';
 const definitions = [
  ['staff','staffApplications','staff-approval','applicantEmail'],
  ['budget','budgetApprovalRequests','budget-approval-staff','requester.accountEmail'],
  ['borrow','borrowAssetRequests','borrow-assets-staff','requesterEmail'],
  ['meeting','meetingRoomBookings','meeting-room-staff','requesterEmail'],
  ['temporary','authEmailAccess','staff-temporary-access-staff','email'],
  ['representative',(window.sgcuOrganizationLayout?.collection('organizationRepresentativeApplications') || 'organizationRepresentativeApplications'),'org-representative-approval-staff','applicantEmail']
 ];
 const queueStatuses = {temporary:['pending'],staff:['pending'],representative:['pending'],budget:['pending','reviewing'],borrow:['pending','approved','received'],meeting:['pending','cancel_requested','reschedule_requested']};
 const labels = {project:'โครงการ',staff:'สตาฟและคำขอ',budget:'งบประมาณ',borrow:'พัสดุ',meeting:'ห้องประชุม',temporary:'สิทธิ์ชั่วคราว',representative:'ตัวแทนองค์กร'};
 let staffProfile = null;
 let state = {}, signature = '', generation = 0, stops = [], results = new Map(), statuses = new Map(), roomNames = new Map(), meetingSnapshots = new Map(), adminSnapshots = new Map();
 window.sgcuWorkShell = { render(mode,role) {
  const toggle = document.querySelector('#work-panel .page-switch');
  toggle.hidden = role === 'user'; toggle.style.display = role === 'user' ? 'none' : 'inline-grid'; toggle.dataset.mode=mode;
  window.sgcuWorkPaintCounts?.(mode);
  toggle.querySelectorAll('[data-staff-mode]').forEach(b => { b.classList.toggle('is-active',b.dataset.staffMode===mode);b.setAttribute('aria-pressed',String(b.dataset.staffMode===mode)); });
 }};
 window.sgcuWorkAction = row => {
  if (!state.isAuthenticated || !row?.recordId || row.history) return null;
  const definition = definitions.find(([service]) => service === row.service);
  if (!definition) return null;
  if (row.mode === 'staff') {
   if (!allowedStaffService(row.service, definition[2]) || !canManageStaffData(row.service, row.accessData || {})) return null;
   return {page:definition[2], label:row.service === 'borrow' ? 'จัดการรายการยืม–คืน' : row.service === 'temporary' ? 'ตรวจสอบสิทธิ์' : 'ตรวจคำขอ'};
  }
  const pages = {budget:'budget-approval-request',borrow:'borrow-assets',meeting:'meeting-room-booking',temporary:'login'};
  const labels = {staff:'สตาฟและคำขอ',budget:'เปิดรายการงบประมาณ',borrow:'เปิดรายละเอียดการยืม',meeting:'เปิดรายละเอียดการจอง',temporary:'เปิดข้อมูลสิทธิ์ของฉัน'};
  return pages[row.service] ? {page:pages[row.service],label:labels[row.service]} : null;
 };
 window.sgcuWorkHistoryContext = () => ({
  state: {...state}, definitions: definitions.map(definition => [...definition]),
  allowedServices: definitions.filter(([service,,page]) => allowedStaffService(service,page)).map(([service]) => service),
  roomName: id => roomNames.get(id) || '',
  ownerEmail: service => service === 'budget' ? (window.sgcuNormalizeAccountEmail?.(state.email) || String(state.email || '').replace(/^(\d{10})@alumni\.chula\.ac\.th$/, '$1@student.chula.ac.th')) : state.email
 });
 function dateText(value) {
  if (!value) return '';
  const d = value.toDate?.() || (value.seconds ? new Date(value.seconds*1000) : new Date(value));
  return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString('th-TH',{timeZone:'Asia/Bangkok',day:'numeric',month:'short',year:'numeric'});
 }
 const isAdminService = service => ['temporary','representative','staff'].includes(service);
 const allowedStaffService = (service,page) => state.hasStaff && (!isAdminService(service) || state.isHeadStaff) && (state.allowedPages || []).includes(page);
 const millis = value => value?.toMillis?.() ?? (value?.seconds !== undefined ? value.seconds*1000 : value ? new Date(value).getTime() : NaN);
 const accessData = data => ({academicYear:data.academicYear,budgetRoundYear:data.budgetRoundYear,borrowProjectId:data.borrowProjectId,pickupDate:data.pickupDate});
 // Queue visibility follows write authority, including annual grants and expiry.
 function canManageStaffData(service, data) {
  if (window.sgcuSystemAdminAccess?.isAdmin(state.email)) return true;
  const p = staffProfile;
  const unexpired = value => value == null || millis(value) > Date.now();
  if (!p || p.active === false || p.disabled === true || p.retentionNoActivePositions || !unexpired(p.retentionAccessExpiresAt)) return false;
  if (service === 'meeting') return true;
  if (service === 'temporary') return state.isHeadStaff && unexpired(p.retentionHeadExpiresAt);
  let year = data.academicYear || '';
  const field = {budget:'budgetAcademicYears',borrow:'borrowAcademicYears',staff:'headAcademicYears',representative:'headAcademicYears'}[service];
  if (service === 'budget') {
   year = data.budgetRoundYear ?? data.academicYear ?? '';
   if (typeof year !== 'string' || !/^25\d{2}$/.test(year) || (data.academicYear ?? year) !== year) return false;
  }
  if (service === 'borrow' && !data.borrowProjectId) {
   const date = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data.pickupDate || '');
   if (!date || !Number.isFinite(Date.parse(data.pickupDate))) return false;
   year = String(Number(date[1]) + (Number(date[2]) >= 6 ? 543 : 542));
  }
  if (!year || !unexpired(p.retentionYearExpiry?.[field]?.[year])) return false;
  // Staff approval uses annual head positions on the server.
  if (service === 'staff' || (service === 'borrow' && !('borrowAcademicYears' in p) && !p.positions?.length)) {
   const positions = p.positions?.length ? p.positions : [{...p,name:p.position,code:p.positionCode}];
   return positions.some(position => {
    if (position.active === false || position.revoked || position.revokedAt || position.retentionSuspended || !unexpired(position.retentionExpiresAt)) return false;
    const code = /^SGCU(\d{2})\.10\.(\d{2})\.(\d{2})-\d{3,}$/.exec(position.code || position.positionCode || '');
    const codeYear = code ? '25' + code[1] : '';
    if (position.academicYear && codeYear && position.academicYear !== codeYear) return false;
    if ((position.academicYear || codeYear) !== year) return false;
    return code?.[2] === '00' && code?.[3] === '01' || ['หัวหน้าสตาฟ','เหรัญญิก'].includes(position.name || position.position) ||
     service === 'borrow' && position.allowedPages?.some(page => ['borrow-assets-staff','borrow-assets','ยืม-คืนพัสดุ'].includes(page));
   });
  }
  return Array.isArray(p[field]) && p[field].includes(year);
 }
 function nextStep(service,status,mode,data={}) {
  const wait='รอการดำเนินการจากผู้เกี่ยวข้อง';
  if(service==='budget') {
   if(status==='pending') return mode==='staff'?'รอพิจารณาคำขอ':wait;
   if(status==='reviewing') return mode==='staff'?'อยู่ระหว่างการพิจารณา':wait;
   if(status==='approved' && mode==='normal') {
    const raw=String(data.budgetRoundYear || data.academicYear || data.year || '').trim();
    const match=raw.match(/(?:25|20)\d{2}/);
    if(!match) return 'จัดแก้เอกสารตามมติที่ประชุม และตรวจสอบช่องทางส่งเอกสารของปีการศึกษานี้';
    const year=Number(match[0])<2400?String(Number(match[0])+543):match[0];
    const body=globalThis.SGCU_APP_CONFIG?.documents?.signersByAcademicYear?.[year]?.approvalMeetingBody || 'สภานิสิต';
    return body==='สภานิสิต'?'จัดแก้เอกสารตามมติที่ประชุม เตรียมเข้าที่ประชุมสภา':'จัดแก้เอกสารตามมติที่ประชุม เตรียมส่งเข้ากองกิจ';
   }
  }
  if(service==='borrow') {
   if(status==='pending') return mode==='staff'?'รอพิจารณาคำขอ':wait;
   if(status==='approved') return mode==='staff'?'รอส่งมอบพัสดุ':'รับพัสดุตามวันและเวลาที่กำหนด';
   if(status==='received') return mode==='staff'?'รอรับคืนพัสดุ':'คืนพัสดุตามวันและเวลาที่กำหนด';
  }
  if(service==='meeting') {
   if(status==='pending') return mode==='staff'?'รอพิจารณาคำขอ':wait;
   if(status==='approved' && mode==='normal') return 'เข้าใช้ห้องตามวันและเวลาที่ได้รับอนุมัติ';
   if(status==='cancel_requested') return mode==='staff'?'รอพิจารณาคำขอยกเลิก':wait;
   if(status==='reschedule_requested') return mode==='staff'?'รอพิจารณาคำขอเปลี่ยนแปลง':wait;
  }
  if(service==='temporary') {
   if(status==='รออนุมัติ') return mode==='staff'?'รอพิจารณาคำขอ':wait;
   if(status==='รอเริ่ม' && mode==='normal') return 'รอถึงกำหนดเริ่มใช้งานสิทธิ์';
   if(status==='ใช้งานได้' && mode==='normal') return 'ใช้งานได้ตามระยะเวลาที่ได้รับอนุมัติ';
   if(status==='ใกล้หมดอายุ') return mode==='staff'?'ตรวจสอบสิทธิ์ที่ใกล้หมดอายุ':'สิทธิ์กำลังจะหมดอายุ';
  }
  if(service==='staff' && status==='pending' && mode==='staff') return 'รอพิจารณาคำขอสมัครสตาฟ';
  if(service==='representative' && status==='pending' && mode==='staff') return 'รอพิจารณาคำขอเป็นตัวแทนองค์กร';
  return null;
 }
 function normalizeAdmin(service,doc,mode) {
  const d=doc.data(), status=String(d.status || '').trim().toLowerCase();
  let text={pending:'รออนุมัติ',approved:'อนุมัติแล้ว',rejected:'ไม่อนุมัติ'}[status] || 'ไม่ระบุสถานะ',bucket=status==='pending'?(mode==='staff'?'action':'waiting'):'done',due=null,tone=status==='rejected'?'rejected':status==='approved'?'approved':'pending';
  let deadline='ไม่ระบุกำหนดการ';
  if(service==='temporary') {
   const now=Date.now(),start=millis(d.startsAt),end=millis(d.endsAt);
   const expiring=!['pending','rejected'].includes(status) && d.active===true && start<=now && end>now && end<=now+7*86400000;
   if(mode==='staff' && status!=='pending') return null;
   if(!['pending','rejected'].includes(status)) {
    text=d.active!==true?'ปิดสิทธิ์':start>now?'รอเริ่ม':end<=now?'หมดอายุ':expiring?'ใกล้หมดอายุ':'ใช้งานได้';
    bucket=expiring?(mode==='staff'?'action':'ready'):text==='ใช้งานได้'?'ready':text==='รอเริ่ม'?'waiting':'done';
    tone=['ปิดสิทธิ์','หมดอายุ','ใกล้หมดอายุ'].includes(text)?'warning':text==='รอเริ่ม'?'pending':'approved';
    due=expiring?Math.ceil((end-now)/86400000):null;
   }
   deadline=Number.isFinite(end)?'สิ้นสุดสิทธิ์ '+dateText(d.endsAt):'ยังไม่กำหนดช่วงสิทธิ์';
  } else {
   if(service==='staff' ? d.requestType && d.requestType!=='staff_application' : d.requestType!=='organization_representative') return null;
   if(mode==='staff' && status!=='pending') return null;
  }
  const next=nextStep(service,service==='temporary'?text:status,mode,d);
  if(!next) return null;
  const org=String((service==='staff' ? d.requestedPosition : '') || d.organizationName || (typeof d.organization==='string'?d.organization:d.organization?.organizationName) || d.organization?.name || 'ไม่ระบุองค์กร');
  const person=String(d.name || d.applicant?.displayName || d.applicant?.name || d.requester?.displayName || d.applicantName || d.applicantEmail || d.email || 'ไม่ระบุผู้ยื่น');
  return {id:`${mode}-${service}-${encodeURIComponent(doc.id)}`,recordId:doc.id,requestNo:d.requestNo || '',mode,service,title:person,org,status:text,bucket,due,badgeTone:tone,deadline,
   next, note:d.staffNote || d.reviewReason || d.rejectionReason || '',
   steps:[d.createdAt || d.requestedAt?'ยื่นคำขอ · '+dateText(d.createdAt || d.requestedAt):null,text+(d.updatedAt?' · '+dateText(d.updatedAt):'')].filter(Boolean)};
 }
 function normalize(service,doc,mode) {
  if (mode === 'staff' && !canManageStaffData(service, doc.data())) return null;
  if(isAdminService(service)) {
   const row = normalizeAdmin(service,doc,mode);
   return row ? {...row, accessData: accessData(doc.data())} : null;
  }
  const d=doc.data(), status=String(d.status || 'unknown').trim().toLowerCase();
  if (['true','1','yes','y'].includes(String(d.isDeleted).toLowerCase())) return null;
  const statusNames={pending:'รอพิจารณา',reviewing:'กำลังตรวจสอบ',approved:'อนุมัติแล้ว',received:'รับพัสดุแล้ว',returned:'คืนเรียบร้อย',completed:'เสร็จสิ้น',rejected:'ไม่อนุมัติ',cancelled:'ยกเลิก',cancel_requested:'รอพิจารณายกเลิก',reschedule_requested:'รอพิจารณาเปลี่ยนเวลา'};
  const done=['returned','completed','rejected','cancelled','no_show'].includes(status);
  const staffAction=mode==='staff' && (['pending','reviewing','cancel_requested','reschedule_requested'].includes(status) || service==='borrow' && ['approved','received'].includes(status));
  let bucket=done?'done':staffAction?'action':service==='borrow' && mode==='normal' && ['approved','received'].includes(status)?'action':status==='approved'?'ready':'waiting';
  const date=service==='meeting'?d.date:service==='borrow'?(status==='received'?d.returnDate:d.pickupDate):null;
  const deadlineMs=date ? Date.parse(`${date}T${service==='meeting'?(d.endTime || '23:59'):'23:59'}:00+07:00`):NaN;
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Bangkok',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(service==='borrow' && status==='pending' && Date.parse(`${d.returnDate}T00:00:00+07:00`)<Date.parse(`${today}T00:00:00+07:00`)) return null;
  let due=Number.isFinite(deadlineMs)?Math.round((Date.parse(`${date}T00:00:00+07:00`)-Date.parse(`${today}T00:00:00+07:00`))/86400000):null;
  if(service==='meeting' && status==='approved' && deadlineMs<Date.now()) {bucket='done';due=null;}
  if(mode==='staff' && service==='meeting' && deadlineMs<Date.now()) return null;
  if(bucket==='done') return null;
  const next=nextStep(service,status,mode,d);
  if(!next) return null;
  if(service==='budget' && status==='approved') bucket='action';
  let org=d.organizationName || d.projectDept || d.organization || d.requester?.organizationName || (typeof d.requester==='string'?d.requester:'') || 'ไม่ระบุหน่วยงาน';
  if(service==='budget' && d.estimatedExpense!==undefined && Number.isFinite(Number(d.estimatedExpense))) org+=` · ${Number(d.estimatedExpense).toLocaleString('th-TH')} บาท`;
  const serviceStatus = service === 'budget' ? ({pending:'รออนุมัติ', reviewing:'กำลังพิจารณา', approved:'ผ่านที่ประชุมนายกหรืออนุกรรมการ', cancelled:'ยกเลิกหรือเลื่อนไปผ่านครั้งอื่น'})[status] : service === 'borrow' ? ({approved:'พร้อมรับพัสดุ', received:'รอคืนพัสดุ'})[status] : status === 'no_show' ? 'ไม่ได้เข้าใช้ห้อง' : status === 'rejected' && d.cancelledByRequester ? 'ยกเลิกแล้ว' : null;
  const displayStatus = serviceStatus || statusNames[status] || status;
  const badgeTone = status === 'rejected' && !d.cancelledByRequester ? 'rejected' : ['cancelled','no_show'].includes(status) || d.cancelledByRequester ? 'warning' : ['approved','returned','completed'].includes(status) ? 'approved' : status === 'reviewing' ? 'reviewing' : 'pending';
  const roomId = String(d.roomId || '').trim();
  const savedRoomName = String(d.roomName || '').trim();
  const roomName = roomNames.get(roomId) || (savedRoomName && savedRoomName !== roomId ? savedRoomName : 'ห้องประชุม (ไม่พบชื่อ)');
  const title=service==='meeting'?roomName:d.projectName || d.borrowProjectName || (d.assets || []).map(x=>x.name).filter(Boolean).join(', ');
  const updated=dateText(d.updatedAt),created=dateText(d.createdAt || d.createdDate);
  const steps=[created?'ยื่นคำขอ · '+created:null,`${displayStatus}${updated?' · '+updated:''}`].filter(Boolean);
  return {accessData:accessData(d),id:`${mode}-${service}-${encodeURIComponent(doc.id)}`,recordId:doc.id,requestNo:String(d.requestNo || d.projectCodeGenerated || d.bookingNo || '').trim(),purpose:service==='meeting'?String(d.purpose || d.projectName || '').trim():'',mode,service,badgeTone,organization:org.split(' · ')[0],title:title || 'รายการไม่ระบุชื่อ',org,status:bucket==='done' && status==='approved'?'สิ้นสุดเวลาจอง':displayStatus,bucket,due,
   deadline:date?`${dateText(date)}${service==='meeting'?' · '+(d.startTime || '—')+'–'+(d.endTime || '—')+' น.':''}`:updated?'อัปเดต '+updated:'ไม่ระบุกำหนดการ',
   next, note:service === 'meeting' ? String(d.staffNote || d.reviewReason || d.rejectionReason || '').replace(/^\s*\[NO_SHOW\]\s*/i, '').trim() : d.staffNote || d.reviewReason || d.rejectionReason || '',steps};
 }
 window.sgcuWorkPaintCounts = (mode = window.sgcuTourAccount?.().mode || 'normal') => {
  const data=[...results.values()].flat();
  const oppositeMode=mode==='staff'?'normal':'staff';
  const total=data.filter(row=>row.mode===oppositeMode && row.bucket==='action').length;
  for(const link of document.querySelectorAll('a[data-page="account-work"]')) {
   const group=link.closest('.nav-group, .mobile-menu-group');
   const toggle=group?.querySelector('.nav-group-toggle, summary');
   for(const target of [link,toggle].filter(Boolean)) {
    let badge=target.querySelector(':scope > .work-menu-count');
    if(!badge) {badge=document.createElement('span');badge.className='staff-menu-count work-menu-count';target.append(badge);}
    const label=`งานโหมด${oppositeMode==='staff'?'สตาฟ':'ทั่วไป'}ที่ต้องดำเนินการ ${total} รายการ`;
    badge.hidden=!total;badge.textContent=total>99?'99+':String(total);badge.setAttribute('aria-label',label);badge.title=label;
    target.classList.toggle('has-staff-menu-count',total>0);
   }
  }
 };
 // Project work is derived from each year's sheet, independently of dashboard filters.
 let projectAccessKey = "", projectRun = 0, projectBusy = false, projectUpdated = 0;
 let projectBooks = [], projectStaffIds = null, stopProjectRoster = null;
 const projectAllowed = () => state.isAuthenticated && allowedStaffService("project", "dashboard-staff");
 function publishProjectRows() {
  results.set("project:staff", projectBooks.flatMap(book =>
    buildProjectWorkRows(book.projects, book.reviewers, state, projectStaffIds)));
  publish();
 }
 async function refreshProjectBooks(force = false) {
  if (!projectAllowed() || projectBusy || (!force && Date.now() - projectUpdated < 300000)) return;
  const run = projectRun;
  projectBusy = true;
  if (!projectBooks.length) statuses.set("project:staff", "กำลังโหลด");
  publish();
  try {
   await window.sgcuRuntimeConfigReady;
   if (run !== projectRun) return;
   await window.sgcuFeatureLoader.ensureProjectWorkbook();
   const {books, missing} = await loadStaffProjectWorkbooks();
   if (run !== projectRun) return;
   projectBooks = books;
   projectUpdated = Date.now();
   statuses.set("project:staff", missing.length ? "โหลดข้อมูลไม่สำเร็จ ปี " + missing.join(", ") : "โหลดแล้ว");
   publishProjectRows();
  } catch {
   if (run !== projectRun) return;
   projectBooks = [];
   statuses.set("project:staff", "โหลดข้อมูลโครงการไม่สำเร็จ");
   publishProjectRows();
  } finally {
   if (run === projectRun) projectBusy = false;
  }
 }
 function syncProjectAccess() {
  const key = projectAllowed() ? JSON.stringify([state.email, !!state.allProjectWork]) : "";
  if (key === projectAccessKey && !(key && state.allProjectWork && window.sgcuFirestore?.db && !stopProjectRoster)) return;
  projectAccessKey = key;
  projectRun++;
  stopProjectRoster?.();
  stopProjectRoster = null;
  projectBooks = [];
  projectStaffIds = null;
  projectBusy = false;
  projectUpdated = 0;
  results.delete("project:staff");
  statuses.delete("project:staff");
  publish();
  if (!key) return;
  const run = projectRun;
  const f = window.sgcuFirestore;
  if (state.allProjectWork && f?.db) {
   const path = window.sgcuPeopleLayout?.collection("staffProfiles") || globalThis.SGCU_APP_CONFIG?.firestore?.collections?.staffProfiles || "staffProfiles";
   stopProjectRoster = f.onSnapshot(f.collection(f.db, path), snapshot => {
    if (run !== projectRun) return;
    projectStaffIds = new Set(snapshot.docs.filter(doc => !doc.data().retentionNoActivePositions)
      .map(doc => projectStudentId(doc.data().email || doc.id)).filter(Boolean));
    publishProjectRows();
   }, () => {
    if (run !== projectRun) return;
    projectStaffIds = null;
    publishProjectRows();
   });
  }
  void refreshProjectBooks();
 }
 window.addEventListener("sgcu:project-sheet-refreshed", () => { void refreshProjectBooks(true); });
 window.addEventListener("sgcu:page-active", event => {
  if (event.detail?.page === "account-work") void refreshProjectBooks();
 });
 window.setInterval?.(() => { if (!document.hidden) void refreshProjectBooks(); }, 60000);
 window.sgcuWorkLoading = (mode, service = 'all') => [...statuses].some(([key, value]) =>
  value === 'กำลังโหลด' && key.endsWith(':' + mode) && (service === 'all' || key === service + ':' + mode));
 function publish() {
  document.querySelectorAll('header a[data-page="login"]:not([data-visible="public-only"])').forEach(link => {link.textContent=state.isAuthenticated?'ข้อมูลบัญชี':'เข้าสู่ระบบ';});
  window.sgcuWorkAllowedServices = definitions.filter(([service, ,page]) => allowedStaffService(service,page)).map(([service]) => service);
  if (projectAllowed()) window.sgcuWorkAllowedServices.push("project");
  window.sgcuWork?.setLiveState([...results.values()].flat(),!!state.hasStaff && window.sgcuWorkAllowedServices.length > 0);
  window.sgcuWorkPaintCounts();
  // Include zeroes so errors, revoked grants and logout clear every navigation copy.
  const menuCounts = new Map(definitions.map(([service, ,page]) => [
   page, results.get(`${service}:staff`)?.length || 0
  ]));
  menuCounts.set("dashboard-staff", results.get("project:staff")?.length || 0);
  window.sgcuSetStaffMenuCounts?.(menuCounts);
  const messages=[...statuses].filter(([,value])=>value!=='โหลดแล้ว').map(([key,value])=>key==='rooms:catalog' ? `ทะเบียนห้อง: ${value}` : `${labels[key.split(':')[0]]} (${key.endsWith('staff')?'สตาฟ':'ของฉัน'}): ${value}`);
  $('live-work-status').textContent=state.isAuthenticated?messages.join(' · '):'เข้าสู่ระบบด้วยบัญชีของคุณเพื่อดูคำขอจริง';
  $('live-work-status').hidden = window.sgcuWork?.isHistory?.() || state.isAuthenticated && messages.length === 0;
  const empty=$('empty-state');
  empty.querySelector('h3').textContent=[...statuses.values()].some(s=>s==='กำลังโหลด')?'กำลังโหลดข้อมูลจริง…':'ไม่มีรายการที่แสดงได้';
  empty.querySelector('p').textContent='ตรวจตัวกรองและสถานะการโหลดด้านบน';
 }
 function sync(next) {
  state=next || {};
  const permitted=definitions.filter(([service,,page])=>allowedStaffService(service,page)).map(([service])=>service);
  const key=JSON.stringify([state.isAuthenticated,state.email,permitted]);
  if(key===signature) return;
  signature=key; const current=++generation;
  window.sgcuWorkHistory?.resetAccess();
  stops.forEach(stop=>stop());stops=[];staffProfile=null;results.clear();statuses.clear();roomNames.clear();meetingSnapshots.clear();adminSnapshots.clear();
  if(projectAllowed() && projectAccessKey === JSON.stringify([state.email, !!state.allProjectWork])) publishProjectRows();
  else publish();
  if(!state.isAuthenticated || !state.email) return;
  const f=window.sgcuPullRefresh?.store("account-work", window.sgcuFirestore) || window.sgcuFirestore;
  if(!f?.db) {
   signature='';
   $('live-work-status').hidden=false;
   $('live-work-status').textContent='ฐานข้อมูลยังไม่พร้อม หากรอนานกรุณารีเฟรชแล้วลองอีกครั้ง';
   return;
  }
  const collections=globalThis.SGCU_APP_CONFIG?.firestore?.collections || {};
  if (state.hasStaff) {
   try {
    stops.push(f.onSnapshot(f.doc(f.db, collections.staffProfiles || 'staffProfiles', state.email), snapshot => {
     if (current !== generation) return;
     staffProfile = snapshot.exists() ? snapshot.data() : null;
     refreshRows();
    }, () => {
     if (current !== generation) return;
     staffProfile = null;
     refreshRows();
    }));
   } catch { staffProfile = null; }
  }
  for(const [service,collection,page,ownerField] of definitions) {
   for(const mode of ['normal','staff']) {
    if(['representative','staff'].includes(service) && mode==='normal') continue;
    if(mode==='staff' && !allowedStaffService(service,page)) continue;
    const id=`${service}:${mode}`;statuses.set(id,'กำลังโหลด');
    const ownerEmail = service === 'budget' ? (window.sgcuNormalizeAccountEmail?.(state.email) || state.email.replace(/^(\d{10})@alumni\.chula\.ac\.th$/, '$1@student.chula.ac.th')) : state.email;
    const constraints=[];
    if(mode==='staff') {
     const active=queueStatuses[service];
     constraints.push(active.length===1 ? f.where('status','==',active[0]) : f.where('status','in',active));
    }
    const personalAccess=service==='temporary' && mode==='normal';
    if(mode==='normal' && !personalAccess) {
     const active=service==='borrow' ? queueStatuses.borrow : [...queueStatuses[service],'approved'];
     constraints.push(f.where(ownerField,'==',ownerEmail),f.where('status','in',active));
    }
    const path=collections[collection] || collection;
    const receive=docs=>{
     if(current!==generation)return;
     adminSnapshots.set(id,{service,mode,docs});
     if (service === 'meeting') meetingSnapshots.set(mode, docs);
     results.set(id,docs.map(doc=>normalize(service,doc,mode)).filter(Boolean));
     statuses.set(id,'โหลดแล้ว');publish();
    };
    const failed=(error={})=>{
     if(current!==generation)return;
     if(service==='meeting') meetingSnapshots.delete(mode);
     adminSnapshots.delete(id);results.delete(id);
     // Inaccessible staff request queues stay empty without a permission banner.
     if(mode==='staff' && error.code==='permission-denied') statuses.delete(id);
     else statuses.set(id,error.code==='permission-denied'?'ไม่มีสิทธิ์อ่านข้อมูล':'โหลดไม่สำเร็จ ('+(error.code || 'unknown')+')');
     publish();
    };
    try {
     if(personalAccess) {
      stops.push(f.onSnapshot(f.doc(f.db,path,state.email),snap=>receive(snap.exists()?[snap]:[]),failed));
     } else {
      const base=f.collection(f.db,path);
      stops.push(window.sgcuListenPages(f,base,300,receive,failed,{constraints}));
     }
    } catch(error) {failed(error);}
   }
  }
  try {
   stops.push(f.onSnapshot(f.collection(f.db,collections.meetingRooms || 'meetingRooms'), snapshot => {
    if(current!==generation) return;
    roomNames.clear();
    for(const doc of snapshot.docs) {
     const name=String(doc.data().name || '').trim();
     if(doc.id !== '__catalog' && name) roomNames.set(doc.id,name);
    }
    for(const [mode, docs] of meetingSnapshots) results.set(`meeting:${mode}`, docs.map(doc=>normalize('meeting',doc,mode)).filter(Boolean));
    statuses.delete('rooms:catalog');publish();
   }, () => {if(current!==generation)return;statuses.set('rooms:catalog','โหลดชื่อห้องไม่สำเร็จ ใช้ชื่อที่บันทึกในคำขอ');publish();}));
  } catch {statuses.set('rooms:catalog','โหลดชื่อห้องไม่สำเร็จ');}
  publish();
 }
 window.addEventListener('sgcu:staff-auth-updated',e=>{sync(e.detail);syncProjectAccess();refreshRows();});
 window.addEventListener('sgcu:system-admin-updated',refreshRows);
 window.addEventListener('sgcu:firestore-ready',()=>{if(state.isAuthenticated) {sync(state);syncProjectAccess();}});
 window.addEventListener('sgcu:auth-state',e=>{if(e.detail?.isAuthenticated===false){sync({});syncProjectAccess();}});
 function refreshRows() { if (!adminSnapshots.size) return; for (const [id,{service,mode,docs}] of adminSnapshots) results.set(id,docs.map(doc=>normalize(service,doc,mode)).filter(Boolean)); publish(); }
 window.setInterval?.(refreshRows,60000);
 Promise.resolve(window.sgcuRuntimeConfigReady).then(refreshRows).catch(()=>{});
 window.addEventListener('pagehide',()=>{
  projectAccessKey = ''; projectRun++; stopProjectRoster?.(); stopProjectRoster = null;
  generation++;signature='';
  stops.forEach(stop=>stop());stops=[];window.sgcuWorkHistory?.resetAccess();
 });
 window.addEventListener('pageshow',event=>{if(event.persisted) {sync(state);syncProjectAccess();}});
 document.addEventListener('DOMContentLoaded',()=>{
  publish();
  document.querySelector('#work-panel .page-title').textContent='งานและคำขอ';
 });
})();
