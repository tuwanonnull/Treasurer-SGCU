# แผนจัดหมวดหมู่ฐานข้อมูล

สถานะล่าสุด: **ขั้น 5 ย้ายข้อมูลจริงและขั้น 6 สลับใช้งานเสร็จแล้ว** — คัดลอก/ตรวจ 8,743 เอกสาร เปิด grouped-v1/epoch 2 และคืน Scheduler ครบ 3 งาน ตาม [ผล cutover production](production-migration-report-2026-12-11.md) เหลือขั้น 7 เก็บกวาด legacy หลังครบ 14 วัน ไม่ก่อน 25 ธันวาคม 2569 เวลา 02:42 น. Bangkok และต้องตรวจอีกครั้งก่อนลบ


> เอกสารแผนและประวัติ: สรุปสถานะด้านบนอ้างอิงผล cutover ส่วนความคืบหน้าด้านล่างเป็นบันทึกก่อนจบงาน ตารางเป้าหมายบางส่วนเป็นข้อเสนอที่ไม่ได้ใช้ในรอบ A; เส้นทางที่ใช้จริงยึด [mapping ในซอร์ส](../../tools/migrations/database-layout.mjs) และ [แหล่งข้อมูลและโครงสร้างฐานข้อมูล](../data/data-sources-and-schema.md)

## ประวัติความคืบหน้าก่อน cutover

ขอบเขต: ผู้ใช้เห็นชอบทิศทาง 7 หมวดในบทสนทนา; เอกสารนี้เป็นแบบเสนอสำหรับตรวจฐานจริงและออกแบบ migration ไม่ใช่ schema ที่ deploy แล้ว และไม่ใช่คำอนุมัติให้ลบข้อมูล production

ฐานอ้างอิงจากการตรวจ main: `710db7369d193c5207a3a75de1339e944deae828` วันที่ 10 ธันวาคม 2569 ต้องตรวจความเปลี่ยนแปลงอีกครั้งก่อนลงมือ

สำรวจ metadata production และสถานะ cloud แล้ว ดู [ผลสำรวจวันที่ 10 ธันวาคม](database-inventory-2026-12-10.md): 44 collection ระดับบน รวมข้อมูลลูก 8,726 เอกสาร โครงการจริงเป็น v1, retention ยังไม่พบ config/Functions และ rules ต่างจาก main ต้องใช้ข้อค้นพบเหล่านี้ในการล็อก mapping; ยังไม่ได้ย้ายข้อมูล

ขั้นที่ 2 ล็อกแบบรอบแรกแล้วใน [database-cutover-design.md](database-cutover-design.md) และ [mapping ที่ตรวจด้วยเครื่อง](../../tools/migrations/database-layout.mjs): **ย้าย path โดยคงโมเดลก่อน** แล้วแยกการรวมสตาฟ/แปลงโครงการเป็นงานรอบถัดไป ตารางด้านล่างเป็นทิศทางปลายทาง; กรณีที่ต้องเก็บข้อมูล legacy ชั่วคราวให้ยึดแบบ cutover รุ่น 1

ขั้นที่ 3 มี [เครื่องมือ export/plan/copy/verify และ restore](database-transfer-tooling.md) สำหรับทดสอบใน Emulator แล้ว ไม่มี production writer และยังไม่ย้ายฐานจริง

ขั้นที่ 4 ผ่าน [การซ้อมนำร่องข่าวและเอกสาร](database-content-rehearsal.md) แล้ว รวม UI, rules, cache และ audit ด้วยข้อมูลจำลอง ยังต้องซ้อมหมวดอื่นและ full-site integration ก่อนย้ายจริง

หมวดองค์กรผ่าน [การซ้อม copy/resume/verify, rules 65 กรณี และ backend ยื่นงบ 26 checks](database-organization-rehearsal.md) แล้ว เพิ่ม client paths/cache adapters พร้อม unit tests 7 กรณี และซ้อม UI, HTTP handler และ retention ตามผลด้านล่าง ผ่าน Functions runtime ของ endpoint ยื่นงบแล้ว และ Firebase browser SDK ของ workflow ผู้สมัคร/ยื่นงบแล้ว และปิดเกณฑ์เว็บเต็มระบบกลุ่ม 1 แล้ว ยังต้องซ้อมหมวดอื่นและ cutover ก่อนสลับใช้งาน

UI pilot องค์กรผ่านเพิ่ม/แก้ทะเบียน ทำสำเนาข้ามปีเฉพาะรายการที่เลือก เก็บถาวร อัปเดตแคช อนุมัติ/ยกเลิกอนุมัติตัวแทนและ audit รวม 6 เหตุการณ์แล้ว ตรวจว่าปีต้นทางและคำขอตัวแทนไม่เปลี่ยนจากการ copy/archive ใช้โมดูลจริงกับ REST bridge ใน Emulator; ยังไม่ใช่ full-site/Firebase browser SDK integration และยังมี workflow อื่นตามขอบเขตในเอกสารผลซ้อม

[rules รวม content+organizations](database-combined-rehearsal.md) ผ่าน 578 checks ใน 16 สถานะ layout/freeze และชุดสิทธิ์องค์กร 65 กรณีแล้ว ยังไม่ใช่ rules พร้อม deploy ทุกหมวด ปุ่ม import องค์กรไม่มีใน HTML ปัจจุบัน จึงเก็บเป็นโค้ด legacy ที่ยังไม่ได้ซ้อมผ่าน UI โดยไม่เพิ่มปุ่มกลับ

ทำเนียบรุ่นผ่าน UI เพิ่ม/แก้/draft/เผยแพร่กลับ/เก็บถาวรกับ rules รวมแล้ว พบและแก้แคช array ซ้อนที่ Firestore ปฏิเสธเป็น row maps พร้อม reader ที่รองรับทั้งเก่าและใหม่ ยังไม่ deploy และยังเหลือ full-site/Firebase browser SDK integration และหมวดอื่น

[Retention ของคำขอตัวแทน](database-retention-rehearsal.md) รองรับ active path, freeze ระหว่าง sweep, hold, preview และ cursor แยกเส้นทางแล้ว ผลประเมินก่อน–หลังย้ายตรงกันใน Emulator ยังไม่เปิด retention production และยังไม่ครอบคลุม adapters ของหมวดอื่น

ผู้สมัครส่งคำขอผ่าน UI → หัวหน้าอนุมัติผ่าน UI → ส่งฟอร์มงบผ่าน HTTP handler เดียวกับ Cloud Functions → ยกเลิกอนุมัติแล้ว HTTP ปฏิเสธ ผ่านการซ้อมต่อเนื่องแล้ว (403 → 200 → 403) พร้อม owner-only reads เพิ่มการซ้อมผ่าน Functions runtime และ Auth Emulator แล้ว รวม freeze/บัญชี disabled/ถอน email verification และ token ผิดรูปแบบ ผ่านทั้งหมดโดยไม่สร้างงบเพิ่ม ยังคงใช้ Firestore REST bridge และ shell ซ้อม ไม่ใช่ full-site/Firebase browser SDK หรือ Google login จริง

ความคืบหน้าขั้น 5: **จบชุดสำรองและตรวจข้อมูลจริง** — ตรวจ main/cloud/indexes ใหม่, restore/copy 8,733 เอกสารใน Emulator ผ่าน และเก็บ archive ใน private bucket พร้อมดาวน์โหลดตรวจ checksum แล้ว ตาม [ผลเตรียมย้ายฐานจริง](database-production-preparation.md) ต่อมา deploy [compatible Functions/rules/indexes](production-release-guide.md) แล้ว ยังไม่ย้าย/สลับ Firestore production; งานถัดไปเตรียม client/control ก่อน freeze และสร้างแผนย้ายจากสำเนารอบใหม่

## ผลตรวจรับทั้ง 6 กลุ่มในขั้น 4

ติดตามเป็นกลุ่มงาน โดยการผ่านหนึ่งเส้นทางไม่เท่ากับผ่านทั้งกลุ่ม:

| กลุ่ม | ผลในรอบซ้อม / ข้อจำกัดขณะนั้น |
| --- | --- |
| 1. เว็บเต็มระบบและเปลี่ยนบัญชี | **เสร็จตามเกณฑ์ Emulator**: bootstrap/navigation, desktop/mobile, deep link, forced token refresh, สลับบัญชี/ออกข้ามแท็บ, ถอนสิทธิ์สองแท็บ และบทบาทผู้ชม/นิสิต/หัวหน้า/สตาฟทั่วไป ผ่านชุด `--group-one`; ดูเกณฑ์และขอบเขตในผลซ้อมองค์กร |
| 2. งานบริการ | **เสร็จตามเกณฑ์ Emulator**: ยืม–คืน/stock/counter, ห้องประชุม/ปฏิทิน/งานอัตโนมัติ, งบ/รอบ/ประชุม/ลงคะแนน, rules ทั้งสอง layout, retention และ copy/restore ผ่าน; ดู [ผลซ้อมบริการ](database-services-rehearsal.md) |
| 3. โครงการ | **เสร็จตามเกณฑ์ Emulator**: v1 407 โครงการ/413 เอกสาร ยอด–เวอร์ชัน–ประวัติ–backup ตรงกัน, UI/service ทั้งสอง layout, สิทธิ์/freeze/restore, Auth runtime และ v2 children ผ่าน; ดู [ผลซ้อมโครงการ](database-projects-rehearsal.md) |
| 4. บุคลากร บัญชี และสิทธิ์ | **เสร็จตามเกณฑ์ Emulator**: 36 suites ใน 4 layouts, อนุมัติ/ถอนตำแหน่งผ่าน HTTP จริง, sync/retention/สิทธิ์ข้ามปี, copy/restore และป้องกันสิทธิ์เก่ากลับมา ผ่าน; ดู [ผลซ้อมบุคลากร](database-people-rehearsal.md) |
| 5. ระบบสนับสนุน | **เสร็จตามเกณฑ์ Emulator**: 40 suites, 138 isolation checks, copy/restore 32 เอกสาร, config/audit/analytics browser และ scheduled reminders/sync/retention ผ่าน; ดู [ผลซ้อมระบบ](database-system-rehearsal.md) |
| 6. สลับและย้อนกลับ | **เสร็จตามเกณฑ์ Emulator**: copy/recovery 82 เอกสาร, freeze/drain leases, แท็บเก่า/offline queue, 40 suites และ compatible rollback ที่รักษางานเพิ่ม/แก้ไข/ลบหลังสลับผ่าน; ดู [ผลซ้อม cutover](database-cutover-rehearsal.md) |

ผลเว็บเต็มระบบอยู่ใน [ผลซ้อมองค์กร](database-organization-rehearsal.md) ใช้บัญชีนิสิตจำลอง ไม่ผ่าน Google login จริง และยังไม่แก้ข้อมูล production

## เป้าหมายและผัง

ลด collection ระดับบนเหลือ 7 หมวด โดยแยกบัญชี บุคลากร องค์กร โครงการ บริการ เนื้อหา และระบบสนับสนุน ข้อมูลกลางใช้ร่วมข้ามปี ส่วนโครงการแยกปีชัดเจน คำขอบริการเก็บ `academicYear` เพื่อค้นข้ามปีได้

```text
identity/main/{users,accessRequests,emailAccess,administrators,adminInvitations,accessConfiguration,legacyProjectAdministrators}
personnel/main/{staffAccounts,staffApplications,positionCatalog,counters,renewalNotices,legacyProfiles}
organizations/main/{catalog,chartMembers,representatives,representativeApplications}
projects/{academicYear}/{settings,members,datasets,adminAudit,backupStatus}
services/borrowing/{assets,projects,requests,stockReservations,counters}
services/rooms/{catalog,bookings,holidays}
services/budget/{requests,rounds,meetings,polls,settings}
content/main/{news,documents}
system/configuration/{settings,academicYears}
system/retention/{settings,runs,cursors,audit}
system/audit/{generalEvents,adminEvents,staffEvents,academicYearEvents,projectEvents,budgetRequestEvents,budgetRoundEvents}
system/notifications/{subscriptions,events,rateLimits,deviceLocks}
system/analytics/{dailyVisits,dailyUniqueVisits,pageVisits,totals}
system/cache/entries
system/backups/runs
system/migrations/{runs,issues,staffAccountSyncState}
```

เครื่องหมาย `{a,b}` ในผังหมายถึงรายการ subcollection ไม่ใช่ชื่อ literal ส่วน `{academicYear}` คือ document ID ของปี Firestore สลับ collection/document ทุกระดับ เช่น `services/borrowing/requests/{requestId}` เอกสารรวมหมวดต้องสร้างอย่างชัดเจนพร้อม metadata ที่ไม่ลับ เพื่อให้ Console ไล่ดูง่าย ห้ามอาศัยสิทธิ์ที่ document แม่แทน rules ของข้อมูลลูก

โครงสร้างลูกสำคัญ:

- `personnel/main/staffAccounts/{uid}/assignments/{assignmentId}`: ตำแหน่งแต่ละครั้ง พร้อมปี สิทธิ์ อายุ และ ID ใบสมัคร/การแต่งตั้งต้นทาง
- `projects/{year}/datasets/{datasetId}/projects/{projectId}`: โครงการ พร้อม `changeRequests` และ `followups` เป็น subcollection
- ใต้ dataset มี `codes`, `views`, `audit` แยกจากโครงการ
- ใต้ poll คง `voters`, `participation`, `ballots` และขอบเขตการอ่านเดิม

`representatives` และ `rounds` เป็นโมเดลที่เสนอ ต้องตรวจแหล่งข้อมูลเดิมก่อนแยกออกมา ไม่สร้างสำเนาหรือแหล่งสิทธิ์คู่ขนานโดยไม่มีเจ้าของข้อมูลชัดเจน `academicYears` มีโค้ดใช้อยู่แล้วแต่ยังไม่พบ collection จริงในรอบสำรวจ จึงคง mapping ไว้โดยไม่สร้างปีใหม่เอง

## ตารางเส้นทางเดิม → เป้าหมาย

ตารางแสดง collection เว้นแต่ระบุเป็น document; คง ID และข้อมูลลูกเดิมเป็นค่าเริ่มต้น การเปลี่ยน ID ต้องมี mapping ที่ตรวจสอบได้

| เดิม | เป้าหมาย | เงื่อนไข |
| --- | --- | --- |
| userProfiles | identity/main/users | คง UID และข้อมูลบัญชีทั่วไป |
| authAccessRequests, authEmailAccess | identity/main/accessRequests, identity/main/emailAccess | คงกลไกค้นอีเมลจนกว่าจะออกแบบการเปลี่ยนตัวตนแยกต่างหาก |
| systemAdminGrants | identity/main/administrators | ตรวจความสัมพันธ์กับ registry ก่อนสลับแหล่งสิทธิ์ |
| systemAdminInvitations | identity/main/adminInvitations | คง email lookup และสถานะรับคำเชิญ |
| systemAccess | identity/main/accessConfiguration | คง bootstrap/registry semantics |
| staffAccounts | personnel/main/staffAccounts | เป้าหมายเป็นข้อมูลหลักหลังย้ายระบบเขียนและสิทธิ์ครบ |
| staffProfiles | รวมเข้าสู่ staffAccounts | ขณะนี้ยังเป็น authority; ห้ามเลิกใช้ก่อนย้ายผู้ใช้งานครบ |
| staffAccounts/*/positions | staffAccounts/*/assignments ใต้ personnel/main | คง stable ID และประวัติการถอน |
| staffApplications | personnel/main/staffApplications | รวมทั้งใบสมัครและ direct-assignment; คง sourceApplicationId |
| staffAccounts/*/applications | อ้างอิง staffApplications ต้นฉบับ | กระทบ reader/sync/retention; เก็บหลักฐานเดิมก่อนเลิกสำเนา |
| staffPositionCatalog, staffPositionCodeCounters | personnel/main/positionCatalog, personnel/main/counters | คงรหัสและการออกเลขแบบ transaction |
| staffRetentionNotices | personnel/main/renewalNotices | ตรวจ ID ที่คำนวณจากอีเมล/ตำแหน่ง |
| organizationCatalog, orgStructureMembers | organizations/main/catalog, organizations/main/chartMembers | คง ID และการอ้างอิงจากคำขอ/PDF |
| organizationRepresentativeApplications | organizations/main/representativeApplications | สิทธิ์ตัวแทนต้องมีแหล่งหลักเดียว |
| borrowProjects, borrowAssetCatalog | services/borrowing/projects, services/borrowing/assets | แยกจาก project-live |
| borrowAssetRequests | services/borrowing/requests | คงคำขอ เจ้าของ ปี และวันที่ปิด |
| borrowAssetRequestCounters, borrowAssetStockReservations | services/borrowing/counters, services/borrowing/stockReservations | ตรวจ transaction และการแข่งขันจอง |
| meetingRooms, meetingRoomBookings, meetingRoomHolidays | services/rooms/catalog, services/rooms/bookings, services/rooms/holidays | คงข้อจำกัดเวลาจองและสิทธิ์ |
| budgetApprovalRequests, budgetApprovalSettings | services/budget/requests, services/budget/settings | อนุมัติไม่เท่ากับปิดเรื่อง; คง closedAt |
| budgetMeetings, budgetMeetingPolls | services/budget/meetings, services/budget/polls | ย้ายข้อมูลลูกครบ และคงเงื่อนไข retention ระหว่างกัน |
| projectLiveConfig/{year} | projects/{year}/settings/runtime | ตรวจ active dataset และ schema จริง |
| projectAccess/{year}/members | projects/{year}/members | คง grant ที่ผูก dataset และสถานะเพิกถอน |
| projectDatasets, projectRecordDatasets | projects/{year}/datasets | รวมโมเดลในระยะเฉพาะ ไม่ปะปน v1/v2; เก็บชุด inactive ตามนโยบาย |
| projectSystemAdmins | identity/main/legacyProjectAdministrators | คง scope เดิมในรอบ A; ไม่รวมเป็นสิทธิ์ทั่วระบบ |
| projectAdminAudit | system/audit/projectEvents | เก็บ path/hash เดิม ไม่บังคับปีที่ข้อมูลไม่ได้ระบุ |
| projectBackupStatus/{year} | projects/{year}/backupStatus/latest | แยกสถานะต่อปีจากทะเบียน backup ส่วนกลาง |
| newsItems, downloadDocuments | content/main/news, content/main/documents | เริ่มทดลองย้ายหมวดนี้ก่อน |
| appSettings | system/configuration/settings | ผู้ลงนามประจำปีคงไว้ก่อน; แยกภายหลังพร้อม PDF consumers |
| academicYears | system/configuration/academicYears | มี consumer ในโค้ด แม้ไม่พบข้อมูลจริง; ไม่เดาปี |
| publicCache | system/cache/entries | เป็นข้อมูลสร้างใหม่ ไม่ใช่แหล่งข้อมูลหลัก |
| retentionSettings, retentionRuns, retentionCursors, retentionAudit | system/retention/settings, runs, cursors, audit | รักษาวัน anchor และโหมดเดิม; อัปเดต path/collection allowlist |
| auditLogs, systemAdminAudit, staffYearAudit, academicYearAudit | system/audit/generalEvents, adminEvents, staffEvents, academicYearEvents | คงสิทธิ์และนโยบายแยกตามชนิด |
| pushSubscriptions, pushNotificationEvents, pushRateLimits, pushDeviceLocks | system/notifications/subscriptions, events, rateLimits, deviceLocks | คงข้อมูลลูก ตัวล็อก quota และ deduplication |
| site_daily_visitors, site_daily_unique_visitors, site_page_visitors, site_stats | system/analytics/dailyVisits, dailyUniqueVisits, pageVisits, totals | คงยอดรวมและการหมดอายุ browser markers |
| staffAccountMigrationIssues และสถานะ sync อื่น | system/migrations/issues, runs | สำรวจ collection จริงและ fingerprint ก่อนกำหนด mapping |
| staffAccountSyncState | system/migrations/staffAccountSyncState | fingerprint อิง path ต้องแปลง/reset อย่างควบคุม ไม่คัดลอกใช้ทันที |

ตารางนี้ไม่ใช่ inventory production ที่ครบแล้ว Collection ที่ไม่รู้จักต้องบันทึกและหาผู้ใช้งานก่อนตัดสินใจ ไม่ลบเพราะไม่อยู่ในตาราง

## กติกาข้อมูลและอายุ

- ใช้ UID อ้างอิงผู้ใช้เป็นหลัก แต่ไม่เปลี่ยน ID พร้อมย้าย path โดยไม่จำเป็น
- กำหนดชนิด `academicYear` ให้เหมือนกันหลังตรวจ consumers ปัจจุบัน; ห้ามเดาปีที่ขาด
- คง timestamps เดิม โดยเฉพาะ createdAt, closedAt, retentionStartedAt, retentionExpiresAt และ legacyStartedAt การย้ายไม่ใช่การเริ่มอายุใหม่
- คง retentionHold, underReview, disputed, การระงับและการเพิกถอน ห้าม restore แล้วคืนสิทธิ์หมดอายุ
- ใช้ schemaVersion และระบุแหล่งข้อมูลหลัก/สำเนาของแต่ละหมวด
- การเปลี่ยน payload โครงการเป็นฟิลด์อ่านง่ายแยกจากการย้าย path ต้องเทียบสูตร ยอดเงิน และ backup format ก่อนเปลี่ยน
- ย้าย audit เก่าโดยรักษาหลักฐานเดิม ไม่เขียนทับ path/hash ประวัติ; เก็บ mapping ส่วนตัวที่จำกัดสิทธิ์ตามอายุที่กำหนด
- ตั้งนโยบายสำเนา migration และ backup ให้สอดคล้อง retention; restore ต้องตรวจข้อมูลที่หมดอายุหรือถูกลบไปแล้ว
- ใช้ตัวจำแนกชนิดข้อมูลจาก path ใหม่แทน `path.split('/')[0]` ใน retention และตรวจ regex/allowlist ทั้งหมด; collectionGroup ที่ชื่อซ้ำข้ามหมวดต้องจำกัด scope โดยไม่ขยายสิทธิ์

## ลำดับดำเนินงาน

1. **สำรวจแบบอ่านอย่างเดียว:** enumerate collections/subcollections จริง รวม parent ที่ไม่มี document; นับข้อมูล ตรวจ active project schema, retention mode, jobs, rules, indexes, Storage และผู้ใช้งานจาก client/backend/tools บันทึกข้อมูลส่วนตัวนอก Git
2. **ล็อก mapping และสัญญาข้อมูล:** ระบุ ID, references, source of truth, rules, queries, indexes, retention, backup และเจ้าของการเขียนทุกหมวด; ออกแบบบุคลากร/สิทธิ์ก่อน แม้ย้ายจริงท้ายสุด
3. **เตรียมเครื่องมือ:** รวม path builders ที่มี scope ชัดเจนทั้ง client/server และ manifest migration; dry-run, resumable copy, checkpoint, validation และ rollback ไม่เขียนทับข้อมูลใหม่จาก snapshot เก่า
4. **ซ้อมใน Emulator:** คัดลอกข้อมูลจำลองที่ครอบคลุม legacy, subcollections และสิทธิ์ ตรวจจำนวน/เนื้อหา/อ้างอิง ไม่ใช่เพียงจำนวนเอกสาร
5. **ย้ายทีละหมวด:** content → ทะเบียนองค์กร → งานบริการทีละบริการ → โครงการ → บุคลากร/บัญชี/สิทธิ์ โดยย้ายส่วนระบบที่แต่ละหมวดพึ่งพาไปด้วย ลำดับปรับได้จาก dependency ที่พบ
6. **สลับใช้งาน:** แต่ละหมวดต้องมีผู้เขียนหลักเพียงเส้นทางเดียว ใช้ช่วงหยุดเขียนสั้นหรือกลไกติดตาม delta ที่ออกแบบและทดสอบแล้ว เก็บการเปลี่ยนหลัง snapshot ก่อนสลับ reader ห้าม fallback ไปข้อมูลเก่าเมื่อชุดใหม่ว่างโดยอัตโนมัติ
7. **เก็บกวาด:** ตรวจ client เวอร์ชันเก่า jobs scripts และ tooling ที่ยังอ้าง path เดิม ก่อนปิดสิทธิ์เขียนและเลิกข้อมูลเก่า การลบแยกจากการสลับใช้งาน

ระหว่างย้ายต้องประสาน retention และ staff sync: กำหนดชุด authoritative ต่อรอบ ป้องกัน sync สร้างข้อมูลที่ลบแล้วกลับมา และป้องกัน worker ประมวลผลซ้ำทั้งสองเส้นทาง หากพักงาน ต้องไม่ทำให้ rules คืนสิทธิ์หมดอายุ รีเซ็ต/แปลง cursor ตาม schema ใหม่อย่างชัดเจน ไม่ใช้ cursor ของ collection เดิมต่อโดยตรง

## เกณฑ์ก่อนสลับ production

- มี backup ครอบคลุมหมวดที่จะย้ายและซ้อม restore แล้ว (projectLiveBackup เดิมไม่ครอบคลุมทั้งฐาน)
- จำนวน เนื้อหา references และข้อมูลลูกครบ; โครงการต้องเทียบยอดและประวัติด้วย
- owner/staff ต่างปี/admin/ผู้ไม่มีสิทธิ์ผ่านชุดทดสอบ รวมการถอนสิทธิ์และแท็บ client เก่า
- การจอง ออกเลข อนุมัติซ้ำ ต่ออายุ และ transaction พร้อมกันยังถูกต้อง
- retention preview ให้ผลเท่ากันก่อน/หลัง รวมวันสิ้นเดือน รายการพัก และข้อมูลลูก
- indexes พร้อม และอ่าน/เขียน/latency อยู่ในขอบเขตที่ตกลงจากการวัด
- ระบุจุดย้อนกลับและวิธีรักษางานที่เขียนหลังสลับแล้ว การชี้กลับ snapshot เก่าอย่างเดียวไม่ใช่ rollback ที่เพียงพอ
- deploy backend/rules/web/jobs ที่เข้ากันได้; merge เข้า main ไม่ใช่หลักฐานว่า Functions/rules ถูก deploy แล้ว

## ขอบเขตที่แยกไว้

Firebase Auth ไม่ได้ย้ายตาม Firestore path; การลบตำแหน่งไม่ลบบัญชีทั่วไป ไฟล์ Storage และ private bucket ต้องทำ inventory และ mapping แยก ไม่ย้าย object เพียงเพราะย้าย metadata ส่วน Google Sheets ที่ยังเป็นแหล่งข้อมูลให้คงพฤติกรรมเดิมจนมีแผนย้ายของบริการนั้น

เอกสารอ้างอิง: [โมเดลปัจจุบัน](../data/data-sources-and-schema.md), [บัญชีสตาฟ](staff-account-migration.md), [retention](../data/data-retention.md), [project-live](../projects/project-management-guide.md), [การสำรองและเฝ้าระวัง](../operations/monitoring-and-incidents.md)

บันทึกซ้อมระหว่างพัฒนา: workflow ผู้สมัคร/อนุมัติ/ยื่นงบผ่าน Firebase browser SDK 10.12.2 กับ Auth, Firestore และ Functions Emulator แล้ว รวมการแก้ไขด้วย Timestamp จริง และการปฏิเสธฟอร์มค้างด้วย 409 โดยรักษาข้อมูลใหม่ ไม่มี production writes ยังเหลือ full-site bootstrap/navigation, workflow อื่น และหมวดข้อมูลอื่น ขั้นที่ 4 ยังไม่เสร็จ

บันทึกก่อนย้ายจริง (11 ธันวาคม 2569): **ขั้น 4 เสร็จครบทั้ง 6 กลุ่มตามเกณฑ์ Emulator** ดู [ผลซ้อม cutover และเงื่อนไขก่อนย้ายจริง](database-cutover-rehearsal.md) ข้อความผลซ้อมก่อนหน้านี้เป็นประวัติความคืบหน้า เหลือขั้น 5 ย้ายข้อมูลจริง, ขั้น 6 สลับ production และขั้น 7 เก็บกวาด โดยต้องเตรียม backup/restore ของข้อมูลจริงและตรวจ release ก่อน ยังไม่เขียน Firestore production หรือ deploy; มีสำเนานอกเครื่องใน private Storage ตามผลขั้น 5 แล้ว; rollback หลังเปิดเขียนใช้แอปรุ่นที่รองรับ grouped และคง grouped active ไม่เปิดเส้นทาง legacy ให้แท็บเก่ากลับมาเขียน
