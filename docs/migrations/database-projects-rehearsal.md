# การซ้อมหมวดโครงการ

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

วันที่ 10 ธันวาคม 2569 — **ปิดกลุ่ม 3 ของขั้น 4 ตามเกณฑ์ Emulator** ไม่มี deploy, commit, ย้ายหรือลบข้อมูล production

## โครงสร้างที่ตรวจ

| เดิม | ปลายทาง |
| --- | --- |
| `projectLiveConfig/2568` | `projects/2568/settings/runtime` |
| `projectAccess/2568/members/{uid}` | `projects/2568/members/{uid}` |
| `projectBackupStatus/2568` | `projects/2568/backupStatus/latest` |
| `projectDatasets/{datasetId}` | `projects/2568/datasets/{datasetId}` โดยคง schema v1 |
| `projectRecordDatasets/{datasetId}` | เส้นทาง datasets เดียวกัน โดยคง schema v2 และห้าม ID ชน |
| v2 `projects/{id}/requests/{id}` ใต้ dataset | `projects/{id}/changeRequests/{id}` ใต้ dataset |

คง projects, views, audit, codes และ followups ตาม mapping กลาง Runtime ปัจจุบันรองรับปี 2568 เท่านั้น ไม่อนุมานปีจากชื่อ dataset; การย้ายชุดจริงต้องมี binding ของ dataset กับปีที่ตรวจแล้ว และตรวจ collision ระหว่าง v1/v2 ก่อน copy

`functions/project-live/layout.mjs` เป็น adapter สำหรับ backend ของโครงการ เลือกเส้นทางจาก `system/migrations/layout/projects` ไม่เปลี่ยน API ของ frontend หรือ payload การเงิน Missing marker ใช้ legacy; marker ผิด/freeze คืน 503 Transaction อ่าน marker ร่วมกับข้อมูล การสร้าง/แก้เอกสารและ batch ของงาน initialize/restore ผ่าน transaction guard ด้วย จึงไม่ปล่อย staging writer ข้าม freeze และ store ที่เลือก layout เก่าถูกปฏิเสธหลังสลับ

Client Firestore ยังถูกปฏิเสธทั้งโครงสร้างเก่าและใหม่ การแก้โครงการยังต้องผ่าน API พร้อมตรวจ Auth และ grant เดิม ไม่เพิ่มสิทธิ์อ่านข้อมูลเพราะจัดหมวดใหม่ Queries เดิมใช้ indexes ตามฟิลด์เดิม ไม่ได้เพิ่ม collectionGroup query ข้ามปี

## หลักฐาน

ต้นฉบับที่อนุมัติไว้ 407 โครงการถูกอ่านจาก private source object แบบ read-only ตรวจ SHA-256 และ `acceptBaseline` เดิมก่อนเก็บใน `.local/projects-rehearsal/source` (ไฟล์ 0600) ไม่ดาวน์โหลดฐาน production ปัจจุบันทั้งชุด ไม่ใช้ข้อมูลนี้เขียนทับยอดปัจจุบัน

| การทดสอบ | ผล |
| --- | --- |
| v1 UI/service บน legacy และ grouped | ผ่านทั้งสองชุด: project hub และรหัสเข้าเดิม, preview/commit ยอดผ่าน UI, ประวัติ, ดาวน์โหลด backup, mobile, ถอนสิทธิ์, safety backup และ atomic restore |
| v2 store บน legacy และ grouped | ผ่านทั้งสองชุด: สิทธิ์ head/secretary/assistant, คนละโครงการ, pending request, ถอนสิทธิ์ผู้เสนอ, stale approval, concurrent version conflict, code uniqueness, 28 followups พร้อม pagination, backup/restore และอนุมัติคำขอที่กู้คืน |
| คัดลอก v1 ทั้ง dataset | 407 โครงการ/413 เอกสารรวม config, grant, backup status และประวัติที่สร้างในการซ้อม; copy/resume/verify/repeat ผ่าน |
| เทียบก่อน–หลัง copy | query รวมยอดและเวอร์ชันตรงกัน, history ตรงกัน, backup payload ตรงกันเมื่อไม่นับเวลาที่เรียก backup |
| isolation/freeze | store ที่ชี้ layout เก่าถูกปฏิเสธ; freeze ปฏิเสธ direct write และ batch; grant ที่ถอนยังถูกปฏิเสธ; เขียนหมวดใหม่ไม่เปลี่ยนต้นฉบับเก่า |
| restore ของเครื่องมือย้าย | กู้เอกสารทั้งหมดไป demo database แยกและ verify ผ่าน |
| Client rules | GET/PATCH ของทั้ง legacy/grouped และ config/grant/backup/ข้อมูลลูกถูกปฏิเสธ |
| Auth runtime | ใช้ token จาก Auth Emulator จริง ตรวจ account ซ้ำ; disabled และ email-unverified ถูกปฏิเสธ |
| Backup runtime | ใช้ factory เดียวกับ Cloud Functions และ bucket จำลองใน memory; create-only, ดาวน์โหลดกลับมาตรวจ checksum, ไม่บันทึกสถานะสำเร็จเมื่อข้อมูลกลับมาเสีย; สถานะ backup เขียนเฉพาะ grouped path |
| Regression | `npm run check` ผ่าน; Functions tests 88 ผ่าน/1 skip |

ผลอยู่ที่ `.local/projects-rehearsal/{suites,transfer-result,runtime-result}.json` มี production writes 0 ชุด browser ใช้ partial และ scripts จริงผ่าน HTTP service แต่ session UI เป็น fixture; ชุด Auth แยกใช้ Firebase Auth Emulator จริง ไม่อ้างว่าเป็น Google login หรือ full-site production acceptance

## ขอบเขตที่คงไว้

- ไม่แปลง v1 เป็น v2 ไม่แก้สูตรหรือรูปแบบเงิน/สถานะ/ประวัติ การกู้คืนโดย API ยังสร้าง dataset ใหม่ ตรวจ safety backup และ version ก่อนสลับ pointer พร้อมรักษา grant ที่ถูกระงับ
- `projectSystemAdmins` และ `projectAdminAudit` ยังอยู่เดิม รอย้ายในกลุ่ม identity/system ไม่รวมเป็นสิทธิ์ใหม่หรือเขียนประวัติย้อนหลังทับ
- Storage source/backup objects คงชื่อและ bucket เดิม ย้ายเฉพาะ Firestore metadata ไม่มีการเขียน cloud Storage ในการซ้อม การส่ง backup จริงและ scheduled Cloud Functions รอบจริงยังต้องตรวจในขั้นก่อนสลับ production
- โครงการไม่อยู่ใน retention deletion allowlist เดิม จึงไม่เพิ่มนโยบายลบใหม่ในงานจัดหมวดนี้
- Local pilot/maintenance scripts ที่อ้าง path เก่าต้องปิดหรือปรับก่อน cutover; adapter ครอบคลุม production API/store/runtime ไม่ทำให้ Admin SDK script เก่าปลอดภัยโดยอัตโนมัติ
- การตรวจนี้พิสูจน์ parity ของข้อมูลซ้อมจากต้นฉบับที่อนุมัติ ไม่ใช่การรับรองยอด production ล่าสุด ก่อนย้ายจริงต้อง export snapshot ใหม่และตรวจ delta/reference ทุกชุดตามกลุ่ม 6

## ซ้อมซ้ำ

คำสั่งแรกอ่าน source ที่อนุมัติจาก cloud อย่างเดียว หากไฟล์ส่วนตัวที่ตรวจ checksum ไว้แล้วมีอยู่ สามารถใช้ไฟล์นั้นกับชุด Emulator ได้

```sh
node tools/migrations/read-project-rehearsal-source.mjs
node tools/migrations/prepare-services-rehearsal.mjs --with-content
node tools/emulator/run-firebase.mjs emulators:exec --only auth,firestore --project demo-project-pilot --config config/firebase/migrations/firebase.projects-migration-test.json 'node tools/migrations/run-projects-rehearsal.mjs && node tools/migrations/test-projects-transfer.mjs && node tools/migrations/test-projects-runtime.mjs'
npm run check
npm --prefix functions test
```

ชุด transfer/rules และ runtime ซ้อมซ้ำบน rules รวม content/organizations/services ด้วย โดยคง catch-all deny สำหรับ projects และ legacy project roots เช่นเดียวกับ production source ปัจจุบัน กติกา allow ของหมวดอื่นไม่ครอบคลุมข้อมูลโครงการ
