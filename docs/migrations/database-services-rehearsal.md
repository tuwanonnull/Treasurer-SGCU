# การซ้อมหมวดบริการ

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

วันที่ 10 ธันวาคม 2569 — **ปิดกลุ่ม 2 ของขั้น 4 ตามเกณฑ์ Emulator แล้ว**: ยืม–คืนพัสดุ ห้องประชุม และงบประมาณ/การลงคะแนน ใช้ข้อมูลจำลองใน Emulator เท่านั้น ค่าเริ่มต้นเว็บไซต์ยังเป็น legacy ไม่มี deploy หรือ production writes

## เส้นทาง

| หมวด | collection ปลายทาง |
| --- | --- |
| ยืม–คืน | `services/borrowing/{projects,assets,requests,stockReservations,counters}` |
| ห้องประชุม | `services/rooms/{catalog,bookings,holidays}` |
| งบประมาณ | `services/budget/{requests,settings,meetings,polls}` |

ใต้ poll คง `voters`, `participation`, `ballots` เดิม รอบงบยังอยู่ใน settings ตามโมเดลปัจจุบัน ไม่แยกสร้าง rounds ซ้ำ

Client เลือกแต่ละหมวดด้วย `firestore.serviceLayouts` ตอนโหลดหน้า รวมหน้าลงคะแนนและปฏิทินที่เปิดแยก Backend อ่าน `system/migrations/layout/{borrowing,rooms,budget}` ใน transaction เดียวกับข้อมูล Missing marker ใช้ legacy; marker ผิดหรือ freeze ปฏิเสธการเขียน Generated rehearsal rules เปิดเพียง layout ที่ active และรักษาเงื่อนไขสิทธิ์เดิม Cache ห้องประชุมแยก key และ grouped layout ไม่ import localStorage เก่าอัตโนมัติ

## หลักฐานตรวจรับ

- ชุดเดิม 5 ชุดรันทั้ง legacy/grouped รวม 10 suites: สิทธิ์ข้ามปี/ถอนสิทธิ์ การยืม การยื่น–แก้ไข–ลบงบ การแก้รอบพร้อมกัน การเปลี่ยนชื่อ/ลบรอบแบบ atomic และการประชุม/ลงคะแนน ความลับบัตรและการกันโหวตซ้ำ
- Isolation/retention 150 checks: ทั้ง 12 roots ปิดเส้นทาง inactive/frozen, จอง→อนุมัติ→ขอเปลี่ยน→อนุมัติ→ยกเลิก, คนอื่นและผู้ขออนุมัติตัวเองถูกปฏิเสธ; ลบเฉพาะ active layout, hold ผ่าน API, poll children และประวัติที่พึ่งกัน, preview cursor ข้าม layout ถูกปฏิเสธ, freeze กลาง sweep ไม่ข้าม cursor
- Copy/restore: 12 roots + 3 poll children คง ID, int64, timestamp ระดับ nanosecond, หยุด/ทำต่อ, ทำซ้ำ, verify, ต้นฉบับไม่เปลี่ยน และ restore ไป demo database แยก
- Browser ใช้ built site + Firebase SDK จริง + Functions runtime ยื่นงบทาง HTTP จริง: สลับบัญชี/ตัวแทนไม่มีสิทธิ์, ยื่นยืมพร้อม counter, สตาฟอนุมัติ→รับของ→คืนของและตรวจ stock reservation 1→1→0, จองห้องและปฏิทินสาธารณะ, ประธานเปิดประชุม/รอบ, หน้าลงคะแนนแยก, กันโหวตซ้ำ, ปิดรอบและสรุปผล ตรวจว่า legacy roots ไม่มีรายการที่เพิ่งสร้าง
- Scheduled handler จริง: freeze ปฏิเสธการทำงาน, อนุมัติอัตโนมัติเฉพาะ active layout, สร้าง reminder event, เรียกซ้ำไม่สร้าง event ซ้ำ และกลับไปอ่าน legacy ได้; ไม่มี external push
- `npm run check` ผ่าน; Functions 88 ผ่าน/1 skip; typed mapping/backup 11 tests ผ่าน; mapping 80 กติกาครอบคลุม inventory เดิม 500 paths ไม่มีช่องว่าง

หลักฐาน browser อยู่ `.local/services-rehearsal/browser-result.json`; suite results อยู่ `.local/services-rehearsal/result.json` ไม่ส่งข้อมูลจำลองไป production

## Dependencies และขอบเขตที่ต้องรักษา

ทะเบียนพัสดุที่หน้าเว็บใช้งานอยู่ยังอ่าน CSV ตามระบบเดิม ชุด browser ใช้ CSV จำลองที่เสิร์ฟในเครื่อง; mapping ของ `borrowAssetCatalog` ครอบคลุมข้อมูล Firebase แต่ไม่ได้เปลี่ยนแหล่งทะเบียนพัสดุของผลิตภัณฑ์

`budgetRequestAudit` และ `budgetRoundAudit` มี writer ใน backend ปัจจุบัน เพิ่ม mapping เป็น `system/audit/budgetRequestEvents` และ `system/audit/budgetRoundEvents` สำหรับกลุ่ม 5 แล้ว ระหว่างซ้อม services ยังเขียน audit ที่เดิม เช่นเดียวกับ notification subscriptions/events และ staff authority; ห้ามลบ roots เหล่านี้เมื่อสลับ services

DocumentReference ภายใน cohort ถูกเปลี่ยนตาม mapping ส่วน reference ไป cohort อื่นยังชี้ต้นทางตามกติกา transfer เดิม ต้องตรวจ reference ทั้งชุดเมื่อสลับ/rollback ในกลุ่ม 6 ไม่ถือว่าคัดลอกทีละ cohort แล้วจะเปลี่ยน reference ข้ามหมวดให้เอง

การตรวจเวลาจองทับซ้อนของระบบเดิมเป็นการตรวจข้อมูลฝั่ง client ก่อน addDoc; การซ้อมนี้ไม่อ้างว่าเป็น server-side atomic slot lock การเปลี่ยน path ไม่ได้แก้เงื่อนไขการแข่งขันดังกล่าว

การซ้อมไม่รวม Google login จริง การส่ง Web Push ออกเครือข่าย หรือการสลับ production; งานแจ้งเตือนตรวจ handler กับ demo database และห้ามส่งออกภายนอก การย้อนกลับหลังเปิดเขียนและแท็บค้างตอนสลับเป็นกลุ่ม 6 ส่วนการย้ายข้อมูลระบบสนับสนุนจริงเป็นกลุ่ม 5

## ซ้อมซ้ำ

```sh
node tools/migrations/prepare-services-rehearsal.mjs --with-content
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-budget-meeting --config config/firebase/migrations/firebase.services-migration-test.json 'node tools/migrations/run-services-rehearsal.mjs'
node tools/migrations/prepare-budget-runtime-rehearsal.mjs
node tools/migrations/prepare-organization-sdk-rehearsal.mjs --full-site
npm run build
node tools/emulator/run-firebase.mjs emulators:exec --only firestore,auth,functions --project demo-organization-rehearsal --config config/firebase/migrations/firebase.services-runtime-migration-test.json 'node tools/migrations/test-organization-full-site.mjs --services'
npm run check
npm --prefix functions test
```
