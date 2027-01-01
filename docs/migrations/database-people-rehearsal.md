# การซ้อมหมวดบุคลากร บัญชี และสิทธิ์

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

วันที่ 11 ธันวาคม 2569 — **ปิดกลุ่ม 4 ของขั้น 4 ตามเกณฑ์ Emulator แล้ว** เว็บไซต์จริงยังใช้ค่าเริ่มต้น legacy ไม่มี deploy หรือ production writes

## เส้นทางและแหล่งข้อมูลหลัก

| หมวด | collection ปลายทาง |
| --- | --- |
| บัญชีผู้ใช้และคำขอเข้าถึง | `identity/main/{users,emailAccess,accessRequests}` |
| สิทธิ์ผู้ดูแล | `identity/main/{accessConfiguration,administrators,adminInvitations,legacyProjectAdministrators}` |
| บุคลากร | `personnel/main/{legacyProfiles,staffAccounts,staffApplications}` |
| ทะเบียนตำแหน่งและการต่ออายุ | `personnel/main/{positionCatalog,counters,renewalNotices}` |
| ข้อมูลลูกของบัญชีสตาฟ | `personnel/main/staffAccounts/{uid}/{assignments,legacyApplications}` |

ย้าย path โดยคง document ID และโมเดลเดิม `legacyProfiles` ยังเป็นแหล่งอ้างอิงสิทธิ์สตาฟ ส่วน `staffAccounts` เป็นสำเนาที่ซิงก์จาก profile และใบสมัคร ไม่สร้างสิทธิ์ใหม่จากใบสมัครที่เคยอนุมัติ ไม่รวมสิทธิ์แอดมินโครงการเก่าเป็นแอดมินทั่วระบบ Firebase Auth ไม่ย้ายและไม่ลบบัญชีผู้ใช้เมื่อลบตำแหน่ง

Client เลือก `firestore.peopleLayouts.identity` และ `.personnel` ตอนโหลดหน้า แยกสองหมวดได้ Backend เลือกจาก `system/migrations/layout/{identity,personnel}` และตรวจซ้ำใน transaction ก่อนอ่านเพื่ออนุมัติหรือเขียน Missing marker ใช้ legacy; marker ผิดหรือ `writesPaused` ไม่เป็น false ปฏิเสธด้วย 503 การพักหมวดใดหมวดหนึ่งพัก endpoint ที่ใช้ adapter ทั้งหมด เนื่องจากเป็นฐานอำนาจอนุมัติร่วม รวมงบ โครงการ และ retention

Generated rules ใช้เฉพาะเส้นทางที่ active และตรวจการอ้างอิงสิทธิ์ข้ามเอกสารตาม marker การพักเขียนไม่ปิดการอ่านที่ยังได้รับอนุญาต หน้าเว็บที่เลือก layout เก่าจะไม่ fallback ไปข้อมูลอีกชุดเมื่อชุดที่เลือกว่างหรือถูกปฏิเสธ

`staffYears` รับเส้นทาง grouped จาก client แล้วแปลงเป็น logical path ก่อนใช้เงื่อนไขอนุมัติรายปีเดิม การอนุมัติ profile/ใบสมัครเป็น transaction เดียวกันและซิงก์บัญชีหลัง commit การเขียนตำแหน่งตรงจาก browser ยังคงถูกปฏิเสธแม้เป็นหัวหน้าหรือผู้ดูแล

Scheduled sync ใช้ fingerprint แยก `source-personnel-grouped-v1` จาก `source` เดิม ป้องกัน cursor เก่าและข้อมูล legacy ทำให้ตำแหน่งที่ลบแล้วกลับมา `legacyProfilePath` ในสำเนาบัญชีชี้เส้นทาง active; ตำแหน่งที่ถอนคงสถานะ inactive และประวัติที่ลบจาก profile คง tombstone `removed` Retention จำแนก path ใหม่ อ่าน/ลบข้อมูลลูกของบัญชีและตรวจ hold ผ่านเส้นทาง active

## หลักฐานตรวจรับ

- 36 suites ผ่าน: 9 ชุดเดิมใน 4 combinations ของ identity/personnel (legacy และ grouped-v1 แยกกัน) ครอบคลุม sync บัญชี อนุมัติรายปี ผู้ดูแล ปีการศึกษา งบ/รอบงบ retention และ rules การอนุมัติอีเมล/ผู้ดูแล รันแยก demo database ต่อ combination
- การอนุมัติและแก้ไขพร้อมกันรักษา precondition/ปีอื่น ผู้ดูแลถอนกันพร้อมกันยังเหลืออย่างน้อยหนึ่งคน cached actor ที่ถอนสิทธิ์แล้วแก้โครงการไม่ได้ คำเชิญยังไม่ให้สิทธิ์ก่อนรับ และการเขียนสิทธิ์ตรงผ่าน client ถูกปฏิเสธ
- Copy/restore ข้อมูลจำลอง 16 เอกสารใน 13 roots (identity 8 + personnel 8 รวมข้อมูลลูก): หยุด/ทำต่อ ทำซ้ำ verify เนื้อหา ตรวจต้นฉบับไม่เปลี่ยน และ restore ไป demo project แยกผ่าน ตำแหน่งที่ถอนยัง inactive, `legacyProfilePath` ถูกแปลง, fingerprint แยก namespace และการลบ profile ไม่ย้อนนำสิทธิ์จาก legacy กลับมา
- Writer ที่เลือก layout เก่าก่อนสลับ, raw reference ที่ชี้ legacy ขณะ grouped, marker ผิด และการเขียนระหว่าง freeze ถูกปฏิเสธ ฟิลด์ข้อความ `path` ใน audit ยังบันทึกได้ตามปกติ
- Browser บน built site + Firebase SDK + Auth/Functions Emulator ผ่าน bootstrap/navigation, mobile/deep link, refresh token, สลับบัญชี/ถอนสิทธิ์สองแท็บ และ workflow บุคลากรผ่าน client store/HTTP จริง (ผู้ไม่มีสิทธิ์ 403 → หัวหน้า 200) ตรวจ profile/ใบสมัคร atomic, sync assignments ทันที, ถอนตำแหน่งเป็น tombstone และบัญชีผู้ใช้ยังอยู่ บันทึกโปรไฟล์ตนเองเข้า identity ใหม่ได้ ไม่มี external requests
- Generated rules ลดการเรียกนโยบายอีเมลซ้ำใน profile helpers โดยยังต้องผ่าน `hasStaffProfile()` และ `signedIn()` ทดสอบว่าอีเมลนอกระบบที่มี profile รูปแบบหัวหน้าก็ไม่ได้สิทธิ์ และอีเมลหมดอายุยื่นคำขอใหม่ได้
- `npm run check` ผ่าน; Functions 88 ผ่าน/1 skip; typed mapping/backup 11 tests ผ่าน; `git diff --check` ผ่าน

หลักฐาน: `.local/people-rehearsal/{suites,transfer-result,browser-result}.json` ผล Emulator นี้ไม่ใช่การตรวจ load/performance production หรือการสลับ client เก่าระหว่าง deployment

## วิธีตรวจซ้ำ

```sh
node tools/migrations/prepare-people-rehearsal.mjs --with-content
node tools/migrations/prepare-people-runtime-rehearsal.mjs
npm run build
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-budget-meeting --config config/firebase/migrations/firebase.people-migration-test.json 'node tools/migrations/run-people-rehearsal.mjs && node tools/migrations/test-people-transfer.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only auth,firestore,functions --project demo-organization-rehearsal --config config/firebase/migrations/firebase.people-runtime-migration-test.json 'node tools/migrations/test-organization-full-site.mjs --group-one --people'
npm run check
npm --prefix functions test
```

ไฟล์ผลลัพธ์อยู่ใน `.local/people-rehearsal/` ไม่ใช่ข้อมูล production การทดสอบ browser ใช้ built site, Firebase SDK, Auth และ Functions runtime จริงในเครื่อง พร้อมปิด external requests การลงชื่อเข้าใช้ใช้บัญชีจำลอง ไม่ใช่ Google OAuth production

## ขอบเขตขั้นถัดไป

ระบบสนับสนุนและงานอัตโนมัติอื่นอยู่กลุ่ม 5 ส่วนการสลับแท็บเก่า การเก็บงานเขียนหลังสลับ และ rollback อยู่กลุ่ม 6 เครื่องมือ maintenance ที่ใช้ Admin SDK ตรงต้องหยุดหรือปรับให้ใช้ layout ก่อนย้ายจริง เพราะ Firestore rules ไม่ควบคุม Admin SDK ยังไม่มีการเปิดค่า grouped ใน production และห้ามใช้ผล Emulator แทนการตรวจ rules/indexes/Functions ที่ deploy จริง
