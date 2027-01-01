# การซ้อมหมวดระบบสนับสนุนและงานอัตโนมัติ

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

วันที่ 11 ธันวาคม 2569 — **ปิดกลุ่ม 5 ของขั้น 4 ตามเกณฑ์ Emulator แล้ว** ไม่มี deploy หรือ production writes

## โครงสร้าง

| กลุ่มย้าย | ปลายทาง |
| --- | --- |
| configuration | `system/configuration/{settings,academicYears}` |
| cache | `system/cache/entries` |
| audit | `system/audit/{generalEvents,adminEvents,staffEvents,academicYearEvents,projectEvents,budgetRequestEvents,budgetRoundEvents}` |
| retention | `system/retention/{settings,runs,cursors,audit}` |
| notifications | `system/notifications/{subscriptions,events,rateLimits,deviceLocks}` |
| analytics | `system/analytics/{dailyVisits,dailyUniqueVisits,pageVisits,totals}` |
| migration-state | `system/migrations/{staffAccountSyncState,issues}` |

รวม 24 roots เดิม คง ID, timestamps และข้อมูลลูกเดิม รวม actions ของโควตา, days/unique/browsers ของสถิติ ไม่ตั้งต้นยอดใหม่หรือสร้างสิทธิ์จากข้อมูลประวัติ สถานะ backup โครงการยังอยู่ `projects/{year}/backupStatus/latest` ตามกลุ่ม 3; ไม่มีการย้าย Storage object ในกลุ่มนี้

Client เลือกด้วย `firestore.systemLayouts` แยก 7 กลุ่มตอนโหลดหน้า Backend อ่าน `system/migrations/layout/{cohort}` และตรวจซ้ำใน transaction ใช้ร่วมกับ adapter บุคลากรและโครงการได้ Missing marker ใช้ legacy; marker ผิดหรือ freeze ปฏิเสธการทำงาน การ freeze กลุ่มระบบใดกลุ่มหนึ่งพัก runtime ที่ใช้ system adapter ทั้งหมด เป็นมาตรการสำหรับช่วงย้าย ไม่ใช่การตั้งค่า availability แยกบริการ

แคชมีช่วงเข้ากันได้กับ pilot เดิม: ถ้าไม่มี marker `cache` ยังใช้เกณฑ์ content/organizations ตามเดิม เมื่อมี marker แล้ว เส้นทาง cache ที่เลือกจะเป็นแหล่งเดียวของทุก cache ID และกฎเดิมไม่เปิดเส้นทาง inactive ซ้ำ การ freeze content/organizations ยังคงพักการเขียน cache ที่ย้ายแล้วด้วย

การแจ้งเตือนใช้ฐานเดียวตลอด request/job ทั้ง subscriptions, quota, device locks และ event deduplication เก็บโควตาและ event IDs เดิมหลัง copy การพักย้ายตอบ HTTP 503 พร้อม Retry-After ฝั่ง HTTP งาน scheduler ปฏิเสธการเริ่มระหว่าง freeze การทดสอบไม่ส่ง push ออกภายนอก

Retention อ่าน policy/audit/cursor จากหมวดระบบที่ active และจำแนกชนิดจาก logical path ก่อนประเมินอายุ การล้าง browser identifiers เลือกเฉพาะ layout analytics ที่ active แม้ collectionGroup พบข้อมูลทั้งสองชุด คงยอดรวมและแยก cursor ตาม layout

## หลักฐานตรวจรับ

- 40 suites ผ่าน: 10 ชุดเดิมใน 4 combinations ของระบบและบุคลากร legacy/grouped ครอบคลุมบัญชีสตาฟ สิทธิ์รายปี ผู้ดูแล โครงการที่อ้างสิทธิ์ผู้ดูแล ปีการศึกษา งบ/รอบงบ retention การเข้าถึงอีเมล และสถิติผู้เยี่ยมชม ใช้ demo database แยกแต่ละรอบและรอ subprocess ทุกชุดจบก่อนปิด Emulator
- 138 isolation checks ผ่าน: ปิด 24 roots เก่าเมื่อ grouped, marker ผิดปฏิเสธทั้งสองเส้นทาง, freeze แคช/ค่าตั้งค่า, แคชที่ขึ้นกับ content freeze และการรับช่วงจาก pilot เดิมโดยไม่มี allow ซ้อนเปิดเส้นทาง inactive
- Copy/resume/verify/repeat/restore 32 เอกสารจำลองใน 24 roots และข้อมูลลูกผ่าน: configuration 2, cache 1, audit 7, retention 5, notifications 5, analytics 10, migration-state 2 ตรวจ source ไม่เปลี่ยนหลังงานเขียนใหม่และ restore ไป demo database แยก
- โควตาที่ใช้ไป 2 ครั้งก่อนย้ายใช้ได้อีกเพียง 1 ครั้งก่อนถูกจำกัดหลังย้าย การลงทะเบียนอุปกรณ์พร้อมกันยังจำกัด 10 เครื่องและห้ามแย่ง endpoint ของคนอื่น
- Scheduled handlers จริง `sendMeetingReminders`, `syncStaffAccounts`, `expireRetainedData` ผ่าน freeze และเส้นทาง active งานเตือนอนุมัติห้อง/สร้าง event และเรียกซ้ำไม่เพิ่ม event ไม่มี external push งาน sync/retention บันทึกสถานะในหมวดใหม่
- Retention ลบ identifiers หมดอายุ 2 รายการจาก daily/page unique เฉพาะ active layout ยอดรวมยังอยู่ และ source เก่ายังไม่เปลี่ยน ข้อมูลลูกที่อยู่นอกชนิดที่นโยบายรองรับยังอยู่ การซ้อน adapter ระบบกับบุคลากรอ่าน assignments/legacyApplications ได้ถูกต้อง
- Browser บน built site + SDK + Auth/Functions Emulator ผ่าน runtime settings, visitor counters และ audit ใน system paths โดยไม่มีข้อมูลใหม่ใน roots เก่า พร้อมชุด full-site และอนุมัติ/ถอนตำแหน่งจากกลุ่ม 4 ไม่มี external requests
- `npm run check` ผ่าน, Functions 88 ผ่าน/1 skip, tests ของ content/organization/mapping/typed backup 21 ผ่าน และ `git diff --check` ผ่าน

หลักฐานอยู่ใน `.local/system-rehearsal/{suites,transfer-result,isolation-result,browser-result}.json` ผลนี้ไม่ใช่การตรวจการส่ง push จริง การเขียน Storage จริง หรือการวัดประสิทธิภาพ production

## ตรวจซ้ำ

```sh
node tools/migrations/prepare-system-rehearsal.mjs --with-content
node tools/migrations/prepare-people-runtime-rehearsal.mjs
npm run build
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-budget-meeting --config config/firebase/migrations/firebase.system-migration-test.json 'node tools/migrations/run-system-rehearsal.mjs && node tools/migrations/test-system-transfer.mjs && node tools/migrations/test-system-isolation.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only auth,firestore,functions --project demo-organization-rehearsal --config config/firebase/migrations/firebase.system-runtime-migration-test.json 'node tools/migrations/test-organization-full-site.mjs --group-one --people --system'
npm run check
npm --prefix functions test
```

ผลซ้อมเก็บใน `.local/system-rehearsal/` ชุด browser เปิดการนับสถิติใน local preview เฉพาะ server ซ้อมที่บังคับ demo emulators เท่านั้น เว็บ production ยังคงป้องกัน localhost ไม่ให้เพิ่มยอดจริง

## ขอบเขตที่ยังต้องทำก่อนย้ายจริง

กลุ่ม 6 ต้องซ้อมหยุดและรอ job ที่กำลังทำงานให้จบก่อนเปลี่ยน marker โดยเฉพาะงานส่ง push และ backup ไป Storage ซึ่งย้อนผลภายนอกด้วย transaction ไม่ได้ รวมแท็บเก่า การเก็บงานเขียนหลังสลับ และ rollback การประเมิน latency/indexes กับ production ยังต้องตรวจแยก เครื่องมือ Admin SDK ที่ข้าม adapter ต้องหยุดหรือปรับก่อน cutover ผล Emulator ไม่ใช่การอนุมัติ deploy หรือย้าย production
