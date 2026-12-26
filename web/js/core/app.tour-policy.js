/* Versioned, permission-filtered tour content. No application actions. */
(function (root) {
  const nav = (page, title, text) => ({ id: page, page, nav: true, title, text });
  const meeting = [
    ['calendar', '#meetingRoomCalendarPanel', 'ตรวจสอบตารางก่อนจอง', 'ดูรายการจองในวันที่ต้องการ เพื่อช่วยเลือกช่วงเวลาใช้ห้อง'],
    ['room', '#meetingRoomName', 'เลือกห้องและวันที่', 'เลือกห้องประชุมและวันที่ต้องการใช้งาน'],
    ['time', '#meetingStartTime', 'กำหนดช่วงเวลา', 'ระบุเวลาเริ่มและสิ้นสุด ระบบจะตรวจสอบเวลาทับซ้อนเมื่อส่งคำขอ'],
    ['purpose', '#meetingPurpose', 'ระบุรายละเอียดก่อนส่ง', 'กรอกหัวข้อประชุมหรือกิจกรรม ตรวจสอบข้อมูล แล้วกดส่งคำขอจองเพื่อรออนุมัติ'],
    ['requests', '#meetingMyRequestsPanel', 'ติดตามผลการจอง', 'ตรวจสอบสถานะและจัดการคำขอได้ที่นี่ การส่งคำขอยังไม่ถือว่าได้รับอนุมัติ']
  ].map(([id, selector, title, text]) => ({ id, selector, title, text, page: 'meeting-room-booking' }));
  const general = [
    nav('financial-docs', 'หาแบบฟอร์มได้ที่นี่', 'เลือก “แบบฟอร์มการเงิน” จากเมนูหลัก เพื่อค้นหาแบบฟอร์มและเอกสารที่ต้องใช้'),
    nav('project-status', 'ติดตามโครงการ', 'เลือก “สถานะโครงการ” จากเมนูหลัก หรือ “สถานะ” ที่แถบด้านล่างบนมือถือ เพื่อติดตามข้อมูลโครงการ'),
    nav('borrow-assets', 'ต้องการยืมพัสดุ เริ่มที่นี่', 'ไปที่ “ยื่นคำขอ → ยืม-คืนพัสดุ” เพื่อดูรายการพัสดุ ส่งคำขอยืม และติดตามผล'),
    nav('meeting-room-booking', 'วางแผนใช้ห้องประชุม', 'เปิด “จองห้องประชุม” จากแถบด้านล่างบนมือถือ หรือ “ยื่นคำขอ → จองห้องประชุม” เพื่อตรวจสอบตาราง ส่งคำขอ และติดตามผล'),
    nav('budget-approval-request', 'ยื่นคำขอขององค์กร', 'คุณมีสิทธิ์ยื่นของบประมาณ ไปที่ “ยื่นคำขอ → ยื่นของบประมาณ” เพื่อกรอกคำขอและติดตามผล')
  ];
  const staffGroups = [
    ['overview', 'เข้าถึงงานโครงการและข้อมูล', ['dashboard-staff', 'project-live-staff']],
    ['requests', 'ตรวจสอบคำขอที่รับผิดชอบ', ['budget-approval-staff', 'borrow-assets-staff', 'meeting-room-staff']],
    ['users', 'จัดการผู้ใช้งานและสิทธิ์', ['staff-approval', 'org-representative-approval-staff', 'staff-directory-staff', 'staff-temporary-access-staff']],
    ['content', 'ดูแลข้อมูลบนเว็บไซต์', ['content-news-staff', 'content-documents-staff']],
    ['system', 'ตรวจระบบและการเข้าใช้งาน', ['visitor-stats-staff', 'system-data-staff', 'activity-log-staff', 'retention-admin-staff', 'system-admin-staff']],
    ['account-guide', 'เปิดคู่มือจากบัญชีของฉัน', ['treasurer-handover-staff']]
  ];
  const labels = {
    'system-admin-staff': 'จัดการผู้ดูแลระบบ', 'retention-admin-staff': 'จัดการระยะเก็บข้อมูล', 'dashboard-staff': 'ภาพรวมโครงการ', 'project-live-staff': 'จัดการโครงการ',
    'treasurer-handover-staff': 'คู่มือ เหรัญญิก อบจ.', 'system-data-staff': 'ตรวจความพร้อมของระบบ', 'activity-log-staff': 'ดูประวัติการทำรายการ', 'visitor-stats-staff': 'ดูสถิติการเข้าใช้งาน',
    'budget-approval-staff': 'คำของบประมาณ', 'borrow-assets-staff': 'ยืม-คืนพัสดุ',
    'meeting-room-staff': 'ห้องประชุม', 'staff-approval': 'จัดการสตาฟและคำขอ',
    'staff-directory-staff': 'จัดการทำเนียบรุ่น', 'staff-temporary-access-staff': 'อนุมัติสิทธิ์ชั่วคราว',
    'org-representative-approval-staff': 'จัดการตัวแทนและทะเบียนองค์กร', 'content-news-staff': 'จัดการประกาศ',
    'content-documents-staff': 'จัดการเอกสารการเงิน'
  };
  const groupPaths = { overview: 'โครงการ', requests: 'คำขอ', users: 'จัดการ → ผู้ใช้งานและสิทธิ์', system: 'จัดการ → ดูแลระบบ', content: 'จัดการ → เนื้อหาเว็บไซต์', 'account-guide': 'บัญชีของฉัน' };
  const managementGroups = new Set(['users', 'content', 'system']);
  const groupText = (id, pages) => `${managementGroups.has(id) ? 'หมวด “' + groupPaths[id].split(' → ')[1] + '” ในหน้านี้' : 'ไปที่ “' + groupPaths[id] + '”'} เมนูที่คุณใช้ได้: ${pages.map(page => labels[page]).join(' · ')}` + (id === 'system' && pages.includes('retention-admin-staff') ? ' · หน้า “การเก็บข้อมูล” แบ่งเป็นภาพรวม รายการข้อมูล และประวัติการลบ' : '');
  function buildMenus(account) {
    const allowed = new Set(account.pages || []);
    return {key: 'account_menus_v1', title: 'เมนูสำหรับบัญชีของคุณ', steps: [
      nav('account-work', 'งานและคำขอ', 'ไปที่ “บัญชีของฉัน → งานและคำขอ” เพื่อติดตามงาน คำขอ และประวัติรายการ'),
      nav('login', 'หน้าบัญชี', 'เปิดหน้าบัญชีจากเมนู “บัญชีของฉัน” เพื่อจัดการข้อมูล สิทธิ์การใช้งาน และการตั้งค่า')
    ].filter(step => allowed.has(step.page))};
  }
  function build(account, replay = false) {
    if (replay) {
      const normalPages = account.generalPages || account.pages;
      const normal = new Set(normalPages);
      const base = account.type === 'affairs' ? meeting : general;
      const steps = base.filter(s => normal.has(s.page)).map(s => ({ ...s, mode: 'normal' }));
      steps.push(...buildMenus({...account,pages:normalPages}).steps.map(s=>({...s,mode:'normal'})));
      if (account.staffApproved === true) {
        const staff = build({ ...account, mode: 'staff', pages: account.replayStaffPages || account.staffPages || account.pages });
        steps.push(...staff.steps.map(s => ({ ...s, mode: 'staff' })));
      }
      return { key: 'replay_v1', steps };
    }
    const allowed = new Set(account.pages);
    if (account.mode !== 'staff') {
      if (account.representativeApproved === true && account.type !== 'affairs') return {
        key: 'representative_v1', special: true,
        steps: general.filter(s => s.page === 'budget-approval-request' && allowed.has(s.page))
      };
      return {
        key: account.type === 'affairs' ? 'meeting_v1' : 'general_v1',
        steps: account.staffApproved === true && !replay ? [] :
          (account.type === 'affairs' ? meeting : general.filter(s => s.page !== 'budget-approval-request')).filter(s => allowed.has(s.page))
      };
    }
    if (account.staffApproved !== true) return { key: 'staff_v1', steps: [] };
    const steps = [{ id: 'mode', page: 'login', selector: '#staffModeToggle', mobileSelector: '[data-account-mobile-mode="login"]', title: 'ขณะนี้คุณอยู่ในโหมดสตาฟ', text: 'เมนูในโหมดนี้ใช้จัดการงานตามสิทธิ์ของคุณ สลับทั่วไป/สตาฟได้ที่หน้าบัญชีผู้ใช้' }];
    staffGroups.forEach(([id, title, pages]) => {
      const visible = pages.filter(p => allowed.has(p));
      if (visible.length) steps.push({ id: `${id}:${visible.join(',')}`,
        page: managementGroups.has(id) ? 'staff-manage' : visible[0], pageIds: visible,
        ...(managementGroups.has(id)
          ? { selector: `.staff-manage-group[data-tour-group="${id}"]` }
          : { nav: true, group: true }),
        title, text: groupText(id, visible) });
    });
    return { key: 'staff_v1', special: true, steps };
  }
  function pending(tour, record = {}, replay = false) {
    if (replay) return tour.steps;
    const seen = new Set(record.seen || []);
    return tour.steps.flatMap(step => {
      if (!step.pageIds) return seen.has(step.id) ? [] : [step];
      const pages = step.pageIds.filter(page => !seen.has(page));
      return pages.length ? [{ ...step, page: step.selector ? step.page : pages[0], pageIds: pages,
        text: groupText(step.id.split(':')[0], pages) }] : [];
    });
  }
  function eligible(record = {}, session, now = Date.now()) {
    return record.deferredSession !== session && !(record.deferUntil > now);
  }
  function timestamp(value) {
    if (typeof value?.toMillis === 'function') return value.toMillis();
    if (value && typeof value.seconds === 'number') return value.seconds * 1000;
    return typeof value === 'number' ? value : Date.parse(value || '') || 0;
  }
  function rolloutBaseline(account, rolloutAt) {
    const cutoff = timestamp(rolloutAt);
    if (!cutoff) return null;
    const existing = timestamp(account.user?.metadata?.creationTime) < cutoff;
    const seenByTour = {};
    if (existing) {
      seenByTour.general_v1 = general.filter(s => s.page !== 'budget-approval-request').map(s => s.id);
      seenByTour.meeting_v1 = meeting.map(s => s.id);
      if (account.representativeApproved && timestamp(account.representativeApprovedAt) < cutoff) {
        seenByTour.representative_v1 = ['budget-approval-request'];
      }
      if (account.staffApproved) {
        const oldPages = (account.staffPages || []).filter(page =>
          page !== 'login' && timestamp(account.staffPageApprovedAt?.[page]) < cutoff);
        seenByTour.staff_v1 = oldPages.length ? ['mode', ...oldPages] : [];
      }
    }
    return { existing, cutoff, seenByTour };
  }
  function recordFor(tour, records) {
    let record = records[tour.key] || {};
    // Retain completion from the earlier combined general/representative tour.
    if (!records[tour.key] && tour.key === 'representative_v1' && records.general_v1?.seen?.includes('budget-approval-request')) {
      record = { status: 'completed', seen: ['budget-approval-request'] };
    }
    return { ...record, seen: [...new Set([
      ...(record.seen || []), ...(records.rollout_v1?.seenByTour?.[tour.key] || [])
    ])] };
  }
  const seenIds = step => step.pageIds || [step.id];
  root.sgcuTourPolicy = { build, buildMenus, pending, eligible, seenIds, recordFor, rolloutBaseline, timestamp };
})(globalThis);
