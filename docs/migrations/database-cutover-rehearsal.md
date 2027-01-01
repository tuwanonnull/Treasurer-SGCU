# การซ้อมสลับใช้งานและกู้คืนหลังมีงานเขียนใหม่

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

วันที่ 11 ธันวาคม 2569 — กลุ่ม 6 เสร็จตามเกณฑ์ Emulator และขั้น 4 ครบทั้ง 6 กลุ่มแล้ว ไม่มี deploy และไม่มี production writes

## ข้อตกลง rollback

ย้อนกลับไปใช้แอปรุ่นที่รองรับ grouped layout โดยคงข้อมูล active ชุดปัจจุบันไว้ การเปลี่ยนรุ่นแอปเพิ่ม epoch เพื่อให้ HTTP จากหน้าที่โหลดก่อนเปลี่ยนรุ่นต้อง refresh ข้อมูลที่เขียนหลังสลับไม่ถูกแทนด้วย backup เก่า

เครื่องมือสร้าง **สำเนากู้คืนในโครงสร้าง legacy ที่ยังปิดการใช้งาน** จากข้อมูล grouped ล่าสุด ทั้งรายการเพิ่ม แก้ไข และลบ พร้อม typed references และ legacyProfilePath สำเนานี้ใช้ตรวจการกู้คืนและรักษาทางเลือกในการซ่อมระบบ แต่ไม่เปิด writer กลับไป legacy เพราะจะเปิดให้แท็บเก่าหรือ offline queue กลับมาเขียน และอาจนำ fingerprint เก่ามาใช้ผิดชุด การย้อนกลับไป binary เก่าที่ไม่รองรับ grouped layout อยู่นอกข้อตกลงนี้และห้ามทำขณะเปิดรับการเขียน

## ตัวควบคุม

`system/migrations/control/runtime` มี `epoch`, `writesPaused` และ `layouts` แบบเลือกครบทุก cohort ในครั้งเดียว การเปิดใช้ใหม่เปลี่ยน selector ทั้งหมดและ epoch ใน transaction เดียวกับ marker แต่ละ cohort Rules อ่าน layout จาก control เมื่อมี map นี้ เพื่อไม่ต้อง lookup marker หลายชุดซ้ำจนเกินขีดจำกัด Firestore; การพักเขียนราย cohort ยังมีผล รุ่นก่อนเข้าสู่ controlled cutover ที่ไม่มี map ยังใช้ marker เดิม

HTTP ผ่าน lease และตรวจ `X-SGCU-Layout-Epoch` ก่อนทำงาน โดยยังใช้การตรวจ Auth/บทบาท/ปี/สิทธิ์เดิม Header นี้ป้องกันคำขอจากหน้าค้าง ไม่ใช่ข้อมูลพิสูจน์สิทธิ์ Client เก็บ epoch ตอนโหลดหน้า การ freeze ตอบ 503 และ epoch เก่าตอบ 409 ตัวแปลงฐานข้อมูลตรวจ epoch/freeze ซ้ำใน transaction จึงไม่ใช้ scoped writer ที่สร้างก่อนสลับต่อไป

Firestore SDK ไม่ส่ง header นี้ Rules ปิดเส้นทาง legacy หลังสลับ และปิด native writes ทุกเส้นทางระหว่าง freeze ทั้งการส่งจากแท็บเปิดอยู่และการส่ง offline queue หลังเชื่อมต่อใหม่ถูกตรวจที่ server การ rollback ที่ซ้อมยังคง grouped active เพื่อรักษาข้อจำกัดนี้ หน้าที่ใช้ grouped layout อยู่แล้วและมีสิทธิ์เดิมอาจยังเขียน native SDK ได้หลังเปิดระบบ; epoch ไม่ใช่กลไกบังคับรุ่น Firebase SDK

`system/migrations/leases/{id}` ติดตาม HTTP และ scheduled handlers ตั้งแต่รับงานจนจบ รวมช่วงส่ง push/เขียน backup ภายนอก เมื่อ freeze จะหยุดรับงานใหม่ และต้องรอ leases เป็นศูนย์ก่อนสลับ ไม่มีการลบ lease เพราะเวลาผ่านไปเอง งานที่ตายต้องตรวจ instance และผลข้างเคียงก่อนผู้ดูแลจัดการ lease

## เครื่องมือและความครบถ้วน

- `cutover-recovery.mjs` รับเฉพาะ demo project บน loopback Emulator ทุกเส้นทางเขียน ไม่มี production writer
- Forward cutover ต้อง export ครบทุก legacy root ที่มี mapping, ไม่พบ unknown root, ตรวจ source ไม่เปลี่ยน และ copy/verify สำเร็จ จึงเปิด grouped layout
- สำเนากู้คืน reverse-map เฉพาะกติกาที่รู้จัก การเลือกโครงการ v1/v2 และปีต้องมี binding ชัดเจน ไม่เดาปีหรือเลือก root จากชื่อ dataset
- คงชนิดข้อมูลและ timestamps ในฟิลด์; ไม่อ้างว่าคง createTime/updateTime metadata ของ Firestore
- การลบหลังสลับกลายเป็นการลบจากสำเนากู้คืนด้วย ไม่สร้างรายการที่ถูกลบหรือ grant ที่ถอนกลับมา
- แต่ละ write มี source/target precondition และ receipt ใน commit เดียว หยุด/ทำต่อได้ ทำซ้ำไม่เขียนซ้ำ ตรวจ snapshot ทั้งชุดเพื่อจับรายการใหม่ที่ไม่อยู่ในแผน หาก source หรือ target เปลี่ยนให้หยุดตรวจ ไม่ overwrite
- เอกสารรวมหมวดมีเฉพาะ kind/label/layoutVersion พร้อมชื่ออ่านง่าย ไม่มี business data หรือสิทธิ์แฝง ข้อมูลที่มีอยู่ก่อนแต่ไม่ใช่ metadata รูปแบบนี้ทำให้หยุด ไม่เขียนทับ

## ผลตรวจรับ

- Copy และกู้คืน 82 เอกสาร ครอบคลุม mapping 80 กติกา รวมลูกที่ไม่มี parent และบัญชีที่อ้างถึง profile ที่ไม่มีอยู่; typed references และ legacyProfilePath ถูกแปลงกลับโดยไม่สร้าง profile เพิ่ม
- หยุดกลางทางแล้วทำต่อได้ทั้ง copy/recovery ปฏิเสธการเปิดใช้ก่อน verify และปฏิเสธแผนกู้คืนเมื่อ source เปลี่ยน รักษารายการเพิ่ม/แก้ไข/ลบและสิทธิ์ที่ถูกถอนหลังสลับ
- ทดสอบ browser กับ Firebase SDK จริง: offline queue ที่ path เก่าถูกปฏิเสธ, HTTP จากแท็บเก่าได้ 409, แท็บใหม่ได้ 200, freeze ปิด native writes และ path เก่ายังเขียนไม่ได้หลัง compatible rollback
- ชุดระบบ 40 suites ผ่านกับ cutover rules และ control layouts; copy/restore ระบบ 32 เอกสารผ่าน พร้อม scheduled reminders/staff sync/retention จริงใน Emulator ใช้ leases และไม่สร้าง event ซ้ำ
- ระหว่าง global freeze ทั้ง 4 scheduled entrypoints รวม project backup ถูกปฏิเสธก่อนเริ่มงาน; งานที่จบปล่อย lease ครบ และ lease ของงานค้างไม่หมดอายุเอง
- `npm run check` ผ่าน, Functions ผ่าน 88 tests (skip 1), typed backup ผ่าน 11 tests ไม่มี production writes หรือคำขอ browser ออกนอก Emulator

หลักฐานในเครื่อง: `.local/cutover-rehearsal/recovery-result.json`, `browser-result.json` และ `.local/system-rehearsal/suites.json`, `transfer-result.json` ผลเหล่านี้เป็นการตรวจด้วยข้อมูลจำลอง ไม่ใช่ผลย้ายฐานจริง

## ตรวจซ้ำ

```sh
node tools/migrations/prepare-cutover-rehearsal.mjs --with-content
npm run build
node tools/migrations/prepare-people-runtime-rehearsal.mjs
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-cutover --config config/firebase/migrations/firebase.cutover-migration-test.json 'node tools/migrations/test-cutover-recovery.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only auth,firestore,functions --project demo-organization-rehearsal --config config/firebase/migrations/firebase.cutover-runtime-migration-test.json 'node tools/migrations/test-cutover-browser.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-budget-meeting --config config/firebase/migrations/firebase.cutover-system-test.json 'node tools/migrations/run-system-rehearsal.mjs --cutover && node tools/migrations/test-system-transfer.mjs --managed'
npm run check
npm --prefix functions test
```

## ก่อนย้ายจริง (ขั้น 5–7)

1. ตรวจ main/deployed rules/Functions/indexes/jobs และ inventory ใหม่ รักษาความต่าง retention ที่ยังไม่ได้ deploy ให้ชัดเจน ยืนยัน dataset bindings และ unknown roots ใหม่
2. จัดเตรียม backup เนื้อหาทั้งฐานและสำเนานอกเครื่องที่จำกัดสิทธิ์ พร้อมกำหนดอายุและผู้รับผิดชอบ ตรวจ restore ของข้อมูลจริงในสภาพแวดล้อมแยก เครื่องมือปัจจุบันยังเขียนได้เฉพาะ Emulator
3. เตรียม release ที่รองรับทั้ง legacy/grouped และ header epoch รวม compatible rollback release, rules/indexes และรายการ Admin SDK scripts ทุกตัว ก่อนเปิด control ต้องพัก scheduler/ทางเข้าเก่าและรอ instance รุ่นก่อนที่ไม่มี lease จบ ไม่มีการอ้างว่า lease ใหม่ติดตามงานที่เริ่มก่อน deploy ได้
4. เปิด control ใน legacy epoch 1 พร้อม client รุ่นที่ตรงกัน แล้วซ้อม preflight/drain อีกครั้ง ไม่เปิด retention หรือเปลี่ยน policy เป็นผลข้างเคียงของ migration
5. Freeze ที่ server/rules, รอ leases เป็นศูนย์, export ใหม่, copy/resume/verify และทดสอบ workflow ต่อ cohort ภายใต้ runbook ที่ตรวจแล้ว การซ้อมรอบนี้เป็นทั้ง layout ใน demo; การทยอยย้าย production ต้องเตรียมแผน cohort และ dependency ที่เฉพาะเจาะจงอีกครั้ง
6. เปิด grouped selectors/epoch แบบ atomic และส่ง client config ที่ตรงกัน ตรวจสิทธิ์/ยอด/การแจ้งเตือน/backup หาก rollback ให้ใช้ compatible release และรักษาข้อมูล active ปัจจุบัน
7. เก็บสำเนาตามระยะ rollback ที่กำหนด ตรวจ old readers/writers/jobs ก่อนลบ legacy การ cleanup เป็นงานแยก ไม่รวมอยู่ในคำสั่ง copy หรือ recovery

การทดสอบ Emulator ไม่ได้ตรวจ quota/latency/index readiness ใน production ไม่ส่ง push จริง ไม่เขียน Storage จริง และไม่ใช่คำอนุมัติ deploy หรือเปิด writer production
