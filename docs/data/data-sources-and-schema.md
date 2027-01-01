# แหล่งข้อมูลและโครงสร้างฐานข้อมูล

สถานะอ้างอิงวันที่ 11 ธันวาคม 2569: **grouped-v1 / epoch 2** ตาม [บันทึก cutover](../migrations/production-migration-report-2026-12-11.md) และ [deployment stage](../../deployment/migration-stage.json) หน้านี้ตรวจจาก repository ไม่ใช่การสำรวจคลาวด์สด

## แหล่งข้อมูล

| ส่วน | แหล่งข้อมูล |
| --- | --- |
| Project Status / ภาพรวมโครงการจากชีต | Google Sheets CSV ผ่าน `sheets.projectSources` |
| ระบบจัดการโครงการจริง | `projectLiveApi`, Firestore และ private bucket |
| ข่าวและเอกสารดาวน์โหลด | local/public cache และ Firestore; Sheets fallback ใช้ได้เฉพาะเมื่อมี URL ตั้งไว้ |
| ทะเบียนองค์กรและทำเนียบทีม | public cache / Firestore ตามสิทธิ์ |
| รายการพัสดุ | Sheets CSV ตาม `features.borrowAssets.useCsvAssetCatalog`; มีเส้นทาง Firestore catalog |
| คำขอ การอนุมัติ บัญชี สิทธิ์ และการตั้งค่า | Firestore และ Functions ตาม workflow |

ค่าตั้งต้นอยู่ใน [app.config.js](../../web/js/core/app.config.js) แต่การใช้งานจริงต้องพิจารณา runtime configuration, cache และ deployment stage ร่วมด้วย

## เส้นทาง Firestore หลัง cutover

ตารางนี้แสดงเส้นทางหลัก ไม่ใช่ schema ครบทุก subcollection ใช้ [database-layout.mjs](../../tools/migrations/database-layout.mjs) เป็นรายการ mapping ที่เครื่องมือใช้ และ [แบบ cutover](../migrations/database-cutover-design.md) สำหรับข้อกำหนด ID, reference, สิทธิ์ และ timestamps

| ข้อมูล | ชื่อเดิมใน baseline | เส้นทาง grouped |
| --- | --- | --- |
| ผู้ใช้ | `userProfiles/{uid}` | `identity/main/users/{uid}` |
| ทะเบียนแอดมินระบบ | `systemAccess/administrators` | `identity/main/accessConfiguration/administrators` |
| สถานะการตั้งทะเบียนแอดมิน | `systemAccess/status` | `identity/main/accessConfiguration/status` |
| บัญชีสตาฟ | `staffAccounts/{uid}` | `personnel/main/staffAccounts/{uid}` |
| ตำแหน่งของบัญชี | `staffAccounts/{uid}/positions/{id}` | `personnel/main/staffAccounts/{uid}/assignments/{id}` |
| ใบสมัครใต้บัญชี | `staffAccounts/{uid}/applications/{id}` | `personnel/main/staffAccounts/{uid}/legacyApplications/{id}` |
| ใบสมัครสตาฟ | `staffApplications/{id}` | `personnel/main/staffApplications/{id}` |
| ทะเบียนองค์กร | `organizationCatalog/{id}` | `organizations/main/catalog/{id}` |
| ทำเนียบทีม | `orgStructureMembers/{id}` | `organizations/main/chartMembers/{id}` |
| ข่าว | `newsItems/{id}` | `content/main/news/{id}` |
| เอกสารดาวน์โหลด | `downloadDocuments/{id}` | `content/main/documents/{id}` |
| คำขอยืมพัสดุ | `borrowAssetRequests/{id}` | `services/borrowing/requests/{id}` |
| การจองห้อง | `meetingRoomBookings/{id}` | `services/rooms/bookings/{id}` |
| คำขออนุมัติงบ | `budgetApprovalRequests/{id}` | `services/budget/requests/{id}` |
| ตั้งค่าระบบ | `appSettings/global` | `system/configuration/settings/global` |
| Public cache | `publicCache/{id}` | `system/cache/entries/{id}` |
| Activity log | `auditLogs/{id}` | `system/audit/generalEvents/{id}` |
| Push subscriptions | `pushSubscriptions/{id}` | `system/notifications/subscriptions/{id}` |
| ตั้งค่าโครงการรายปี | `projectLiveConfig/{year}` | `projects/{year}/settings/runtime` |
| สถานะ backup โครงการ | `projectBackupStatus/{year}` | `projects/{year}/backupStatus/latest` |

ข้อมูลโครงการอยู่ใต้ `projects/{year}/datasets/{datasetId}` การระบุปีต้องใช้ binding ที่ตรวจแล้ว ไม่อนุมานจากชื่อ dataset เอง รายละเอียด mapping ของ records, views, audit และ subcollections อยู่ในไฟล์ mapping ข้างต้น

รอบ cutover ย้าย path โดยรักษาโมเดลและ ID เดิม ไม่รวมบัญชีหรือเปลี่ยนรูปแบบข้อมูลพร้อมกัน ชื่อ legacy ที่ปรากฏใน baseline จึงยังมีประโยชน์สำหรับเทียบ mapping แต่ไม่ใช่เส้นทาง production โดยตรง

## ผู้ลงนามเอกสารประจำปี

ค่าผู้ลงนามอยู่ใน `system/configuration/settings/global.config.documents.signersByAcademicYear[BE year]` ฟิลด์ชื่อเต็มยังใช้กับ PDF; `nameParts` เป็น metadata `{prefix, firstName, lastName}` ของ `viceRectorName`, `presidentName` และ `treasurerName`

Backend ตรวจชื่อที่ประกอบแล้วให้ตรงชื่อเต็ม และ `saveSigners` ใช้ revision/transaction พร้อม audit ข้อมูลเก่าไม่ได้ถูก parse หรือ migrate ชื่ออัตโนมัติเมื่ออ่าน

## Retention และสิทธิ์แอดมิน

ทะเบียนแอดมินกลางเป็นแหล่งสิทธิ์เมื่อ initialize แล้ว ตาม [system-admin-access.js](../../functions/system-admin-access.js); การแก้เอกสาร legacy project admin อย่างเดียวไม่เพิกถอนสมาชิกในทะเบียนนี้

นโยบาย retention มีในซอร์ส แต่ release ปัจจุบันตัด endpoint/job ออก ดู [ขอบเขตการเปิดใช้งาน](data-retention.md) จึงไม่อนุมานว่ามีการลบข้อมูลอัตโนมัติจากการมีไฟล์นโยบายหรือ UI

## ข้อมูลเก่าและการดูแลต่อ

สำเนา legacy ที่เหลือหลัง cutover เป็นหลักฐานและส่วนหนึ่งของแผนเก็บรักษา ไม่ใช่ fallback writer ที่เปิดกลับได้ทันทีหลังระบบ grouped รับงานใหม่แล้ว ดูเงื่อนไข cleanup และการกู้คืนใน [ผล cutover](../migrations/production-migration-report-2026-12-11.md) และ [นโยบาย retention](data-retention.md)

[Data Model ก่อน grouped](../archive/data-model-before-grouped.md) เก็บตารางฟิลด์เดิมและแนวทาง Sheets migration ไว้เพื่ออ้างอิง ต้องตรวจเทียบ validation และ runtime ปัจจุบันก่อนใช้ แผนย้าย Sheets กับแผนจัดหมวด Firestore เป็นคนละงาน
