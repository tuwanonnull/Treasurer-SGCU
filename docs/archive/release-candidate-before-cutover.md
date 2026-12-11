# ชุด release และตัวรันคัดลอกข้อมูลจริง

> บันทึกย้อนหลังของ compatible deployment และการเตรียม copy ก่อน cutover ข้อความ “งานถัดไป/ยังไม่ย้าย” เป็นสถานะขณะนั้น ใช้ [คู่มือ release ปัจจุบัน](../migrations/production-release-guide.md) สำหรับงานต่อ

อัปเดตล่าสุด: **production ใช้ grouped-v1/epoch 2 แล้ว** ย้ายและตรวจ 8,743 เอกสารครบ เปิดเขียนและคืน Scheduler แล้ว ดู [ผล cutover และกำหนดเก็บ legacy 14 วัน](../migrations/production-migration-report-2026-12-11.md) รายละเอียดด้านล่างเก็บประวัติ candidate และ compatible deployment ก่อนการย้าย

วันที่ 11 ธันวาคม 2569: deploy compatible Functions 15 ตัว, rules และชุด indexes 38 รายการจาก candidate นี้แล้ว ตัวรัน `snapshot → plan → apply` ผ่าน Emulator แต่ยังไม่ได้คัดลอกข้อมูลจริง, สร้าง migration control, freeze, สลับ layout หรือเผยแพร่เว็บใหม่ ดูผลตรวจ production ด้านล่าง

## Compatible deployment บน production

หลังเริ่ม cutover ห้าม deploy จาก root baseline โดยตรง: `firebase.json` มี predeploy guard สำหรับ Functions/Firestore/Hosting เพราะ rules ใน root เป็น input สำหรับสร้าง rules รวม และ Functions source ยังมี retention exports ที่ถูกตัดออกจาก production release ใช้ candidate ที่ตรวจ digest และ private deployment overlay ตามขั้นตอนนี้เท่านั้น Guard ไม่ได้เปลี่ยน emulator configs หรือ candidate ที่ตรวจแล้ว และเว็บยังเผยแพร่ผ่าน GitHub Pages ตาม committed migration stage

- เก็บ configuration, rules, indexes, Scheduler และ source archives รุ่นเดิมครบ 15 ตัวไว้ที่ `.local/database-deployments/before-compatible-2026-12-11/` ก่อน deploy; ข้อมูลชุดนี้เป็นส่วนตัวและไม่รวมใน Git
- สร้าง private overlay ที่ `.local/database-deployments/compatible-2026-12-11/` จาก candidate ที่ตรวจ digest/source อีกครั้ง ไม่แก้ไฟล์ candidate เพิ่มเฉพาะ `.env.departmentwebsite-5aec1` ที่มี parameters เดิมและบันทึก hash แยก ไม่มี secret payload ในไฟล์นี้
- คง VAPID public key/subject และ App Check ตามระบบส่งแจ้งเตือนที่ใช้งานอยู่ คง private key secret version 2; subscribe/unsubscribe มี public key เก่าที่ไม่ได้ถูกอ่านโดย handler จึงใช้ค่าเดียวกับ pushConfig และตัวส่งแจ้งเตือน
- Firebase dry run ผ่าน; deploy indexes, Functions ตามรายชื่อ 15 ตัวโดยชัดเจน และ rules แยกคำสั่ง ไม่ใช้ `--force` และไม่ deploy Hosting หรือ retention endpoint/job
- Functions ทั้ง 15 ตัว ACTIVE และเป็น Node.js 22 (ก่อน deploy มี Node.js 20 จำนวน 4 ตัว); อ่าน source archives ที่ deploy แล้วและเทียบทุกไฟล์กับ overlay รวม hash ของไฟล์ parameters
- OPTIONS ทั้ง 12 HTTP endpoints ผ่าน CORS สำหรับ `X-SGCU-Layout-Epoch`; GET public pushConfig ได้ public key เดิม ไม่ invoke งานตามเวลาและไม่ส่งแจ้งเตือนทดสอบ
- Rules บน production ตรงกับ candidate: SHA-256 `b29db02bf3720644c1ca591b920fbc040c5b68892280943816e3fc2b09ad81ed`; compiler ผ่านพร้อม warning 3 รายการ (unused functions 2 และ `request` ที่บรรทัด 753) ซึ่งไม่ได้แก้ source ระหว่าง deploy
- ดัชนีเดิม 20 รายการอยู่ครบ เพิ่ม 18 รายการ; ยืนยัน READY ครบทั้ง 38 รายการเวลา 01:50 น. วันที่ 11 ธันวาคม 2569 (Asia/Bangkok) ตาม `index-readiness.json`
- ตารางเวลา, timezone, retry, target และสถานะ Scheduler ทั้ง 3 งานตรงกับก่อน deploy; service accounts, ingress และ secret bindings ของ Functions ไม่เปลี่ยน
- อ่านข้อมูลจริงก่อนลง rules ได้ 8,743 เอกสาร ไม่พบฟิลด์ชื่อขึ้นต้นด้วย retention หรือเอกสารใน `system/migrations/`; เป็น live snapshot ที่ไม่ atomic จึงยังใช้แทน frozen backup สำหรับคัดลอกจริงไม่ได้

หลักฐานหลัง deploy: `.local/database-deployments/after-compatible-2026-12-11/`; ผลตรวจรับใน overlay ได้แก่ `data-preflight-result.json`, `smoke-result.json`, `index-readiness.json` และ `production-verification.json` การ deploy นี้เปลี่ยน infrastructure แต่เครื่องมือไม่ได้เขียนเอกสาร Firestore ไม่มีการลบข้อมูลหรือปิดระบบเดิม

ยังไม่ commit/push working tree และยังไม่เผยแพร่ client ใหม่ งานถัดไปคือเตรียมการเผยแพร่ client/control ให้ตรง release, ตรวจผู้เขียนข้อมูลรุ่นเก่า แล้วจึง freeze → snapshot/backup รอบใหม่ → copy/verify → สลับใช้งาน ส่วน cleanup ต้องรอช่วง rollback ตามแผน

## ผลตรวจรับรอบล่าสุด

- Candidate: `.local/database-releases/pages-1796927555670/`
- Release digest: `168115ff7c47d2e8c2e55fce1a37bb326b44db03ed713dfac2a5ab60421e66c3`
- ตรวจไฟล์ 1,000 ไฟล์ครบ, source hashes ยังตรง, Functions ทุกไฟล์ตรงกับชุดที่โหลดตรวจ exports แล้ว และ rules ตรงกับชุดที่ผ่าน cutover rehearsal
- CI dry run เลือก bootstrap/epoch 0/legacy ถูกต้อง และส่ง `publish_enabled=false` จึงยังไม่เปิดเผยแพร่เมื่อ workflow รุ่นนี้ถูก commit
- Copy review: `.local/database-transfer/phase5-2026-12-11/copy-review-168115ff.json`, 8,733 รายการ, checksum `407276fb83387848b7f6658042ea6f82067b67b6799ccd9d0eb49444ab8897c8`; เป็นข้อมูลส่วนตัวนอก candidate และไม่ถูกรวมในเว็บ
- `npm run check` ผ่าน; Emulator transaction/copy suite ผ่าน ทั้ง batch 20+5, resume 17, ทำซ้ำ 0 writes, source race ไม่สร้าง target/receipt, ขนาด request, leases/freeze/backup/unknown-root/foreign-target guards
- หลักฐานเพิ่มเติม: `.local/release-candidate-result.json`, `.local/production-copy-test-result.json`, `.local/pages-release.json`

```sh
node tools/migrations/verify-release-candidate.mjs .local/database-releases/pages-1796927555670 168115ff7c47d2e8c2e55fce1a37bb326b44db03ed713dfac2a5ab60421e66c3 --check-source
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-production-copy --config config/firebase/migrations/firebase.production-copy-test.json 'node tools/migrations/test-production-copy.mjs'
```

## สิ่งที่อยู่ใน candidate

`build-release-candidate.mjs` สร้างชุดแยกใน `.local/database-releases/` จากไฟล์ปัจจุบัน เก็บ SHA-256 ทั้ง source inputs และไฟล์ปลายทาง ไม่คัดลอก `.env`, secrets, ข้อมูลสำรองจริง หรือ node_modules จาก workspace เข้า release มี `release-manifest.json` และ digest สำหรับตรวจว่าชุดไฟล์ไม่เปลี่ยนหลังตรวจรับ

| ชุดเว็บ | epoch | layout | ใช้เมื่อ |
| --- | ---: | --- | --- |
| bootstrap | 0 | legacy | backend รองรับ header/leases แล้ว แต่ยังไม่มี control |
| managed | 1 | legacy | เปิด control รุ่นแรกหลังเผยแพร่เว็บที่รองรับแล้ว |
| grouped | 2 | grouped-v1 | copy/verify ผ่าน และสลับภายใต้ freeze |
| rollback | 3 | grouped-v1 | compatible rollback โดยคงข้อมูล grouped ปัจจุบัน |

ชุด rollback ใน candidate นี้เป็นโค้ดเดียวกับ grouped ที่ตั้ง epoch ใหม่ ไม่ใช่หลักฐานว่าแก้สาเหตุของ bug ใดแล้ว หากย้อนรุ่นแอปต้องเลือกรุ่น compatible ที่ตรวจแล้วหรือทำ forward fix ไม่กลับไป binary ที่เขียน legacy

- Functions มีเฉพาะ 15 exports ที่ใช้ใน production; ตัด `retention` และ `expireRetainedData` ออกจาก entrypoint ที่จะ deploy
- Scheduler ยังมี 3 ตัวและภูมิภาคเดิม: project backup/staff sync ใน asia-southeast1, meeting reminders ใน us-central1
- rules ตรงกับไฟล์ cutover ที่ผ่านการซ้อมเดิมทุก byte ไม่แอบแทนด้วย rules เดิมที่ deploy อยู่
- indexes มี 38 รายการ: เดิม 20 และใหม่ 18 เก็บของเดิมไว้ตลอดช่วง rollback
- Firebase config ของ candidate ไม่มี Hosting; เว็บไซต์ใช้ GitHub Pages
- `baseCommit` เป็น main ที่ใช้เป็นฐานเท่านั้น เพราะ source ยังมีงานที่ไม่ commit; ตัวตน candidate จริงคือ manifest/file hashes ต้องสร้างและตรวจใหม่หาก source หรือ release commit เปลี่ยน

ยังคง security predicates ของ rules ที่ซ้อมไว้ เช่น expiry/hold checks และ closedAt ที่ถูกต้อง ไม่เปิด job ลบข้อมูล ไม่พบฟิลด์ retention ในสำเนาจริง 8,733 เอกสารรอบก่อน แต่ต้องตรวจใหม่ก่อน deploy

## การเผยแพร่เว็บและ CORS

เว็บใหม่ส่ง `X-SGCU-Layout-Epoch`; ต้อง deploy backend ที่ยอมรับ header นี้ก่อนเผยแพร่เว็บใหม่ การ push main เดิมเผยแพร่เว็บทันที จึงปรับ workflow ให้สร้างผ่าน `npm run build:release` และเลือก stage จาก `deployment/migration-stage.json`

ขณะนี้เป็น bootstrap / epoch 0 / legacy และ `publishEnabled: false` งาน CI จะสร้างและตรวจชุด release แต่ข้าม upload/deploy Pages เมื่อ commit การเปลี่ยนนี้ขึ้นไป เว็บไซต์ที่เผยแพร่อยู่ไม่ถูกปิด ต้องเปิด `publishEnabled` ใน commit ที่ตรวจแล้วหลัง backend พร้อม

หลังสลับจริงต้องคง stage ที่ตรงกับ control ในไฟล์นี้ เพื่อไม่ให้การ push งานครั้งถัดไปเผยแพร่เว็บ legacy กลับมา แต่ละครั้งที่เปลี่ยน policy/commit ต้องสร้าง digest ใหม่ การเปลี่ยน release/control ระหว่าง copy ทำให้ตัวรันหยุด จึงเปลี่ยน stage หลัง copy เสร็จและยัง freeze อยู่ตามแผน

`migration-release.json` ในเว็บแต่ละชุดบอก stage/epoch/layout สำหรับตรวจเว็บหลังเผยแพร่ ค่า `publishEnabled` เป็นนโยบาย CI ไม่ใช่การพิสูจน์ว่า backend พร้อมหรือเป็นสิทธิ์ข้าม Auth

## ตัวรันคัดลอกจริง

`execute-production-copy.mjs` จำกัด project เป็น `departmentwebsite-5aec1` และต้องใช้ candidate/digest ตรงกันทุกคำสั่ง ไม่รับ emulator environment ใน CLI นี้ ส่วนชุดทดสอบเรียก engine เดียวกันด้วย demo transport

1. **snapshot:** อ่าน control ที่ freeze แล้ว, releaseDigest ตรง, layout เป็น legacy ครบ 15 cohorts และ leases ว่าง ตรวจ unknown roots แล้ว export ทุก root ใน mapping รวม root ว่าง ตรวจ control ไม่เปลี่ยนระหว่าง export บันทึก frozen snapshot, source.json และ inventory ที่ได้จาก export ลงโฟลเดอร์ส่วนตัวใหม่
2. **plan:** สร้างแผนจาก frozen snapshot เท่านั้น ผูกปีโครงการจาก selector ในสำเนานั้น ต้องมีหลักฐาน backup ของ source checksum เดียวกันที่ดาวน์โหลดตรวจแล้ว และตรวจว่ายังอ่าน object generation นั้นได้บน Storage ไม่ใช้ backup จากรอบ live-read ก่อน freeze
3. **apply:** ต้องระบุ plan digest อีกครั้ง ตรวจ candidate, backup generation, frozen control, leases, source และปลายทาง ก่อนเขียนเฉพาะเอกสารใหม่พร้อม receipt ทำซ้ำหรือทำต่อได้ ปลายทางที่มีอยู่แต่ไม่ใช่ของแผนนี้ หรือถูกแก้ไขแล้ว ทำให้หยุด

แต่ละ batch ไม่เกิน 20 เอกสาร และกำหนดเพดาน request 4 MiB ตัวรันเปิด read-write transaction อ่านเวอร์ชัน source/control แล้วสร้าง target/receipts ด้วย `exists:false` ใน transaction เดียว ใช้ [batchGet](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.documents/batchGet) และ [commit](https://firebase.google.com/docs/firestore/reference/rest/v1/projects.databases.documents/commit) ตาม REST API ที่เผยแพร่ ไม่ส่ง pseudo-operation `verify` ที่ใช้ในเครื่องมือ Emulator เดิมไป production

เมื่อจบต้องตรวจเนื้อหาปลายทางทุกเอกสาร, source/updateTime, missing parents, unknown roots และ control ซ้ำ **ระบบยัง freeze และ legacy ยัง active** ตัวรันนี้ไม่ initialize control, ไม่สร้าง category metadata, ไม่เปลี่ยน selector, ไม่ปลด freeze, ไม่เปิด Scheduler และไม่มีคำสั่ง delete หรือ overwrite ข้อมูลปลายทาง

`control.releaseDigest` เป็นค่าที่ผู้ปฏิบัติงานตั้งหลังตรวจ deployment จริง ไม่ใช่หลักฐานจาก Google ว่า code ถูก deploy แล้ว จึงยังต้องตรวจ rules, Functions, indexes READY, เว็บ และหยุด instances/scripts รุ่นเก่าตาม runbook ก่อนสร้าง control ไม่มีการอ้างว่า leases ครอบคลุม Admin SDK scripts ที่ไม่ได้ใช้ระบบนี้

คำสั่งต่อไปนี้เป็นรูปแบบการใช้งานหลังผ่านเกณฑ์ ไม่ได้ถูกรันกับ production ในรอบนี้:

```sh
node tools/migrations/execute-production-copy.mjs snapshot \
  --candidate RELEASE_DIRECTORY --release RELEASE_DIGEST \
  --out .local/database-transfer/NEW_FROZEN_RUN/frozen-source.json

# Restore/check the new source and upload its verified backup before creating a plan.
node tools/migrations/execute-production-copy.mjs plan \
  --candidate RELEASE_DIRECTORY --release RELEASE_DIGEST \
  --snapshot .local/database-transfer/NEW_FROZEN_RUN/frozen-source.json \
  --backup-receipt .local/database-transfer/NEW_FROZEN_RUN/off-device-backup.json \
  --out .local/database-transfer/NEW_FROZEN_RUN/copy-plan.json

node tools/migrations/execute-production-copy.mjs apply \
  --candidate RELEASE_DIRECTORY --release RELEASE_DIGEST \
  --snapshot .local/database-transfer/NEW_FROZEN_RUN/frozen-source.json \
  --plan .local/database-transfer/NEW_FROZEN_RUN/copy-plan.json \
  --plan-digest PLAN_DIGEST \
  --out .local/database-transfer/NEW_FROZEN_RUN/copy-result.json
```

ถ้าขาดสิทธิ์ อ่าน backup ไม่ได้ หรือ transaction ล้มเหลว ให้ตรวจสถานะก่อนทำต่อ ไม่ auto-retry เปลี่ยนแผนหรือปลด freeze การตอบกลับหายหลัง commit อาจหมายถึงเขียนสำเร็จแล้ว ให้ใช้ plan เดิมทำต่อโดยตรวจ receipts ไม่สั่งลบปลายทาง

## เกณฑ์ตรวจรับและงานต่อ

- ทดสอบ client ทั้ง 4 ชุด: path/epoch ตรงกัน, HTTP epoch คงตามตอนโหลด, endpoint โครงการและ CSV settings เดิมยังอยู่
- โหลด Functions จริงจาก candidate และตรวจ exports/regions โดยไม่ invoke endpoint
- ตรวจ digest ผิด, artifact ถูกแก้ และไฟล์ `.env` แทรกเพิ่ม: ต้องปฏิเสธ
- Emulator ของ copy engine: หยุด/ทำต่อที่ 17 รายการ, รวม 25 รายการ, ทำซ้ำเขียน 0, batch 20+5, เพดานขนาด, freeze/leases/backup binding, unknown root และ foreign target
- ทดสอบ source เปลี่ยนหลัง preflight: transaction ไม่สร้าง target หรือ receipt แม้แต่รายการเดียวใน batch นั้น
- `npm run check` รวม policy/transaction tests; ยังต้องตรวจ release commit, deployment จริง และ index readiness ก่อนใช้งาน

ไฟล์ copy review จากสำเนารอบก่อนเป็นเพียงรายการเส้นทางสำหรับตรวจทาน ใช้ format ต่างจาก executable plan และ `readyToApply:false` จึงใช้เป็นแผนย้ายจริงไม่ได้ ต้องสร้างแผนใหม่จาก snapshot หลัง freeze เท่านั้น

Compatible backend/indexes/rules ถูก deploy แล้วตามผลตรวจ production ด้านบน งานถัดไปคือกำหนด release commit สำหรับการเผยแพร่ client, เผยแพร่ managed client ตามลำดับ แล้วเตรียม control และช่วง freeze สำหรับ snapshot/backup/copy จริง การสลับ active layout และ cleanup เป็นงานถัดจาก copy ที่ตรวจแล้ว ไม่รวมในคำสั่งนี้
