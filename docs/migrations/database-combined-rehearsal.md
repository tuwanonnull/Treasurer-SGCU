# การซ้อม rules ร่วมกัน: เนื้อหาและองค์กร

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

วันที่ 10 ธันวาคม 2569: ทดสอบใน Emulator ด้วยข้อมูลจำลอง ไม่ได้ deploy rules หรือแก้ `firebase.json` ขั้นที่ 4 ของแผนรวมยังไม่ครบ

ตัวสร้าง rules ขององค์กรรองรับ `--with-content` โดยสร้าง content rules จาก source ปัจจุบันก่อน แล้วเพิ่มเงื่อนไของค์กร ผลอยู่ที่ `.local/combined-rehearsal/firestore.rules` แยกจากไฟล์ซ้อมหมวดเดี่ยว

ส่วน `publicCache` ต้องรักษา predicate เดิมแล้วเพิ่มเงื่อนไของค์กร ไม่แทนทั้ง block ด้วยเงื่อนไของค์กรเพียงอย่างเดียว เพราะจะเปิดสิทธิ์แคชข่าว/เอกสารเก่าที่ content cutover ปิดไว้แล้ว ปลายทาง `system/cache/entries` จำกัดรายชื่อ cache ID ของแต่ละหมวดอย่างชัดเจน แม้ใช้ path ร่วมกัน

## ผลตรวจ

`test-combined-rehearsal.mjs` ผ่าน 578 checks ครอบคลุม 16 สถานะจาก layout เก่า/ใหม่ของแต่ละหมวดและ writesPaused ของแต่ละหมวด:

- อ่านและเขียนแคช `news`, `downloads`, `organizationCatalog`, `orgStructure` ได้เฉพาะเส้นทาง active; freeze ปฏิเสธการเขียนแต่ยังอ่านได้
- สมาชิกไม่มีสิทธิ์เขียนแคช ทั้งก่อนและหลังสลับ
- ข่าวและทะเบียนองค์กรหลักใช้ gate เดียวกับหมวดของตน ไม่เปิดสองฝั่งพร้อมกัน
- freeze หมวดหนึ่งไม่ปิดอีกหมวด และไม่เปลี่ยนสิทธิ์แคชอื่นที่ยังอยู่ `publicCache`
- ไม่เปิดสิทธิ์ cache ID อื่นใน `system/cache/entries` และ client แก้ migration marker ไม่ได้
- production writes 0 ผลพร้อมรายการ 16 สถานะอยู่ที่ `.local/combined-rehearsal/result.json`

ชุด copy/resume/verify และสิทธิ์องค์กร 65 กรณีผ่านบน rules รวมด้วย รวมเจ้าของคำขอ หัวหน้าต่างปี สิทธิ์หมดอายุ การเปลี่ยนเจ้าของและ retentionHold

workflow ข่าว–เอกสารเดิมผ่านบน rules รวมด้วย: UI, rules, cache และ audit 8 เหตุการณ์ โดยไม่มี external requests หรือ production writes ขอบเขตยังเป็น REST SDK bridge และตัวตนจำลองตาม [content pilot](database-content-rehearsal.md)

## วิธีซ้อมซ้ำ

```sh
node tools/migrations/prepare-organization-rehearsal.mjs --with-content
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-combined-rehearsal --config config/firebase/migrations/firebase.combined-migration-test.json 'node tools/migrations/test-combined-rehearsal.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-organization-rehearsal --config config/firebase/migrations/firebase.combined-migration-test.json 'node tools/migrations/test-organization-rehearsal.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-content-rehearsal --config config/firebase/migrations/firebase.combined-migration-test.json 'node tools/migrations/test-content-rehearsal.mjs'
```

ยังไม่ใช่ rules พร้อม deploy ทุกหมวด: projects/personnel/identity และระบบส่วนอื่นยังต้องซ้อมตาม dependency รวมถึง full-site/Firebase SDK/HTTP integration, retention adapters และ rollback หลังเปิดเขียน

## ขอบเขตนำเข้าองค์กร

ตรวจ HTML ปัจจุบันแล้วไม่พบปุ่ม `organizationCatalogImportBtn` หรือ input `organizationCatalogImportFile` เหลือเพียง handler และ parser เดิมใน source จึงไม่เพิ่ม UI กลับเพื่อให้ผ่านชุดซ้อม และไม่อ้างว่าทดสอบ import ผ่านหน้าเว็บแล้ว หากนำ feature นี้กลับมา ต้องซ้อม validation, การชน ID, การเขียนข้อมูลหลายชุด และ cache/audit ก่อนเปิดใช้

กลุ่มบริการผ่าน rules ที่ต่อยอดจาก rules รวมชุดนี้ พร้อม browser/backend/retention/copy-restore แล้ว ดู [ผลซ้อมบริการ](database-services-rehearsal.md) ไฟล์รวมเดิมยังคงใช้สำหรับ regression ของ content/organizations
