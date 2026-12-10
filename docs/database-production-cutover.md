# การย้ายและสลับ Firestore production — 11 ธันวาคม 2569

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

Freeze สำเร็จเวลา 02:04 น. วันที่ 11 ธันวาคม 2569 (Asia/Bangkok), leases เป็นศูนย์ และ public HTTP probe ได้ 503 ตาม freeze ยังไม่สรุปว่าคัดลอกหรือสลับสำเร็จจนกว่าจะมี frozen backup, copy result, stage/open readback และ Scheduler resume result ครบ การเลือก grouped client ใน release policy เตรียมไว้เผยแพร่หลัง stage-grouped สำเร็จเท่านั้น

การสร้าง commit ใหม่เปลี่ยนเฉพาะ version badge ใน index.html และ build-info.json ได้ เครื่องมือตรวจ published candidate แยกจาก candidate ที่ control ผูกอยู่ โดยเทียบทุก artifact และอนุญาตเฉพาะ metadata สองส่วนนี้ ก่อนเทียบเว็บจริงกับ published candidate แบบตรงไฟล์ จึงไม่ต้องเปลี่ยน releaseDigest ของ copy กลางทาง
