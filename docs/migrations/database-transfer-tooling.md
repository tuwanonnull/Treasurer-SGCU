# เครื่องมือสำรองและซ้อมย้ายฐานข้อมูล

ขอบเขตเฉพาะ `transfer-database.mjs` สำหรับการซ้อมขั้นที่ 3: มีเครื่องมือ export, plan, copy/resume, verify และ restore สำหรับซ้อมแล้ว การเขียนบังคับเฉพาะ Firestore Emulator บน `127.0.0.1` และ project ชื่อ `demo-*` ไม่มีคำสั่ง apply production, deploy, ลบข้อมูล หรือเปลี่ยน runtime ของเว็บไซต์

ตัวรัน production เป็นอีกเครื่องมือหนึ่ง (`execute-production-copy.mjs`) และถูกใช้งานแล้วตาม [ผล cutover](production-migration-report-2026-12-11.md) ข้อความว่าไม่มี apply production ในหน้านี้หมายถึง CLI ซ้อมนี้เท่านั้น

CLI: [transfer-database.mjs](../../tools/migrations/transfer-database.mjs)

## ความสามารถ

- Export แบบ recursive รวมข้อมูลลูกใต้ parent ที่ไม่มี document โดยเก็บ Firestore REST typed values ไม่แปลง int64 เป็น JavaScript Number
- รักษา Timestamp ที่อ่านได้, bytes, GeoPoint, DocumentReference, map/array, null, boolean และ double รวม NaN/Infinity/negative zero; ชนิดที่ไม่รองรับหยุดก่อนสร้าง plan
- เก็บ source createTime/updateTime เป็นหลักฐาน ไม่อ้างว่าจะกำหนด metadata ระบบของเอกสารปลายทางให้เหมือนต้นฉบับได้
- Checksum ครอบคลุม backup/plan และ hash เนื้อหาแต่ละเอกสาร; เปรียบเทียบค่าทาง Firestore โดยรองรับรูปแบบ timestamp และ empty values ที่ REST จัดรูปแบบต่างกัน
- ตรวจ mapping ทุก document ก่อนกรอง cohort; unknown path, ปลายทางชนกัน, reference ข้าม database หรือปี dataset ที่ไม่มี binding ทำให้หยุด
- เปลี่ยนเฉพาะ typed reference ที่เกี่ยวข้องและ `legacyProfilePath` ที่ระบุไว้ ไม่ replace ข้อความทุกฟิลด์ ไม่แตะ audit path/hash
- สร้างปลายทางด้วย `exists:false` และสร้าง receipt ใน commit เดียวกัน; คัดลอกพร้อมตรวจ source updateTime ทำให้ข้อมูลที่เปลี่ยนก่อน commit ถูกปฏิเสธ
- Resume รับเฉพาะเอกสารที่มี receipt ของ plan เดิมและ hash ตรง ไม่รับเอกสารที่มีเนื้อหาเหมือนกันแต่ไม่ทราบเจ้าของ run
- ตรวจเอกสารเพิ่มเติมที่ไม่อยู่ในแผนภายใน collection ปลายทางที่เกี่ยวข้อง และตรวจเนื้อหาปลายทางทุกเอกสาร
- CLI copy ตรวจ source ทั้ง scope ก่อนและหลังคัดลอก หากเปลี่ยนให้ export ใหม่ ไม่สลับไปใช้ผลคัดลอกอัตโนมัติ

## ไฟล์และ journal

Backup/plan จาก CLI เขียนได้เฉพาะ `.local/database-transfer/` ด้วย permission 0600 แบบไม่ทับไฟล์เดิม; directory สร้างด้วย 0700 ข้อมูลจริงที่ export อาจมีข้อมูลส่วนบุคคล จึงอยู่นอก Git และ static assets

Checkpoint อยู่ใน **Emulator เท่านั้น**:

```text
system/migrations/runs/{planChecksum}
└── receipts/{hashOfTargetPath}
```

receipt และเอกสารปลายทางเกิดใน commit เดียวกัน จึงกลับมาทำต่อหลังโปรเซสหยุดได้ สถานะ `target-verified` หมายถึงตรวจปลายทางแล้ว ไม่ใช่ cutover, backup certification หรือการยืนยันว่าต้นทางไม่เปลี่ยนอีก

## รันทดสอบอัตโนมัติ

```sh
node --test tools/tests/test-database-layout.mjs tools/tests/test-database-transfer.mjs
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-database-transfer --config config/firebase/migrations/firebase.database-migration-test.json 'node tools/migrations/test-transfer-emulator.mjs'
```

ชุด integration สร้างข้อมูลจำลองใน demo databases ที่แยกจาก production ตรวจ export, parent ที่ไม่มีอยู่, copy ค้างแล้ว resume, run ซ้ำ, typed reference, restore ข้าม demo database, source เปลี่ยน, target ถูกแก้, target ที่ไม่ได้สร้างโดย run นี้ และเอกสารเกินแผน รวมถึง CLI export/plan/copy/verify และ permission ของไฟล์

ชุดนี้ใช้สิทธิ์ Admin ของ Emulator เพื่อทดสอบเครื่องมือ ไม่ใช่การทดสอบ end-user rules หรือ workflow ของเว็บในขั้นที่ 4

## คำสั่งสำหรับ Emulator ที่เปิดอยู่

เลือก directory ใหม่ทุกรอบ ตัวอย่างนี้สมมติว่ามี fixtures และ Emulator รันอยู่แล้ว:

```sh
export FIRESTORE_EMULATOR_HOST=127.0.0.1:8298

node tools/migrations/transfer-database.mjs export \
  --project demo-database-transfer --roots newsItems,downloadDocuments \
  --out .local/database-transfer/rehearsal-01/content-backup.json

node tools/migrations/transfer-database.mjs plan \
  --project demo-database-transfer --cohort content \
  --backup .local/database-transfer/rehearsal-01/content-backup.json \
  --out .local/database-transfer/rehearsal-01/content-plan.json

node tools/migrations/transfer-database.mjs copy \
  --project demo-database-transfer \
  --backup .local/database-transfer/rehearsal-01/content-backup.json \
  --plan .local/database-transfer/rehearsal-01/content-plan.json

node tools/migrations/transfer-database.mjs verify \
  --project demo-database-transfer \
  --plan .local/database-transfer/rehearsal-01/content-plan.json
```

รัน `copy` ด้วย backup/plan เดิมเพื่อ resume เปลี่ยนเนื้อหา plan แล้ว checksum เดิมจะไม่ผ่าน

การกู้คืนใช้ `plan --mode restore --project demo-database-restore` พร้อม backup เดิม แล้ว `copy`/`verify` ไป demo นั้น เส้นทางข้อมูลจะเป็นรูปแบบต้นฉบับและ typed references เปลี่ยน database namespace ไป demo เท่านั้น ข้อความ URL/config เดิมยังคงอยู่ ไม่ควรนำสำเนานี้เปิดกับเว็บที่เชื่อมบริการจริง

## Production อ่านได้อย่างเดียว

`export --project departmentwebsite-5aec1 --roots all --out .local/database-transfer/<รอบใหม่>/backup.json` ใช้บัญชี Firebase CLI เดิมเมื่อไม่มี FIRESTORE_EMULATOR_HOST ตั้งอยู่ ส่วน copy/verify ต้องมี loopback emulator และ demo project เสมอ

ยังไม่ได้รัน export เนื้อหา production ในงานขั้นนี้ หากต้องซ้อมข้อมูลสำรองจาก production ให้ restore เข้า demo ก่อน แล้ว export จาก demo เป็น input ของ plan copy ไม่ย้ายจาก production ไป target ใหม่โดยตรง

## ขอบเขตก่อนขั้นที่ 4–5

- Export เป็นการอ่านหลายครั้ง (`consistentSnapshot:false`) ต้องหยุดผู้เขียนจริงและตรวจ revision ก่อนใช้เป็นฐาน cutover ไม่ใช้การนับ metadata แทน backup เนื้อหา
- ยังไม่มี off-device backup ทั้งฐานหรือการซ้อม restore ของข้อมูลจริง ไม่มีการเปิด PITR หรือกำหนดอายุ backup ให้เอง
- การตรวจ source คำนึงถึง roots ที่ระบุใน backup; ถ้าเกิด root ใหม่ระหว่างสำรวจต้องตรวจ inventory ใหม่ ไม่ถือว่า export เก่าครอบคลุม
- บาง cohort ยังมี state ที่ต้อง adapter เฉพาะ เช่น sync fingerprints, retention cursors, runtime config และการย้อนกลับหลังเริ่มเขียนใหม่ การคัดลอกได้ใน Emulator ไม่ได้แปลว่าเปิดใช้ cohort นั้นได้
- ยังไม่สร้าง metadata ของ document รวมหมวด ไม่แก้ rules/indexes/client/backend ให้ใช้ paths ใหม่ และไม่หยุด/เริ่ม jobs
- `verify` ตรวจ planned documents และเอกสารเกิน scope ปลายทาง ไม่ได้ตัดสินความถูกต้องของสูตรการเงิน สิทธิ์ หรือ references แบบ string ที่ไม่ได้อยู่ใน allowlist
- ขั้นถัดไปซ้อม content cohort พร้อมเว็บ/backend/rules และ cache/audit จริงใน Emulator ก่อนขยายหมวดอื่น เตรียม full/cohort backup ที่ตรวจสอบได้ก่อนเพิ่ม production writer

อ้างอิง [แบบ cutover](database-cutover-design.md) และ [ผังฐานข้อมูล](database-organization-plan.md)
