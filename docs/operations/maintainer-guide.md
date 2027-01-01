# คู่มือดูแลและส่งต่อระบบ

ปรับปรุงวันที่ 11 ธันวาคม 2569 จากซอร์สและหลักฐานที่บันทึกใน repository; ไม่ได้ตรวจคลาวด์สดในรอบจัดเอกสารนี้ เริ่มค้นเอกสารทั้งหมดได้ที่ [สารบัญ](../README.md)

## สถานะที่ต้องรู้

- เว็บเป็น static web app ใช้ JavaScript, Firebase Auth, Firestore และ Functions; ซอร์สเว็บอยู่ใน `web/`
- ฐานข้อมูลย้ายเป็น **grouped-v1 / epoch 2** แล้วตาม [ผล cutover และการตรวจหลังเปิดใช้](../migrations/production-migration-report-2026-12-11.md) สอดคล้องกับ [deployment stage](../../deployment/migration-stage.json) ที่ตั้ง `stage: grouped`
- ชื่อเช่น `newsItems`, `staffAccounts` และ `appSettings` ที่พบในซอร์ส baseline หรือเอกสารเก่า ต้องเทียบกับ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md) ก่อนอ่านหรือเขียนฐานข้อมูลจริง
- Project Status ใช้ Google Sheets CSV; ระบบจัดการโครงการจริงใช้ API/Firestore แยกต่างหาก ดู [คู่มือโครงการ](../projects/project-management-guide.md)
- สำเนา legacy ยังเก็บไว้หลัง cutover และยังไม่พร้อมลบ ตามบันทึกล่าสุดต้องไม่ cleanup ก่อน **25 ธันวาคม 2569 เวลา 02:42 น. (Asia/Bangkok)** และต้องผ่านการตรวจอีกครั้ง ไม่มีงานลบอัตโนมัติ

## เริ่มพัฒนาและตรวจงาน

คำสั่งหลักและโครงสร้างไฟล์อยู่ใน [README ของโปรเจกต์](../../README.md) ใช้ `npm ci`, `npm run check` และ `npm run build` สำหรับตรวจซอร์สและ build ตามลำดับ

- แก้เว็บใน `web/`; ไม่แก้ `dist/` โดยตรง
- ไฟล์ `.js.inc` ใช้ state และลำดับ listener ร่วมกับ entrypoint; build ประกอบไฟล์เหล่านี้ก่อนเผยแพร่ หากทดสอบซอร์สให้ใช้ `readScriptSource()` จาก `tools/lib/source-includes.mjs`
- `npm run preview:site` สร้าง release ตาม deployment stage และใช้ข้อมูลจริง การบันทึกมีผลกับฐานข้อมูลจริง เลือก preview ที่ใช้ fixture หรือ Emulator เมื่อต้องทดลองแก้ข้อมูล
- ตรวจหน้าและบทบาทที่ได้รับผล รวมทั้ง desktop/mobile และ cache/version เมื่อแก้ UI หรือ assets
- `dist/build-info.json` บอก version, commit และ asset version ของ output; รายละเอียดกลไกเดิมอยู่ใน [ประวัติคู่มือ](../archive/handover-through-2026-12-10.md#การควบคุมรุ่นไฟล์อัตโนมัติ)

## การเผยแพร่

ใช้ [คู่มือสร้างและตรวจ migration release](../migrations/production-release-guide.md) และ deployment overlay สำหรับระบบ grouped ปัจจุบัน การ deploy Firebase จาก baseline ที่ root ถูก guard ป้องกันไว้

ก่อนเผยแพร่ ตรวจ `git status`, รัน `npm run check`, สร้าง release ด้วย `npm run build:release` และตรวจ output ตามคู่มือ release เว็บเผยแพร่ผ่าน GitHub Pages โดยใช้ deployment stage ที่ commit ไว้ การ build ในเครื่องไม่ใช่หลักฐานว่าเผยแพร่สำเร็จ

หลังเผยแพร่ ตรวจ CI, รุ่นเว็บ, configuration และ workflow ที่ได้รับผล พร้อมบันทึกหลักฐานใน PR/release อย่านำขั้นตอน deploy แบบเดิมในเอกสารย้อนหลังมาใช้ข้ามการตรวจ release

## ดูแลระบบและข้อมูล

| งาน | เอกสารหลัก |
| --- | --- |
| แหล่งข้อมูลและเส้นทาง Firestore | [แหล่งข้อมูลและโครงสร้างฐานข้อมูล](../data/data-sources-and-schema.md) |
| Monitoring, budget alerts และการตรวจบริการ | [การเฝ้าระวังและรับมือเหตุขัดข้อง](monitoring-and-incidents.md) |
| นโยบายเก็บข้อมูลและ retention | [Data retention](../data/data-retention.md) |
| Push notifications | [Web push setup](web-push-setup.md) |
| ระบบโครงการจริงและ backup | [ระบบจัดการโครงการ](../projects/project-management-guide.md) |
| สถานะโครงการจากชีต | [Project Status manual](../projects/project-status-manual.md) |
| เลขเอกสารและ template | [Numbering guide](../projects/numbering-template-guide.md) |
| รูปแบบ UI | [Design system](../design/design-system.md) |

ก่อน import, migration หรือ cleanup ต้องตรวจ scope, สำรองข้อมูล และยืนยันการกู้คืนตามคู่มือของงานนั้น เก็บข้อมูลผู้ใช้ รายงานส่วนตัว และสำเนาฐานข้อมูลในพื้นที่ private เช่น `.local/` ซึ่งไม่เข้า Git และไม่ถูกคัดลอกไปเว็บ

## งานติดตามที่มีหลักฐานค้างอยู่

- ทบทวน legacy cleanup หลังครบกำหนด โดยตรวจระบบ สำเนาสำรอง และผู้อ่าน/เขียนเก่าตาม [ผล cutover](../migrations/production-migration-report-2026-12-11.md) การครบกำหนดเพียงอย่างเดียวไม่ใช่เงื่อนไขให้ลบได้
- `sendMeetingReminders` เพิ่ม memory เป็น 512 MiB หลังพบ OOM; บันทึก cutover ยืนยันรอบ Scheduler จบ HTTP 200 วันที่ 11 ธันวาคม 2569 เวลา 11:01 น. ผลนี้ไม่ได้ยืนยันการส่ง push ถึงอุปกรณ์
- Retention endpoint/job ถูกตัดออกจาก production release; นโยบายในซอร์สยังไม่ใช่งานลบที่เปิดอยู่ ดู [ขอบเขต retention](../data/data-retention.md)
- รายการ “pending” ในบันทึกพรีวิวเก่าต้องตรวจเทียบซอร์สและ release ก่อนถือเป็นงานค้างปัจจุบัน

## การบันทึกงานต่อจากนี้

อัปเดตหน้านี้เฉพาะสถานะปัจจุบัน วิธีเริ่มงาน และงานค้างที่ยืนยันแล้ว บันทึกรายละเอียดการเปลี่ยนแต่ละรอบใน PR/release หรือเอกสารหลักฐานเฉพาะเรื่อง พร้อมวันที่และขอบเขตการตรวจ

[คู่มือและบันทึกเดิมทั้งหมด](../archive/handover-through-2026-12-10.md) เก็บไว้เพื่อค้นการตัดสินใจและประวัติ ไม่ใช้ยืนยันสถานะ production ปัจจุบัน

## Site preview

`npm run preview:site` สร้างและตรวจ candidate ชั่วคราวตาม stage เดียวกับการเผยแพร่ แล้วเก็บเฉพาะเว็บที่เลือกใน `.local/site-previews/site-*/web/` แต่ละเซิร์ฟเวอร์ใช้ชุดของตัวเอง การเปิด Preview ไม่เขียนทับ `dist/` หรือ `.local/pages-release.json` และไม่เพิ่มชุดใน `.local/database-releases/` หากต้องการผลสำหรับเผยแพร่ ใช้ `npm run build:release` ตามเดิม

หลังสร้าง Preview สำเร็จ ระบบเก็บ 3 ชุดล่าสุดและข้ามชุดเก่าที่ยังมีโปรเซสทำงาน ข้อมูลกำกับไม่สมบูรณ์ หรือเนื้อหาเว็บเปลี่ยนไป ใช้ `npm run cleanup:dry-run` เพื่อดูรายการที่เข้าเกณฑ์ (`eligible`) และ `npm run cleanup` เพื่อตรวจใหม่และลบชุดที่เข้าเกณฑ์ (`removed`) ชุดเก่าที่ข้ามอยู่ใน `protected` คำสั่งทั้งสองจำกัดเฉพาะแคช Preview นี้

ชุด `database-releases/pages-*` ที่สร้างไว้ก่อนแยก Preview อาจมีทั้งงานทดลองและหลักฐานเผยแพร่ เช่น `tools/release/migration-cloud.mjs` อ้างถึง `pages-1796927555670` โดยตรง จึงต้องตรวจการใช้งานรายชุดก่อนย้ายหรือลบ
