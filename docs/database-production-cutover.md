# การย้ายและสลับ Firestore production — 11 ธันวาคม 2569

สถานะล่าสุด: **ย้ายครบ 8,743 เอกสารและเปิดใช้งาน grouped-v1/epoch 2 แล้ว** เวลา 02:35 น. วันที่ 11 ธันวาคม 2569 (Asia/Bangkok) คืน Scheduler ทั้ง 3 งานครบแล้ว เหลือเก็บกวาด legacy หลังครบช่วง 14 วันและผ่านการตรวจอีกครั้ง — ไม่ก่อนวันที่ 25 ธันวาคม 2569 เวลา 02:42 น. ไม่มีการตั้งงานลบอัตโนมัติ

## Release และการควบคุม

เผยแพร่ managed client จาก commit `c8ce0d8fb60822b2cb6fd265cfe3c73cd31742b3` ผ่าน GitHub Pages แล้ว CI ทั้ง Static site check และ Deploy GitHub Pages สำเร็จ เว็บยังเลือก legacy ทุกหมวดและส่ง epoch 1

Candidate สำหรับการย้าย: `.local/database-releases/managed-c8ce0d8/` digest `f1956ec4856cd6f4231fe84068a829ecafeb914add0459f2faa36e6308ebb48c` มีเว็บครบ managed/grouped/rollback และ backend/rules/indexes ตรงกับ compatible deployment ก่อนหน้า การเปลี่ยน commit สำหรับเลือกเว็บภายหลังต้องเทียบ artifacts เหล่านี้อีกครั้ง ไม่เปลี่ยน releaseDigest กลางการคัดลอก

หลักฐานและแผนที่มีข้อมูลส่วนตัวอยู่ใน `.local/database-transfer/cutover-2026-12-11/` ไม่เก็บใน Git หรือเว็บ

- พัก Scheduler เดิม 3 งานโดยไม่เปลี่ยน schedule, timezone, retry หรือ target
- สร้าง control และ markers 16 เอกสารแบบ create-only ใน commit เดียว: legacy/epoch 1/writesPaused false
- ตรวจ public configuration: epoch 1 ได้ 200 และ epoch 0 ได้ 409; ไม่ส่ง push หรือเรียก scheduled handlers เพื่อทดสอบ
- ก่อน freeze รออย่างน้อย 310 วินาทีจาก server createTime ของ control เพื่อให้พ้น timeout สูงสุด 300 วินาทีของคำขอที่เข้าก่อนมี leases
- ตรวจ Cloud Run traffic ว่าชี้ compatible revision เท่านั้น, Functions/rules/indexes ยังตรง release, Scheduler ยังพักอยู่ และไม่มี local repository writer ที่ต่อ production; preview processes ที่พบถูกบังคับใช้ loopback/demo project
- การเทียบ HTML บน custom domain ย้อนเฉพาะ email obfuscation ที่ Cloudflare เพิ่ม แล้วเทียบเนื้อหาที่เหลือทั้งหมดกับ candidate; config, migration marker และ epoch wrapper เทียบตรงทั้งไฟล์

## ลำดับที่เครื่องมือบังคับ

`execute-production-control.mjs` แยก plan/apply และต้องระบุ digest ของแผนตอน apply แผนมีอายุไม่เกิน 10 นาที ตรวจ backend/client ใหม่ทุกครั้งและสร้าง writes จาก state transition ที่กำหนดไว้เท่านั้น ไม่รับเส้นทาง business data ตามอำเภอใจ

1. `initialize`: legacy/epoch 1/เปิดเขียน; control และ markers ต้องยังไม่มี
2. `freeze`: legacy/epoch 1/หยุดเขียน; version precondition ป้องกัน control เปลี่ยนขณะดำเนินการ จากนั้นต้องรอ leases ว่าง
3. Frozen snapshot → restore/copy/check ใน Emulator → bundle ตรวจอ่านกลับ → private off-device backup ที่ดาวน์โหลดเทียบ hash → executable copy plan → create-only/resume/verify
4. `stage-grouped`: ตรวจ source และ grouped data ใหม่ครบ, ยืนยัน copy ไม่มีรายการค้าง, สร้าง category metadata แบบ create-only และเปลี่ยน markers/control เป็น grouped/epoch 2 ใน commit เดียว **ยังหยุดเขียนอยู่**
5. เผยแพร่ grouped client และตรวจเว็บจริงตรง artifacts
6. `open-grouped`: ตรวจ source/target ใหม่และ binding กับ copy plan ก่อนเปิดเขียน จากนั้นคืน Scheduler ตาม config เดิม

ตัวควบคุมไม่มีคำสั่งลบข้อมูลธุรกิจหรือเปิด legacy กลับหลังสลับ ส่วน `execute-production-copy.mjs` ไม่เปลี่ยน selectors หรือปลด freeze ผลการทดสอบ engine ใน Emulator ครอบคลุม stale plan, drain interval, active lease, copy ไม่ครบ, target เปลี่ยน, stage ยัง frozen, int64 และระยะเก็บข้อมูลเดิม

## การเก็บข้อมูลเดิม

ผู้ใช้เลือกเก็บโครงสร้างเดิม **14 วันหลังสลับสำเร็จ** ก่อนพิจารณาลบ `legacyCleanupNotBefore` เผื่ออายุแผนอีก 10 นาทีเพื่อให้ไม่สั้นกว่า 14 วันจริง ต้องตรวจว่าไม่มี reader/writer/job เก่าและตรวจสำเนาก่อน cleanup ไม่มีการตั้งงานลบอัตโนมัติหรือเปิด retention job โดยพ่วงกับ cutover

## ผลการย้าย

Freeze สำเร็จเวลา 02:04 น. วันที่ 11 ธันวาคม 2569 (Asia/Bangkok), leases เป็นศูนย์ และ public HTTP probe ได้ 503 ตาม freeze สำเนา frozen มี 8,743 เอกสารและ missing parents 28 ตำแหน่ง ผ่าน restore/grouped copy/resume จาก 17 รายการ/typed content/source unchanged ใน Emulator ทั้งชุด

เก็บ frozen backup ใน private bucket แบบ create-only และดาวน์โหลดตรวจแล้ว ขนาด 7,017,266 bytes, archive SHA-256 `9528d78b6f1f36589879d887b0e331ad605df25c908c6fd92bd3bd699a28f66c`; source checksum `879bb26e44ebd94e45cf913f8b56504d02b37010658457f230e308a48abc99ae`, frozen snapshot checksum `a7eb469d29751917ee167d8f73100ea1358fb85ba24b9ab297706f3360b4a7a0`

Production copy plan `48585bf6848479b040f50b82a1a58e72d1b1891e39065ebf69c5fbd94f9ec51c` คัดลอก 8,743 / ตรวจเนื้อหา 8,743 / resumed 0 / sourceUnchanged true ครบแล้ว ไม่มีการลบหรือเขียนทับต้นทาง

| หมวด | เอกสารธุรกิจที่คัดลอก |
| --- | ---: |
| identity — บัญชีและสิทธิ์ | 438 |
| personnel — บุคลากร | 233 |
| organizations — องค์กร | 443 |
| projects — โครงการ | 413 |
| services — พัสดุ/ห้องประชุม/งบประมาณ | 1,157 |
| content — เนื้อหาเว็บไซต์ | 51 |
| system — ค่าตั้งค่า/แคช/ประวัติ/สถิติและระบบ | 6,008 |
| รวม | 8,743 |

เวลา 02:28 น. เปลี่ยน markers 15 ตัวและ control พร้อมสร้าง category labels 15 เอกสาร ใน commit เดียว (31 writes), epoch 2/grouped-v1/writesPaused true ตรวจ public grouped read ได้ 200 พร้อม hash ตรง, legacy read ได้ 403, private read ที่ไม่เข้าสู่ระบบได้ 403 และ HTTP ยังได้ 503 จึงเริ่มเผยแพร่ grouped client จาก commit `c545934b970674f0e2d877b2fd9496d067cc9bcd`

เปิดเขียนสำเร็จจาก server updateTime `2026-12-10T19:35:02.950862Z` ยืนยัน epoch 2/grouped-v1/writesPaused false หลังเปิดตรวจ public grouped read 200 พร้อมเนื้อหาตรง, legacy read 403, private read 403, HTTP epoch 2 ได้ 200, epoch 1 ได้ 409 และ admin endpoint ที่ไม่ส่ง Auth ได้ 401 ผลตรวจนี้ไม่สร้างรายการธุรกิจทดสอบ; workflow ที่แก้ข้อมูลและบทบาทต่าง ๆ ผ่านการซ้อมใน Emulator ตามเอกสารขั้น 4

คืน Scheduler เดิมทั้ง 3 งานเป็น ENABLED โดยไม่เปลี่ยน schedule/target แล้ว บันทึกสรุปถาวรแบบ create-only ที่ `system/migrations/runs/48585bf6848479b040f50b82a1a58e72d1b1891e39065ebf69c5fbd94f9ec51c` เหนือ subcollection receipts พร้อม backup identity, จำนวนเอกสาร, status complete และกำหนดเก็บข้อมูลเดิม จำนวนในตารางไม่รวม category/control/receipt documents และสำเนา legacy ที่ยังเก็บอยู่

`legacyCleanupNotBefore` คือ `2026-12-24T19:41:50.496Z` หรือ 25 ธันวาคม 2569 เวลา 02:41:50 น. Bangkok ระยะนี้เผื่ออายุแผนและยาวกว่า 14 วันหลังเปิดจริง ขณะนี้ `legacyDeleted:false`; cleanup review ยัง `readyToDelete:false` ต้องตรวจระบบ/สำเนา/ผู้อ่านเขียนเก่าก่อนลบ ห้ามเปิด legacy writer กลับเพื่อ rollback หลังรับงานใหม่ใน grouped

หลักฐานตรวจรับใน private run folder: `frozen/restore-result.json`, `frozen/off-device-backup.json`, `frozen/copy-result.json`, `stage-grouped-result.json`, `staged-smoke.json`, `open-grouped-result.json`, `open-smoke.json`, `schedulers-resume-result.json`, `cutover-summary-result.json` และ `legacy-cleanup-review.json`

การสร้าง commit ใหม่เปลี่ยนเฉพาะ version badge ใน index.html และ build-info.json ได้ เครื่องมือตรวจ published candidate แยกจาก candidate ที่ control ผูกอยู่ โดยเทียบทุก artifact และอนุญาตเฉพาะ metadata สองส่วนนี้ ก่อนเทียบเว็บจริงกับ published candidate แบบตรงไฟล์ จึงไม่ต้องเปลี่ยน releaseDigest ของ copy กลางทาง

## การตรวจหลังเปิดใช้งานและแก้หน่วยความจำ — 11 ธันวาคม 2569

ตรวจข้อมูลเต็มชุดเสร็จเวลา 10:55 น. (Bangkok): legacy 8,743 เอกสารยังมีเนื้อหาและ updateTime ตรง frozen snapshot ทั้งหมด, missing parents เดิมครบ ไม่มีรายการเพิ่ม/หาย/เปลี่ยน ฝั่ง grouped มีเอกสารธุรกิจ 8,755 รายการ: คงเดิม 8,616, เปลี่ยน 127, เพิ่ม 12, ไม่พบรายการที่ย้ายมาแล้วหาย การอ่านขณะเปิดระบบเป็นการสังเกตหลายเวลา ไม่ใช่ snapshot เดียว จึงไม่บังคับให้ข้อมูลใหม่เท่ากับสำเนาตอนย้าย ตรวจฟิลด์ที่เปลี่ยนแล้วอยู่ในงานซิงก์ staff accounts, onboarding และ analytics ส่วน root collections มี 7 หมวดใหม่กับ 44 roots เดิม ไม่มี root นอกแผน

พบ `sendMeetingReminders` ล้มซ้ำด้วย OOM: หน่วยความจำใช้งานเกิน 256 MiB จึงเพิ่มเฉพาะ memory เป็น 512 MiB ผ่าน Cloud Functions v2 PATCH และระบุ CPU เดิม 1 vCPU เพื่อไม่ให้ API คำนวณค่าเริ่มต้นใหม่ คง concurrency, timeout, secrets, environment, Scheduler และ code เดิม เปรียบเทียบเนื้อหาไฟล์ใน pinned source archives ก่อน/หลังครบ 57 ไฟล์ตรงกัน แม้ API สร้าง build และ source generation ใหม่ ตั้ง `memory: "512MiB"` ใน source เพื่อให้การ deploy ครั้งถัดไปคงค่านี้ด้วย

หลักฐานอยู่ใน private `audits/`: ผลตรวจข้อมูลเต็มชุด, `grouped-change-details.json`, `meeting-memory-before.json`, `meeting-memory-after.json`, `meeting-source-comparison.json` และ logs ของ Scheduler ห้ามนำ capture ที่มี environment หรือข้อมูลผู้ใช้เข้า Git baseline ตอน cutover ยังคงเดิม; การตรวจหลังแก้ต้องยอมรับเฉพาะ resource patch ที่มีหลักฐานนี้ ไม่เปลี่ยน digest ของ copy plan/control ย้อนหลัง

ข้อมูล legacy ยังไม่ถูกลบและไม่พร้อม cleanup ก่อนครบระยะ 14 วัน สำเนานอกเครื่องยังอยู่ใน pinned generation และ bucket ปิด public; รอบนี้ตรวจ metadata ของ object โดยไม่ได้ดาวน์โหลด archive สำรองข้อมูลทั้งชุดซ้ำ

ยืนยันรอบ Scheduler ปกติวันที่ 11 ธันวาคม 2569 เวลา 11:01 น. (Bangkok) บน revision `sendmeetingreminders-00004-sug` ทำงานจบและได้ HTTP 200: ตรวจ pending 28 และ approved 444 รายการ ไม่มี auto-approval หรือ push ที่ส่งสำเร็จในรอบนี้ ไม่ได้เรียก handler เพื่อทดสอบเอง ผลนี้ยืนยันการจบงานหลังแก้ OOM ไม่ใช่การรับรองการส่ง push ถึงอุปกรณ์ ชุดทดสอบ Functions ผ่าน 88/ข้าม 1 และ `npm run check` ผ่าน
