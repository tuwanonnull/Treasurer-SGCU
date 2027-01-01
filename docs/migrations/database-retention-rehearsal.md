# Retention ของหมวดองค์กรระหว่างย้าย

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

ปรับ source ใน workspace ให้ retention รองรับคำขอตัวแทนที่ย้ายไป `organizations/main/representativeApplications` โดยยังใช้ policy ชื่อ `organizationRepresentativeApplications` และวันหมดอายุเดิม ไม่เปลี่ยนหรือเปิดโหมด retention ใน production

## พฤติกรรม

- ใช้ marker เดียวกับ backend ยื่นงบ: `system/migrations/layout/organizations` หากไม่มี marker ใช้ legacy; marker ผิดรูปแบบหรือ `writesPaused: true` ทำให้พักหมวดองค์กร
- sweep เลือกเพียง collection ที่ active และ `processRecord` อ่าน marker ซ้ำใน transaction ก่อนลบ จึงไม่ลบสำเนาที่ inactive
- หาก freeze หรือสลับ layout ระหว่าง sweep จะรายงาน `incomplete` และไม่เลื่อน cursor ผ่านหน้าที่พักไว้ หมวดอื่นยังดำเนินการตามนโยบายเดิม
- cursor ของงานตามกำหนดแยกตาม hash ของ collection path ไม่ใช้ cursor collection เดิมต่อในเส้นทางใหม่ และไม่แก้ cursor เก่าทิ้ง
- preview รับชื่อชนิดข้อมูลเดิมจาก UI แล้วอ่าน active path; token หน้าถัดไปผูกกับ path หากสลับ layout ต้องโหลด preview ใหม่
- คำสั่ง hold จาก UI เดิม (`organizationRepresentativeApplications/{id}`) หมายถึงรายการ active ของ ID นั้น โดย resolve ใน transaction; path แบบ grouped ใช้ได้เฉพาะเมื่อ grouped active ไม่เปิดรับ path อื่นในองค์กร
- audit เก็บชื่อชนิดข้อมูลเดิม ไม่ตีความว่าเป็น `organizations` ทั้งหมวด ส่วน record ID ยังคง hash ของ physical path เพื่อแยกหลักฐานแต่ละเส้นทาง

ต้องคง marker ที่ระบุ authority ไว้หลัง cutover การลบ marker จะกลับไปเลือก legacy ตามค่าเริ่มต้น ไม่ใช่วิธี rollback หลังมีงานใหม่ การเปลี่ยนนี้ยังไม่ใช่ retention adapter ของ services/projects/personnel/identity ที่จะย้ายภายหลัง

## ผลซ้อม

`test-organization-retention-rehearsal.mjs` ใช้ service จริงและ Admin SDK กับ Emulator โดยมี Auth จำลอง ผ่าน:

1. Preview ก่อน–หลังย้ายมี state, เหตุผล และ deleteAt ตรงกัน
2. ลบได้เฉพาะ active copy และรักษาสำเนาเก่าไว้
3. Hold จาก UI เดิมมีผลเฉพาะ active copy; hold และ preview ถูกปฏิเสธระหว่าง freeze
4. Freeze ระหว่าง sweep หลังเลือกเส้นทางแล้วทำให้หยุดก่อนลบ และ cursor ไม่เปลี่ยน
5. Cursor เก่าที่ตั้งเลยเอกสารปลายทางไม่ทำให้ข้ามข้อมูลใหม่; preview cursor ใช้ข้าม layout ไม่ได้
6. marker ผิดรูปแบบทำให้พักงาน; ไม่รับ hold path ที่อยู่นอก allowlist
7. audit การลบยังจำแนกเป็นคำขอตัวแทนองค์กร

ผลอยู่ที่ `.local/organization-rehearsal/retention-result.json` production writes 0 ชุดทดสอบ Functions ผ่าน 85 tests และข้าม 1 test ตามชุดเดิม การซ้อม freeze เป็นการแทรกเหตุการณ์หลัง transaction เลือกเส้นทาง ไม่ใช่การจำลองโหลดพร้อมกันทุกแบบ

ชุด regression `tools/retention/test-emulator.mjs` ผ่านบน Emulator ที่ใช้ rules รวมด้วย: authorization, renewal, grace period, mirrors, idempotence, holds, child collections, preview และ audit ใช้พอร์ต 8301 เพราะพอร์ตซ้อม retention เดิม 8297 มีงานอื่นใช้อยู่ ไม่ได้หยุดงานนั้น

```sh
node tools/migrations/prepare-organization-rehearsal.mjs --with-content
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-organization-retention --config config/firebase/migrations/firebase.combined-migration-test.json 'node tools/migrations/test-organization-retention-rehearsal.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-retention --config config/firebase/migrations/firebase.combined-migration-test.json 'node tools/retention/test-emulator.mjs'
```

ยังต้องตรวจสถานะ deploy ใหม่ก่อนย้ายจริง: inventory รอบก่อนยังไม่พบ config/Functions retention ใน production จึงห้ามถือว่าการแก้ source นี้เป็นการเปิดใช้งาน policy แล้ว
