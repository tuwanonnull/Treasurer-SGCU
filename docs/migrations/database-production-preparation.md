# เตรียมย้ายฐานจริง — ขั้น 5

อัปเดตล่าสุด: **ย้ายและสลับ production สำเร็จแล้ว** จาก frozen snapshot 8,743 เอกสาร เปิด grouped-v1/epoch 2 และคืน Scheduler ครบ ดู [ผล cutover](production-migration-report-2026-12-11.md) รายละเอียดสำเนา live-read 8,733 เอกสารด้านล่างเป็นหลักฐานรอบเตรียมก่อน freeze

## บันทึกรอบเตรียมก่อน cutover

ข้อความ “ยังไม่ย้าย/งานถัดไป/ขั้น 5 ยังไม่เสร็จ” ด้านล่างเป็นสถานะก่อน cutover และถูกแทนที่โดยผล production ที่ลิงก์ด้านบน จำนวน 8,733 เป็นสำเนารอบเตรียม ไม่ใช่ frozen snapshot 8,743 ที่ใช้ย้ายจริง

วันที่ 11 ธันวาคม 2569: **ชุดสำรองและตรวจข้อมูลจริงของขั้น 5 เสร็จแล้ว** — restore/copy 8,733 เอกสารใน Emulator ผ่าน และเก็บสำเนา Firestore นอกเครื่องพร้อมดาวน์โหลดตรวจ checksum แล้ว ต่อมา deploy compatible Functions 15 ตัว, rules และ indexes 38 รายการแล้ว ดู [ผลตรวจ deployment และตัวรันคัดลอกจริง](production-release-guide.md) ยังไม่ย้ายหรือสลับ Firestore production

## สิ่งที่ตรวจก่อน compatible deployment

- main บน origin และ HEAD ตรงกันที่ `710db7369d193c5207a3a75de1339e944deae828`; มีงาน migration ใน working tree ที่ยังไม่ commit จึงยังใช้ SHA นี้อ้างแทน release ที่มี migration ไม่ได้
- อ่าน metadata production รอบใหม่: 44 root collections, 6,463 เอกสารระดับบน (ยังไม่รวมลูก) เป็นการอ่านระบบที่ยังใช้งานอยู่
- Functions v2 15 รายการ ACTIVE, Scheduler 3 งาน ENABLED; retention endpoint/job ยังไม่ถูก deploy และ `retentionSettings/policy` ยังไม่มี ห้ามเปิด retention โดยพ่วงกับ migration
- indexes 20 รายการ; rules deployed ยังไม่ตรง workspace มี diff ส่วนตัวไว้ตรวจ compatibility ก่อน release
- Firestore ไม่มี backup schedule ที่ API รายงาน, PITR disabled; สถานะ backup โครงการล่าสุด verified แต่ไม่ถือเป็น backup ทั้งฐาน
- private Storage มี 55 live objects รวม 75,010,898 bytes ข้อมูลนี้เป็น metadata ไม่ใช่สำเนาไฟล์ และไม่ครอบคลุม deleted versions หรือไฟล์ภายนอก

หลักฐานส่วนตัว: `.local/database-inventory/2026-12-10T17-34-26-771Z/` ชื่อโฟลเดอร์เป็น UTC (ตรงกับวันที่ 11 ธันวาคมเวลาไทย) ไม่มีข้อมูลส่วนบุคคลในเอกสารนี้

## ผลตรวจสำเนา Firestore จริง

อ่านครบ 8,733 เอกสารจาก 44 root collections รวม missing parents 28 ตำแหน่ง สำเนา checksum `197a0a123ebcee3ad08ebb2a6798fdc1f665060050582027aeb0bd8bb226181c` ผ่าน mapping ทุกเอกสารโดยไม่พบ collision หรือ unknown path ไม่มี typed reference ในสำเนาชุดนี้ และมี `legacyProfilePath` ที่ต้องแปลง 38 รายการ โครงการยังเป็น v1 ผูก `projectDatasets/year2568-initial` กับปี 2568 จาก config จริง

จำนวนเอกสารระดับบนเทียบ inventory รอบนี้ไม่ต่างกัน แต่ยังไม่รับรองความสอดคล้อง ณ เวลาเดียวกันของทั้งฐาน รายงานละเอียดอยู่ใน `preflight.json`; `restore-result.json` ยืนยัน restore 8,733 / grouped copy 8,733 / ทำต่อจาก 17 รายการ / missing parents 28 / typed content ถูกต้อง / ต้นทางไม่เปลี่ยน

| กลุ่ม | เอกสาร |
| --- | ---: |
| บัญชีและสิทธิ์ | 438 |
| บุคลากร | 233 |
| องค์กร | 443 |
| พัสดุ | 98 |
| ห้องประชุม | 530 |
| งบประมาณ | 529 |
| โครงการ | 413 |
| ข่าวและเอกสาร | 51 |
| Audit | 3,545 |
| Analytics | 2,081 |
| Notifications | 368 |
| Configuration / Cache / Migration state | 1 / 2 / 1 |

ไม่พบเอกสาร retention ในสำเนารอบนี้ และไม่สร้าง policy ขึ้นระหว่างเตรียมย้าย

## ชุด indexes ที่เสนอ

ไฟล์ `firestore.grouped.indexes.json` มี 38 รายการ: คง legacy 20 และเพิ่ม grouped 18 โดยคง fields/order/query scope ตามเดิมและรวมรายการซ้ำของ collection ID ที่ใช้ร่วมกัน

ไฟล์นี้ยังไม่ถูกชี้จาก `firebase.json` และยังไม่ deploy เมื่อสร้าง release ต้องตรวจเทียบ deployed indexes อีกครั้ง รอรายการใหม่ READY ก่อนเปิด writer ใหม่ ไม่ลบ indexes เก่าระหว่าง rollback window และไม่เปลี่ยนเป็น COLLECTION_GROUP เพื่อแก้ query โดยพลการ

## ตรวจข้อมูลจริงโดยไม่เขียน production

1. `export-production-source.mjs` (อ่านพร้อมกันไม่เกิน 8 root) อ่าน Firestore รวม subcollections/missing parents ลง `.local/database-transfer/phase5-2026-12-11/source.json` ไฟล์ 0600 และไม่เข้า Git
2. `prepare-production-migration.mjs` ตรวจ checksum, root set เทียบ inventory, mapping ของทุก document, collision, typed references และ `legacyProfilePath` รวมการอ้างถึงเอกสารที่ไม่มีอยู่ การผูกปีโครงการอ่านจาก config ที่อยู่ในสำเนา ไม่ใช้ชื่อ dataset เดาปี
3. `rehearse-production-source.mjs` restore ลง demo database ใหม่บน loopback เท่านั้น ตรวจ typed content/missing parents แล้ว copy ไป grouped หยุดกลางทาง/ทำต่อและตรวจว่า legacy source ไม่เปลี่ยน ไม่เรียก Auth, Storage, push หรือ scheduled jobs จากข้อมูลจริง

```sh
node tools/migrations/export-production-source.mjs .local/database-transfer/phase5-2026-12-11/source.json
node tools/migrations/prepare-production-migration.mjs .local/database-transfer/phase5-2026-12-11/source.json .local/database-inventory/2026-12-10T17-34-26-771Z/inventory.json
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-production-preparation --config config/firebase/migrations/firebase.database-migration-test.json 'node tools/migrations/rehearse-production-source.mjs .local/database-transfer/phase5-2026-12-11/source.json .local/database-inventory/2026-12-10T17-34-26-771Z/inventory.json'
node --test tools/tests/test-production-preparation.mjs
```

การตรวจปลายทางอ่านพร้อมกันไม่เกิน 8 คำขอ และข้าม journal เฉพาะเมื่ออยู่นอกขอบเขต target ที่ต้องตรวจ ส่วน export สำรองยังเก็บ journal ครบ การซ้อมยังคงตรวจ unknown descendants, source preconditions, การหยุด/ทำต่อ และเนื้อหาทุกเอกสาร ก่อนกำหนด maintenance window ต้องวัดกับเครื่องมือ production และขนาดข้อมูลล่าสุดอีกครั้ง

สำเนาที่อ่านขณะระบบใช้งานไม่ใช่ consistent snapshot และไม่ใช่ backup สุดท้ายก่อนย้าย ต้อง export ใหม่หลัง freeze/drain และเก็บนอกเครื่องพร้อมตรวจการกู้คืน ไม่ย้าย Firebase Auth users หรือ Storage objects ตามชื่อ collection; ยังต้องระบุการสำรองสองบริการนี้และไฟล์ภายนอกแยกจาก Firestore

## สำเนานอกเครื่องที่ตรวจแล้ว

สร้างไฟล์ใหม่ใน private bucket `sgcu-project-private-departmentwebsite-5aec1` ภายใต้ `database-migration/backups/` โดยใช้ SHA-256 เป็นชื่อไฟล์, `ifGenerationMatch=0` ป้องกันเขียนทับ และดาวน์โหลดกลับด้วย generation ที่ระบุเพื่อตรวจ SHA-256 ตรงกัน

- Archive: 3,481,602 bytes, SHA-256 `10713a1b2f32a22114eb83a6df852857ff637fb5ac32616e759625d62cfe537d`
- รวม 7 ไฟล์: source JSON, preflight, restore result, proposed indexes, deployed rules, cloud inventory และ manifest ที่มี checksum ของแต่ละไฟล์
- ตรวจสมาชิกและ checksum ทุกไฟล์ใน archive ก่อนอัปโหลด และตรวจ archive หลังดาวน์โหลดกลับแล้ว
- Bucket อยู่ ASIA-SOUTHEAST3 และ public access prevention เป็น enforced; ไม่เปลี่ยน ACL, lifecycle หรือ retention policy และไม่ทับ/ลบ object เดิม
- หลักฐาน generation/object/checksum อยู่ใน `.local/database-transfer/phase5-2026-12-11/off-device-backup.json` พร้อม `bundle-proof.json` และ `backup-manifest.json`

สำเนานี้เป็น **Firestore ที่อ่านขณะใช้งานอยู่** ไม่รวม Auth, เนื้อหา Storage objects หรือไฟล์ภายนอก และไม่แทน backup หลัง freeze ก่อน cutover ต้องกำหนดผู้รับผิดชอบและอายุเก็บก่อนย้ายจริง ไม่ตั้งการลบอัตโนมัติในงานเตรียมนี้

`store-production-backup.mjs` รับเฉพาะไฟล์ส่วนตัวใน `.local/database-transfer`, ตรวจ source/restore/archive proof ให้ตรงกัน และเขียนได้เฉพาะ prefix สำรองใน bucket นี้ ไม่มีคำสั่งเขียน Firestore, ลบ object หรือแก้นโยบาย bucket

## การตรวจรับโค้ดและเครื่องมือ

`npm run check` ผ่าน; unit tests ของ typed transfer และ production preparation ผ่านรวม 11 กรณี ชุด Emulator ตรวจ interruption/resume, source change, target tampering, unknown descendants และยืนยัน full export ยังมี journal ครบผ่าน จากนั้นซ้อมข้อมูลจริงทั้งชุดด้วยตัวตรวจรุ่นปรับปรุงจนผ่านก่อนแพ็ก archive

## Release และลำดับปฏิบัติที่ต้องผ่านก่อนเปิด production writer

| ลำดับ | งานและเกณฑ์ผ่าน |
| --- | --- |
| 1 | กำหนด release commit ที่รวม migration, ตรวจ diff ของ deployed rules กับ release และทดสอบสิทธิ์ legacy/grouped; ไม่ deploy workspace ทั้งก้อนโดยไม่ตรวจ |
| 2 | เตรียม compatible rollback release ที่ยังใช้ grouped ได้ และ config epoch ที่ตรงกัน; ยึด [ข้อตกลง rollback](database-cutover-rehearsal.md) หลังเปิดเขียนไม่ชี้กลับ legacy ให้แท็บเก่า |
| 3 | ระบุผู้รับผิดชอบ backup, ตำแหน่งสำเนานอกเครื่อง, สิทธิ์เข้าถึงและอายุเก็บ; ตรวจสำเนา/restore ของข้อมูลจริงและ Storage ที่จำเป็น |
| 4 | เพิ่ม indexes ใหม่ รอ READY; deploy rules/backend/client ที่อ่าน legacy และรองรับ control/epoch/leases ก่อน ไม่มีการเปิด grouped ในขั้นนี้ |
| 5 | พัก Scheduler ทั้ง 3 งานและ Admin SDK scripts ภายนอก ปิดทางเขียนของ instances เก่าและรอจบก่อน bootstrap control; leases รุ่นใหม่ไม่ครอบคลุมงานที่เริ่มก่อน deploy |
| 6 | เปิด control แบบ legacy ทุก cohort, epoch 1 และ client config ที่ตรงกัน ตรวจ workflow แล้ว freeze ที่ server/rules รอ leases เป็นศูนย์; lease ค้างต้องตรวจงานจริง ไม่ลบเพราะหมดเวลา |
| 7 | Export ใหม่ครบทุก legacy root ใน mapping รวม root ว่าง และหยุดหากพบ unknown root ตรวจ typed content/references/backup checksum และ source ไม่เปลี่ยน เตรียมแผน copy ที่ผูกกับ release และ source รอบนี้; ใช้ `execute-production-copy.mjs` ที่ตรวจ frozen snapshot/release/backup และใช้ transaction; ไม่ใช้ `transfer-database.mjs` ซึ่งจำกัด Emulator |
| 8 | Copy/resume/verify แล้วเปลี่ยน selectors/epoch แบบ atomic ตรวจ workflow/สิทธิ์/ยอดก่อนเปิดงานอัตโนมัติ คืนเฉพาะ scheduler เดิม ไม่เปิด retention |
| 9 | เก็บ legacy และ backup ตามระยะที่กำหนด ขั้น 7 จึงค่อย cleanup หลังไม่มี reader/writer/jobs เก่า |

แผนเริ่มต้นใช้ทั้ง 15 cohorts ภายใต้ maintenance window เดียวตามที่ซ้อม cutover เพราะ authority, audit และ references ข้ามหมวด หากต้องแบ่งวันหรือเปิด writer ทีละ cohort ต้องเพิ่มแผน dependency/reference reconciliation และซ้อมแผนนั้นก่อน ไม่ถือว่าการซ้อม full-layout ครอบคลุม partial cutover

## รายการ production ที่ต้องควบคุม

- HTTP Functions 12 ตัว: `projectLiveApi`, `authDirectory`, `systemAdmins`, `staffYears`, `academicYears`, `budgetRequests`, `budgetRounds`, `pushConfig`, `dispatchMeetingPush`, `subscribePush`, `unsubscribePush`, `testPush`
- Scheduler: `projectLiveBackup` และ `syncStaffAccounts` ใน asia-southeast1; `sendMeetingReminders` ใน us-central1
- Browser Firestore writes ต้องถูกควบคุมด้วย rules; Admin SDK scripts/CI/import jobs ต้องสำรวจแยก เพราะไม่ผ่าน rules และอาจไม่มี lease
- ไม่ deploy `retention`/`expireRetainedData` หรือเรียก cleanup/import/delete เพื่อให้ตัวเลขตรงกัน

ขั้น 5 ยังไม่เสร็จ: สำเนานอกเครื่องและการซ้อมข้อมูลจริงผ่านแล้ว เตรียม candidate และตัวรันจริงแล้วตาม [ผล release](production-release-guide.md) เหลือ release acceptance/deployment และการย้ายตามแผนที่ตรวจแล้ว รอบนี้สร้างเฉพาะไฟล์สำรองใหม่ใน private Storage ไม่เขียน Firestore production และไม่ deploy
