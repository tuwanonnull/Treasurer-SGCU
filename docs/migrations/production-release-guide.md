# คู่มือสร้าง ตรวจ และเผยแพร่ production release

ตรวจซอร์สวันที่ 11 ธันวาคม 2569 จาก [release policy](../../tools/migrations/release-candidate.mjs), [ตัวสร้าง candidate](../../tools/migrations/build-release-candidate.mjs), [ตัวตรวจ candidate](../../tools/migrations/verify-release-candidate.mjs) และ [Pages workflow](../../.github/workflows/deploy-pages.yml)

## สถานะและขอบเขต

[deployment stage](../../deployment/migration-stage.json) ที่ commit ไว้คือ `grouped`, `grouped-v1`, epoch 2, `publishEnabled: true` สอดคล้องกับ [ผล cutover](production-migration-report-2026-12-11.md) นี่เป็นการตรวจ repository และหลักฐานที่บันทึกไว้ ไม่ใช่การยืนยัน deployment สด

root `firebase.json` มี predeploy guard สำหรับ Functions/Firestore/Hosting เพราะซอร์ส baseline เป็น input ของ release ไม่ใช่ชุด production ที่นำไป deploy ตรง ๆ ได้ `npm run build` ใช้ตรวจเว็บ baseline; `npm run build:release` ใช้สร้างเว็บตาม deployment stage

## สร้างและตรวจในเครื่อง

```sh
npm run check
npm run build:release
```

`build:release` สร้าง candidate ใหม่ใน `.local/database-releases/pages-<timestamp>/`, ตรวจ digest และ source hashes แล้วคัดลอกเว็บของ stage ที่เลือกไป `dist/` ผลสรุปอยู่ใน `.local/pages-release.json` ไม่มีการ deploy หรือเขียนฐานข้อมูลจากคำสั่งนี้

หากต้องสร้าง candidate แยกเพื่อทบทวน backend ใช้ label ใหม่ที่เป็นตัวอักษรเล็ก ตัวเลข และขีดกลาง เช่น:

```sh
node tools/migrations/build-release-candidate.mjs review-2026-12-11
```

ตัวสร้างไม่เขียนทับ directory เดิม อ่าน `output` และ `releaseDigest` จากผลลัพธ์ แล้วตรวจโดยแทน placeholder ด้วยค่าจริง:

```sh
node tools/migrations/verify-release-candidate.mjs CANDIDATE_DIRECTORY RELEASE_DIGEST --check-source
```

manifest ครอบคลุม hash ของ source inputs และ artifacts รวมไฟล์ที่ยังไม่ได้ commit; `baseCommit` อย่างเดียวจึงไม่ยืนยันเนื้อหา release ตัวตรวจจะปฏิเสธ digest/source/artifact ที่ไม่ตรง การสร้างผ่านยังไม่ใช่การอนุมัติ deploy (`readyToDeploy:false`)

## สิ่งที่อยู่ใน candidate

- เว็บ bootstrap/managed/grouped/rollback; rollback ยังคง grouped และใช้ epoch 3 เป็นการเตรียมทางเลือก ไม่ใช่คำสั่งให้เปลี่ยน stage ตอน deploy ปกติ
- Rules ที่ประกอบครบจากเครื่องมือ cutover และ indexes จาก `firestore.grouped.indexes.json`
- Functions 15 exports ตาม `RELEASE_FUNCTIONS`; ตัด `retention` และ `expireRetainedData` ออกจาก entrypoint จึงไม่เปิดงานลบข้อมูลตามนโยบาย
- ไม่คัดลอก `.env`, secrets, node_modules หรือ backup ส่วนตัวเข้า candidate

## การเผยแพร่และตรวจรับ

1. ตรวจ source diff, ผลทดสอบ และ artifact ของ candidate ให้ตรงงานที่จะเผยแพร่ คง grouped/epoch ปัจจุบันสำหรับ release ปกติ
2. Backend ใช้ private deployment overlay ที่สร้างจาก candidate ที่ตรวจแล้ว เพิ่มเฉพาะ configuration ที่จำเป็นจากค่าปัจจุบันและบันทึกความต่าง ไม่แก้ artifact ใน candidate แล้วใช้ digest เก่าอ้างรับรอง
3. ตรวจ parameters, secrets, memory และ resource settings ของฟังก์ชันที่ได้รับผลก่อน deploy โดยเฉพาะ `sendMeetingReminders` ซึ่งมีหลักฐานแก้ memory เป็น 512 MiB หลัง cutover
4. Deploy เฉพาะบริการที่ตรวจรับจาก overlay โดยระบุ project และรายการให้ชัด ตรวจ indexes READY และ Functions/rules ตามขอบเขต ไม่เปิด retention หรือ Firebase Hosting โดยพ่วงกับงานนี้
5. เว็บเผยแพร่ผ่าน workflow เมื่อ push ไป `main` หรือเรียก workflow เอง และผ่านเงื่อนไข `publishEnabled`; workflow รัน check และ `build:release` ก่อนส่ง `dist/` ไป GitHub Pages
6. ตรวจ CI, รุ่นเว็บ, layout/epoch, endpoint และ workflow ที่ได้รับผลหลังเผยแพร่ เก็บหลักฐานใน PR/release พร้อมวันที่ ไม่ใช้ผล build ในเครื่องแทนผล production

ข้อมูล configuration และหลักฐานที่มีข้อมูลส่วนตัวเก็บใน `.local/` หรือพื้นที่ private ไม่ใส่ Git/static assets ตัวอย่าง overlay และผล compatible deployment เดิมอยู่ใน [ประวัติเตรียม release](../archive/release-candidate-before-cutover.md); path/digest ของรอบนั้นไม่ใช่ค่าที่นำมาใช้กับ release ใหม่ได้ทันที

## การย้ายข้อมูลและ rollback

production cutover เสร็จแล้ว ไม่รัน `snapshot → plan → apply` เพื่อเผยแพร่โค้ดตามปกติ ขั้นตอนคัดลอกเดิมอยู่ในประวัติและ [ผล cutover](production-migration-report-2026-12-11.md)

หลัง grouped รับงานใหม่ ห้ามชี้ writer กลับ legacy เพื่อ rollback ต้องใช้แอปที่รองรับ grouped พร้อม epoch/control ที่ผ่านการตรวจ การลบ legacy ต้องผ่านกำหนดและเกณฑ์ cleanup แยกต่างหาก ไม่รวมใน release นี้
