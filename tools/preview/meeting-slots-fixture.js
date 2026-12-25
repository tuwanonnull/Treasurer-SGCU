// Local preview only. All subscriptions receive in-memory records.
(() => {
  const day = new Date();
  day.setDate(day.getDate() + 1);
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
  const snapshot = key => ({docs: (records[key] || []).map(item => ({id: item.id, data: () => item}))});
  const unsupportedWrite = () => { throw new Error('Preview uses in-memory sample data'); };
  window.sgcuFirestore = {
    db: {}, collection: (_, key) => key, query: key => key, where() {}, orderBy() {},
    getDocs: async key => snapshot(key),
    doc() {}, serverTimestamp() {}, addDoc: unsupportedWrite, deleteDoc: unsupportedWrite, updateDoc: unsupportedWrite,
    onSnapshot(key, receive) {
      let subscribed = true;
      queueMicrotask(() => {
        if (subscribed) receive(snapshot(key));
      });
      return () => { subscribed = false; };
    }
  };
  addEventListener('load', () => {
    const formPanel = document.querySelector('.meeting-form-panel');
    if (!formPanel) {
      const jump = document.getElementById('meetingPublicCalendarDateJump') || document.getElementById('meetingStaffCalendarDateJump');
      jump.value = date;
      jump.dispatchEvent(new Event('change'));
      return;
    }
    formPanel.before(document.getElementById('meetingRoomCalendarPanel'));
    document.getElementById('meetingRoomName').value = 'a';
    const field = document.getElementById('meetingDate');
    field.value = date;
    field.dispatchEvent(new Event('change'));
    document.getElementById('meetingRoomBookingForm').addEventListener('submit', event => {
      event.preventDefault();
      event.stopImmediatePropagation();
      document.getElementById('meetingBookingMessage').textContent = 'ทดสอบส่งคำขอแล้ว · ข้อมูลจำลอง';
    }, true);
  });
})();
