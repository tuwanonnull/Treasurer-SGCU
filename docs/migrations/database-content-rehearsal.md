# ผลซ้อมย้ายหมวดข่าวและเอกสาร

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

วันที่ 10 ธันวาคม 2569: ขั้นที่ 4 ผ่านเฉพาะ content pilot ใน Firestore Emulator ด้วยข้อมูลจำลอง ยังไม่ได้ย้ายหรือ deploy production และยังไม่ถือว่าซ้อมครบทุกหมวด

## เส้นทางและการสลับ

| ข้อมูล | เดิม | ปลายทางที่ซ้อม |
| --- | --- | --- |
| ข่าว | newsItems | content/main/news |
| เอกสาร | downloadDocuments | content/main/documents |
| แคชข่าวและเอกสาร | publicCache | system/cache/entries |

ตัวเลือก `SGCU_APP_CONFIG.firestore.contentLayout` ต้องเป็น `grouped-v1` จึงใช้เส้นทางใหม่ ค่าเริ่มต้นยังใช้เดิม ตัวช่วยอยู่ที่ `web/js/core/app.content-layout.js` และแยก local cache ของ layout ใหม่ด้วย suffix `:content-grouped-v1` แคชว่างหรือข้อมูลใหม่ว่างถือเป็นผลที่ถูกต้อง ไม่ย้อนอ่านข้อมูลเก่าหรือ Sheets

rules สำหรับการซ้อมสร้างแยกใน `.local/content-rehearsal/firestore.rules` โดยอ่าน marker `system/migrations/layout/content` (`activeLayout` และ `writesPaused`) เพื่อหยุดเขียนและจำกัดเส้นทางที่ใช้งาน ต้องประสาน server marker, client config และการ refresh ก่อนใช้จริง `firebase.json` ยังไม่ได้ชี้ไป rules ชุดซ้อม จึงห้ามเปิด client option นี้ใน production จากผลซ้อมเพียงอย่างเดียว

สิทธิ์สตาฟและแหล่งบันทึก `auditLogs` ยังใช้เส้นทางเดิมใน pilot นี้ ไม่ได้ย้ายหมวด identity/personnel/audit ทั้งหมด แคชของบริการอื่นยังใช้เดิม

## ผลตรวจ

- ปิดเขียนต้นทางก่อน export/copy และปฏิเสธการเขียนปลายทางก่อนสลับ
- หลังสลับ ปฏิเสธการอ่าน/เขียน content และแคชเก่า รวมทั้งการแก้ migration marker จาก client
- ผู้ชม สมาชิก และสตาฟหมดอายุอ่านได้เฉพาะข้อมูลเผยแพร่; สตาฟที่มีสิทธิ์อ่าน draft และจัดการเนื้อหาได้
- หน้าเว็บจริงของหมวดนี้เพิ่ม แก้ไข เก็บถาวรข่าว และเพิ่ม แก้ไข ซ่อน จัดลำดับเอกสารได้ พร้อม audit รวม 8 เหตุการณ์
- ไม่แสดงข่าวอนาคต draft ข่าวเก็บถาวร หรือเอกสารซ่อนแก่ผู้ชม; แคชจาก layout เก่าไม่ปะปนกับข้อมูลใหม่
- ชุดใหม่ว่างและแคชใหม่ว่างไม่ทำให้ข้อมูลเก่ากลับมา; layout client/server ไม่ตรงกันแสดงข้อผิดพลาด
- ภาพ desktop/mobile ผ่านการตรวจ และมือถือไม่มีเนื้อหาล้นแนวนอน
- ผลล่าสุด: rules และ UI ผ่าน, external requests 0, production writes 0 ผลและภาพเก็บส่วนตัวใน `.local/content-rehearsal/`

การซ้อมใช้โมดูล UI/HTML/CSS ของแอปกับ REST SDK bridge และตัวตนจำลองที่ผ่าน rules จริงของ Emulator ไม่ใช่ Firebase browser SDK, Google login หรือ full-site bootstrap/navigation จึงยังต้องทดสอบการเชื่อมต่อเหล่านี้ก่อน cutover

พบ valid staff audit ถูกปฏิเสธจากเพดานการประเมิน rules จึงรวมเงื่อนไข `isStaff()` ที่ซ้ำใน `validAuditLogCreate` ของ `firestore.rules` โดยคงตรรกะสิทธิ์เดิม แล้วทดสอบ valid staff, member, expired staff และ actor ปลอม การแก้นี้ยังเป็นไฟล์ใน workspace ไม่ได้ deploy

## วิธีซ้อมซ้ำ

```sh
node tools/migrations/prepare-content-rehearsal.mjs
node --test tools/tests/test-content-layout.mjs
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-content-rehearsal --config config/firebase/migrations/firebase.content-migration-test.json 'node tools/migrations/test-content-rehearsal.mjs'
```

ต้องมี Firebase CLI, Java และ Playwright ตามสภาพแวดล้อมพัฒนา ชุดทดสอบใช้ demo project และ localhost เท่านั้น `npm run build` และ `npm run check` ผ่านสำหรับการเปลี่ยน runtime รอบนี้ด้วย

## งานที่ยังเหลือ

ขั้นที่ 4 ยังเหลือการซ้อมหมวดอื่นตาม dependency ใน [แบบ cutover](database-cutover-design.md) และ full-site integration ก่อนขั้นย้ายจริง ต้องมี backup เนื้อหา production ทั้งฐานและสำเนานอกเครื่องที่ตรวจสอบได้, fresh cohort backup, destination indexes/rules/backend ที่เข้ากันได้ และวิธีรักษางานใหม่เมื่อ rollback หลังเปิดเขียนแล้ว เครื่องมือปัจจุบันยังจำกัดการเขียนไว้ใน Emulator
