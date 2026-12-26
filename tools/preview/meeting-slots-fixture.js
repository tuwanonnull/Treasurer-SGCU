// Local preview only. All subscriptions receive in-memory records.
(() => {
  const scenario = new URLSearchParams(location.search).get('scenario');
  const multipleRooms = scenario === 'multiple-rooms';
  const manage = scenario === 'manage' && location.pathname === '/';
  const day = new Date();
  day.setDate(day.getDate() + (manage ? 3 : 1));
  if (day.getDay() === 0) day.setDate(day.getDate() + 1);
  const date = [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
  const records = {
    meetingRooms: [{id: 'a', name: 'ห้องประชุม A'}, {id: 'b', name: 'ห้องประชุม B'}],
    meetingRoomBookings: [['00:00','09:00'], ['10:00','10:30'], ['11:30','13:00'], ['15:00','15:30'], ['16:30','17:00'], ['18:00','23:59']].map(([startTime,endTime], i) => ({
      id: String(i), roomId: 'a', roomName: 'ห้องประชุม A', date, startTime, endTime, status: 'approved', purpose: 'ประชุมตัวอย่าง'
    })),
    meetingRoomHolidays: []
  };
  records.meetingRoomBookings.push({
    id: 'b-morning', roomId: 'b', roomName: 'ห้องประชุม B', date, startTime: '10:00', endTime: '11:00',
    status: 'approved', purpose: 'เตรียมกิจกรรม'
  });
  if (multipleRooms) {
    records.meetingRooms.push({id: 'c', name: 'ห้องประชุม C'}, {id: 'd', name: 'ห้องประชุม D'});
    for (const [roomId, startTime] of [['a', '13:00'], ['d', '13:30']]) {
      records.meetingRoomBookings.push({
        id: roomId + '-afternoon', roomId, roomName: 'ห้องประชุม ' + roomId.toUpperCase(),
        date, startTime, endTime: '14:00', status: 'approved', purpose: 'ประชุมตัวอย่าง'
      });
    }
  }
  const owner = 'requester@example.test';
  if (manage) {
    window.sgcuAuth = {auth: {currentUser: {email: owner, uid: 'preview-requester'}}};
    for (const [id, roomId, startTime, endTime, purpose] of [
      ['edit', 'a', '13:00', '14:00', 'ทดลองแก้ไขคำขอ'],
      ['cancel', 'b', '15:00', '16:00', 'ทดลองขอยกเลิก']
    ]) {
      records.meetingRoomBookings.push({
        id, roomId, roomName: 'ห้องประชุม ' + roomId.toUpperCase(), date, startTime, endTime,
        startAt: new Date(date + 'T' + startTime).toISOString(), endAt: new Date(date + 'T' + endTime).toISOString(),
        requester: 'ผู้จองตัวอย่าง', requesterEmail: owner, purpose, status: 'approved'
      });
    }
  }

  const subscriptions = new Set();
  const snapshot = target => {
    const {key, filters = []} = typeof target === 'string' ? {key: target} : target;
    const items = (records[key] || []).filter(item => filters.every(({field, op, value}) => {
      if (op === '==') return item[field] === value;
      if (op === '>=') return item[field] >= value;
      if (op === '<=') return item[field] <= value;
      return false;
    }));
    return {docs: items.map(item => ({id: item.id, data: () => ({...item})}))};
  };
  const unsupportedWrite = () => { throw new Error('Preview uses in-memory sample data'); };
  window.sgcuFirestore = {
    db: {}, collection: (_, key) => key, query: (key, ...args) => ({key, filters: args.filter(Boolean)}),
    where: (field, op, value) => ({field, op, value}), orderBy() {},
    getDocs: async target => snapshot(target),
    doc: (_, key, id) => ({key, id}), serverTimestamp: () => new Date(),
    addDoc: unsupportedWrite, deleteDoc: unsupportedWrite, updateDoc: unsupportedWrite,
    onSnapshot(target, receive) {
      const notify = () => receive(snapshot(target));
      subscriptions.add(notify);
      queueMicrotask(() => { if (subscriptions.has(notify)) notify(); });
      return () => subscriptions.delete(notify);
    }
  };
  if (manage) {
    window.sgcuAuditLog = {async mutate({ref, action, data}) {
      const item = records.meetingRoomBookings.find(row => row.id === ref.id && row.requesterEmail === owner);
      if (ref.key !== 'meetingRoomBookings' || !item ||
          !['booking.reschedule_requested', 'booking.cancelled_by_requester'].includes(action)) unsupportedWrite();
      Object.assign(item, data);
      subscriptions.forEach(notify => notify());
    }};
  }
  addEventListener('load', () => {
    const formPanel = document.querySelector('.meeting-form-panel');
    if (!formPanel) {
      const jump = document.getElementById('meetingPublicCalendarDateJump') || document.getElementById('meetingStaffCalendarDateJump');
      jump.value = date;
      jump.dispatchEvent(new Event('change'));
      return;
    }
    document.getElementById('meetingRoomName').value = 'a';
    const field = document.getElementById('meetingDate');
    field.value = date;
    if (multipleRooms) {
      document.getElementById('meetingStartTime').value = '13:00';
      document.getElementById('meetingEndTime').value = '14:00';
      document.getElementById('meetingPurpose').value = 'ประชุมเตรียมกิจกรรม';
    }
    field.dispatchEvent(new Event('change'));
    document.getElementById('meetingRoomBookingForm').addEventListener('submit', event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      document.getElementById('meetingBookingMessage').textContent = 'ทดสอบส่งคำขอแล้ว · ข้อมูลจำลอง';
    }, true);
  });
})();
