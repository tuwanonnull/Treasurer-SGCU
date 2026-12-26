import http from 'node:http';
import {readFile} from 'node:fs/promises';

const read = path => readFile(new URL('../../' + path, import.meta.url));
const assets = new Map([
  ['/theme.css', ['dist/css/components/theme-preview.css', 'text/css']],
  ['/style.css', ['dist/css/style.css', 'text/css']],
  ['/confirmation.css', ['dist/css/components/delete-confirmation.css', 'text/css']],
  ['/dialog.js', ['dist/js/core/app.dialog.js', 'text/javascript']],
  ['/helpers.js', ['dist/js/core/app.helpers.js', 'text/javascript']],
  ['/public-calendar.js', ['dist/js/features/booking/app.meeting-room-calendar-public.js', 'text/javascript']],
  ['/staff.js', ['dist/js/features/booking/app.meeting-room-staff.js', 'text/javascript']],
  ['/booking.js', ['dist/js/features/booking/app.meeting-room-booking.js', 'text/javascript']],
  ['/fixture.js', ['tools/preview/meeting-slots-fixture.js', 'text/javascript']],
]);

for (const weight of [0, 1, 2]) {
  const path = '/fonts/table-preview/font-' + weight + '.ttf';
  assets.set(path, ['dist' + path, 'font/ttf']);
}

const server = http.createServer(async (request, response) => {
  response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src data:; font-src 'self'; connect-src 'none'; form-action 'none'; base-uri 'none'");
  response.setHeader('Cache-Control', 'no-store');
  try {
    const path = new URL(request.url, 'http://localhost').pathname;
    if (!['GET', 'HEAD'].includes(request.method)) { response.writeHead(405).end(); return; }
    if (assets.has(path)) {
      const [file, type] = assets.get(path);
      const body = await read(file);
      response.writeHead(200, {'Content-Type': type.startsWith('text/') ? type + '; charset=utf-8' : type}).end(body);
      return;
    }
    if (path === '/meeting-room-calendar.html') {
      const source = (await read('web/meeting-room-calendar.html')).toString();
      const body = source.slice(source.indexOf('<body>'), source.lastIndexOf('<script'))
        .replace('href="index.html"', 'href="/"').replace('กลับหน้าเว็บหลัก', 'กลับหน้าจองห้อง')
        .replace('ลิงก์สำหรับดูคิวห้องประชุมแบบเรียลไทม์ (เฉพาะการแสดงผล ไม่สามารถแก้ไขข้อมูล)', 'พรีวิวปฏิทินสาธารณะ · ข้อมูลจำลอง');
      response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}).end(`<!doctype html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ปฏิทินสาธารณะ · ข้อมูลจำลอง</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/theme.css"></head>
${body}<script src="/helpers.js"></script><script src="/fixture.js"></script><script src="/public-calendar.js"></script></body></html>`);
      return;
    }
    if (path === '/staff') {
      const staff = (await read('web/partials/meeting-room-staff.html')).toString()
        .replace('class="page-view"', 'class="page-view active"')
        .replaceAll('section-appear', 'section-appear section-visible')
        .replace('จัดการคำขอจองและตั้งค่าห้องประชุมในที่เดียว', 'พรีวิวสำหรับสตาฟ · ข้อมูลจำลอง');
      response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}).end(`<!doctype html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ปฏิทินสตาฟ · ข้อมูลจำลอง</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/theme.css"></head>
<body><main class="main">${staff}</main>${await read('web/partials/meeting-booking-dialogs.html')}
<script src="/helpers.js"></script><script src="/dialog.js"></script><script src="/fixture.js"></script><script src="/staff.js"></script></body></html>`);
      return;
    }
    if (path !== '/') { response.writeHead(404).end(); return; }
    const form = (await read('web/partials/meeting-room-booking.html')).toString()
      .replace('page-view meeting-room-page', 'page-view active meeting-room-page')
      .replaceAll('section-appear', 'section-appear section-visible')
      .replace('กรอกคำขอเพื่อจองห้องประชุม และติดตามสถานะอนุมัติจากทีม Staff', 'พรีวิวข้อมูลจำลอง · ทดลองเลือกห้องและเวลาได้');
    response.writeHead(200, {'Content-Type': 'text/html; charset=utf-8'}).end(`<!doctype html>
<html lang="th"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>ทดลองเลือกเวลาจองห้อง</title><link rel="stylesheet" href="/style.css"><link rel="stylesheet" href="/theme.css"><link rel="stylesheet" href="/confirmation.css">
<style>
main { max-width: 1180px; margin: auto; padding: clamp(14px, 3vw, 40px); }
#meetingRoomBookingForm .meeting-slot-picker { margin-block: 2px 16px; }
@media (min-width: 841px) {
  #meetingRoomCalendar.meeting-week-matrix { min-width: 0; grid-template-columns: minmax(102px, 1.15fr) repeat(7, minmax(0, 1fr)); }
}
</style></head>
<body><main>${form}</main>${await read('web/partials/meeting-booking-dialogs.html')}<script src="/dialog.js"></script><script src="/helpers.js"></script><script src="/fixture.js"></script><script src="/booking.js"></script></body></html>`);
  } catch {
    response.writeHead(500).end('Preview assets unavailable. Run npm run build.');
  }
});
server.listen(Number(process.env.PORT || 4191), '127.0.0.1', () => console.log('Meeting slot preview: http://127.0.0.1:' + server.address().port + '/'));
