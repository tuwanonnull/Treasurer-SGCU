# Handover Guide

> เอกสารย้อนหลัง: เก็บต้นฉบับก่อนจัดระเบียบวันที่ 11 ธันวาคม 2569 ข้อความสถานะและคำสั่งในไฟล์นี้อาจถูกแทนที่แล้ว อ่าน [คู่มือปัจจุบัน](../operations/maintainer-guide.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md) ก่อนใช้งาน

เอกสารนี้เป็นคู่มือส่งต่อระบบ Treasurer SGCU ให้รุ่นถัดไป โดยเน้นสิ่งที่ต้องรู้ก่อนแก้เว็บหรือดูแลข้อมูล

## Current Status

ตรวจเทียบกับซอร์สเมื่อ 23 พฤศจิกายน 2569 ดูแผนผังแหล่งข้อมูลล่าสุดใน [แหล่งข้อมูลและโครงสร้างฐานข้อมูล](../data/data-sources-and-schema.md) ข้อความนี้ไม่ยืนยันว่า rules/functions/config ชุดนี้ถูก deploy แล้ว ต้องตรวจ release และ Firebase Console แยกต่างหาก

ระบบตอนนี้ยังเป็น static web app แต่ข้อมูลบางส่วนย้ายมา Firestore แล้ว และบางส่วนยังใช้ Google Sheets เป็น source หลัก

สถานะสำคัญ:

- ข่าวและประกาศใช้ local/public cache และ `newsItems`; fallback Sheets เป็น legacy และต้องมี URL ตั้งไว้
- เอกสารดาวน์โหลดใช้ local/public cache และ `downloadDocuments`; fallback Sheets เป็น legacy และต้องมี URL ตั้งไว้
- ทะเบียนองค์กรใช้ `organizationCatalog` ใน Firestore เป็น source หลักแล้ว ไม่ fallback ไป Google Sheets
- Project Status ยังใช้ Google Sheets CSV เป็น source หลัก; หน้าจัดการโครงการจริงใช้ API/Firestore แยกต่างหาก
- รายการพัสดุยังใช้ Google Sheets CSV เป็น catalog หลักตาม flag `features.borrowAssets.useCsvAssetCatalog`
- คำขอจริง เช่น งบประมาณ ยืมพัสดุ booking ห้องประชุม และ staff approval อยู่ใน Firestore
- Activity Log อยู่ใน `auditLogs` และ staff เท่านั้นที่อ่านได้

## System Overview

เว็บนี้เป็น static web app ที่ใช้ JavaScript ฝั่ง browser เป็นหลัก และเชื่อมต่อ Firebase สำหรับ auth, Firestore, analytics และ workflow หลายส่วน

แหล่งข้อมูลหลัก:

- Google Sheets CSV: Project Status และ borrow asset catalog ตาม feature flag
- ทำเนียบทีม: public cache หรือ Firestore (`orgStructureMembers`, `staffProfiles`)
- Firestore: staff/user profiles, ข่าว, เอกสารดาวน์โหลด, ทะเบียนองค์กร, คำขออนุมัติงบ, คำขอยืมพัสดุ, booking ห้องประชุม, app settings, audit logs
- Firebase Auth: login ด้วยบัญชี Google/อีเมลที่ระบบรองรับ

ไฟล์สำคัญ:

- `web/js/core/app.config.js`: config หลักของ sheets, Firestore collections, feature flags
- `web/js/integrations/app.firebase-bootstrap.js`: Firebase initialization
- `web/js/integrations/app.runtime-config.js`: runtime config จาก `appSettings/global`
- `web/js/core/app.audit-log.js`: helper บันทึก activity log ลง `auditLogs`
- `firestore.rules`: สิทธิ์อ่าน/เขียน Firestore
- `tools/build/build-static.mjs`: build static output
- `docs/data/data-sources-and-schema.md`: รายละเอียด data source และ collection เป้าหมาย
- `docs/migrations/migration-plan.md`: แผนย้ายข้อมูลจาก Sheets ไป Firestore
- `docs/operations/monitoring-and-incidents.md`: คู่มือตั้ง budget alert, usage monitoring และ retention

## การจัดเก็บไฟล์

- `web/index.html` และ HTML หน้าเดี่ยวใน `web/`: จุดเข้าเว็บ ตัว build วางไว้ที่ root ของ `dist/` เพื่อรักษา URL เดิม
- `web/partials/`: ส่วน HTML ที่ build นำมาประกอบเป็นหน้าเว็บ
- `web/js/core/`, `web/js/integrations/`, `web/js/features/`, `web/js/motion/`: โค้ดพื้นฐาน การเชื่อมต่อ ฟีเจอร์ และแอนิเมชัน
- `web/css/core/`, `web/css/components/`, `web/css/pages/`: สไตล์แยกตามหน้าที่
- `web/img/` และ `web/THSarabunNew/`: รูปภาพและฟอนต์ที่เว็บใช้งาน
- `functions/`: Firebase Functions และชุดทดสอบฝั่ง backend
- `tools/build/`: สร้างเว็บจาก `web/` ไป `dist/`; `tools/lib/`: โค้ดร่วมของ build
- `tools/checks/`: ตรวจ audit log และธีม
- `tools/tests/`: ชุดทดสอบเว็บ
- `tools/preview/`: เซิร์ฟเวอร์พรีวิวและหน้าเอกสารตัวอย่าง
- `tools/emulator/`: seed ข้อมูลและเครื่องมือเปิดระบบทดสอบในเครื่อง
- `tools/project-pilot/`: เครื่องมือโครงการ มีคู่มือและชุดทดสอบของตัวเอง
- `docs/`: คู่มือระบบและการดูแลต่อ
- `dist/`: ผลลัพธ์จาก `npm run build` ไม่แก้ไฟล์ในนี้โดยตรง
- `.local/emulator-exports/`: เก็บโฟลเดอร์ export เดิมของ Emulator แยกตามชื่อเดิม (โฟลเดอร์ที่ว่างไม่ใช่ backup ที่กู้คืนได้)
- `.local/logs/`: log ที่เก็บจาก root; log ของ Functions อยู่ใน `.local/logs/functions/`

`.local/` ไม่เข้า Git และไม่ถูกสแกนหรือคัดลอกไป `dist/` โดยตัว build
Firebase อาจสร้าง log ใหม่ที่ตำแหน่งเดิมเมื่อรันครั้งถัดไป ให้ย้ายมาเก็บหลังหยุดโปรเซสแล้ว โดยไม่เขียนทับ log เก่า
ไฟล์ config ของ npm และ Firebase คงไว้ที่ root ตามตำแหน่งที่เครื่องมือใช้งาน ส่วน CNAME, robots.txt และ sitemap.xml อยู่ใน `web/` และถูกคัดลอกไป root ของ `dist/`

## Common Tasks

### เพิ่มหรือแก้ลิงก์ Google Sheets

แก้ที่ `SGCU_APP_CONFIG.sheets` ใน `web/js/core/app.config.js`

ถ้าเป็นลิงก์สำหรับ staff เปิดไปแก้ข้อมูล ให้แก้ที่ `SGCU_APP_CONFIG.managementLinks` ด้วย

### แก้ข่าวหรือเอกสารดาวน์โหลด

ใช้หน้า Content Management ฝั่ง staff เป็นหลัก

Collection ที่เกี่ยวข้อง:

- `newsItems`: ข่าวและประกาศ
- `downloadDocuments`: เอกสารดาวน์โหลด

หน้าเว็บอ่าน cache ก่อนฐานข้อมูลหลัก และยังมี fallback Sheets แบบ legacy แต่ config ปัจจุบันไม่ได้ตั้ง URL ข่าว/เอกสาร อย่าถือว่ามีข้อมูลสำรองจาก Sheets เสมอ

### แก้ทะเบียนองค์กร

ใช้หน้า Staff สำหรับทะเบียนองค์กร ซึ่งบันทึกลง `organizationCatalog`

ข้อควรจำ:

- หน้าผู้ใช้และ PDF auto-fill อ่าน `publicCache/organizationCatalog` หรือ `organizationCatalog` จาก Firestore
- รายการที่ใช้งานควรมี `status: "active"`
- เก็บ `code`, `documentRunCode`, และ `accountNo` ให้ครบ เพราะถูกใช้กับเอกสารและเลขรัน
- ก่อน import CSV จำนวนมาก ควร export หรือ backup collection เดิมก่อน

### แก้ระบบอนุมัติงบประมาณ

ข้อมูลหลักอยู่ใน:

- `budgetApprovalRequests`: คำขออนุมัติงบ
- `budgetApprovalSettings/global`: ตั้งค่า workflow และข้อความที่ระบบใช้

ผู้ใช้ที่ login แล้วสร้างคำขอได้ ส่วน staff จัดการสถานะและตั้งค่าได้ตาม `firestore.rules`

### ดู Activity Log

Activity Log อยู่ใน `auditLogs`

- client เขียน log ได้เมื่อ login แล้ว
- staff อ่าน log ได้
- ห้ามแก้หรือลบ log จากหน้าเว็บและ rules ปิด update/delete ไว้

### เพิ่ม Head Staff ชั่วคราว

แก้ `isBootstrapHeadStaff()` ใน `firestore.rules`

หลังแก้ rules ต้อง deploy Firestore rules ผ่าน Firebase CLI

### เพิ่ม Staff ถาวร

ให้ Head Staff อนุมัติผ่านระบบ staff approval เพื่อสร้าง/แก้เอกสารใน `staffProfiles`

ระบบตรวจ staff จาก:

- email ตรงกับ bootstrap head staff
- หรือมี document ใน `staffProfiles/{email}` ที่มี role/position code/division code/positions

ข้อมูลที่ Head Staff ควรดูแลเพิ่ม:

- `staffProfiles`
- `staffApplications`
- `staffPositionCatalog`
- `staffPositionCodeCounters`
- `orgStructureMembers`

### ตั้งค่า Runtime Config

ใช้ document:

```text
appSettings/global
```

ตัวอย่าง:

```json
{
  "enabled": true,
  "config": {
    "cache": {
      "ttlMs": 180000
    },
    "features": {
      "borrowAssets": {
        "allowedPickupDays": [1, 4]
      }
    }
  }
}
```

ตอนนี้ runtime config รองรับเฉพาะค่าที่ normalize ใน `web/js/integrations/app.runtime-config.js`

## Firestore Collections

| Collection | ใช้ทำอะไร | สิทธิ์หลัก |
| --- | --- | --- |
| `appSettings` | runtime config เช่น `appSettings/global` | Head Staff เขียน, public อ่าน |
| `auditLogs` | activity log ของ workflow สำคัญ | signed-in เขียน, staff อ่าน |
| `budgetApprovalRequests` | คำขออนุมัติงบประมาณ | signed-in สร้าง, staff จัดการ |
| `budgetApprovalSettings` | ตั้งค่าระบบอนุมัติงบ | signed-in อ่าน, staff เขียน |
| `borrowAssetRequests` | คำขอยืมพัสดุ | requester/staff อ่าน, staff จัดการ |
| `borrowAssetStockReservations` | reservation ของ stock พัสดุ | staff เท่านั้น |
| `downloadDocuments` | เอกสารดาวน์โหลด | public อ่าน published, staff เขียน |
| `meetingRoomBookings` | booking ห้องประชุม | public อ่าน, signed-in สร้าง, staff จัดการ |
| `meetingRooms` | master data ห้องประชุม | public อ่าน, staff เขียน |
| `meetingRoomHolidays` | วันปิดให้จองห้อง | public อ่าน, staff เขียน |
| `newsItems` | ข่าวและประกาศ | public อ่าน published, staff เขียน |
| `organizationCatalog` | ทะเบียนองค์กร เลขรัน บัญชี | public อ่าน active, staff เขียน |
| `orgStructureMembers` | สมาชิกในโครงสร้างฝ่าย | public อ่าน published, Head Staff เขียน |
| `staffApplications` | ใบสมัคร staff | owner/staff อ่านตาม rules, staff จัดการ |
| `staffProfiles` | สิทธิ์และ profile staff | Head Staff ดูแล |
| `userProfiles` | profile ผู้ใช้ทั่วไป | owner/staff อ่านตาม rules |

## Deployment Checklist

1. ตรวจ `git status` ว่ามีไฟล์ที่ไม่เกี่ยวข้องหรือไม่
2. รัน `npm run check`
3. ถ้าจะ deploy static output ให้รัน `npm run build`
4. ตรวจหน้าเว็บสำคัญหลัง build:
   - Home
   - Project Status
   - News
   - Financial Docs
   - Staff pages
   - Meeting room pages
5. ถ้าแก้ Firestore rules ให้ deploy rules และลอง login บัญชี staff จริง
6. ถ้าแก้ service worker หรือ asset สำคัญ ให้ตรวจ cache/version ว่าผู้ใช้จะได้ไฟล์ใหม่
7. บันทึกสิ่งที่เปลี่ยนใน PR หรือ release note

## Operations Checklist

อย่างน้อยเดือนละครั้งให้ดู `docs/operations/monitoring-and-incidents.md` และตรวจ:

- Firebase/Google Cloud budget alert ยังส่งถึงอีเมลทีม
- Firestore reads/writes/storage ไม่พุ่งผิดปกติ
- collection ที่โตตามเวลา เช่น `meetingRoomBookings`, `borrowAssetRequests`, `auditLogs`
- console error เรื่อง permission หรือ missing index ในหน้าหลัก

## Backup Checklist

อย่างน้อยก่อนเปลี่ยนรุ่นควร export:

- `staffProfiles`
- `userProfiles`
- `staffApplications`
- `budgetApprovalRequests`
- `budgetApprovalSettings`
- `borrowAssetRequests`
- `borrowAssetStockReservations`
- `meetingRoomBookings`
- `meetingRooms`
- `meetingRoomHolidays`
- `newsItems`
- `downloadDocuments`
- `organizationCatalog`
- `orgStructureMembers`
- `appSettings`
- Google Sheets ทุกชีตที่ยังเป็น source หลัก

สำหรับข้อมูลที่จะย้ายจาก Google Sheets ไป Firestore ควรเก็บ CSV ต้นฉบับไว้ทุกครั้งก่อน import

## Troubleshooting

### สถานะเผยแพร่และการป้องกัน abuse

- `.github/workflows/deploy-pages.yml` เป็นแหล่งอ้างอิงการเผยแพร่เว็บ: push `main` → check → build → GitHub Pages
- `firebase.json` มี Firebase Hosting config และ Push rewrites แต่ไม่ได้หมายความว่า GitHub Pages ใช้ headers/rewrites เหล่านั้น
- Push: โควตา/จำกัดอุปกรณ์อยู่ฝั่ง Functions; ต้อง deploy Functions จึงมีผล
- สถิติ: ต้อง deploy Firestore Rules จึงบังคับวันที่/เวลา/ค่าตัวนับใหม่ได้
- App Check: โค้ดรองรับแล้ว แต่ site key ว่างและ `PUSH_ENFORCE_APP_CHECK=false` โดยค่าเริ่มต้น ไม่ถือว่าเปิด protection บนคลาวด์แล้ว
- ดูขั้นตอน rollout, ข้อจำกัด และการย้อนกลับใน [Web Push](../operations/web-push-setup.md) และ [Operations](../operations/monitoring-and-incidents.md)

### ข้อมูล Google Sheets ไม่ขึ้น

เช็กตามลำดับ:

1. ลิงก์ใน `web/js/core/app.config.js` ยังเปิดแบบ published CSV ได้หรือไม่
2. ชีตถูก unpublish หรือเปลี่ยน permission หรือไม่
3. column order ในชีตเปลี่ยนจากที่โค้ดอ่านหรือไม่
4. localStorage cache ยังเป็นข้อมูลเก่าหรือไม่

### Firestore อ่าน/เขียนไม่ได้

เช็กตามลำดับ:

1. login แล้วหรือยัง
2. บัญชีมี document ใน `staffProfiles/{email}` หรือไม่
3. rules อนุญาต operation นั้นหรือไม่
4. query ต้องใช้ index เพิ่มหรือไม่
5. console มี error `permission-denied` หรือไม่

### หน้า Staff ไม่ขึ้น

เช็ก:

- Firebase Auth ทำงานหรือไม่
- email ตรงกับ `staffProfiles` หรือไม่
- `firestore.rules` deploy ล่าสุดหรือยัง
- feature loader โหลด partial/script ครบหรือไม่

### ข่าวหรือเอกสารดาวน์โหลดไม่ตรงกับหน้า Staff

เช็ก:

1. document มี `status` ถูกต้องหรือไม่ (`published` สำหรับ public)
2. วันที่เผยแพร่หรือวันหมดอายุทำให้รายการถูกซ่อนหรือไม่
3. cache ใน localStorage ยังเป็นข้อมูลเก่าหรือไม่
4. ถ้า Firestore อ่านไม่ได้ ระบบอาจ fallback ไป Google Sheets เดิม

### Dropdown องค์กรหรือ PDF auto-fill ไม่เจอข้อมูล

เช็ก:

1. มี document ใน `organizationCatalog` หรือไม่
2. `status` เป็น `active` หรือไม่
3. field `group`, `name`, `code`, `documentRunCode`, `accountNo` ถูกกรอกตรงกับที่ระบบค้นหาหรือไม่
4. staff เพิ่ง import CSV แล้วมีข้อมูลซ้ำหรือชื่อสะกดต่างจากเดิมหรือไม่

### Activity Log ไม่ขึ้น

เช็ก:

1. login เป็น staff แล้วหรือยัง
2. `firestore.rules` อนุญาตอ่าน `auditLogs` สำหรับ staff หรือไม่
3. workflow นั้นเรียก `window.SGCUAuditLog` หรือ helper ใน `web/js/core/app.audit-log.js` แล้วหรือไม่
4. ถ้า action สำเร็จแต่ log ไม่ขึ้น ให้ดู console เพราะ logging ถูกออกแบบให้ไม่ block workflow หลัก

## Long-term Direction

เป้าหมายระยะยาวคือให้รุ่นต่อไปดูแลข้อมูลผ่าน Staff Admin UI แทนการแก้โค้ดหรือไล่ Google Sheets หลายไฟล์

ลำดับที่แนะนำ:

1. ปิด fallback ของ `newsItems` และ `downloadDocuments` เมื่อข้อมูล Firestore ใช้งานจริงนิ่งแล้ว
2. เพิ่ม import/export และ validation ให้ `organizationCatalog` แข็งแรงขึ้น
3. ย้าย `borrowAssets` ไป `borrowAssetCatalog` หรือเปลี่ยนชื่อ collection ให้ตรงกับ implementation จริงก่อนย้าย
4. ทำ staff UI สำหรับจัดการพัสดุจาก Firestore ถ้าจะเลิกใช้ Google Sheets
5. ตัดสินใจเรื่อง Project Status หลังจาก workflow ของทีมชัดเจน
6. เพิ่มคู่มือ deploy rules, export Firestore, และ restore ข้อมูลสำหรับ Head Staff

## การควบคุมรุ่นไฟล์อัตโนมัติ

ใช้ `npm run build` หรือ `npm run check` ก่อนเผยแพร่ และเผยแพร่เฉพาะ `dist/` เหมือนเดิม ไม่ต้องเพิ่ม/แก้วันที่ใน `?v=...` ของ HTML, CSS entrypoint, feature loader หรือ service worker ด้วยมือ

ระบบแยกเลขสองชนิด:

- **เลขเวอร์ชันที่ผู้ใช้เห็น** (`0.x.xx`): นับ revision จาก Git ตามรูปแบบเดิม
- **รหัสรุ่นไฟล์** (`assetVersion`): hash จากเนื้อหาและชื่อไฟล์เว็บ ใช้กับ URL ของ assets และ cache ของ service worker ไฟล์เหมือนเดิมได้รหัสเดิม แม้ build คนละเวลา แก้ไฟล์ที่เกี่ยวข้องแล้วรหัสเปลี่ยน แม้ build ภายในนาทีเดียวกัน

ไฟล์ที่ใช้คำนวณรหัสประกอบด้วย `web/js/`, `web/css/`, `web/img/`, `web/THSarabunNew/`, `web/partials/`, HTML ระดับราก, webmanifest, `web/sw.js` และตัว build ที่สร้าง output เอง การแก้เฉพาะเอกสารหรือโค้ด Cloud Functions ไม่เปลี่ยนรหัส assets

### จุดที่ดูแล

- `tools/build/build-static.mjs`: ประกอบ HTML/CSS, อ่านข้อมูล Git, ตรวจไฟล์ และสร้าง `dist/`
- `tools/lib/build-assets.mjs`: คำนวณ hash และใส่เวอร์ชันให้ลิงก์ รวม static/dynamic import ที่ใช้ path แบบ literal
- `web/js/core/app.feature-loader.js`: กำหนดว่าหน้าไหนใช้สคริปต์ใด ใส่ path ปกติโดยไม่ต้องเขียน `?v=`
- `web/sw.js`: กำหนดไฟล์ app shell; ค่า `dev` ใน source จะถูกแทนตอน build
- `dist/build-info.json`: ดู `version`, `commit`, `dirty`, `assetVersion` ของ output ชุดนั้น

HTML ระดับรากที่เพิ่มใหม่จะเข้ากระบวนการประกอบ include/ใส่เวอร์ชันและตรวจลิงก์โดยอัตโนมัติ ไม่ต้องเพิ่มชื่อหน้าในรายการ transform แยกอีก

### Import และการทดสอบ

- Local ESM import แบบ `import './file.js'`, `import { x } from './file.js'` และ `import('./file.js')` ได้รหัสรุ่นเดียวกับ HTML
- Dynamic import ที่ประกอบ path ด้วย template/ตัวแปรต้องส่งเวอร์ชันเอง เช่นใช้ `new URL(import.meta.url).search` ตามหน้าประชุมตัวอย่างเดิม
- ไม่เปลี่ยน URL ของ CDN/Firebase/API ภายนอก
- `npm run test:build` ทดสอบ build และการกำหนดรุ่นโดยเฉพาะ; `npm run check` รวมชุดนี้ด้วย
- ทดลองเว็บจาก `npm run serve:dist` แล้วเปิด `http://localhost:4173/` เพื่อให้ตรงกับไฟล์ที่จะเผยแพร่ การเปิด source โดยตรงไม่ได้ทดสอบระบบ versioning นี้

`BUILD_VERSION` ยังใช้กำหนดรหัสเองได้สำหรับกรณีจำเป็น โดยใช้ตัวอักษร/ตัวเลข/จุด/ขีดกลาง/ขีดล่างไม่เกิน 80 ตัว ห้ามใช้รหัสซ้ำกับเนื้อหาคนละชุด เพราะจะทำให้ cache แยกไม่ออก แนะนำปล่อยให้ hash อัตโนมัติตามปกติ

ข้อจำกัด: การใส่เวอร์ชันช่วยแยก URL ของ assets ไม่ได้บังคับรีโหลดแท็บที่เปิดอยู่ และไม่ได้รับประกันการสลับรุ่นแบบครบชุดขณะ offline; พฤติกรรม service worker เดิมยังคงอยู่

## ตำแหน่งแอดมินระบบและการเปลี่ยนจากสิทธิ์เดิม

ตำแหน่ง `แอดมินระบบ` อยู่ในหน้า Staff → จัดการตำแหน่ง แยกจากตำแหน่งประจำปี มีสิทธิ์ทุกปี เพิ่มแอดมินสำรองภายหลังได้ เฉพาะแอดมินระบบแต่งตั้ง/ถอนตำแหน่งนี้ได้ และห้ามถอนแอดมินคนสุดท้าย บัญชีเริ่มต้นคือ `tuwanon.kimchiang@gmail.com`

### โครงสร้างและการตรวจสิทธิ์

- `systemAccess/administrators`: ทะเบียนสมาชิกแอดมินสูงสุด 20 บัญชี และ `actors` ที่เก็บตัวตนย้อนหลังสำหรับประวัติ/สำรองข้อมูลโครงการ ไม่ลบประวัติเมื่อถอนสิทธิ์
- `systemAccess/status`: ระบุว่าเปลี่ยนไปใช้ทะเบียนกลางแล้ว การหายไปของทะเบียนสมาชิกหลังเปลี่ยนระบบไม่ทำให้อีเมลเดิมกลับมามีสิทธิ์โดยอัตโนมัติ
- `systemAdminGrants/{uid}`: สิทธิ์ปัจจุบันผูก UID และอีเมล เจ้าของอ่านได้ แต่แก้ไขเองไม่ได้ ใช้กับ Firestore rules และ listener หน้าเว็บ
- `staffProfiles/{email}.systemPosition`: ข้อมูลแสดงตำแหน่ง `{id: 'system-admin', name: 'แอดมินระบบ', scope: 'system', uid}` แยกจาก `positions[]` ประจำปี ไม่ใช้ชื่อข้อความเป็นหลักฐานสิทธิ์ การถอนทำให้ค่าเป็น null โดยคงตำแหน่งประจำปีไว้
- `systemAdminAudit`: ประวัติการตั้งค่า/แต่งตั้ง/ถอน ทั้งทะเบียน สิทธิ์ ตำแหน่ง และ audit บันทึกใน transaction เดียวกัน ป้องกันการถอนพร้อมกันจนไม่เหลือแอดมิน
- API `systemAdmins` ตรวจ token ที่ถูกเพิกถอน บัญชีปัจจุบัน และอีเมลที่ยืนยันแล้วทั้งผู้ดำเนินการและผู้รับตำแหน่ง หน้าเว็บไม่อนุญาตให้ใช้ค่าจาก cache เป็นสิทธิ์แอดมิน และล้างรายชื่อเมื่อเปลี่ยนบัญชี/ถอนสิทธิ์
- การเข้าสู่ระบบ บริการอ่านรายชื่อ Auth, Firestore, งานแจ้งเตือนห้องประชุม และ Project API ใช้ทะเบียนกลาง เมื่อถอนสิทธิ์ คำขอถัดไปถูกตรวจใหม่ ตำแหน่งประจำปีอื่นที่มีอยู่ยังใช้ได้ตามสิทธิ์ของตำแหน่งนั้น
- Project API รวมตัวตนย้อนหลังของแอดมินเข้าทะเบียนสำหรับตรวจประวัติ/backup แต่ตรวจสมาชิกปัจจุบันอีกครั้งใน transaction ก่อนอ่านหรือแก้ข้อมูล ตาราง backup เลือกแอดมินปัจจุบันที่บัญชียังใช้งานได้ แทนการบังคับอีเมลเดียว

### ลำดับนำขึ้นระบบ (ยังไม่ได้ดำเนินการในงานนี้)

1. สำรองทะเบียน Staff และการตั้งค่าปัจจุบัน ตรวจผู้มีสิทธิ์ Firebase/Google Cloud สำหรับกู้คืน แอดมินในเว็บไม่ได้รับ IAM อัตโนมัติ
2. เผยแพร่ Firestore rules ที่รองรับ status/grants ก่อน ตามด้วย Functions ที่เกี่ยวข้อง: `systemAdmins`, `authDirectory`, `projectLiveApi`, `projectLiveBackup`, `dispatchMeetingPush`, `sendMeetingReminders` แล้วจึงเผยแพร่เว็บที่ build แล้ว
3. ก่อนตั้งค่าเริ่มต้น เงื่อนไขอีเมลพิเศษเดิมยังทำงานเป็นทางเปลี่ยนผ่าน ตรวจว่าเข้าหน้า Staff ได้ทั้งหน้าปกติและหน้าตำแหน่ง
4. เข้าด้วยบัญชีเริ่มต้น กด **ตั้งค่าแอดมินระบบเริ่มต้น** และยืนยัน การตั้งค่านี้ไม่เกิดเองตอนโหลดเว็บ เมื่อสำเร็จ อีเมลพิเศษเดิมจะไม่ให้สิทธิ์ระดับระบบอีกต่อไป ให้สิทธิ์จากทะเบียนกลางหรือจากตำแหน่ง Staff ที่มีอยู่จริงเท่านั้น
5. ตรวจเมนู งานโครงการ การตั้งค่าผู้ลงนาม และการสำรอง ถ้ามีบัญชีสำรองให้ทดลองเพิ่ม/เข้าใช้งานด้วยบัญชีที่สองก่อนถอนบัญชีแรก ไม่ต้องมีบัญชีสำรองเพื่อเริ่มระบบ

หลัง initialization ห้าม rollback ไปใช้โค้ด/rules เก่าที่คืนสิทธิ์อีเมลโดยไม่ประเมินก่อน เพราะอาจคืนสิทธิ์ที่ถอนแล้ว กรณีบัญชีเข้าไม่ได้ ผู้มี IAM ที่ได้รับอนุญาตต้องกู้ผ่าน Admin SDK โดยปรับ registry/status/grants/profile/audit ให้สอดคล้องใน transaction เดียวและตรวจบัญชี Auth ก่อน ไม่เปิด recovery endpoint สาธารณะ การปิด/ลบบัญชีผ่าน Firebase Auth หรือ IAM อยู่คนละระบบกับ last-admin guard

### การตรวจสอบ

```sh
npm run check
npm --prefix functions test
node tools/tests/test-system-admin-ui.mjs
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-budget-meeting --config config/firebase/emulators/firebase.budget-meeting-emulator.json 'node tools/tests/test-system-admin-rules.mjs && node tools/tests/test-system-admin-integration.mjs'
firebase emulators:exec --only auth,firestore --project demo-project-pilot --config tools/project-pilot/firebase.emulator.json 'node tools/tests/test-project-record-store.mjs'
```

UI test ใช้ข้อมูลจำลองและตรวจเดสก์ท็อป/มือถือ การเพิ่ม/ถอน การเพิกถอนสด การสูญเสียการเชื่อมต่อ และผลลัพธ์เก่าหลังเปลี่ยนบัญชี ภาพอยู่ใน `.local/system-admin-qa/` Integration test ใช้ transaction ของ Firestore Emulator จริง ตรวจการถอนพร้อมกัน การแก้โครงการโดยแอดมินใหม่ การปฏิเสธ actor/store เดิมหลังถอน และความสมบูรณ์ของ backup

### ขอบเขตงานรายปีที่ตกลงและต้องทำต่อ

- ปีการศึกษา 1 มิถุนายน–31 พฤษภาคม คำของบ/พัสดุที่ผูกโครงการและผู้ลงนามยึดปีโครงการ แม้ยื่นหรือออกเอกสารภายหลัง
- พัสดุที่ไม่ผูกโครงการยึดวันที่รับพัสดุ ห้องประชุมไม่แยกปี
- เจ้าหน้าที่ดูข้ามปีได้ แต่แก้เฉพาะปีที่มีตำแหน่ง บัญชีเดียวมีหลายตำแหน่งหลายปีได้ งานค้างอยู่กับทีมปีเดิม
- หัวหน้าสตาฟหรือเหรัญญิกเปิดปีใหม่เอง โดยหน้าจอเตรียม/เปิดปีใหม่ยังต้องกำหนดรายละเอียด
- งานแอดมินนี้ยังไม่ใช่การปรับสิทธิ์เจ้าหน้าที่เดิมให้แยกปีครบทุกบริการ และยังไม่เปลี่ยนโครงการปี 2568 เป็นระบบหลายปี

### Admin invitation flow — local review (2026-12-07)

The new invitation flow is implemented locally, not deployed. Production remains on the previous direct-appointment release c818c4e. Do not use the full-site production-connected preview to test the new invitation endpoints until the updated systemAdmins function is deployed.

- Admins invite any email, including an email without an Auth record. Invitations are stored by email in server-only systemAdminInvitations; pending summaries are kept on the admin registry. No email delivery is configured; the UI tells the admin to share the login page.
- Recipients use the “รับคำเชิญแอดมิน” entry on login. A separate in-memory Google Auth session verifies identity without logging into the main application. They supply first name, last name, nickname, and a valid Thai phone number and explicitly accept the role.
- Acceptance atomically records membership, UID/email-bound grant, personal profile, Staff system position, invitation state and audit. Annual positions are preserved. Direct grant is disabled server-side. Cancellation and reinvitation use invitation IDs to reject stale acceptance; retries of the same successful acceptance are idempotent while membership remains active.
- Existing invitation documents remain denied by the catch-all Firestore rule. No new client access to the collection is required.
- Guided data-only preview: PORT=4197 node tools/preview/serve-system-admin-preview.mjs. Choose primary, invite backup@example.com, switch to backup, open recipient form, fill fields, accept and continue. This preview does not call Firebase.
- Validation: npm run check; npm --prefix functions test (48 passed, 1 existing skip); admin and recipient Playwright UI tests; Firestore transaction integration; Firestore rules tests including pending-invite denial; complete guided-preview acceptance. UI test files: tools/tests/test-system-admin-ui.mjs and tools/tests/test-admin-invitation-ui.mjs.
- Deployment requires functions/system-admin-invitations.js plus updated system-admin.js and frontend files. Never deploy frontend invitations against the old service. No real invitation or role was created during this work.

- Admin navigation updated: สตาฟและคำขอ → สมาชิกและคำขอ → แอดมินระบบ. The panel is inside staffApprovalMainPanel and is hidden automatically on the position-settings tab. Guided preview mirrors the same location. This move is local, not yet deployed.

### Admin audit history — local review (2026-12-07)

Added the history action to systemAdmins, served by functions/system-admin-history.js. Only a currently registered, verified system admin can read it. Each read checks membership and reads the audit page in the same Firestore transaction. Pages contain at most 20 entries; document snapshot cursors retain timestamp nanoseconds and implicit document-ID ordering. The response contains only event ID, action, actor email, target email and ISO timestamp. Legacy initialize/grant events are supported.

The admin panel has a lazy-loading history disclosure, reload and load-more controls, and displays Bangkok time. Logout, role loss and account changes clear the history and discard late responses. Mutations invalidate history. Guided preview at port 4197 now records simulated invitation, acceptance, cancellation and revocation events. Production is unchanged.

Validation passed: npm run check; functions test suite (48 passed, 1 existing skip); admin UI including history pagination/deduplication and account-switch response isolation; tools/tests/test-system-admin-history.mjs against Firestore emulator (empty history, tied timestamps, concurrent newer insert, cursor validation, pagination and revoked membership).

### Academic year lifecycle — local review (2026-12-07)

Implemented standalone preparation/opening registry, not deployed and not yet an enforcement gate for other services. New academicYears Function supports get, saveDraft and explicit reviewed open. Records live in academicYears/{BE year}; academicYearAudit records successful transitions. The interval is June 1 through May 31 in Bangkok. Existing years, project data, room bookings, annual assignments and appSettings/global signer configuration are not changed by opening a registry entry.

Authorization is checked in the transaction against system admin registry and server staffProfiles. Staff can view other years; only target-year treasurer/head or a system admin can save/open. A full explicit academicYear or SGCUxx.10.yy.zz-nnn code must identify the assigned year; conflicting or absent years fail closed. Role 0 by itself is insufficient. Explicit academicYear now survives staff position normalization. Existing legacy profiles without a resolvable year need separate audited migration rather than a guessed assignment.

Opening requires a saved draft with complete signer information, a reviewed flag and the same revision. Concurrent edits invalidate the old revision. Repeat opening of the same successful revision is idempotent. Opened preparation records are immutable; annual document signer editing remains separate pending integration.

Local UI is in สตาฟและคำขอ → ตั้งค่าตำแหน่ง → เตรียมและเปิดปีการศึกษา. Safe standalone preview: node tools/preview/serve-academic-years-preview.mjs at port 4198; it uses the actual business logic with in-memory data and no production connection. Test accounts represent year 2568 head, year 2569 head, ordinary staff and system admin. Reset the preview process to clear simulated data.

Validation passed: npm run check; Functions suite 52 passed/1 existing skip; tools/tests/test-academic-years-ui.mjs (review, dirty draft, wrong-year account, opening, mobile); tools/tests/test-academic-years-integration.mjs with Firestore emulator (transaction contention, wrong-year denial, single open audit and assignment changes).

Next work: integrate reviewed annual registry with each service's authoritative year/permissions and signer settings, define safe legacy assignment migration, then deploy together. Do not present this lifecycle registry as complete cross-year enforcement or publish its frontend against an undeployed Function.

### Year-scoped document signers — local review (2026-12-07)

The academicYears endpoint now supports getSigners/saveSigners. It checks the current year assignment on every transaction, uses a per-year content revision to reject stale edits, and writes only the selected entry in appSettings/global.config.documents.signersByAcademicYear. Existing unrelated config and other years are preserved. Opening a year now atomically publishes the reviewed signer snapshot. A signer edit after draft preparation invalidates opening until the draft is saved and reviewed again.

The signer settings UI now uses the endpoint instead of writing the complete signer map directly. It supports cross-year reading, server-provided canManage, retry/reload, and account/year response isolation. Firestore rules prevent direct client changes/removal of the signer map (including deleting the whole global document), while preserving unrelated head-managed settings. Deploy frontend, academicYears Function and rules together only after the annual assignment controls are complete.

PDF signer selection now uses the explicit project academicYear/year; it does not infer a year from approval/work dates or today's year. Hardcoded historical defaults remain only for year 2568 when no configured row exists. Other missing years or incomplete configured rows fail with an actionable message. A configured old-year row is never replaced by a newer year.

Validation: check/build passed; Functions 54 passed and 1 existing skip; PDF year-selection regression; combined year-opening and signer UI tests; real Firestore transaction tests (other-year/config preservation and stale signer revision); rules tests deny direct signer forgery, replacement and deletion. Preview: PORT=4199 node tools/preview/serve-academic-years-preview.mjs.

Important remaining deployment prerequisite: staffProfiles creation/edit authorization is still the legacy head-managed policy. The new endpoint trusts server staffProfiles for annual assignments; year-scoped staff assignment approval/mutation rules must be implemented before claiming complete protection against an existing privileged head changing their own assignment. No new Functions, rules or signer UI have been deployed in this phase. Next work should close this assignment-management boundary, then connect borrowing/budget writes to the same authoritative years. Meeting rooms remain independent of academic year.

### Annual staff assignment boundary — local review (2026-12-07)

Implemented staffYears transactional endpoint and staff-year-store browser adapter. This closes the staffProfiles assignment-forgery prerequisite described above: client writes to staffProfiles and reviews/deletions of staffApplications are denied by rules. Server mutations validate the actor's original annual assignments, both old/new years of changed positions, current system-admin membership and expected document snapshots. System-admin grants remain exclusive to systemAdmins. Unknown-year legacy requests require an admin to select a year explicitly.

Approval, position changes, revocation and request deletion now commit the profile and request together. Failed mutations leave caches unchanged; rejected approval/deletion restores row controls. Bulk revocation targets the selected year and preserves other years, with one transaction per member. Catalog-to-profile synchronization is admin-only. New requests include academicYear. Staff-year audit records are written in the same transaction.

Validation passed: Functions suite (59 passed, 1 existing skip), npm run check/build, git diff --check, actual approval UI action plus adapter regression, Firestore rules and real transaction integration (atomic approval, stale concurrent edits, self-escalation rejection, signer boundary and preservation of another year). Safe functional preview: node tools/preview/serve-staff-years-preview.mjs at http://127.0.0.1:4200. Its HTTP checks cover allowed revocation, other-year denial, ordinary-staff denial and admin access; fixtures reset afterwards. This is a standalone functional test screen, not the production page.

No deployment in this phase. Deploy staffYears, academicYears, the associated frontend assets and rules together after review. Existing budget/borrowing writes still need service-specific authoritative academic-year checks; meeting rooms remain year-independent. This section supersedes the earlier unresolved staffProfiles assignment-boundary prerequisite, not the remaining service work.

### Borrow request academic years — local review (2026-12-08)

Unlinked submissions now derive academicYear and request-number term from pickupDate; calendar boundaries use Asia/Bangkok. Linked submissions retain the selected project's academicYear snapshot. The snapshot is validated against borrowProjects at creation and cannot change later, so removing/editing a project catalog record does not move or strand existing work. Moving an unlinked pickup across June updates its year and requires authority for both the old and new year. Display and local detail cache follow the new value.

Firestore rules check annual authority for request updates/deletes and borrow-project create/update/delete. Cross-year reads remain available under the existing read policy. Requester and project linkage cannot be forged through staff edits. The system admin can manage all years. Stock reservation writes in a denied request transaction roll back atomically; shared stock/catalog administration itself remains the existing global policy, not a completed service-side stock authorization redesign.

staffYears now derives borrowAcademicYears from active, non-revoked positions with matching academicYear/code and borrow-page access or head/treasurer authority. Clients cannot supply this derived field or write staffProfiles directly. Rules use this server-owned summary to support up to 30 positions without exceeding Firestore's expression budget. Legacy single-position profiles with a valid code/year are supported; existing positions-array profiles MUST be backfilled before these rules go live. Other server-side profile writers must preserve or recompute the summary when changing positions.

Backfill tool: node tools/migrations/backfill-borrow-year-access.mjs --project=PROJECT (dry-run); add --apply only after review. It uses ADC, re-reads each profile transactionally for writes, records staffYearAudit and logs counts only. Tested dry-run/apply/idempotence solely against the emulator. No production profiles have been backfilled.

Validation: npm run check/build, Functions 61 passed / 1 existing skip, actual staff approval adapter regression, Bangkok/June/pickup/project year tests, existing borrowing request and numbering integration, annual Firestore tests (forged year, same/other-year updates and deletion, old/new year move, cross-year reading, 30 positions, disabled staff, linked old-year project and reservation rollback), and system-admin rules regression. No production deployment. Deploy the updated staffYears first, review/apply the profile backfill, then publish the borrow frontend and rules together. Budget-write annual guards and a unified server-side reservation mutation boundary remain separate follow-up work. Meeting rooms remain independent of year.

### Guided annual preview (2026-12-08)

The existing http://127.0.0.1:4200 link now opens a guided borrowing test screen with five selectable cases: own year, another year, system admin, June boundary, and an old project with a later pickup date. Each case states the expected outcome and displays status/year/reserved stock; selecting a case or resetting restores its fixtures. Staff assignment preview remains at /staff, linked from the new landing screen.

Run npm run preview:annual. It starts a dedicated Firestore emulator on 8191 using the repository rules and serves the UI on 4200. Borrow mutations use emulator-only signed test identities and actual rules; owner credentials are limited to fixture setup and inspecting the result. The bridge rejects non-loopback emulator hosts and any project other than demo-budget-meeting. No production connection. This is a dedicated test interface, not a preview of the production site's complete UI. Restart the process after changing server modules/rules; HTML is read on each request.

Validation: node tools/tests/test-annual-preview.mjs checks both routes, all five scenarios, failed cross-year mutation/stock rollback, date changes, preservation of an old project year, and reset. Tests leave the first scenario ready for the user.

### Budget request annual authority and shared organization editing — local review (2026-12-08)

User confirmed that approved representatives of the same organization may help edit pending requests. The new budgetRequests Function supports representative create/update/delete, checks fresh verified Auth and external-email access, and transactionally reads current approved representative applications for the actor, the request, and the active round settings. Membership must match the organization and explicit academic year. It preserves the original requester and original organization/year/round, allows only request content fields, and denies closed rounds, non-pending requests, revoked representatives, and stale updatedAt revisions. Server audit is committed atomically. New requests obtain canonical organization identity from the approved application. Representative mutations now use this endpoint in app.budget-request.js; editing captures the revision when the form is filled, not the latest realtime list revision.

Firestore budgetApprovalRequests direct writes now require a server-derived budgetAcademicYears grant (or system admin); year moves require both old and new authority. Reads remain cross-year. Direct non-staff writes are denied; representatives use the Function. Representative-application approvals/deletions now require headAcademicYears for the old and new year, preventing a head from creating representative rights in another year as a bypass. Applicant identity is immutable on update. Legacy representative applications without explicit academicYear require admin review/migration; dates are not guessed.

staffYears derives borrowAcademicYears, budgetAcademicYears and headAcademicYears from validated positions, removing rights on revocation. Use tools/migrations/backfill-service-year-access.mjs --project=PROJECT for a dry-run, then --apply after review. It supersedes the borrow-only migration for this combined release and was tested for idempotence in the emulator. Existing profiles with positions arrays need these summaries before the rules go live. Functions, both frontend features, backfill and rules must be coordinated; no production deployment or migration has occurred.

Validation: npm run check/build; Functions 63 passed/1 existing skip; budget browser transport checks (token, endpoint, edit-time revision and surfaced server errors); actual staff approval adapter regression; real Firestore budget service tests for same-organization cooperation, other organization/year denial, status/amount forgery, stale edits, revoked representative, closed round; rules tests for own-year staff, cross-year read, year-move/delete denial and representative approval boundaries. Preview 4200 still contains staff and borrowing cases only; budget cases have not yet been added.

Scope still pending: budgetApprovalSettings remains the legacy shared settings document. Annual round configuration/ceilings and meeting/poll management need their own mutation boundary; this change completes the request-operation boundary, not all budget administration. A head can still alter shared round settings, so do not describe the full budget subsystem as year-isolated or deploy before that remaining settings work is reviewed. Staff form messages/disabled controls remain basic; server rules are authoritative.

### Budget round settings boundary and guided budget preview — local review (2026-12-08)

budgetRounds now owns writes to budgetApprovalSettings/global. Its transaction checks fresh Auth, current system-admin registry and current annual budget positions, validates deadlines and total/group ceilings, and compares the selected round snapshot. Editing one year preserves other rounds and unrelated settings, including concurrent edits to another year. Legacy current-round mirror fields are kept coherent; group ceiling maps replace stale keys rather than recursively retaining removed groups. The UI no longer requires deleting previous-year rounds before opening a new year and no longer claims local success after a failed server save. Realtime settings updates preserve an open editing form and its original revision.

Renaming a round updates request labels in the same transaction. A round with requests cannot move academic year. Deleting a round checks the exact request IDs and updatedAt revisions from the confirmation view, then deletes the requests and round together. Rename/delete operations affecting over 400 requests fail before any write and require a separate large-operation workflow; ceiling edits still work for large rounds. This limit is surfaced explicitly, not a partial batch fallback. Project-code counter/reservation settings remain client-accessible only for the corresponding budgetAcademicYears; direct global settings writes/deletion are denied even to system admins.

The annual service derivation also excludes positions with revokedAt. Tests passed: npm check/build; Functions 63 passed/1 existing skip; actual round UI action test (no forced prior-year deletion, snapshot precondition, no raw Firestore fallback, no fake success, restored controls); real Firestore integration (different-year contention, same-round stale changes, invalid date/ceiling rejection, atomic rename/delete, updated confirmation rejection, disabled actor, large-round refusal); global settings and code-counter rules tests.

npm run preview:annual now includes http://127.0.0.1:4200/budget, linked from the borrowing and staff previews. Six guided budget cases use real service logic and emulator rules: own-year ceiling, wrong-year denial, admin, same-organization representative edit, different organization denial and wrong-year approval. The emulator-only fixtures use an intentionally distant deadline to keep the old-year scenarios editable. tools/tests/test-budget-preview.mjs passed and resets the fixtures. Existing borrowing preview tests passed after adding this route.

This supersedes the earlier unresolved budgetApprovalSettings round/ceiling boundary. Meeting/poll management remains separate follow-up work. No production deployment or backfill; include budgetRounds in the coordinated Functions/rules/frontend release. Keep Draft PR #85 open until rollout prerequisites and remaining work have been reviewed.

### Budget meeting and poll annual authority — local review (2026-12-08)

Budget meetings and polls now store explicit academicYear. Staff source exports include the selected round year; import parsing preserves it into sourceInfo and passes it to the live ballot bridge. Online voting refuses a missing year before writing anything; it does not infer from a label or today's date. Old JSON can still be used locally, but must be re-exported with an explicit year before starting online voting. Emulator fixtures and session test callers now provide annual grants and explicit years.

Rules require annual budget authority when creating meetings/polls and while their owner manages them. System administrators may manage another owner's meeting/poll, including closing abandoned work; the client ownership prechecks now support that path. Poll-to-meeting links and current-poll publication require matching years. Years remain immutable after creation. Meeting/poll public metadata reads remain available to signed-in users; voter eligibility, immutable ballots, participation receipts, private choices until closure and atomic linked round publication remain unchanged. Meeting room booking rules were not changed.

Validation: the full existing meeting rules suite plus annual cases passed on the Firestore emulator (vote eligibility, duplicate/forged ballots, privacy, participation receipts, withdrawal/recipient permissions, atomic publication, no overlap, annual creation, revoked owner, cross-year read, admin recovery, mismatched year linkage and revoked admin). A new VM test exercises the actual live bridge and source parser for explicit-year propagation, missing-year refusal and admin closure; it is included in npm run check. Check/build, Functions 63 passed/1 existing skip and guided budget/borrowing preview tests passed.

The /budget guided preview now has cases 7–9 for owner opening/closing in year 2568, rejecting another year's chair, and admin control. The preview uses actual rules for these transitions; fixtures are reset after testing. It does not simulate voter interaction; those paths are covered by the rules suite and the existing dedicated voting emulator tests.

Legacy meetings/polls missing academicYear require explicit source review before ordinary staff can resume management. Admins can still close legacy work; do not guess a migration year. No production deployment. This supersedes the remaining meeting/poll annual-control item in the preceding handover sections. Remaining rollout prerequisites are reviewed profile grants, legacy-year reconciliation, coordinated Functions/rules/frontend publication, and any needed large-round operation workflow; shared stock/catalog administration remains global as previously documented.


### Annual access rollout audit and reviewed repairs (2026-12-08)

- `tools/release/audit-production-annual-access.mjs` reads production only and saves private reports under ignored `.local/annual-access-release/`. Incomplete reads and ambiguous year evidence fail readiness checks. Never commit reports or user records.
- `prepare-reviewed-year-plan.mjs` prepares reviewed year patches with document fingerprints and before-state; it does not apply changes. Legacy meeting/poll years require explicit confirmation, never inference from titles or creation dates. Revalidate fingerprints before any future application.
- `backfill-service-year-access.mjs` remains dry-run by default; ambiguous assignments block initial application. Each applied profile is reread in a transaction and records before/after audit data. A later conflict stops remaining work; already completed profile transactions remain recorded.
- Budget round atomic operations now support up to 450 requests (supersedes the earlier 400 limit). Emulator coverage verifies rejection above the limit and atomic deletion of a 436-request round.
- These changes remain a draft release checkpoint. Production repairs, rules/Functions rollout and merge/deployment are separate outstanding steps.


### Coordinated release preparation (2026-12-08)

The user requested continuation of the production migration/publication plan. `tools/migrations/apply-reviewed-academic-years.mjs` defaults to dry-run and consumes the private reviewed plan. Apply validates every document fingerprint and source evidence in one transaction before any write; it stores the reviewed before-state in a deterministic audit record and recognizes repeats. The emulator verifies whole-batch refusal after a changed source, successful atomic application, audit before-state and idempotence. Release order: Functions, reviewed data and derived grants, rules, then Pages; rerun the read-only audit after migration.


### Single signer settings entry point (2026-12-08)

The year-opening panel now displays current document signers read-only and links to the document settings for that selected year. The new `prepare` action snapshots signers directly from the server settings after matching their revision; the browser does not submit signer fields. Missing signers block preparation, changed signers invalidate review, and manual opening still requires confirmation. Existing `saveDraft` remains for older clients during rollout. Deploy academicYears before the frontend. No record migration is needed. Functions, static checks/build and mobile UI flow tests passed.

### Acceptance test hub — awaiting user review (2026-12-08)

User now requires a test link and explicit acceptance before merging into main or publishing. Run `npm run preview:acceptance` to build local assets and start the hub at http://127.0.0.1:4300/. It launches admin fixtures on 4301, year/signer fixtures on 4302 and annual staff/borrow/budget previews on 4303, with a dedicated Firestore emulator on 8293. All servers bind to loopback and use simulated identities/data. The hub covers five modules, explains expected results and stores tester notes locally; marking a case passed is not authorization to deploy. Stop/restart the command to reset all in-memory fixtures; the year preview also has its own reset button. Borrow and budget cases have per-case reset controls.

This is a guided functional test suite, not the entire production website. Admin invitation/authentication is simulated, and voting is covered by the separate rule tests. The portal verifies frame navigation, correct-year routing, mobile overflow, persisted notes/reset and absence of external browser requests. API preview suites can target it with `ANNUAL_PREVIEW_URL=http://127.0.0.1:4303`. No production deployment or data write is part of this change.

### Year-opening UX, first review (2026-12-08)

On `codex/acceptance-test-hub`, the year-opening panel now separates year selection, read-only signer review and explicit opening confirmation. It shows signer completeness, highlights missing values, explains that preparation does not open the year, and names the selected year on the final action. The preparation action is hidden once the current snapshot is ready or the year is open. Document signer settings remain the sole editing entry point; backend payloads and annual authorization are unchanged.

Validation: npm run check/build, existing academic-years UI regression against fresh isolated fixtures on port 4312 (missing settings, correct-year link, signer changes invalidating review, annual permissions, explicit confirmation), mobile screenshot/overflow and desktop screenshot/overflow. The first test attempt against the existing hub encountered already-populated signer fixtures; the isolated run passed without resetting the user's hub data. Review at http://127.0.0.1:4300/ → ผู้ลงนามและเปิดปี, or directly http://127.0.0.1:4302/. Preview reads the panel/script/styles from source on reload. User reports the prior five functional categories passed; this visual change still awaits their review. Do not merge into main or publish until the user explicitly confirms.

### System admin panel theme and layout — awaiting review (2026-12-08)

Reordered the existing panel into current administrators, pending invitations (shown when present), invitation form and expandable history. Added counts and current-account/last-admin labels; history separates the action, timestamp and account details. Scoped styles use the Staff theme, with an inline invitation form on desktop and stacked controls on mobile. Removed preview-only panel/form style overrides so port 4301 reflects the source layout. No backend or permission changes. Previous year-opening UX changes remain in the working tree.

Validation: npm run check/build, git diff --check, existing system-admin UI regression (invitation/cancellation, revocation, last-admin protection, live/offline permission changes, stale account response, history pagination), and desktop/mobile screenshot review passed. Preview remains http://127.0.0.1:4301/ or the admin module in the acceptance hub. Await user design review; no merge or publication.

### Full website layout preview at the existing link (2026-12-08)

`npm run preview:acceptance` now serves the built website shell and pages at http://127.0.0.1:4300/, initially opening `#staff-approval`. It uses the real styles and Staff layout/navigation script, plus a mock navigation/auth adapter. The admin invitation/acceptance/revocation/history controls use the existing simulated account behavior and real admin UI scripts. The banner provides mock-account selection and a link to the original five-module acceptance hub, now at `/acceptance`; its saved-note storage key is unchanged. Ports 4301–4303 remain available.

Other full-site pages are layout previews, not complete functional mocks: their production scripts, Firebase initialization, service worker and APIs are not served. The banner explains this scope and points to the functional cases. Static assets are restricted to public CSS/images/fonts; CSP blocks external connections. Reloading resets the full-site browser's simulated admin state. Restarting the acceptance command resets service fixtures as before.

Full-site desktop/mobile test, original acceptance hub test, npm check/build and diff whitespace check passed. Tests cover admin invitation/cancellation, account permissions, staff tabs/mobile navigation, no horizontal overflow, no external browser requests, and denied production script access. Real full-site CSS exposed a mobile flex-basis conflict in the invitation button; the scoped admin button rule now prevents stretching. User review remains required before merge or publication.

Full-site preview font correction (2026-12-08): the external-resource stripping had also removed Google Fonts, causing fallback typography. The preview now loads the repository's local Kanit/Noto font stylesheet and serves its bundled font assets. The UI regression explicitly checks loaded Kanit weights 400/500/600. No admin navigation relocation has been made; a dedicated system-admin page under Users has been recommended for discussion.

### Dedicated system admin page — awaiting design acceptance (2026-12-08)

Moved the admin panel from `staff-approval.html` into `system-admin-staff.html`, routed as `#system-admin-staff` under Users on desktop and mobile. The page contains no annual selector. Invitation entry is a collapsed form opened by “เชิญแอดมิน”, with close/focus handling and automatic collapse after a successful invitation. Current administrators, pending invitations and expandable history remain on the page. The existing annual preparation panel stays in Staff position settings.

Feature loading and breadcrumbs follow the new route. Navigation grants this route only to current system admins in staff mode, independently of annual position page allowlists. Revocation removes access; backend permissions are unchanged. A VM regression exercises admin/ordinary-head access, forged annual allowlists, normal mode and revoked/signed-out state and is included in npm check. Full-site preview defaults to the new page at http://127.0.0.1:4300/#system-admin-staff; old Staff hashes still open the Staff page. The guided admin preview's instructions were updated to match the new location.

Validation: npm check/build, admin UI regression, full-site preview tests (collapsed form, invitation/cancellation, old-page separation, account switching, local Kanit, desktop/mobile, no external requests) and five-module hub regression passed. No merge, publication or real account changes; continue design review at the same preview origin.

### Admin UX/UI refinement after separate-page review (2026-12-08)

Replaced the nested all-in-one admin panel with a compact action toolbar and the site's standard panels for current administrators, pending invitations and expandable history. Removed duplicated headings, reduced button emphasis/shadows, and used neutral separators and supporting text. Member rows now show an email initial, account email, own-account/year scope, and separate management actions; last-admin protection has an explicit label beside the disabled removal button. The invitation form remains a disclosure and now uses the same panel styling. All user-provided identities continue to render through textContent.

Validation: npm check/build, admin UI regression, full-site acceptance UI test, desktop/mobile screenshot review and light/dark invitation-form review passed. Keyboard focus enters the email field on opening and returns to the trigger on closing; mobile overflow fixed and rechecked. No backend/authorization changes or publication. Review at http://127.0.0.1:4300/#system-admin-staff.

### Admin review adjustments: history and page actions (2026-12-08)

History is now a permanently expanded panel and loads automatically after a successful member fetch or mutation; pagination and explicit history refresh remain. History failures do not trigger an automatic retry loop. Removed the idle “รายชื่อแอดมินระบบปัจจุบัน” status text while retaining loading/error/success feedback. Moved refresh/invite actions into the top-right page heading, wrapping below the title on mobile. Admin UI and full-site desktop/mobile tests, npm check/build and screenshot review passed. Still awaiting user acceptance at the original preview link; no publication.

### Admin empty states (2026-12-08)

Added shared-theme icon/message empty states for no pending invitations, no history and an unexpectedly empty successful member response. Pending invitations now remain visible at zero with an action that opens/focuses the invitation form. The history empty state appears only after a successful empty response. List/history loading and errors hide empty placeholders, while existing loaded records may remain visible. Revoked access clears and hides all states. Initial empty states are visible on a fresh full-site mock page at the same URL.

Validation: npm check/build, existing admin UI and full-site tests passed, including empty-to-populated transitions, empty-state invitation action, list/history failures not shown as empty, local fonts and mobile overflow. Desktop/mobile empty-state screenshots reviewed. No deployment or merge.

Admin header spacing follow-up (2026-12-08): explicitly reset pending/history caption margins, reduce header bottom spacing, and align history refresh beside the title with a compact 32px control on desktop and mobile. History caption spans the next row; body/status spacing is reduced. Build, full-site regression and mobile screenshot review passed; no workflow changes or publication.

History spacing second pass (2026-12-08): removed stacked header caption margin/grid gap and body/list top spacing, shortened the caption to ordering/timezone, and reduced the history empty-state padding/minimum height. This fixes accumulated whitespace rather than changing the refresh button again. Build and full-site regression passed; checked empty and populated screenshots. No publication.

### Align admin controls with borrowing approval styles (2026-12-08)

Removed admin-only button font/weight/height/shadow overrides and the special 32px history refresh dimensions. Buttons now inherit shared btn-primary/btn-ghost styles. Admin card headers use the same 8px bottom margin as the borrowing queue, without custom bottom padding/separator; captions have zero native paragraph margin. History refresh uses the existing header action layout used by the borrowing export button, including mobile placement. Panel gaps use shared spacing tokens.

Validation: build, full-site regression and screenshot review passed. A browser-computed comparison at 1440px and 390px verified admin refresh/history-refresh against staffBorrowExportCsvBtn: identical font family/size/weight, line height, padding, minimum height and radius; identical 8px header margin. Mobile minimum button height is the shared 44px. No publication; preview remains the same URL.

### Framed empty states and Staff page alignment (2026-12-08)

Removed the admin-specific border/background/radius overrides so admin empty states use the shared dashed frame, tint, spacing and typography. Staff/requests panel headers now use the same 8px bottom margin and zero heading/caption margins as the borrowing approval list; empty status messages no longer reserve space. Existing Staff production empty-state rendering and shared button styles are retained. Full-site mock Staff lists now display framed empty states and correctly switch the pending/current content containers instead of hiding only the tables.

Validation: build and full-site regression passed. Browser comparison at 1440px and 390px confirms admin/Staff empty-state border style, width, radius and padding match; checked pending/current tab switching, mobile overflow and screenshots. No backend or authorization changes, merge or deployment.

### Admin invitation acceptance UX (2026-12-08)

The login invitation panel now shows three stages (verify account, accept role, start using), a separate recipient/inviter summary, grouped profile fields and an explanation of system-admin scope. Missing/cancelled invitations and successful acceptance use framed feedback. The close action sits beside the title; fields stack on mobile. Keyboard focus follows verification, errors and acceptance, and the trigger exposes expanded state. Existing separate invitation authentication, explicit acceptance and explicit main-session transfer remain unchanged.

Validation: npm check/build, invitation UI regression and full-site browser flow passed (correct recipient, step states, keyboard focus, profile submission, explicit Continue and resulting membership). Reviewed desktop/mobile and dark-mode captures; mobile has no horizontal overflow. Test at http://127.0.0.1:4300/: invite backup@example.com from the admin page, switch the preview account to the backup account, navigate to #login and choose “รับคำเชิญแอดมิน”. Keep navigation within the same tab without reloading because mock invitations are in memory. No merge or publication; awaiting user review.

Invitation entry placement review (2026-12-08): changed the prominent full-width invitation button to a muted text action “ได้รับคำเชิญเป็นแอดมิน?” at the bottom of the login card. Opening it now replaces the login contents with a separate centered invitation view (within the login route), with a Back action restoring the original content and focus. Updated guided preview extraction for the separate markup locations. Build, invitation auth regression, full-site acceptance/Back/focus/mobile tests and diff check passed. Review at http://127.0.0.1:4300/#login. No merge or publication.

Invitation entry grouped with role applications (2026-12-08): moved “ได้รับคำเชิญเป็นแอดมิน?” from the login card into loginAccessSection, below the role-application actions. Keep the application heading visible when this entry is available, including before authentication; the invitation still uses its separate verification session. Muted text styling and separate invitation view/Back behavior remain. Build, full-site placement/Back/acceptance regression, invitation auth regression and diff check passed; reviewed the updated desktop preview. Review at http://127.0.0.1:4300/#login; no merge or publication.

Invitation modal and role-action preview (2026-12-08): invitation now opens as a native modal dialog with dimmed backdrop, contained keyboard focus, scrollable mobile content, Escape/Close dismissal and restored trigger focus. Login content remains behind the modal. Full-site mock now shows the Staff and organization-representative application buttons, matching authenticated production visibility; their production auth gates are unchanged and their preview actions remain layout-only. Updated isolated markup extraction for dialog. Build, invitation auth regression, full-site modal/Escape/placement/acceptance tests and diff check passed; desktop entry and mobile dialog captures reviewed. Same review URL; no merge or publication.

Role-action spacing follow-up (2026-12-08): application buttons now share equal-width grid columns and consistent 44px minimum height across account layouts, stacking to full-width rows on phones. Reset heading margins, use shared spacing tokens and center the quieter invitation entry below a separator. Retained hidden-action handling. Build, full-site invitation regression and diff check passed; reviewed desktop grouping. No merge or publication.

Invitation link emphasis follow-up (2026-12-08): removed the separator and full-width centered treatment. The invitation entry now uses smaller regular-weight text, aligns left and has compact spacing below the application buttons. Existing muted color and keyboard focus indication remain. Build, full-site invitation regression and diff check passed. Same local review URL; no merge or publication.

Invitation try-out and desktop card balance (2026-12-08): user chose to test admin invitation first. Added a preview-bar action “ทดลองรับคำเชิญแอดมิน” that prepares a missing backup invitation in memory, switches to backup and opens the real invitation modal. Existing accepted membership is not removed; the notice directs users to the explicit mock reset. Desktop introduction service cards now fill remaining column height in equal rows, aligning the bottom with the account/application column. Build, full-site invitation and scenario tests, desktop bottom-alignment assertion and diff check passed; screenshot reviewed. Use http://127.0.0.1:4300/#login and the new preview-bar action. No production writes, merge or publication.

Invitation modal motion (2026-12-08): replaced Close text with an accessible X control, added subtle fade/slide/scale entrance and exit, and a 6px blurred backdrop. Closing waits for animation completion before hiding/resetting; repeat actions remain blocked during exit. Escape, focus restoration and explicit session-transfer behavior remain. Reduced-motion preferences skip animation. Build, invitation auth regression, full-site flow, X/reduced-motion/backdrop assertions and diff check passed. Same local preview; no merge or publication.

Invitation backdrop dismissal (2026-12-08): clicking outside the dialog now uses the same animated close/reset/focus path as X and Escape. Both pointer-down and click must be outside the dialog, so clicks inside and drags starting in the form do not dismiss it. Existing busy-action protection remains. Build, full-site flow plus inside/outside click regression and diff check passed. No merge or publication.

### Main integration checkpoint (2026-12-08)

User accepted the current UX as a checkpoint and requested integration into main before continuing. Includes the guided acceptance hub commit, full-site mock preview, dedicated admin page/navigation, Staff/empty-state alignment, read-only year-opening signer review, and invitation modal/entry refinements. Final npm check/build, system-admin UI, invitee auth UI, full-site preview, full-site invitation and five-module acceptance tests passed; origin/main was fetched and has no intervening changes. Integrate locally first. Pushing main triggers .github/workflows/deploy-pages.yml automatically, so remote push/publication awaits explicit user confirmation after this checkpoint. Existing local preview remains available. Continue new UX work on a separate branch after integration.

### Admin navigation defect after publication (2026-12-08)

Production registry read confirms tuwanon.kimchiang@gmail.com remains the sole active system admin, with verified/enabled Auth account and matching active grant. Found a client navigation defect: getAllowedPagesForCurrentState grants system-admin-staff, but updateNavForStaff later rebuilt links from the annual catalog and hid that route. On fix/system-admin-navigation, the final menu pass now uses effective routing permissions directly. Extended regression reproduces failure against published main and passes with the fix, including desktop/mobile links, revocation and forged annual allowlists. npm check/build and diff check passed. User subsequently approved merging and publishing this fix; deployment status is recorded in GitHub Actions. Untracked files with ' 2' suffix appeared before this fix; left untouched.

### Role application layout review (2026-12-08)

On codex/role-application-layout, changed the invitation question into a compact secondary row: “สำหรับผู้ได้รับคำเชิญ” with an underlined “รับคำเชิญแอดมิน” action. Role application heading/buttons remain; replaced the dashed group border with the theme's thin solid border. Modal behavior is unchanged. Build, full-site invitation and isolated invitation regressions passed; desktop screenshot reviewed. Original preview server is still listening at 4300 (a redundant startup found emulator 8293 occupied and exited). Review at http://127.0.0.1:4300/#login; no merge or publication.

Preview login-state correction (2026-12-08): user noticed the full-site preview mixed signed-out login content with signed-in role buttons. Added an explicit “หน้าบัญชี” selector for before/after login layout. It now mirrors production visibility for Google/logout, hero/profile, temporary-access entry and Staff/representative buttons; invitation entry remains available in both states. Preview still uses mock identities, disables profile editing and does not implement Google sign-in or role application submissions. Full-site invitation test covers both visibility states and the invite modal; full-site preview regression passed. No production changes or publication for this correction.

Scope correction (2026-12-08): user wants the published signed-in layout preserved; the confusing section is before sign-in. Restored published login markup and styling, removing the experimental invitation row/solid border. The application heading now appears only when an application button is visible, so signed-out users see access-request controls and the quiet invitation link without a misleading application heading. Preview defaults to signed-out layout; both states remain selectable. Build and invitation regressions passed with explicit heading visibility assertions for both states. No merge/publication.

Invitation alignment follow-up (2026-12-08): user approved right-aligning the invitation link in both signed-out and signed-in layouts. Changed its flex alignment to the end of the card while retaining existing muted typography and spacing. Build, full-site invitation/visibility regression and diff check passed. Preview only; not merged or published.

Invitation modal theme alignment (2026-12-08): use the shared modal-dialog/header/title treatment and account-access input styles, with the site's rounded gradient surface. Steps use a quiet inset strip; recipient/inviter share a two-column summary on desktop; permission scope uses supporting tint; primary actions align at the end on desktop and fill width on phones. Flatten the inherited mobile header to avoid nested-card styling and use a child span for X so the shared dark-theme close glyph does not duplicate it. Retained blur, animation, outside click, Escape and separate auth flow. Build, isolated invitation and full-site flow tests passed; desktop/mobile/dark captures reviewed. Review only, no publication.

Invitation step 2 grouping (2026-12-08): user requested removing the entire permissions explanation. Removed its markup/styles without replacement. Verified invitations now hide the initial Google verification button and expose a small “เปลี่ยนบัญชี” action beside the recipient, reusing the existing verification flow. Added distinct “คำเชิญของคุณ” and “ข้อมูลผู้ดูแล” groups and renamed acceptance to “ยืนยันรับตำแหน่งแอดมิน”. Build, isolated invitation and full-site tests passed, including account re-verification and acceptance; desktop capture reviewed. Not merged/published.

Invitation grouping aligned to borrowing (2026-12-08): restored the compact recipient/inviter summary without “คำเชิญของคุณ”, retaining the change-account link. Profile fields now use the shared borrow-detail-section/head/title/caption classes from the borrowing form. The submit button remains associated with the form but sits outside its visual group frame. Build and full-site/isolated invitation tests passed; desktop screenshot reviewed. Restarted the stopped preview web services against the existing emulator on 8293; original URL 4300 is working. No merge or publication.

Long invitation addresses (2026-12-08): the invited account now occupies the full summary width and wraps long unbroken addresses without truncation. Change-account remains a compact wrapping action; inviter is a smaller regular-weight muted row beneath. Build, full-site flow and long-address overflow checks at 390/1440px passed; mobile long-address capture reviewed. Preview only; no merge/publication.

Invitation summary heading (2026-12-08): added “ข้อมูลคำเชิญ” using the same borrow-detail-section heading classes as “ข้อมูลผู้ดูแล”, with an accessible group label and nested definition list. Long-email wrapping and muted inviter remain. Build, full-site invitation regression and diff check passed. Preview only.

Invitation redundant status copy (2026-12-08): removed the pending-invitation success instruction above the summary/form; empty feedback already collapses. Loading/errors and final success remain. Discussed reducing the three-step indicator to two, but have not changed it pending user preference. Build and full-site invitation regression passed. Preview only.

Two-step invitation flow (2026-12-08): user approved reducing the indicator to “ยืนยันบัญชี” and “รับตำแหน่ง”. Successful acceptance hides the indicator and displays the success feedback with explicit sign-in action. Build, full-site and isolated invitation tests passed, including two-step count, hidden indicator on success and explicit session transfer. Preview only; no merge/publication.

Invitation mobile bottom sheet (2026-12-08): removed the progress indicator and its client/CSS state logic. At <=600px the native dialog is now a full-width bottom sheet with top-only rounding, slide-up/down motion, safe-area bottom padding, bounded dynamic viewport height and internal scrolling. Header/X remain visible while scrolling; inputs/actions have touch-friendly sizing. Desktop retains centered modal; reduced-motion and backdrop dismissal remain. Build, full-site/isolated invitation tests and mobile bottom/width assertions passed; full-viewport mobile capture reviewed. Preview only; no merge/publication.

Invitation verification layout (2026-12-08): replaced the loose initial instructions with one borrowing-style verification card containing a small envelope icon, “ยืนยันบัญชีเพื่อดูคำเชิญ”, concise supporting copy and the Google verification action. The entire group hides after verification; change-account reuses the existing flow. Build, full-site/isolated invitation tests passed; initial desktop/mobile captures added and mobile sheet reviewed. Preview only; no publication.

### Admin loading skeletons (2026-12-08)

User considers invitation design acceptable and moved review back to admin management. Added shared dashboard skeleton bars for members, pending invitations and history during initial list load/refresh. History pagination keeps existing events and shows placeholders below them. Counts/empty states are withheld while loading; placeholders clear on completion/failure or permission/account changes. Production has no artificial delay; full-site mock list/history requests wait 600ms for visual review. Build, admin UI held-response/skeleton/permission regression and full-site tests passed; desktop/mobile captures reviewed. Preview at http://127.0.0.1:4300/#system-admin-staff; no merge/publication.

### Combined admin roster and invitations (2026-12-08)

User approved one “ผู้ดูแลระบบ” card containing count-bearing current-admin and pending-invitation tabs. Default/reset selection is current admins; successful invitation selects pending invitations. History stays separate. Added tablist/tabpanel semantics, roving focus and arrow/Home/End keyboard support. Skeletons and empty states remain scoped to their corresponding tab; no authorization changes. Build, admin UI, full-site preview and invitation tests passed, including auto-selection, counts, keyboard navigation, permissions and mobile overflow. Same admin preview URL; not merged/published.

Admin card header arrangement (2026-12-08): removed “สิทธิ์ระดับระบบ”, placed the two tabs at the top-right of the card and moved the all-years/last-admin explanation beneath “ผู้ดูแลระบบ”. On narrow screens tabs wrap to a full-width row below the heading for readable controls. Build/full-site regression and diff check passed; desktop header capture reviewed. Preview only.

Large admin mock fixture (2026-12-08): added preview-bar “เริ่มชุดข้อมูลเยอะ” and /?previewData=large#system-admin-staff. Seeds 12 current admins, 8 invitations and 75 audit entries, including long addresses and varied events. Mock invite cap now matches the real combined 20-account limit. Explicit reset returns to the original one-admin fixture. Browser checks passed for 20/40/60/75 history pagination, tab counts, mobile overflow, cancellation, revocation and reset. Data remains browser memory only; no production writes/publication.

Admin management dialogs (2026-12-08): moved “เชิญแอดมิน” immediately before the roster/invitation tabs and converted the invite form into a native themed modal. Added explicit confirmation dialogs for revocation and cancellation, showing the affected email and consequences with Back/X/Escape/backdrop dismissal. Dismissal does not mutate data; action failures stay inside the dialog for review/retry. Busy guards and account/permission checks remain. Mobile dialogs use content-sized height to avoid inherited full-screen grid stretching. Build, admin UI, full-site preview and invitation regression tests passed; mobile checks covered compact sizing, Back without mutation, the 20-account-limit error and Escape. Reviewed mobile confirmation capture. Review at http://127.0.0.1:4300/?previewData=large#system-admin-staff (12 admins, 8 invites; cancel an invite before testing a new invite at the limit). No merge/publication.

Admin history tab and scrolling (2026-12-08): history now occupies the rightmost tab within the admin card. It loads only when selected, caches completed results across tab switches and invalidates on roster refresh/mutation; mutations outside that tab do not fetch history. Existing refresh, pagination, skeletons and permission clearing remain. All four header controls share 40px height. Roster, invitations and history have bounded vertical scrolling; mobile tab navigation scrolls horizontally without widening the page. Build, admin UI, full-site preview, invitation and new test-system-admin-tabs.mjs passed (lazy loading, cache invalidation, pagination, equal heights and mobile overflow). Desktop/mobile captures reviewed. Same large-data preview URL; not merged/published.

History page-corner placement (2026-12-08): moved the history control out of the card tablist into the page header, at the far right beside Refresh. It is now an accessible pressed-state button; selecting it opens the existing lazy-loaded history region, and selecting again returns to current admins. Roster/invitation keyboard tab navigation remains within its two-tab group. Build and large-data lazy-loading/layout checks passed; desktop capture reviewed. Local review only, no merge/publication.

Two-level admin navigation (2026-12-09): user approved main tabs “จัดการผู้ดูแล / ประวัติการจัดการ” using the meeting-page hierarchy. The roster/invitation tabs now belong only to the management panel with quieter styling; history has its own panel and refresh action. Returning to management remembers its last child tab. Both tab groups support keyboard navigation and selected-state semantics. Lazy history, cache invalidation, scroll containers and existing mutation dialogs remain. Build, admin UI, full-site and large-data navigation tests passed; desktop/mobile screenshots reviewed. Local preview only; no merge/publication.

Admin action placement and sizing (2026-12-09): swapped Invite into the page header and Refresh list into the roster card header. Restored visible frames around child tabs. Adjacent actions and outer tab frames now measure 40px (32px inner tab buttons plus frame padding/borders), avoiding the previous 48px tab frame and flex-stretched actions. Admin action buttons share consistent minimum height and alignment; desktop/mobile captures reviewed. Build, large-data geometry/navigation and admin regression checks passed. Same local preview; no merge/publication.

Borrowing control sizing alignment (2026-12-09): measured actual borrowing staff markup with built CSS: desktop tabs/frame 26/34px and export action 34px; mobile borrowing hides its tab groups and uses a 44px export action. Admin now follows shared tab padding/line-height: desktop frames and adjacent actions 34px; mobile retains its navigation with 40px inner tabs/48px frames, matching adjacent Invite/Refresh at 48px, and other actions at least 44px. Reduced count-badge padding so it no longer enlarges child tabs. Geometry assertions at desktop/mobile passed, build/diff checks passed, captures reviewed. Preview only, not merged/published.

Admin mobile layout (2026-12-09): at <=640px, paired Invite with the page heading and Refresh with the roster heading, each followed by a full-width two-column tab group. Child tabs fit narrow phones without horizontal tab scrolling. Smaller avatars, wrapped emails, right-aligned row actions and separate history date lines improve scanning; list scrolling remains bounded. Dialog close targets are 44px. Build, full-site and geometry/navigation tests passed; manually checked 320/390/640px overflow and invitation confirmation/history access, corrected grid row placement and reviewed final 390px capture. Desktop layout unchanged. Same preview, no merge/publication.

Mobile admin submenu (2026-12-09): replaced the two visible tab levels at <=640px with one three-button navigation bar below the page heading: ผู้ดูแล / คำเชิญ / ประวัติ. Desktop retains both tab levels; all controls share the existing view state, including automatic invitation selection and history caching. Mobile buttons expose pressed state, permission/busy gates and controlled regions. Build, admin UI and mobile submenu tests passed at 320/390/640px (visibility, no page overflow, all views, no redundant history fetch, state retained on desktop resize); screenshot reviewed. Same local review URL; no merge/publication.

Mobile submenu position correction (2026-12-09): user meant a bottom-screen submenu. Moved the existing three-item mobile navigation to a fixed bar just above the site's main bottom navigation, using the shared bottom-height/gap and safe-area variables. Added bottom content clearance; desktop and navigation behavior unchanged. Build, 320/390/640px geometry checks and scroll-position invariance passed; screenshot reviewed. Local preview only; no merge/publication.

Mobile submenu theme/actions (2026-12-09): user requested matching the theme and adding refresh/invite. Interpreted “รีเซต” as refreshing existing data, as stated in commentary. Bottom bar now has five icon-and-label controls styled to match borrowing/meeting action bars: members, invitations, history, refresh and invite. Mobile duplicate header actions are hidden; refresh targets the currently displayed data, invite opens the existing modal and dismissal restores focus to its visible mobile trigger. Bar hides while the main mobile menu is open. Build and mobile action/navigation tests passed (320–640px geometry, history refresh endpoint, modal opening/focus); screenshot reviewed. Local preview only, no merge/publication.

Mobile confirmation sheets (2026-12-09): revocation and invitation cancellation now use the shared confirmation dialog as a full-width bottom sheet at <=640px. Includes slide-up entrance (disabled for reduced motion), safe-area padding, bounded scrolling and 48px action targets. Desktop remains centered. Build/diff and admin UI checks passed; browser verified 320/390px bottom/width geometry for both actions, Back preserving rows, Escape dismissal and desktop placement. Mobile cancellation capture reviewed. Preview only; no merge/publication.

Admin close-control styling (2026-12-09): removed border, filled background and shadow from admin invitation/confirmation X controls in both themes. Retained 44px mobile hit targets, accent hover and keyboard-only focus outline. Build/diff checks and light/dark browser checks passed for computed border/background, touch size and sheet dismissal. Local preview only, no merge/publication.

### Approved local main checkpoint (2026-12-09)

User approved integrating this reviewed admin/invitation UX checkpoint into local main. Scope: refined invitation acceptance and mobile sheets, admin loading skeletons, lazy audit-history navigation, invite/confirmation dialogs, themed mobile action bar, and large mock fixtures with regression coverage. Remote main was fetched and remains at 24e627c with no intervening changes. npm check/build passed. The confirmation geometry test now waits for its entrance animation before measuring. All six affected browser suites passed: admin UI, responsive navigation, isolated invitee auth, full-site mock, full-site invitation flow, and five-module acceptance hub. This checkpoint is committed on codex/role-application-layout for a fast-forward into local main. Remote push automatically publishes; this checkpoint explicitly leaves push/deployment pending a separate user instruction. Local preview remains http://127.0.0.1:4300/.

### Annual staff UX review started (2026-12-09)

Published checkpoint 66a8984 is live as v0.6.48; user moved to annual staff management. Created codex/annual-staff-ux from clean published main. First scoped change clarifies staffManagementAcademicYear as the fallback year for legacy applications without a year, rather than implying it filters the roster. Grouped the input with concise guidance and responsive theme styling; retained ID, validation and business logic. Build, annual state regression and full-site desktop/mobile label/value/overflow checks passed. Review at http://127.0.0.1:4300/#staff-approval. This full-site section currently previews layout/empty states; annual permission scenarios remain in the five-module acceptance hub. No merge/publication for this new work.

Annual staff mock data (2026-12-09): added the opt-in full-site /?previewStaff=1#staff-approval fixture and preview-bar entry. Includes 10 pending requests and 16 current staff across three divisions, years 2568/2569, missing-year requests and long email. Search, division/position filters, sorting, clear filters and read-only detail dialog work in memory; no production services or permission mutations. Default empty-state preview remains unchanged. Browser checks passed for counts, filters, search/empty recovery, detail and mobile overflow; mobile screenshot reviewed. Permission/approval business flows remain in the five-module acceptance hub; fixture banner explains this boundary. No merge/publication.

Preview toolbar organization (2026-12-09): user clarified the crowded controls were the test toolbar, not app navigation. Collapsed preview controls by default under “ตั้งค่าหน้าทดสอบ”; compact header retains current fixture/account. Expanded settings group account, login-layout/invite scenario, and mock datasets separately. Existing controls/IDs and behavior retained; no production UI change. Full-site and invitation regressions passed, with the latter's geometry check now waiting for sheet animation completion; mobile collapsed/expanded layout verified. Same review URL, not merged/published.

Annual staff in-page mock workflow (2026-12-09): user requested completing the flow in the same full-site fixture. Name details now support approval, rejection with required reason, and year-specific revocation through an explicit confirmation step. Missing-year approvals require an explicit 25xx input; existing years are read-only. Two current rows share an identity across years so revocation preservation can be tested. Role simulation restricts head to year 2569, primary can manage all; account changes close the pending dialog. Success clears filters and opens the relevant list with a visible result. Guidance appears above the list; refresh resets all memory-only changes. Added test-staff-fixture-flow.mjs covering missing/fixed years, Back/Escape, approval, rejection reason, other-year preservation, role denial, mobile and reset. Passed and screenshot reviewed. This remains a preview-only simulation, not a new production workflow or replacement for backend authorization tests. No merge/publication.

Staff fixture action discoverability (2026-12-09): user could not identify actionable controls. Replaced name-only entry points with explicit “ตรวจคำขอ” and “จัดการตำแหน่ง” buttons in every row/card; names are plain text. Mobile action buttons span the card. Hid unsupported position/bulk controls and the redundant page-level year fallback only in this fixture (year is reviewed in each request dialog). Mobile submenu now contains only working filters/requests/current views. Full staff mock flow passed through the new buttons; direct mobile visibility/tap/overflow check and screenshot review passed. Preview-only changes, no publication.

Scope correction / latest layout reverted (2026-12-09): user explicitly requested reverting only the latest explicit row action buttons and hidden-menu changes, then reviewing the applicant side first. Restored clickable-name entry, original menus and page-level year context in the staff fixture; kept prior mock data, approval/rejection/revocation simulation, organized test toolbar and other annual UX work. Staff mock regression passed after revert. Applicant modal is defined in web/index.html (staffApplicationModal); current fields are academic year, division, level, resolved position and application history. Next review starts with applicant flow, not further admin layout changes. No publication.

### Staff applicant form review (2026-12-09)

User moved review to “สมัครเป็นสตาฟ”. Reordered the real form into academic year → division/position → resolved-position review → submit; removed code abbreviations from initial labels, clarified approval expectation, and separated application history visually. Mobile uses a bounded bottom sheet with 44px inputs/48px submit; header is flattened. Existing production IDs, validation, catalog handlers and submit logic remain. Full-site preview adds /?previewStaff=1&previewApply=1#login and an explicit scenario control: it opens as backup@example.com, sends local requests into the same staff fixture, blocks duplicate pending submissions and reflects approval/rejection back in applicant history. Account changes dismiss the preview modal; repeated auth snapshots for the same account do not. Mock handling is confined to tools/preview; production authorization unchanged. Browser applicant test covers year preservation, mobile submission, duplicate guard, admin approval and applicant status. No merge/publication.

Applicant layout refinement (2026-12-09): user found grouping awkward. Removed nested panel frames, placed account context before inputs, aligned year/division/position on one desktop row, retained a single-column phone layout, and kept the submit action outside the resolved-position frame. Application history follows a separate top divider. Normalized label/input spacing and kept form IDs/behavior. Build, applicant end-to-end preview regression and desktop input alignment check passed; desktop/mobile screenshots reviewed. No merge/publication.

Applicant borrowing-style groups (2026-12-09): user requested grouping like borrowing and more width. Added shared borrow-detail-section headings/frames for application data and request history; submit stays outside the data frame. Desktop modal widened from 720px to 920px; phone remains full-width with stacked fields. Resolved-position review is a simple divider within the application group. Build, applicant end-to-end regression and equal-width section/920px geometry checks passed; desktop capture reviewed. No merge/publication.

Applicant context and summary refinement (2026-12-09): account email now sits directly beneath the application heading in both production and preview. Moved the approval expectation beside the submit action (above it on phones). Renamed the resolved-position label to “ตำแหน่งที่สมัคร” and styled its existing readonly value as a compact inline summary, stacked on mobile. Preserved IDs, selection and submission handling. Build, position-form sync and applicant preview flow passed; desktop/mobile screenshots reviewed. No merge/publication.

Applicant copy cleanup (2026-12-09): removed the static approval explanation and preview's persistent pending message; pending status remains visible in request history with duplicate submission disabled. Kept production success/error feedback. Preview empty history now uses the framed list-empty-state structure with document icon and helper text, matching production instead of a plain table cell. Submission focuses history in preview. Build and applicant flow test passed, including mobile empty-state visibility. No merge/publication.

Pending staff preview row interaction (2026-12-09): user requested removing the action column and clicking the whole request. In previewStaff fixture only, removed the pending action header/cell, adjusted empty colspan to 4, changed guidance to “กดที่รายการ”, and added row click, hover/focus, Enter/Space handling. Name button remains an accessible entry. Production pending controls are unchanged pending implementation of its review dialog; do not publish this as production parity. Fixture flow passed with non-name cell click and keyboard opening, approval/rejection/mobile coverage. No merge/publication.

Staff review preview and guided journey (2026-12-09): restyled preview review dialog into applicant and request sections, wider desktop modal/mobile bottom sheet, borderless accessible X/backdrop dismissal, grouped year/rejection fields, actions below sections and highlighted confirmation. Added a labeled simulation journey above site content: apply as backup, review as primary with applicant-email filter, view outcome as backup; all steps share the same in-memory request without reload. Updated applicant E2E to use the journey buttons; applicant and staff fixture flows passed, mobile screenshot reviewed. These are prototype UI/local simulation changes, not production Firestore/auth integration; production review dialog parity remains pending. No merge/publication.

Staff review information refinement (2026-12-09): promoted applicant name/email and status to an identity summary, added fixture profile fields (nickname, student ID, faculty, study year) and application timestamp, aligned section fields in two columns including mobile, and rendered an existing academic year as text rather than a disabled input. Missing years still expose the validated input. Existing fixture profiles are explicitly synthetic; new requests without a profile show “ยังไม่ระบุ” instead of fabricated personal details. Wider desktop dialog and sticky action area; mobile screenshot reviewed. Staff fixture and applicant journey regressions passed. Preview only, production review integration remains pending; no merge/publication.

Staff review theme alignment (2026-12-09): switched preview title and field labels/values to shared modal classes; matched site's radial pale-pink modal surface, 26px desktop/24px sheet corners, 12px section padding, 11px labels/12px values, quieter identity/status styling, shared button sizing and reduced-motion-aware entry animation. Body scroll locks while reviewing. Fixture regression passed; mobile screenshot reviewed. Preview only; no publication.

Staff preview action coverage (2026-12-09): compared production pending status controls and approved-detail actions. Added pending approved-position editing and delete; current staff edit/save, return to pending, change to rejected, delete alongside existing year-specific revoke. All mutations require confirmation with position/effect text and actor checks. Deleted mock requests are excluded from applicant history; rejected/revoked requests remain with outcome. Missing profile data remains explicit. Fixture regression now covers delete cancellation/delete, saved position and pending restoration; applicant journey passed. Preview-only implementation; production integration and full backend parity remain pending (including optional production rejection notes versus required preview reason). No merge/publication.

## Account-centered staff migration (2026-12-09)

User explicitly authorized changing the database and migrating legacy data. Added `staffAccounts/{uid}` with `positions/{stableId}` and `applications/{originalId}` children. Migration resolves Auth UID by email and refuses mismatched request UID, year/code conflicts, unstable/duplicate position IDs, unmatched request coverage or multiple email->UID mappings. Original requests/years/position metadata retained. No grants inferred from historical approval alone. This is an additive account view with `compatibilityMode: legacy-authority`, NOT a completed UID-only authorization cutover.

**Production action completed:** `node tools/staff-accounts/migrate.mjs --project=departmentwebsite-5aec1 --apply` copied 37 accounts, 35 positions, 36 applications (108 document writes), zero preflight issues. Per-account live-source/content verification passed after each write. Private backup/report: `.local/staff-account-migration/2026-12-09T06-57-59-332Z/` (legacy-backup.json, preflight.json, applied.json). Earlier dry-run: `.local/staff-account-migration/2026-12-09T06-54-57-577Z/`. No source profile/application writes or deletes, no permission changes, no main merge or publication.

**Publication pending:** source includes two server triggers (`syncStaffProfileAccount`, `syncStaffApplicationAccount`) and read-only owner/staff rules for new account collections. They are NOT deployed. Therefore new account data is currently a migration snapshot, not an automatically maintained view. Existing website and year-scoped mutations still use legacy collections. After explicit publication approval, deploy only these triggers and account rules, rerun migration/verify to cover intervening changes, then consider account-view readers. Full UID-only writes and removal of legacy consumers are not implemented and must not be claimed complete. See docs/migrations/staff-account-migration.md for architecture, commands and rollback.

UI: preview current staff now groups multiple assignments into one account row, lists years/codes, and lets reviewer select one position inside the dialog. Pending requests remain individually actionable. Production grouping prefers UID over email and includes year in assignment options without guessing absent years. Fixture regression verifies one account/two years and revoking only selected assignment; applicant journey passes.

Validation: functions suite 73 tests (72 passed, 1 existing skip); account model tests; isolated Firestore emulator account migration + rules test (dry-run, retry/idempotency, multi-year preservation, deletion history, UID conflict, owner/outsider/anonymous access, denied client writes); npm run check passed; build and git diff --check passed. Existing annual-staff UX and application changes remain uncommitted on codex/annual-staff-ux.

Staff preview header cleanup (2026-12-09): removed the redundant “เริ่มทดลอง…” paragraph and the global legacy-year context from the full-site preview. Missing years remain editable only in each request's review dialog; existing years remain fixed. Fixture regression verifies both header elements absent and successful explicit missing-year approval. Production legacy-year code remains intact until the pending review-dialog integration is completed, avoiding a broken production approval path. This turn does not authorize backend publication; account sync/rules are still undeployed. No merge/publication.

Staff multi-record modal prototype (2026-12-09): user requested inspiration from representative/organization roster. Preview now has a persistent account identity, a scrollable roster of that account's pending requests/current assignments, and adjacent details/actions for the selected record. Reuses representative workspace/person classes, keeps mobile roster scroll and keyboard focus on selection; mobile is full-width bottom sheet with horizontal record cards. Current title is “รายละเอียดผู้ปฏิบัติงาน”; pending title is “ตรวจคำขอสตาฟ”. Data/permissions remain scoped to selected assignment. Optional `previewStaffMany=1` adds eight records to the two-position fixture account (10 total); `previewReview=1` opens it directly. Existing fixture profiles for the same account made consistent. Applicant + staff flows passed; new account-modal test covers ten records, pending/current selection, year, mobile overflow and scroll preservation; screenshots reviewed. These remain prototype changes, not production review UI integration. Backend publication is still awaiting explicit approval; no DB changes this turn.

Applicant separation in multi-record preview (2026-12-09): moved applicant heading, name/email and personal fields into one account-level section above the roster/detail workspace. Desktop uses four personal-data columns, mobile two. Selected request status now sits beside the selected-position heading, avoiding a misleading account-wide status. Account-modal and staff-action preview regressions passed; desktop capture reviewed. Preview-only; backend publication still pending, no DB mutation/publication.

Staff modal overall spacing (2026-12-09): compressed account summary into identity + four-field desktop row (stacked identity and two-column fields on mobile), reduced desktop height cap to 740px/80dvh, removed nested detail frame, normalized roster/detail insets and action divider, and removed duplicate year from the detail grid in favor of original requested position/code/time. Fixed shared representative CSS overriding selected-panel padding using scoped selectors. Pending code reads “ยังไม่ออกรหัส”. Ten-record modal test and staff fixture action regression passed; desktop/mobile captures reviewed. Preview only; no publication/database writes.

Current staff row activation (2026-12-09): extended preview whole-row click, hover/focus and Enter/Space behavior to current staff account rows, matching pending requests. Interactive controls retain their own handling. Production current-staff rows already have a whole-row detail handler. Fixture regression now opens current staff via a code cell and keyboard; passed. No publication or database changes.

Current-staff table assignment pairing (2026-12-09): paired each position with its own academic year/code in a single position cell; replaced separate code column with assignment count. Show up to two paired entries plus a remaining-count cue that opens through existing whole-row behavior. Applied to production markup/renderer and preview; all assignments remain accessible in detail. Build, staff fixture and multi-record modal regressions passed; seven-assignment table shows two entries + five remaining, screenshot reviewed. No publication/database writes.

Staff table alignment (2026-12-09): centered headers in pending/current-staff tables and the assignment-count body column via scoped shared CSS. Build and browser computed-style check passed. No publication/database changes.

Applicant metadata alignment (2026-12-09): placed nickname beside the name/email identity group; academic fields now use three aligned label/value rows (student ID, faculty, study year), separated from identity by a subtle divider. Mobile stacks the two groups with a horizontal divider. Account-modal regression passed; screenshot reviewed. Preview only; no publication/database changes.

Applicant PC two-column fields (2026-12-09): user kept original mobile layout and requested two columns on PC. Restored nickname to the personal field grid alongside student ID, faculty and study year; desktop uses a two-column label-above-value grid next to identity. Mobile restored its pre-latest two-column fields without the new divider/inline rows. Multi-record modal regression passed. No publication/database changes.

Applicant inline labels (2026-12-09): removed vertical identity/academic divider and matched login personal-information inline label-colon-value treatment on desktop within the two-column grid. Kept existing mobile stacked label/value styling unchanged. Multi-record modal regression passed. No publication/database changes.

Staff status controls (2026-12-09): adopted representative status-control/select and shared pending/approved badges in the multi-record preview. Status dropdown sits at selected-detail header, respects management permission, routes to existing confirmation/validation, and disables during confirmation. Existing action buttons remain available. Tests cover dropdown approval confirmation cancellation and pending restoration; fixture and multi-record modal regressions passed. Preview only; no publication/database changes.

Staff status placement correction (2026-12-09): moved status select from selected-detail header to a right-aligned footer at the bottom of that pane. Desktop uses remaining vertical space before the footer; mobile keeps it after actions, aligned right. Multi-record modal regression passed and desktop screenshot reviewed. Preview only; no publication/database changes.

Staff status fixed dialog footer (2026-12-09): user still saw the previous placement. Moved status footer out of the selected-detail pane into a direct dialog child below the scrollable content. Desktop and mobile now keep status at the modal bottom-right while content scrolls. Removes previous footer when switching records. Fixture/status and multi-record regressions passed; mobile screenshot reviewed. Preview only; no publication/database changes.

Staff status clarification (2026-12-09): user explicitly meant a badge, not a dropdown. Removed the added status select and handler; dialog bottom-right footer now contains only the shared representative pending/approved badge. Existing action buttons remain the only mutation controls. Updated tests assert dropdown absence and footer badge; modal/fixture regressions passed. Supersedes earlier dropdown implementation. No publication/database changes.

Staff roster badge placement correction (2026-12-09): corrected the target from the modal footer to each selectable request/assignment card. Year and shared status badge now share the bottom row, with badge right-aligned; removed the extra modal-footer badge. Browser geometry asserts the badge meets its card metadata row's right/bottom edges; multi-record test passed and screenshot reviewed. No dropdown. Preview only, no publication/database changes.

## Approved local main integration (2026-12-09)

User approved merging this reviewed staff work into main, with publication deferred. Reviewed tracked/untracked source and fixed an unintended header rename in the unrelated organization-directory table (retains “รหัสตำแหน่ง”). Validation completed: npm run build/check; Functions suite 72 passed + 1 existing skip; full-site acceptance, invitation acceptance, staff applicant journey, staff fixture actions and multi-record modal browser tests; isolated account migration/rules emulator; git diff --check. Private migration backups remain ignored under .local and are not committed.

Merge scope includes applicant production UX, paired staff table/year display, local staff review prototypes and tests, and additive UID account migration/synchronization source. **Not a publication-ready declaration of preview/production parity:** the multi-record review modal and per-request missing-year UX are still prototype-only. Production source retains its legacy review controls/year input. Account sync triggers/rules remain undeployed and production account copies remain migration snapshots until explicitly published/refreshed. No push, frontend deployment, backend deployment, or further production data writes were authorized/performed for this merge.

## Publication authorized and production integration (2026-12-09)

User explicitly requested publication, then “ต่อ” while deployment was active. Promoted the reviewed native account-review modal into production (`account-review.js.inc`, scoped `staff-account-review.css`), including account-level personal data, multi-request/position roster, card-bottom-right status badges (no dropdown), mobile sheet and exact selected-record operations. Pending/current rows open via row click/keyboard. Removed pending action column and moved legacy year input from page header to the bulk-revoke confirmation only; single missing-year requests use their own review input. Review actions reuse existing annual server mutation adapter, with explicit ID/year/position/reason, cancellation, busy guard and backend error display. Auth changes dismiss the modal. Remote profile loading updates only personal fields, not drafts/selection.

Google Cloud rejected new Firestore triggers because the actual database region asia-southeast3 does not support this Eventarc trigger type. Switched source to `syncStaffAccounts` scheduled every five minutes with update-time fingerprints and deletion detection, plus bounded post-commit sync in `staffYears`. Account read rules deployed successfully; scheduled sync and final bounded-sync staffYears deployment succeeded. Legacy collections remain authoritative for permissions and realtime application UI. New directly submitted requests may take up to one sweep interval to reach the account view. Migration refresh completed: 37 accounts / 35 positions / 36 applications, 108 writes, zero issues, per-account verification passed. Private backup/report: .local/staff-account-migration/2026-12-09T07-50-14-723Z/.

Validation before web publication: npm build/check and Functions tests pass (72 passed, 1 existing skip). Real production view browser harness verifies missing-year input, explicit record/position/year mutation parameters, canceled confirmation, backend failure retaining dialog, multi-record selection and mobile. Actual approval action + annual adapter test verifies one atomic server request, correct year, cross-year rollback and no optimistic cache. Existing full-site/admin invite/applicant/fixture/multi-record browser tests pass. Isolated Firestore migration/rules test now also covers scheduled changed-only detection, unchanged sweep and deletion archival. Desktop/mobile production view screenshots reviewed. Fixed unrelated org-directory header in prior merge; organization representative UI not replaced.

Staff student-ID display consistency (2026-12-09): on codex/staff-student-id-format, use shared formatStudentId in production account-review personal fields (including asynchronous profile refresh) and acceptance preview. Matches login/representative display grouping (661 00010 24) without altering stored identifiers or layout. Build and student-ID formatter checks passed. No merge/publication for this follow-up; review on existing acceptance URL.

Staff account dark-mode follow-up (2026-12-09): scoped native production/acceptance dialog dark overrides to semantic color roles for surfaces, roster/profile boundaries, selected/hover/focus records, metadata, inputs, confirmation and delete action. Existing representative dark styles were scoped to the older modal ID and did not cover these dialogs. Retains light/mobile layout and prior student-ID fix. Build passed; preview desktop/mobile captured; production dark harness exercises confirmation/server-error/multiple-record/mobile behavior. No merge or publication.

Dark staff name legibility (2026-12-09): scoped account names in pending/current tables and dialog identity to semantic foreground with weight 500. Acceptance name buttons previously retained dark pink from the light theme. Added dark row-hover surface and accessible name-button focus to retain contrast when interacting. Build/diff checks passed; no merge/publication.

Approved local main integration of staff theme fixes (2026-12-09): user approved main integration of student-ID grouping and dark-mode dialog/name readability. npm run build/check and git diff --check passed; prior browser checks covered production dark review and desktop/mobile screenshots. Commit and fast-forward into local main; publication remains separate because pushing main triggers Pages deployment.

### Annual workflows in full-site preview (2026-12-09)

User requested testing year preparation/opening inside http://127.0.0.1:4300/#staff-approval, rather than the standalone page. Branch codex/annual-full-site-preview adds the actual academic-year and signer UI scripts to the existing full-site shell, routes only academicYears requests to an in-memory local business runtime, and connects the documents tab plus a return-to-year button. Primary maps to the admin fixture, head to year-2569 treasurer, backup to read-only staff. State lasts until server restart; it is separate from port 4302. No production connections or writes. Use ตั้งค่าตำแหน่ง, load 2569, then follow the signer settings link. Other services keep their previous preview scope.

Validation: full-site annual test passed (missing signers, year navigation, save/preparation, wrong-year permission denial, explicit reviewed opening, mobile overflow and no external requests); existing full-site/admin regression passed. Annual test uses year 2577 and requires a fresh preview process for reruns. User year 2569 remains untouched. No merge or publication; awaiting user review.

### Unified year and signer workspace prototype (2026-12-09)

User found the two locations redundant and requested trying the proposed single workspace. Full-site preview now mounts `tools/preview/annual-workspace.js`: one year selector, editable signer form, save, then reviewed opening in the same Staff position-settings panel. No separate prepare button; after explicit confirmation the prototype calls existing revision-checked prepare then open actions. Dirty fields disable opening; canceled confirmation does not prepare/open; opened years keep signer editing available. Documents tab now shows a read-only summary of the loaded year and a link to this single editor. This is preview-only and supersedes the prior two-page test flow, not a production integration. The backend and deployed UI are unchanged.

Updated full-site annual regression covers one editor, missing settings, save, wrong-year denial, canceled/confirmed opening, signer edits after opening, mobile overflow and local-only requests. Existing full-site admin test passed; desktop/mobile prototype captures inspected. Account notifications for the same simulated identity no longer discard the form. Tests used 2577/2578; 2569 remains empty for user testing. Awaiting user review; no merge/publication.

### Remove duplicate documents/signers tab from prototype (2026-12-09)

User approved removing the redundant documents/signers destination. Full-site preview now moves the existing signer form into the unified annual workspace, removes the old documents panel and project tab strip, and updates project-page copy to project management only. Removed the preview project-tab adapter and read-only signer-summary duplicate. Production source remains unchanged pending review and integration; no merge/publication.

### Annual workspace theme alignment (2026-12-09)

User requested matching the site's theme. Preview-only annual workspace now uses the shared staff/borrowing form hierarchy: caption under panel title, compact year selector/status, one signer group, right-aligned action buttons and a simple divider before opening confirmation. Removed nested wizard frames and the large pink confirmation background. Typography/spacing match surrounding staff forms; semantic surface/text/border/accent roles support dark mode; mobile retains readable 16px inputs with the year-load button alongside. Business actions are unchanged. Syntax/diff checks passed; light/dark desktop and dark mobile screenshots inspected, with no mobile overflow or browser script errors. No merge/publication.

### Dedicated academic-year page prototype (2026-12-09)

User requested trying the proposed relocation. Full-site preview now provides จัดการระบบ → ปีการศึกษา in desktop/mobile navigation at #academic-years-staff. The staff position-settings page no longer contains the annual panel. The new page starts with year rows (fixture candidates 2568–2570; actual status read from local runtime), with a year picker for other years. Selecting a row loads its signer/opening detail; Back refreshes list status after changes. The existing year-scoped business checks remain, and head/read-only fixtures can access the page. No production route/menu changes yet.

Updated annual workflow regression passed: list-first view, single editor, wrong-year denial, canceled/confirmed opening, post-opening signer edits and refreshed list status. Desktop/mobile navigation exercised and light/dark screenshots inspected. User's 2569 data unchanged; workflow test used 2581. No merge or publication; awaiting user review.

### Return to one document signer settings destination (2026-12-09)

User approved returning to เอกสารและผู้ลงนาม and reviewing whether manual year opening is necessary. Source audit found the academicYears registry is read/written by the lifecycle handler itself, while PDF signer selection reads signersByAcademicYear directly; project/request/staff authorization does not use registry open status. Opening records a reviewed snapshot/status/audit and republishes signers, but does not enable those services. Therefore the full-site prototype removes the opening panel and extra annual page/menu; restores the original project documents tab as the only signer editor. Select a year, load, edit and save. Existing production lifecycle code/data remain untouched, pending a separately reviewed integration.

The preview uses getSigners/saveSigners against the local business runtime, with selected-year revisions, read-only other-year permissions, busy handling and stale-account response isolation. It no longer invokes prepare/open. Review: http://127.0.0.1:4300/?previewDocuments=1#project-live-staff. Updated regression passed for single destination, cross-year preservation, save/reload, head/readonly permissions, mobile overflow and absence of opening calls/external requests. Existing full-site regression passed. No merge/publication.

### Annual signer editor UX/UI refinement (2026-12-09)

User requested refining ผู้ลงนามเอกสารรายปี. Full-site preview now separates year selection/status from a two-column signer form, uses clear role labels plus name-format guidance, groups approval-body choices as visible keyboard-accessible radio cards, and moves feedback/save to a divided footer naming the saved year. Mobile stacks fields/actions; dark mode uses semantic surface/text/border roles. Save is disabled until changed. Changing the year hides the mismatched editor without destroying drafts; loading prompts before discarding unsaved edits. Read-only permissions and version-checked save remain enforced by the local backend. No opening workflow reintroduced.

Validation: annual full-site regression passed for save/reload, cross-year isolation, role restrictions, no opening calls/external requests and mobile overflow; expanded checks cover discard cancellation/confirmation, dirty/save status and keyboard radio selection. Desktop light/dark and mobile dark screenshots reviewed; syntax/diff checks passed. Test years 2583/2584 only. Preview-only; no merge/publication.

### Structured signer-name input prototype (2026-12-09)

User requested easier entry as rank, title, first name and surname. Each signer now has one fieldset with optional rank/academic position and title (editable datalist suggestions), required first/surname, and a live full-name preview. Treasurer phone stays with its signer. Desktop uses four fields per row; mobile two. Name composition uses rank + space + title/first name + space + surname. Full combined name remains compatible with the existing signer business API and its length validation.

Preview-only nameParts metadata is validated and retained in memory by the local full-site server alongside successful revision-checked saves, returned only when its composed name matches the current full string. Reloading the browser preserves the parts until preview-server restart. This is not a production schema migration. Existing names without parts are preserved exactly, shown as full names with an explicit แก้แบบแยกช่อง action; no automatic name parsing. Other signer edits preserve those untouched legacy names.

Validation: updated annual UI regression passed with optional parts, composed preview, save/browser reload roundtrip, annual permissions, cross-year isolation, dirty draft handling and keyboard radios. Separate legacy fixture check passed for exact-name preservation when changing phone, explicit split editing and required surname blocking save. Desktop light/mobile dark captures reviewed; no horizontal overflow. Tests used 2585/2586, not user's 2569. No merge/publication.

### Combined prefix and automatic year selection (2026-12-09)

User requested combining rank/academic title and honorific, questioned the year/load-button UX, and said not to open the browser automatically. Respect that preference going forward; headless QA is sufficient. Preview now offers ยศ / คำนำหน้า, ชื่อ, นามสกุล with a single editable prefix suggestion list (e.g. รศ. ดร.). Old four-part preview metadata remains accepted and untouched until name edits; new saves use prefix/firstName/lastName.

Year selection is a dropdown with nearby fixture years and ระบุปีอื่น… for a custom BE year. Selecting/committing a year loads it immediately; แสดงข้อมูล is removed from normal operation. A retry action appears only on failure. Canceling an unsaved-change prompt restores the previous year and draft. Tests passed for combined/optional prefix roundtrip, custom years, automatic loads, canceled/accepted discard, permissions and mobile overflow; legacy/new metadata validation passed. Headless desktop light/mobile dark captures reviewed. No automatic browser opening, merge or publication.

### Signer layout refinement (2026-12-10)

User liked the theme but found the layout awkward. Preview keeps the existing palette and workflows, moves the year selector into the header and status beside the title, replaces three nested outlined signer cards with aligned role/form rows, and groups treasurer phone with its name-preview metadata. Desktop roles sit left with identical field columns; tablet/mobile roles stack above the fields. Labels remain accessible through named role groups. No server restart or fixture reset; no saves made during QA. Headless light desktop/dark mobile captures reviewed; alignment, live preview, phone visibility and overflow checks at 768/700/390px passed. No browser auto-open, merge or publication.

### Restore typed academic year (2026-12-10)

User clarified that the preferred original format was numeric year entry, not moving the selector, and approved restoring it. Preview now uses ปีการศึกษา (พ.ศ.) number input with 2500–2999 validation; Enter or leaving a changed field loads the year without an explicit load button. Same-year/Enter-plus-blur avoids duplicate loads. Canceling unsaved-change confirmation restores the loaded year and draft. Dropdown/custom-year path removed; existing placement retained. Headless read-only checks passed for blur/Enter, single request, invalid-year blocking, draft preservation and mobile overflow. No fixture reset, data writes, browser auto-open, merge or publication.

### Production signer editor preparation (2026-12-10)

User accepted manually reentering the few legacy names and approved preparing the reviewed form for real use. Promoted the reviewed UI into `app.document-signers.js` and shared production CSS. One destination remains: project management → documents/signers. Removed the extra annual lifecycle panel/loader from staff approval; kept legacy backend actions and frozen standalone compatibility fixtures.

Production API now stores validated optional prefix/firstName/lastName alongside PDF-compatible full strings. Reads preserve legacy data, edits require an explicit selected-year save, revisions include valid parts, and audits retain before/after values. Transactional replacement preserves unrelated settings and other years while removing stale metadata. No live data reads/writes or automatic migration performed.

Validation: build/check passed; functions suite 79 passed, 1 skipped; PDF year-selection regression passed. Headless full-site signer tests passed against an isolated preview on 4315, covering persistence, combined/optional prefix, numeric year input, draft cancellation, permissions and mobile overflow. Firestore emulator integration passed in isolated project `demo-document-signers-tests`, including persistence/removal of parts, invalid-name atomic rejection and other-year preservation. Existing 4300 process was not restarted, preserving its in-memory fixtures; its cached backend is still the earlier preview implementation. No browser auto-open, merge, push or deployment. Release requires user approval and compatible backend deployment before frontend.

### Approved production signer data update (2026-12-10)

User requested reading the live signer records in chat, supplied reviewed field splits and phone formatting for 2568/2569, corrected the vice-rector prefix to be identical in both years, then confirmed saving (Thai keyboard text `pnopyo` = ยืนยัน). Applied only the two reviewed annual signer rows in production via one Firestore commit with the freshly read document updateTime precondition. Preserved full names and approval bodies; added validated nameParts and the exact requested hyphenated phone formats. A before/after audit was created atomically at `academicYearAudit/reviewed-signer-parts-2568-2569-20261210`. Readback matched both approved rows. Private script and before/after snapshot are under ignored `.local/signer-update/`; no personal records added to tracked documentation.

This supersedes the earlier statement that no live data was changed. UI/backend deployment remains pending approval; no merge, push or deployment occurred. Existing backend saveSigners strips phone separators and does not retain the new metadata, so deploy the prepared compatible backend before using the old editor to resave these rows. The local preview still uses mock records and is not a view of these production edits.

### Release 0.6.52 approval (2026-12-10)

User explicitly approved merging main and publishing, with the compatible academicYears backend deployed first. Remote main was fetched and still matches 5f7f45d (0.6.51). Release scope is the reviewed annual document signer editor, metadata persistence and associated preview/tests/docs. Existing unrelated untracked duplicate files with ` 2` in their names are excluded. Final static checks, function suite and PDF year-selection regression passed. Production data has already been reviewed and saved separately as documented above; this release does not reseed it. Follow deployment results in the Firebase CLI output and GitHub Pages workflow for this commit.
