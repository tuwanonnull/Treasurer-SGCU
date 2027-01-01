# ผลสำรวจฐานข้อมูลก่อนจัดหมวดหมู่

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

ตรวจ production `departmentwebsite-5aec1` วันที่ 10 ธันวาคม 2569 ประมาณ 21:07–21:10 น. เวลาไทย ด้วยคำขออ่านอย่างเดียว ไม่แก้ Firestore, Auth, Storage, rules, Functions หรือ Scheduler

## ขอบเขตและผลรวม

- พบ 44 collection ระดับบน และ 500 เส้นทาง collection เมื่อรวม subcollections
- รวม 8,726 เอกสารที่มีอยู่จริง: ระดับบน 6,461 และข้อมูลลูก 2,265
- พบ document แม่ที่ไม่มีอยู่แต่มีลูก 28 ตำแหน่ง: `projectAccess` 1 และ `site_page_visitors` 27
- การตรวจใช้ count queries และ enumerate metadata แบบ recursive พร้อม `showMissing` จึงไม่ข้ามข้อมูลลูกเพราะ document แม่ไม่มีอยู่
- ไม่อ่านเนื้อหาคำขอ โปรไฟล์ โครงการ หรือข้อมูลลงคะแนน อ่านเฉพาะ metadata และฟิลด์สถานะระบบที่กำหนดไว้
- จำนวนเป็นผลอ่านต่อเนื่องจากระบบที่ยังใช้งาน ไม่ใช่ consistent snapshot และไม่ใช่การตรวจความครบถ้วนของทุกฟิลด์ ต้องตรวจใหม่ก่อน cutover

รายงานรายละเอียดมีเส้นทางที่อาจระบุตัวบุคคล จึงอยู่ใน `.local/database-inventory/` ที่ถูก ignore และเขียนด้วย permission 0600 ไม่ใส่ Git:

- `2026-12-10T14-08-33-369Z/inventory.json`: recursive metadata ครบตาม scope
- `2026-12-10T14-09-51-109Z/inventory.json`: สถานะ cloud, rules, indexes และ Storage
- รายงานรอบที่ `completeForScope: false` เป็นการเชื่อมต่อ/ปรับ field mask ที่ไม่สำเร็จ ไม่ใช้เป็นฐานนับ

## ข้อมูลหลักที่พบ

| กลุ่ม | จำนวนและโครงสร้าง |
| --- | --- |
| บัญชีทั่วไป | userProfiles 432 |
| สตาฟ | staffProfiles 38, staffAccounts 38, staffApplications 40 |
| ข้อมูลลูกสตาฟ | positions 43, applications 44 |
| ตำแหน่ง/ตัวนับ | staffPositionCatalog 14, staffPositionCodeCounters 16 |
| องค์กร | organizationCatalog 190, orgStructureMembers 29, organizationRepresentativeApplications 224 |
| พัสดุ | คำขอ 50, reservations 25, counters 23 |
| ห้องประชุม | bookings 518, rooms 6, holidays 6 |
| งบประมาณ | requests 486, settings 1, meetings 3, polls 12 |
| ข้อมูลลูก poll | ballots 8, voters 12, participation 7 |
| เนื้อหา | ข่าว 28, เอกสารดาวน์โหลด 23, publicCache 2 |
| โครงการ | dataset 1, projects 407, views 1, audit 1, member grant 1 |
| แจ้งเตือน | pushNotificationEvents 366, pushSubscriptions 2 |
| Audit ทั่วไป | auditLogs 3,478 |
| สถิติ | daily visits 286, daily unique 19, totals 28; รายหน้า days 279 และ unique 278 |
| ตัวระบุเบราว์เซอร์ | ใต้ daily unique 294, ใต้ page unique 890 |

จำนวนใบสมัครสำเนาใต้ staffAccounts มากกว่าต้นฉบับ ไม่ใช่หลักฐานว่าฐานเสีย: โค้ด sync เก็บรายการที่ลบจากต้นฉบับด้วย `deletedFromLegacy` และตำแหน่งที่ถูกถอนด้วย `assignmentState: removed` ต้องตรวจสถานะก่อนรวมข้อมูล ห้าม deduplicate หรือลบจากจำนวนอย่างเดียว

## Production เทียบกับ main

| ประเด็น | หลักฐานที่อ่านได้ | ผลต่อแผน |
| --- | --- | --- |
| โครงการ | `projectLiveConfig/2568.datasetId = year2568-initial`; ไม่มีฟิลด์ recordSchemaVersion ใน projection; มี projectDatasets และไม่พบ projectRecordDatasets | ตาม selector ในโค้ดเป็น v1; ต้องออกแบบย้ายจาก v1 จริง ไม่ถือว่า v2 เปิดใช้แล้ว |
| Retention | `retentionSettings/policy` ตอบ 404; ไม่พบ retention/expireRetainedData ในรายการ Functions v1/v2 | นโยบายใน main ยังไม่ใช่หลักฐานการเปิดระบบจริง ห้าม initialize หรือเปิดลบโดยเป็นผลข้างเคียงของ migration |
| Rules | release อัปเดต 9 ธ.ค. 2569; เนื้อหาไม่ตรงไฟล์ firestore.rules ในเครื่อง | ต้องจัดทำ diff และ compatibility release plan ก่อน cutover; ยังไม่ใช่การตัดสินว่า rules ปัจจุบันผิด |
| Functions | v2 15 รายการ ACTIVE; v1 ไม่มี | ยังไม่ได้ทดสอบ invocation หรือสิทธิ์ทุก endpoint |
| Scheduler | backup ทุก 12 ชั่วโมง, staff sync ทุก 5 นาทีใน asia-southeast1; meeting reminders ทุก 5 นาทีใน us-central1 ทั้งหมด ENABLED | ต้องออกแบบให้ jobs อ่าน/เขียน schema รุ่นเดียวกับบริการที่กำลังย้าย |
| Indexes | 20 รายการ READY | ต้องสร้างชุดใหม่ตาม collection ID/query ก่อนสลับใช้งาน |
| Backup โครงการ | status verified=true, failed=false, dataset ตรง; backupAt 10 ธ.ค. 2569 12:00:07 น. | เป็นสถานะที่บันทึกไว้ ยังไม่ได้ดาวน์โหลดและซ้อม restore รอบนี้ |
| Backup ฐานรวม | API backupSchedules คืนรายการว่าง; PITR disabled | ต้องเตรียมสำรองทั้ง scope และซ้อม restore ก่อนย้าย ไม่สรุปว่าไม่มี backup ภายนอกอื่นที่ไม่ได้ตรวจ |

Firestore อยู่ `asia-southeast3` แบบ Native; delete protection disabled ณ เวลาตรวจ ไม่มีการเปลี่ยนค่าระบบจากการสำรวจนี้

## Storage

พบ bucket 5 แห่ง: 4 แห่งเป็น managed Functions source/upload buckets และอีกแห่งเป็น `sgcu-project-private-departmentwebsite-5aec1` ซึ่งตั้ง public access prevention เป็น enforced

ใน private bucket พบ live objects 54 ไฟล์ รวม 73,630,248 bytes: `project-live/backups` 53 และ `project-live/sources` 1 ไม่ได้อ่านเนื้อหา ไม่รวมเวอร์ชันเก่าหรือ soft-deleted objects ส่วน managed buckets ไม่ย้ายตามโครงสร้างข้อมูลธุรกิจ

ไม่พบ default client Storage bucket ในรายการที่ API ส่งกลับ ไม่ตีความว่าไฟล์ดาวน์โหลด/ข่าวทั้งหมดอยู่ใน bucket นี้ เพราะเนื้อหาอาจชี้บริการภายนอก

## จุดที่ต้องปรับ mapping

1. เพิ่ม `systemAdminInvitations` (พบ 1 document) → `identity/main/adminInvitations` ต้องรักษา email lookup และการรับคำเชิญ
2. เพิ่ม `staffAccountSyncState` (พบ 1 document) → `system/migrations/staffAccountSyncState` ต้องแปลง fingerprint ที่อิง path ไม่คัดลอกไปใช้กับเส้นทางใหม่ทันที
3. `academicYears` มีโค้ดใช้จริง แม้ไม่พบ collection บน production รอบนี้ → `system/configuration/academicYears` ไม่สร้างปีสมมติจากข้อมูลอื่น
4. `projectAccess` และ `site_page_visitors` มี count ระดับบนเป็นศูนย์แต่มีข้อมูลลูก ต้องใช้ recursive enumeration รวม missing parents
5. พัสดุยังตั้ง `useCsvAssetCatalog: true`; ไม่พบ borrowAssetCatalog/borrowProjects ในการสำรวจ ไม่สร้างทะเบียนว่างแทนข้อมูลจาก Sheets โดยอัตโนมัติ
6. รอบงบปัจจุบันอยู่ในฟิลด์ของ `budgetApprovalSettings/global` (`budgetActiveRounds` และค่า legacy) การแยก `services/budget/rounds` เป็น model migration แยกจากการย้าย path
7. retention ใช้ `path.split('/')[0]`, allowlist ชื่อ collection, regex ของ browser paths และ collectionGroup('browsers'); หลังรวมหมวด root จะไม่บอกชนิดข้อมูล ต้องแทนด้วยตัวจำแนกชนิดจาก path ที่ตรวจสอบได้
8. collection ชื่อ `requests`, `settings`, `projects` จะใช้หลายหมวด ห้ามทำ collectionGroup query หรือ rules แบบ wildcard กว้างจนข้ามขอบเขตบริการ ต้องตรวจ index และ scope ราย query

## งานอ้างอิงที่ต้องย้ายพร้อมข้อมูล

| งาน | จุดอ้างอิงสำคัญ |
| --- | --- |
| บัญชี/ผู้ดูแล | functions/system-admin-access.js, system-admin-invitations.js, firestore.rules |
| สตาฟ/ต่ออายุ | functions/staff-year-mutations.js, staff-direct-assignment.js, staff-accounts.js, retention-service.js |
| ปี/ผู้ลงนาม | functions/academic-years.js, web/js/features/project/app.document-signers.js |
| งบ/รอบ | functions/budget-rounds.js, functions/budget-requests.js, หน้า budget และ work queue/history |
| โครงการ/backup | functions/project-live/cloud.mjs, live-store.mjs, record-store.mjs, service.mjs และ tools/project-pilot |
| Visitors/retention | web/js/integrations/app.firebase-bootstrap.js, functions/retention-service.js, firestore.rules |
| ทั้งระบบ | web/js/core/app.config.js, firestore.indexes.json, preview/emulator seeds, release tools และ tests |

## สถานะงานถัดไป

สำรวจโครงสร้างและสถานะ cloud เสร็จใน scope ข้างต้น ขั้นต่อไปคือล็อก mapping พร้อมสำรวจฟิลด์/reference ที่จำเป็นแบบลดการอ่านข้อมูลส่วนบุคคล จัดทำ rules diff และแผน backup/restore ทั้งฐาน ก่อนสร้างเครื่องมือที่เขียนข้อมูลจริง ยังไม่ถือว่าผ่าน acceptance ด้านเนื้อหา สูตร หรือสิทธิ์ และยังไม่สลับ production

รันเครื่องมืออ่านอย่างเดียวซ้ำได้ด้วย:

```sh
node tools/migrations/inventory-database.mjs
node tools/migrations/inventory-database.mjs --nested
node tools/migrations/inventory-database.mjs --cloud
```

`--nested` ตรวจทุก document เพื่อหา subcollections จึงมีคำขอ metadata จำนวนมาก (รอบนี้รวม 9,774 requests); ไม่ควรรันซ้ำโดยไม่มีเหตุ ใช้ root count เมื่อต้องการภาพรวมเท่านั้น รายงาน cloud ระบุความสำเร็จแยกแต่ละ API; `completeForScope` เป็นสถานะการสำรวจ Firestore ไม่ใช่การยืนยันทุกบริการ cloud
