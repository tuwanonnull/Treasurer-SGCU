# แบบย้ายฐานข้อมูลรุ่น 1: จัดหมวดก่อนเปลี่ยนโมเดล

สถานะล่าสุด (11 ธันวาคม 2569): ขั้น 4 ผ่านครบ 6 กลุ่มใน Emulator และ **ย้าย/สลับ production เป็น grouped-v1/epoch 2 แล้ว** คัดลอกและตรวจ 8,743 เอกสาร เปิดเขียนและคืน Scheduler ครบ ตาม [ผล cutover production](production-migration-report-2026-12-11.md) เหลือ cleanup หลังครบ 14 วัน ข้อความความคืบหน้าด้านล่างเป็นประวัติแต่ละรอบ

สถานะเมื่อออกแบบ: ล็อกแบบเส้นทางและเงื่อนไขการย้ายสำหรับพัฒนาเครื่องมือ ขั้นที่ 2 เสร็จในขอบเขตนี้ ยังไม่มีเครื่องมือเขียน production และยังไม่ผ่าน content/reference preflight หรือการซ้อมกู้คืน

อัปเดตขั้นที่ 3: มี [เครื่องมือสำรองและซ้อมย้าย](database-transfer-tooling.md) พร้อมการทดสอบ restore ด้วย fixtures ใน Emulator แล้ว ข้อความว่าไม่ผ่านการซ้อมกู้คืนข้างต้นหมายถึงข้อมูลจริงและ workflow production ไม่ใช่การทดสอบเครื่องมือด้วย fixtures

อ้างอิง main `710db73`, [ผลสำรวจ](database-inventory-2026-12-10.md) และ [แผนภาพรวม](database-organization-plan.md) แบบที่ใช้ตรวจด้วยเครื่องอยู่ใน [database-layout.mjs](../../tools/migrations/database-layout.mjs)

## สิ่งที่ล็อกแล้ว

1. ใช้ 7 หมวดระดับบน: identity, personnel, organizations, projects, services, content, system
2. **รอบ A ย้าย path โดยรักษาโมเดล:** ID, ฟิลด์, ชนิดข้อมูล, business timestamps, สถานะ และต้นทางสิทธิ์เดิม ไม่รวมบัญชี เปลี่ยนอีเมลเป็น UID แยกรอบงบ หรือแปลงสูตรโครงการในรอบเดียวกัน
3. **รอบ B เปลี่ยนโมเดลแยกบริการ:** สตาฟ UID-only, ลดสำเนาประวัติ, โครงการ v1 → โมเดลอ่านง่าย, แยกรอบงบและตัวแทนองค์กร ต้องมี acceptance และแผนย่อยของแต่ละเรื่อง ไม่ใช่เงื่อนไขเริ่มจัดหมวด content
4. รักษาข้อมูลแม่ที่ไม่มี document แต่มีลูก ใช้ mapping ของลูกโดยตรง และสร้างเฉพาะเอกสารรวมหมวดที่ระบุใน manifest ห้ามสร้าง grant หรือข้อมูลธุรกิจเพื่อเติมแม่ให้ครบ
5. ไม่ย้าย Firebase Auth หรือ object Storage ในรอบ A เส้นทางไฟล์เดิมยังใช้ได้ การปรับโครงสร้างไฟล์แยกจาก Firestore
6. เก็บนโยบาย retention เดิม และวันเริ่มนับเดิม ไม่มีการเปิด retention โดยเป็นผลข้างเคียงของการย้าย

## ข้อยุติเส้นทางที่ต้องรักษาข้อมูลเก่า

| ข้อมูล | เส้นทางรอบ A | เหตุผล/รอบ B |
| --- | --- | --- |
| staffProfiles | personnel/main/legacyProfiles/{email} | ยังเป็น authority; ย้าย helper และ service ทั้งหมดให้ตรงกันก่อนลดบทบาท |
| staffAccounts | personnel/main/staffAccounts/{uid} | ยังเป็น view ที่ซิงก์ในรอบ A ไม่กลายเป็นแหล่งสิทธิ์เพียงเพราะย้าย |
| positions ใต้บัญชี | personnel/main/staffAccounts/{uid}/assignments/{id} | คง stable ID และสถานะ removed/inactive |
| applications ใต้บัญชี | personnel/main/staffAccounts/{uid}/legacyApplications/{id} | 44 สำเนาเทียบกับต้นฉบับ 40 รายการ มีประวัติที่ลบจากต้นฉบับ ต้องเก็บจนตรวจและย้ายหลักฐานครบ |
| ใบสมัคร/แต่งตั้งต้นฉบับ | personnel/main/staffApplications/{id} | sourceApplicationId ไม่เปลี่ยน |
| systemAccess | identity/main/accessConfiguration/{id} | administrators registry ยังเป็น authority; status ยังควบคุม bootstrap |
| systemAdminGrants | identity/main/administrators/{uid} | คงบทบาทสำเนาสิทธิ์เดิม ไม่ใช้แทน registry โดยพลการ |
| projectSystemAdmins | identity/main/legacyProjectAdministrators/{uid} | คง project fallback เดิม ไม่ยกระดับเป็นแอดมินระบบ |
| projectAdminAudit | system/audit/projectEvents/{id} | ไม่บังคับใส่ปีเมื่อเอกสารไม่ได้บันทึกปีชัดเจน |
| projectDatasets/year2568-initial | projects/2568/datasets/year2568-initial | คง v1 และ payload; config ยังคง selector เดิม |
| projectRecordDatasets | projects/{verifiedYear}/datasets/{datasetId} | ยังไม่พบ production; ต้องมี binding ยืนยันปี และห้ามชน ID กับ v1 |
| budgetApprovalSettings/global | services/budget/settings/global | budgetActiveRounds และฟิลด์ legacy อยู่ด้วยกันเหมือนเดิมก่อนแยก rounds |
| staffAccountSyncState | system/migrations/staffAccountSyncState/{id} | เก็บ evidence เดิม แต่ rebuild fingerprint สำหรับ path ใหม่ในขั้นตอนควบคุม |

ค่าปี dataset ที่ยืนยันจาก config ในรอบสำรวจคือ `projectDatasets/year2568-initial → 2568` เท่านั้น หากพบชุดใหม่หรือปีเปลี่ยน ต้องหยุด preflight และทบทวน binding ไม่เดาจากชื่อ dataset

ผลเช็กเส้นทาง ณ inventory เดิม: 78 กติกาครอบคลุม 500 collection paths จาก 44 roots ซึ่งแทน 8,726 เอกสาร ไม่มี path ที่ตกหล่นในการสำรวจรอบนี้ การเช็กใช้ ID ตัวอย่างต่อ collection จึง **ไม่ใช่** การพิสูจน์ว่าข้อมูลทุก document/reference ไม่ชนกัน; เครื่องมือรอบถัดไปต้องตรวจ ID จริงทุกตัวก่อนเขียน

## ขอบเขตสิทธิ์

หลักคือคงเงื่อนไขเดิมที่กำหนดไว้ใน rules/backend พร้อมแก้ lookup paths ไม่ให้ชื่อหมวดใหม่ขยายสิทธิ์ การปรับนโยบายที่ต่างจาก production ต้องแยกแสดงใน release และทดสอบชัดเจน

| ข้อมูล | สิทธิ์ที่ต้องคงไว้ |
| --- | --- |
| users | เจ้าของ UID แก้โปรไฟล์ตามเงื่อนไขเดิม; เจ้าของ/สตาฟอ่าน; client ลบไม่ได้ |
| accessRequests | legacy อ่านโดยหัวหน้าสตาฟและหยุดเขียน; คำขอใหม่ใช้ emailAccess |
| emailAccess | เจ้าของอ่านของตน/ยื่นคำขอตามสถานะ; หัวหน้าสตาฟจัดการ ไม่เปลี่ยนไปให้ทุก signed-in อ่าน |
| accessConfiguration | client get เฉพาะ status เมื่อเข้าสู่ระบบ; registry และการเขียนผ่าน backend |
| administrators | client get grant ของ UID ตนเอง; list/write ผ่าน backend |
| adminInvitations, legacyProjectAdministrators | backend เท่านั้น ตามบทบาทและ scope เดิม |
| legacyProfiles, staffAccounts และลูก | เจ้าของ/สตาฟอ่าน; backend เขียน; ไม่มีสิทธิ์เพิ่มจาก view |
| staffApplications | ผู้ใช้สร้าง pending ของตน; เจ้าของ/สตาฟอ่าน; backend เปลี่ยนผล |
| องค์กร/ตัวแทน | catalog active เปิดอ่านตามเดิม; สมัครของตน; จัดการตามสิทธิ์ปีและหัวหน้าสตาฟ |
| พัสดุ/งบ | คง owner/email/year checks, atomic counter และ stock checks แยกตามบริการ |
| ห้องประชุม | rules ปัจจุบันเปิดอ่าน bookings/rooms/holidays; การเปลี่ยนความเป็นส่วนตัวเป็นงานแยก ไม่เปลี่ยนเงียบ ๆ ระหว่างย้าย |
| polls และลูก | คง owner/ผู้แทน/ปี, การปิดโหวต และ getAfter ที่อ้าง meeting/poll ให้ครบ |
| โครงการ | client Firestore deny; API ตรวจ token, account, dataset grant และสถานะ active ใน transaction |
| ข่าว/ดาวน์โหลด | public อ่าน published; สตาฟอ่านและจัดการตามเดิม |
| configuration/cache | public อ่านเฉพาะข้อมูลที่เดิมเปิด; ข้อมูลภายในไม่ใส่รวมกับ public config |
| audit | generalEvents รับ client append ที่ตรวจแล้วและสตาฟอ่าน; admin/project/retention events ผ่าน backend ตามเดิม |
| retention/migrations/backups/push internals | client deny ยกเว้น API ที่ตรวจสิทธิ์; โฟลเดอร์แม่ไม่เปิดอ่านข้อมูลลูกทั้งหมด |
| analytics | คงตัวนับเพิ่มทีละหนึ่งเฉพาะวันกรุงเทพฯ และ unique marker แบบ atomic |

ห้ามใช้ `match /services/{document=**}` ที่เปิดอ่าน/เขียนรวม หรือ collectionGroup('requests') เพื่อรวมคิวข้ามบริการโดยไม่มี query/rules ที่ตรวจ scope ชื่อ subcollection ซ้ำไม่ได้หมายถึงสิทธิ์ร่วมกัน

### ส่วนต่าง rules ที่ยืนยันแล้ว

อ่าน release จริงและ diff กับไฟล์ใน main วันที่ 10 ธันวาคม 2569: ส่วนต่างที่พบเป็นชุด retention ได้แก่ expiry checks ระดับโปรไฟล์/ตำแหน่ง/ปี, การรักษา retentionHold, server-only retention collections และ closedAt ของ budget meeting ไม่ใช่การเปลี่ยน schema paths ที่ deploy แล้ว

ก่อนย้ายต้องเลือก baseline release เดียวกันทั้งเว็บ/backend/rules: ใช้ main พร้อม retention compatibility แต่ยังไม่ initialize/enable งานลบ และทดสอบว่าข้อมูลเดิมที่ไม่มี expiry ยังใช้งานตามเดิมได้ หาก deployment อื่นเข้าระหว่างนี้ต้องทำ diff ใหม่ การปรับ mode ไม่คืนสิทธิ์ที่หมดอายุ

สำเนา rules จริงเก็บส่วนตัวใน `.local/database-inventory/2026-12-10T14-11-48-564Z/deployed-firestore.rules` การสำรวจนี้ไม่ได้ deploy rules

## References, timestamps และ state

| ชนิด | การจัดการ |
| --- | --- |
| ID อ้างอิง เช่น meetingId, sourceApplicationId, borrowProjectId | คง ID; เปลี่ยนตัวสร้าง path ที่ใช้ resolve |
| Firestore DocumentReference | preflight ต้อง enumerate แบบ typed; แปลงเฉพาะ reference ที่มี mapping; unknown หยุด ไม่มีการ replace string ทั้งเอกสาร |
| live path string เช่น legacyProfilePath | allowlist transform และบันทึก before/after; ไม่เปลี่ยนข้อความทั่วไป |
| audit path/hash | เก็บหลักฐานเดิม; resolver ใช้ mapping เพื่อตามไปข้อมูลปัจจุบัน การลบตาม retention ต้องตามได้ทั้งรุ่น |
| fingerprint ของ sync/cursor | แยก original evidence และ runtime state ใหม่; เริ่มหลัง copy+verify และกำหนด writer ใหม่แล้ว |
| createdAt/updatedAt/วันหมดอายุในฟิลด์ | เก็บชนิดและค่าที่มีอยู่; ห้ามใช้ serverTimestamp ตอน copy |
| Firestore createTime/updateTime metadata | ปลายทางจะได้ metadata ใหม่; เก็บต้นฉบับใน manifest สำหรับตรวจและ concurrency ไม่อ้างว่าคง metadata ระบบได้ |
| schemaVersion/payload/สูตร | คงรุ่นเดิมในรอบ A; layoutVersion อยู่ใน migration manifest ไม่เขียนทับ business schemaVersion |

## สำรองและกู้คืน

เลือกการสำรองแบบ typed export ต่อ cohort พร้อม manifest และ checksum เป็นฐานของเครื่องมือรอบนี้ โดยต้องซ้อม restore ไป isolated emulator/test database ก่อนใช้งานจริง ไม่มี export ลง `web/`, `dist/` หรือ Git

ต้องเก็บทุก document และลูก รวม missing-parent paths; รักษา Timestamp แบบ seconds/nanoseconds, bytes, GeoPoint, DocumentReference, int64, arrays/maps และชนิดพิเศษที่พบ ห้าม round-trip ผ่าน JSON ธรรมดาจนสูญเสียชนิดหรือ precision รายการชนิดที่ไม่รองรับทำให้ preflight ไม่ผ่าน

backup เก็บ scope, source project/database, layout version, commit, rules/indexes snapshot, จำนวนตาม collection, checksum รายรายการ/manifest และ source updateTime พร้อม checkpoint การสำรอง metadata ที่ทำแล้วไม่ใช่ backup เนื้อหา

ก่อน production ต้องมีสำเนาเนื้อหาทั้งฐานที่ตรวจสอบได้ และ fresh cohort export หลังปิดการเขียนของ cohort นั้น สำเนาหลักเก็บนอก repository และมี off-device copy ที่จำกัดสิทธิ์ ไม่ใช้ project-live backup แทน backup หมวดอื่น ทดสอบ restore และ replay งานหลังจุดสำรองด้วยข้อมูลจำลองก่อน

นโยบายอายุของสำเนา/manifest และที่เก็บ off-device ต้องระบุใน runbook ก่อน apply ไม่ตั้ง public bucket หรือเปิด PITR/บริการที่มีค่าใช้จ่ายโดยอัตโนมัติจากเครื่องมือย้าย

## ขั้นตอน cutover ต่อ cohort

1. Preflight ใหม่: ตรวจ commit/rules/jobs, source+target state, dataset bindings, actual IDs, references และ backup readiness; target ที่มีข้อมูลอยู่แล้วต้องเป็นของ run เดิมและตรวจ checksum ไม่เขียนทับเงียบ ๆ
2. เตรียม backend/client รุ่นที่อ่าน legacy ได้และเลือก layout ต่อ cohort ได้, deploy destination indexes/rules แบบจำกัดสิทธิ์ ปลายทางยังไม่มีผู้เขียนใช้งาน
3. ปิดการเขียน cohort ชั่วคราวที่ **server/rules** รวม Admin SDK jobs ที่เกี่ยวข้อง ไม่ใช้แค่ปิดปุ่มหน้าเว็บ; client เก่า/offline ต้องถูกปฏิเสธที่ path เก่าเมื่อกลับมาออนไลน์
4. Export cohort ใหม่ภายใต้การหยุดเขียน คัดลอกแบบ create-only/resume แล้วตรวจ count, typed content, references, holds, grants และข้อมูลลูก
5. เปลี่ยน config ให้ reader/writer และ jobs ของ cohort ใช้ใหม่ อัปเดต/สร้าง cache ที่เกี่ยวข้องใหม่และบังคับ client เก่า refresh คง path เก่า read-only เฉพาะเท่าที่จำเป็น
6. ทดสอบ owner/staff ต่างปี/admin/outsider และ workflow จริงตามขอบเขต; เปิดเขียนปลายทางเมื่อผ่าน มีที่บันทึก migration status ที่ไม่อาศัยหมวดที่กำลังสลับ
7. เก็บรายการเดิมตามระยะ rollback ที่กำหนดและ retention เดิม ตรวจไม่มี readers/writers/jobs เก่าก่อนขั้นเก็บกวาด

ก่อนเปิด writer ใหม่ การกลับต้นทางต้องตรวจ snapshot ตรงกันและควบคุม writer เก่าครบ หลังมีการเขียนปลายทางแล้ว ข้อตกลงที่ผ่านการซ้อมคือ rollback ไปแอปรุ่นที่รองรับ grouped โดยคง grouped active และเพิ่ม epoch สร้างสำเนากู้คืน legacy จากข้อมูลล่าสุดภายใต้ freeze แต่ไม่เปิดเส้นทาง legacy กลับ เพื่อป้องกันแท็บเก่า/offline queue การกู้คืนรักษางานเพิ่ม/แก้ไข/ลบและไม่คืนสิทธิ์ที่ถูกถอนหรือข้อมูลที่ลบตาม retention ดูรายละเอียดในผลซ้อม cutover

## ลำดับและ dependency

1. **content:** newsItems + downloadDocuments พร้อม cache ที่เกี่ยวข้องและ audit adapter เริ่มนำร่อง 51 เอกสารจากรอบสำรวจ; authority สตาฟยังใช้เดิม
2. **organizations:** catalog/chart/representative applications; ยังไม่แยก representatives model
3. **services:** rooms, borrowing, budget แยก cohort; counters/reservations และ meeting/poll children ย้ายใน cohort เดียวกัน
4. **projects:** config/grants/dataset/backup adapters พร้อมกัน คง v1 และ private objects เดิม
5. **personnel + identity:** เปลี่ยน lookup authority, registry/status/grants, staff sync, invitation และ annual services เป็น dependency release เดียว; รอบ A ยังมี legacyProfiles
6. **system:** ส่วนที่แต่ละ cohort ใช้ย้ายตาม dependency; analytics/notifications ย้ายเมื่อ writer/jobs พร้อม ไม่บังคับรอท้ายสุดทั้งหมด

ปีการศึกษา/ผู้ลงนามและรอบงบยังอยู่ในรูปแบบเดิมระหว่างย้าย ห้ามใช้ `academicYear` ใหม่ที่เดาแทนฟิลด์เดิมที่บริการยังอ่านอยู่

## เงื่อนไขที่เครื่องมือขั้น 3 ต้องบังคับ

- ไม่มี production apply จน content/reference preflight, full/cohort backup และ restore rehearsal ผ่าน
- ครอบคลุมทุก document ID จริง ปลายทางไม่ชน; unknown path/type/reference ทำให้หยุด
- ใช้สถานะ planned → exported → copied → verified → switched; แยก cleanup ไม่ทำในคำสั่ง copy
- จำกัด project/database, cohort, layout version, expected source revision และ target baseline; resume ต้องตรวจ manifest เดิม
- การทดสอบต้องครอบคลุม token/สิทธิ์หมดอายุ การต่ออายุซ้ำ การพักลบ missing parents v1/v2 collision และ client เก่า
- ไม่ใช้ broad fallback เมื่อปลายทางว่าง ไม่เปิด retention และไม่รัน sync เขียนสองฝั่งพร้อมกัน

การทดสอบที่ทำแล้ว: 5 กรณีของ mapping ผ่าน และ coverage ของ 500 collection paths ผ่าน ไม่ได้อ้างว่า backend/rules ใหม่หรือ migration production ผ่านแล้ว

ผลซ้อมขั้นที่ 4: [content pilot](database-content-rehearsal.md) ผ่านการเพิ่ม/แก้ไข/เก็บถาวรข่าว และเพิ่ม/แก้ไข/ซ่อน/จัดลำดับเอกสาร พร้อม rules, cache isolation และ audit ใน Emulator เท่านั้น หมวดอื่นและ full-site integration ยังไม่ครบ

[องค์กร](database-organization-rehearsal.md) ผ่าน copy/resume/verify และ rules 65 กรณีใน Emulator แล้ว backend ยื่นงบที่อ่านคำขอตัวแทนปรับ reader ตาม marker ใน transaction และซ้อมผ่าน 26 checks ต้อง deploy reader นี้พร้อมหมวดองค์กร แม้ข้อมูลบริการงบจะย้ายภายหลัง ซ้อม UI และ endpoint ยื่นงบผ่าน Functions runtime/Auth Emulator แล้ว ผ่าน Firebase browser SDK สำหรับ workflow ผู้สมัคร/ยื่นงบ รวมการแก้ไขและ stale revision แล้ว ยังเหลือ full-site integration และ workflow อื่นตามผลซ้อม

กลุ่มบริการเพิ่ม mapping สำหรับ writer ปัจจุบัน `budgetRequestAudit` และ `budgetRoundAudit` อีก 2 กติกาไปหมวด system/audit (รวม 80 กติกา) โดยยังไม่ย้าย audit writers ในกลุ่มบริการ ดู [ผลซ้อมบริการ](database-services-rehearsal.md)
