# การซ้อมหมวดองค์กร

> เอกสารอ้างอิงย้อนหลัง: สถานะและชื่อ collection เป็นของช่วงที่บันทึก ไม่ใช่การยืนยันระบบปัจจุบัน ดู [ผล cutover](production-migration-report-2026-12-11.md) และ [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

วันที่ 10 ธันวาคม 2569: ผ่านการคัดลอก, rules และ backend ยื่นงบด้วยข้อมูลจำลองใน Emulator แล้ว มีการแก้ source backend ใน workspace แต่ยังไม่ deploy หรือเปลี่ยน production และยังไม่ถือว่าหมวดองค์กรพร้อม cutover

## ผลที่ตรวจแล้ว

| ต้นทาง | ปลายทาง |
| --- | --- |
| organizationCatalog | organizations/main/catalog |
| orgStructureMembers | organizations/main/chartMembers |
| organizationRepresentativeApplications | organizations/main/representativeApplications |
| publicCache/organizationCatalog, publicCache/orgStructure | system/cache/entries/organizationCatalog, system/cache/entries/orgStructure |

คัดลอกสาม collection หลักด้วย typed backup/plan เดิม เรียก copy ซ้ำเพื่อทดสอบ resume และ verify เนื้อหาก่อนเปิดเขียนปลายทาง แคชเป็นข้อมูลสร้างใหม่ ไม่ได้คัดลอกแคชเก่า

ผ่าน assertions ฝั่ง rules 65 กรณี รวม:

- ผู้ชมอ่านทะเบียน active และผัง published; ไม่อ่านรายการซ่อนหรือ draft
- สตาฟจัดการทะเบียนได้ แต่ผังองค์กรต้องใช้หัวหน้า
- ผู้สมัครสร้างคำขอ pending และอ่าน/ค้นเฉพาะคำขอตนเอง ไม่อนุมัติตนเองหรือปลอมเจ้าของ
- หัวหน้าต้องมีสิทธิ์ตรงปีจึงอนุมัติ/เพิกถอน/ลบคำขอได้; หัวหน้าต่างปี ผู้มีสิทธิ์หมดอายุ และสิทธิ์เฉพาะปีหมดอายุถูกปฏิเสธ
- ไม่เปลี่ยนเจ้าของ ย้ายไปปีที่ไม่มีสิทธิ์ หรือแก้ retentionHold ระหว่างอนุมัติ
- ช่วง freeze ห้ามเขียนทั้งข้อมูลและคำขอ; หลังสลับ client เก่าอ่าน/เขียนหมวดนี้ไม่ได้
- client แก้ marker ไม่ได้ และสิทธิ์แคชใหม่จำกัดเฉพาะสองรายการขององค์กร

ผลล่าสุดอยู่ที่ `.local/organization-rehearsal/result.json`: copy/resume/verify และ rules ผ่าน, production writes 0 ไม่มีการทดสอบ UI หรือ backend integration ในชุดนี้

ชุดแยก `test-organization-budget-rehearsal.mjs` ทดสอบ `mutateBudgetRequest` จริงกับ Firebase Admin SDK และ Auth จำลอง ผ่าน 26 checks ผลอยู่ที่ `.local/organization-rehearsal/budget-result.json` ครอบคลุมการเพิ่ม/แก้ไข/ลบผ่านหมวดใหม่, freeze ทั้งสอง layout, สิทธิ์ที่ถูกเพิกถอน, ผิดปี/องค์กร/UID, marker ผิดรูปแบบ และไม่ fallback เมื่อปลายทางไม่มีตัวแทน แม้ฝั่งเดิมยังอนุมัติอยู่

backend อ่าน marker ใน transaction เดียวกับคำขอและสิทธิ์ตัวแทน เพื่อให้ Firestore ตรวจการเปลี่ยน marker ระหว่าง transaction เมื่อไม่พบ marker จะใช้ legacy ตามเดิม; marker ที่มีอยู่ต้องระบุ `activeLayout` ที่รองรับและ `writesPaused` เป็น boolean หากกำลัง freeze หรือค่าไม่ถูกต้องจะตอบ 503 โดยไม่เขียนคำขอ/audit การอ่าน marker เพิ่มหนึ่ง document read ต่อ transaction attempt ชุดนี้ไม่ได้จำลองการแข่งขันสลับ marker ระหว่าง transaction หรือ HTTP/Google Auth จริง

## จุดเชื่อมต่อที่ต้องย้ายพร้อมกัน

Client adapters เพิ่มแล้วใน workspace: `web/js/core/app.organization-layout.js` ใช้ `SGCU_APP_CONFIG.firestore.organizationLayout: "grouped-v1"` ที่โหลดตอนเริ่มหน้า ค่าเริ่มต้นยังเป็น legacy และต้อง reload เมื่อสลับ ไม่เปลี่ยน config ของ publicCache ร่วมทั้งระบบ

เชื่อม helper เข้าหน้าจัดการองค์กร/ตัวแทน, ผังองค์กร, ตัวเลือกองค์กร, หน้างบ, การตรวจสิทธิ์โครงการ, health check, เมนูนับงาน และงานของฉัน/ประวัติแล้ว ตัวเขียนแคชองค์กรใช้ `system/cache/entries` เฉพาะโหมดใหม่ และ local cache ทะเบียนใช้ suffix `:organizations-grouped-v1`

ผังและทะเบียนที่ว่างในโหมดใหม่เป็นผลที่ถูกต้อง ไม่ย้อนอ่านแคชเก่าหรือเติมผังจาก staffProfiles; SDK ไม่พร้อมหรืออ่านถูกปฏิเสธต้องแสดงข้อผิดพลาด ชุด `node --test tools/tests/test-organization-layout.mjs` ล่าสุดผ่าน 7 tests โดยรันฟังก์ชัน reader/cache writer จริงกับ SDK จำลอง รวมกรองข้อมูลซ่อนก่อนสร้างแคช และรองรับ row maps ของ Firestore ไม่ใช่หลักฐานว่า workflow ทุกหน้าผ่านแล้ว `npm run build` และ `npm run check` ผ่านหลังเชื่อมเส้นทาง

| ส่วน | จุดที่พบ | งานก่อน cutover |
| --- | --- | --- |
| การจัดการองค์กรและตัวแทน | app.staff-access.js และ app.staff-access.parts | แปลง paths ของอ่าน/เขียน/import/สำเนาปี/อนุมัติ/ลบ และการสร้างแคช พร้อมทดสอบ audit |
| ผังสาธารณะและตัวเลือกองค์กร | app.org.js, app.data.js | แยก cache namespace และรองรับปลายทางว่างโดยไม่ย้อนอ่านข้อมูลเก่า |
| สิทธิ์ยื่นงบ backend | functions/budget-requests.js, functions/organization-layout.js | ปรับและซ้อมแล้วใน workspace: transaction อ่าน marker และ representativeApplications จาก layout ที่ active ปฏิเสธขณะ freeze; ยังไม่ deploy และผ่าน Functions runtime ของ endpoint ยื่นงบแล้ว; ผ่าน Firebase browser SDK ของ workflow นี้แล้ว; ยังเหลือ full-site integration |
| หน้างบและสิทธิ์ใน client | app.budget-request.js, app.budget-staff.js, app.sorting-auth.js | ย้ายการอ่านตัวแทนทั้ง path จาก config และ path ที่เขียนตรงในโค้ด |
| เมนู งานของฉัน และ health check | app.staff-menu-counts.js, app.account-work-data.js, app.health-check.js | เปลี่ยน query/count ให้ตรง layout |
| Retention | functions/retention-policy.js, functions/retention-service.js | [ปรับและซ้อมแล้ว](database-retention-rehearsal.md): คงชื่อ policy เดิม อ่าน active path, แยก cursor, ตรวจ hold path และ audit classification; ไม่ประมวลผลสองฝั่ง ยังไม่ deploy |
| งานตรวจระบบและ preview | tools/release/annual-access-audit.mjs, audit-production-annual-access.mjs, web/js/features/account-work/app.account-work-data.js | ตรวจ path เดิมก่อนใช้หลัง cutover |

คำขอตัวแทนเป็นหลักฐานสิทธิ์ของการยื่นงบ จึงไม่สามารถย้ายเฉพาะ UI แล้วปล่อย backend อ่าน collection เดิมได้ แม้หมวดบริการงบยังไม่ย้าย ก็ต้องอัปเดตจุดอ่านตัวแทนใน release เดียวกัน ส่วนงาน retention ต้องตรวจสถานะ deploy ใหม่ก่อน cutover ไม่ถือว่าโค้ดบน main ทำงานใน production แล้ว

## วิธีซ้อมซ้ำ

### UI กับ Emulator

`test-organization-ui-rehearsal.mjs` ผ่านการเพิ่มองค์กร แก้เลขบัญชี สร้าง public cache อนุมัติและยกเลิกอนุมัติตัวแทนผ่านโมดูล `app.staff-access.js` เต็มพร้อม includes, HTML/CSS และ dialog จริง ใช้บัญชีหัวหน้าจำลองกับ rules ของ Emulator และตรวจเอกสารปลายทางหลังแต่ละการกระทำ ล่าสุดเพิ่มการทำสำเนาข้ามปีและเก็บถาวรแล้ว บันทึก audit รวม 6 เหตุการณ์, external requests 0, production writes 0 ภาพ desktop/mobile และผลอยู่ใน `.local/organization-rehearsal/ui*.png` และ `ui-result.json`

การซ้อมข้ามปีเลือกเพียงหนึ่งจากสององค์กรจากปี 2569 ไป 2568 ตรวจว่าเกิดหนึ่งรายการในปีปลายทาง และทุกเอกสารเดิมรวมคำขอตัวแทนคงทั้ง fields และ Firestore metadata การยกเลิกหน้าทำสำเนาไม่เขียนข้อมูล หลังทำสำเนาแคชต้องมีรายการใหม่ จากนั้นยกเลิกการลบหนึ่งครั้งก่อนยืนยันเก็บถาวรจริง ตรวจว่าเอกสารปลายทางยังอยู่ด้วย `status: archived` แต่หายจากแคช และข้อมูลต้นทาง/ตัวแทนยังเหมือนเดิม การลบออกจากทะเบียนไม่ได้เพิกถอนสิทธิ์ตัวแทนอัตโนมัติ

พบ workflow ทำสำเนาเดิมเขียนฐานและ local state แต่ไม่สร้าง public cache ใหม่ จึงเพิ่ม `syncPublicOrganizationCatalogCache()` ก่อนแสดงความสำเร็จ และ audit `staff.organization_catalog.upsert` ต่อรายการพร้อม metadata `operation: year-copy`, `sourceYear`, `academicYear` โดยเก็บ before/after การซ้อมล้มเหลวที่แคชก่อนแก้ และผ่านหลังแก้ ชุดทดสอบ copy-selection เดิม, build และ audit allowlist check ผ่านด้วย ยังไม่ได้ deploy

พบข้อความตำแหน่งที่ยังขาดใช้รายการ approved ที่ค้างหลังเปลี่ยนสถานะใน dialog จึงแก้ renderer ให้คำนวณจาก applications ปัจจุบันและทดสอบว่าอนุมัติประธานแล้วเหลือเพียงรองประธาน เลขา เหรัญญิก การแก้นี้ยังอยู่ใน workspace ไม่ได้ deploy

ชุดซ้อมใช้ REST SDK bridge โดยจำลอง snapshot subscription ด้วย polling และ Auth จำลอง ไม่ใช่ Firebase browser SDK หรือ Google login จริง preload ทะเบียนจาก Emulator ก่อนเริ่มโมดูล จึงยังไม่ครอบคลุม full-site bootstrap, Functions runtime และ concurrency ทุกแบบ ส่วน import ไม่มีปุ่ม/input ใน HTML ปัจจุบันจึงยังไม่ได้ซ้อม การทดสอบ rules ร่วมกับ content แยกไว้ใน [ผลซ้อม rules รวม](database-combined-rehearsal.md)

### ผู้สมัคร → หัวหน้าอนุมัติ → สิทธิ์ยื่นงบ

`test-representative-application-rehearsal.mjs` ผ่าน workflow ต่อเนื่องบน rules รวม:

- ใช้แบบฟอร์มและโมดูล `app.budget-request.js` จริง ส่งคำขอ pending ไปยัง `organizations/main/representativeApplications` ด้วย UID/email และปีของผู้สมัคร ไม่สร้างเอกสารใน collection เดิม
- ผู้สมัคร query คำขอตนเองได้ ผู้ใช้อื่นอ่านเอกสารนี้ไม่ได้และ query ของตนไม่เห็นคำขอนี้
- ส่ง HTTP ขณะ pending ได้ 403 จากนั้นอนุมัติผ่านหน้า head แล้วกรอกและส่งฟอร์มงบจริงได้ 200 ผ่าน handler เดียวกับ Cloud Functions โดยบันทึก application ID เดียวกันในคำของบ
- ยกเลิกอนุมัติผ่านหน้า head แล้ว backend ปฏิเสธการสร้างงบใหม่ด้วย 403
- ไม่มี page errors, external requests หรือ production writes ผลอยู่ที่ `.local/organization-rehearsal/applicant-result.json` พร้อมภาพ `applicant*.png`

ปุ่มสมัครใช้ markup จาก `partials/login.html` โดย shell ซ้อมแสดงปุ่มในสถานะ signed-in จำลอง มี profile จำลองใน localStorage และ preload เฉพาะทะเบียน active ตามสิทธิ์ผู้ใช้ทั่วไป การยื่นงบใช้ browser fetch ผ่าน HTTP ในเครื่อง โดย Playwright ส่งต่อ endpoint Emulator ที่ client ใช้อยู่ไปยัง Node HTTP adapter ซึ่งเรียก `createBudgetRequestHandler` ตัวเดียวกับ Cloud Functions ใน `functions/budget-requests-http.js` แยก handler ออกจาก cloud wrapper โดยคง method/CORS/body limit/error contract เดิม ตรวจ 403 → 200 → 403 และมีคำของบเพียงหนึ่งรายการ การตรวจ Auth เป็น fixture จำลอง ไม่ตรวจลายเซ็น Google และยังไม่ได้รัน Functions runtime, Firebase browser SDK หรือ full-site bootstrap จึงยังไม่ใช่การรับรอง integration บนระบบจริง

### Functions runtime และ Auth Emulator

เพิ่มโหมด `--functions-runtime` ในชุดผู้สมัครเดิม โดยรัน Functions, Auth และ Firestore Emulator พร้อมกันในโครงการ `demo-organization-rehearsal` ใช้ Node 22 และ export `budgetRequests` จาก cloud wrapper จริง ไม่มีการฉีด Auth mock เข้า backend โหมดนี้สร้างบัญชี member/head/outsider ใน Auth Emulator แล้ว sign in เพื่อรับ token ให้ Admin SDK ตรวจ `verifyIdToken(..., true)` และ `getUser()`

ผลซ้อมผ่าน:

- ผู้สมัคร pending → HTTP 403; หัวหน้าอนุมัติ → กรอกฟอร์มและส่งได้ 200 พร้อมข้อความสำเร็จและ application ID ที่ตรงกัน; หัวหน้าเพิกถอน → 403
- marker `writesPaused: true` → 503, บัญชี disabled → 401, บัญชีที่ถูกถอน email verification → 403 แม้ยังส่ง token เดิม
- OPTIONS/CORS → 204, GET → 405, ไม่มี token หรือ token ผิดรูปแบบ → 401
- คำขอที่ปฏิเสธไม่สร้างงบเพิ่มและไม่เปลี่ยน revision ของงบที่สร้างไว้ ทั้งการซ้อมมีคำของบหนึ่งรายการ ไม่มี page errors, external browser requests หรือ production writes

ผลอยู่ที่ `.local/organization-rehearsal/applicant-runtime-result.json` ตัวเตรียมคัดลอกเฉพาะ endpoint และ dependency ปัจจุบันไป `.local/budget-runtime-rehearsal/functions` เพื่อแยกจาก schedules/secrets ของบริการอื่น ชุดทดสอบตรวจไฟล์ที่คัดลอกว่าตรงกับ workspace ก่อนเริ่ม ไม่แก้ `firebase.json` และไม่ deploy

ขอบเขตยังเป็นหน้าโมดูลจริงใน shell ซ้อมกับ Firestore REST bridge; Playwright ส่งต่อ URL emulator ที่ client ใช้อยู่ไปยัง Functions Emulator พอร์ต 5003 ส่วน preflight ตรวจตรงที่ runtime แยกต่างหาก ไม่ใช่การรับรอง browser CORS ตลอดเส้นทางจริงหรือ full-site bootstrap/Firebase browser SDK/Google login การ sign in ใน Auth Emulator ไม่ตรวจลายเซ็น Google บน production

### Firebase browser SDK

เพิ่มโหมด `--browser-sdk` ใช้ Firebase SDK **10.12.2** รุ่นเดียวกับ `web/js/integrations/app.firebase-bootstrap.js` โหลดจาก gstatic มาเสิร์ฟในเครื่อง เปลี่ยนเฉพาะ import URL และบันทึก SHA-256 ก่อน/หลังใน `.local/organization-sdk-rehearsal/vendor/manifest.json` ช่วง browser test ไม่เรียกบริการภายนอก

โหมดนี้ใช้ `signInWithEmailAndPassword`, `connectAuthEmulator`, `connectFirestoreEmulator`, `onSnapshot`, queries/writes และ `Timestamp` ของ SDK จริง ไม่ใช้ Firestore REST bridge หรือ snapshot polling ของชุดก่อน การเชื่อมต่อยังใช้โครงการ demo และบัญชี fixture เดิม โดย backend เป็น Functions runtime จริงใน Emulator

ผลผ่านตาม `.local/organization-rehearsal/applicant-sdk-result.json`:

- สมัครตัวแทน → หัวหน้าอนุมัติ → ส่งฟอร์มงบ → หัวหน้าเพิกถอน พร้อมตรวจ owner-only reads
- อ่าน `updatedAt` เป็น SDK `Timestamp` และแก้ไขงบผ่านฟอร์มได้ HTTP 200
- เปิดฟอร์มแก้ไขค้าง แล้วจำลองอีกแท็บแก้ข้อมูลผ่าน Admin SDK; ฟอร์มเดิมส่งแล้วได้ 409 และไม่เขียนทับข้อมูลใหม่
- freeze ได้ 503, disabled account ได้ 401, ถอน email verification ได้ 403, ตรวจ preflight/method/missing token/invalid token ผ่านเช่นเดียวกับโหมด runtime
- มีคำของบหนึ่งรายการตลอดการซ้อม ไม่มี page errors, external browser requests หรือ production writes

หน้าทดสอบรอ SDK sign-in ก่อนตรวจสิทธิ์ผู้ใช้อื่น แก้เฉพาะการรอในชุดทดสอบ ไม่ได้เปลี่ยน rules หรือผลิตภัณฑ์เพื่อให้ผ่าน ขอบเขตยังเป็นโมดูลจริงใน shell เฉพาะงาน: ยังไม่ได้ใช้ full-site bootstrap/navigation, Google login หรือ App Check จริง และเส้นทาง Functions ยังส่งต่อ URL ด้วย Playwright จึงยังไม่รับรอง browser CORS ตลอดเส้นทางจริง

### เว็บเต็มระบบ: เปิดหน้า เปลี่ยนบัญชี และส่งงบ

`test-organization-full-site.mjs` ผ่านกับ `dist/` ที่ build จาก workspace ใช้ bootstrap, feature loader, navigation guards, consent modal และ Firebase browser SDK ของเว็บจริง เซิร์ฟเวอร์ซ้อมเปลี่ยนเฉพาะ config/ที่อยู่ SDK/Emulator ขณะเสิร์ฟไฟล์ ไม่แก้ `dist/` หรือ config สำหรับ deploy

ผลที่ตรวจผ่าน:

- บัญชีนิสิตจำลองที่เป็นตัวแทนอนุมัติ เปิดหน้ายื่นงบได้ และเปลี่ยนไปหน้าบัญชีก่อนกลับมาได้
- ออกจากระบบแล้วเข้าบัญชีนิสิตที่ไม่มีสิทธิ์ในหน้า browser เดิม: ปุ่มส่งถูกปิด หน้ายื่นงบไม่ active และ route guard ปฏิเสธการเข้าผ่าน hash
- กลับเข้าบัญชีตัวแทนเดิมแล้วกรอกและส่งงบได้ HTTP 200 บันทึกหนึ่งคำขอด้วย UID และ application ID ที่ตรงกับ fixture
- เบราว์เซอร์ส่งตรงไป Functions Emulator พอร์ต 5003 รวม browser CORS โดยไม่มี Playwright ส่งต่อ HTTP หรือ mock response
- ไม่มี page errors หรือ external browser requests ที่ออกจากชุดทดสอบ และไม่มี production writes ผลอยู่ที่ `.local/organization-rehearsal/full-site-result.json` พร้อมภาพ `full-site.png`

Fixture สำหรับเว็บเต็มระบบเป็นนิสิตที่มีโปรไฟล์ครบ เพราะ navigation ปัจจุบันห้ามโปรไฟล์ `affairs` เข้าหน้ายื่นงบแม้มีตัวแทนอนุมัติ การซ้อมเฉพาะโมดูลก่อนหน้านี้ที่ใช้ `affairs` จึงพิสูจน์การทำงานของโมดูล/backend เท่านั้น ไม่ได้พิสูจน์สิทธิ์เข้าหน้าผ่านเมนู ไม่เปลี่ยนกติกานี้เพื่อให้ชุดทดสอบผ่าน Fixture ยังต้องมี `requestType: organization_representative` ซึ่งเมนูใช้ตรวจสถานะ

ขอบเขตที่ยังจำลอง: sign-in/sign-out เรียก SDK กับ Auth Emulator ไม่ใช่ Google popup; ปิด onboarding และ projectLive; ใช้ CSV ว่างแทนแหล่ง Sheets ภายนอก; บล็อก network ภายนอกด้วย CSP/Playwright การทดสอบนี้ยังไม่ครอบคลุมทุกหน้า ทุกบทบาท token refresh หรือการเปิดแท็บค้างระหว่าง cutover; mobile navigation และแท็บค้างเมื่อถอนสิทธิ์ซ้อมเพิ่มเติมตามผลด้านล่าง จึงยังไม่ปิดกลุ่ม full-site ทั้งหมด

รันซ้ำจาก repo root โดยใช้ Emulator ใหม่ที่ไม่มีข้อมูลค้าง:

```sh
npm run build
node tools/migrations/prepare-organization-rehearsal.mjs --with-content
node tools/migrations/prepare-budget-runtime-rehearsal.mjs
node tools/migrations/prepare-organization-sdk-rehearsal.mjs --full-site
node tools/emulator/run-firebase.mjs emulators:exec --only firestore,auth,functions --project demo-organization-rehearsal --config config/firebase/migrations/firebase.budget-runtime-migration-test.json 'node tools/migrations/test-organization-full-site.mjs'
```

### มือถือและแท็บที่เปิดค้างเมื่อถอนสิทธิ์

โหมด `--mobile-session` ของ `test-organization-full-site.mjs` ผ่านเว็บ build เดียวกันบน Chromium จำลองมือถือ 390×844 พร้อม touch และสองแท็บใน browser context เดียวกัน ผลอยู่ที่ `.local/organization-rehearsal/full-site-mobile-result.json`

- เส้นทางเปลี่ยนบัญชีและส่งงบเดิมผ่านบนขนาดมือถือ
- แตะเมนูด้านล่างไปหน้าแรก เปิดเมนูทั้งหมด ขยายกลุ่มและเลือกหน้ายื่นงบได้ เมนูปิดหลังเลือกและหน้าไม่มี horizontal overflow
- เปิดแบบฟอร์มค้างไว้สองแท็บ โดยแท็บแรกมีชื่อโครงการร่าง จากนั้นเปลี่ยนสถานะตัวแทนเป็น pending ด้วย Admin SDK ของ Emulator เพื่อจำลองการเพิกถอนจากอีก session
- ทั้งสองแท็บปิดปุ่มส่งและนำออกจากหน้ายื่นงบโดยไม่ reload; route guard ไม่อนุญาตหน้านี้อีก
- ส่ง HTTP ด้วย token ที่เก็บก่อนถอนสิทธิ์ได้ 403 คำของบยังมีเพียงหนึ่งรายการ และ updateTime ของรายการเดิมไม่เปลี่ยน
- sign out ผ่าน SDK จากแท็บที่สองทำให้แท็บแรกไม่มี currentUser และสถานะ profile เป็นออกจากระบบ ปุ่มส่งยังปิด
- ไม่มี page errors, external browser requests หรือ production writes

ภาพประกอบ: `full-site-mobile-draft.png` และ `full-site-mobile-signed-out.png` ใต้ `.local/organization-rehearsal/` การซ้อมนี้เป็น Chromium จำลอง ไม่ใช่การตรวจบน iOS/Android จริง และทดสอบการถอนสิทธิ์ ไม่ใช่การสลับ layout ระหว่างแท็บค้าง

ผลก่อนแก้ (ปิดประเด็นแล้วในเกณฑ์กลุ่ม 1 ด้านล่าง): เปิดแท็บใหม่ตรง `#budget-approval-request` ก่อน Auth/สิทธิ์โหลดเสร็จแล้วหน้าเป้าหมายไม่ได้ active ตามเวลาทดสอบ ชุดผ่านนี้จึงเปิดหน้าบัญชี รอ Auth/profile/สิทธิ์พร้อม แล้วจึงนำทางไปแบบฟอร์ม ยังไม่ถือว่ารองรับ deep link ระหว่างเริ่มระบบครบแล้ว ไม่เปลี่ยน production navigation เพื่อข้าม guard

รันหลังเตรียม build/rules/runtime/vendor ตามชุดเว็บเต็มระบบ:

```sh
node tools/emulator/run-firebase.mjs emulators:exec --only firestore,auth,functions --project demo-organization-rehearsal --config config/firebase/migrations/firebase.budget-runtime-migration-test.json 'node tools/migrations/test-organization-full-site.mjs --mobile-session'
```

### ปิดกลุ่ม 1: เกณฑ์เว็บเต็มระบบใน Emulator

ชุด `--group-one` ผ่านครบเมื่อ 10 ธันวาคม 2569 ผลอยู่ที่ `.local/organization-rehearsal/group-one-result.json` กลุ่มนี้ตรวจการรวมเว็บกลางกับ content/organizations และเส้นทางงบที่พึ่งสิทธิ์ตัวแทน ซึ่งมี adapter พร้อมแล้ว การย้ายและ workflow เฉพาะของบริการ/โครงการ/บุคลากรยังเป็นกลุ่ม 2–5 และการสลับ layout ระหว่างแท็บค้างเป็นกลุ่ม 6

| เกณฑ์ปิดกลุ่ม | หลักฐาน |
| --- | --- |
| Bootstrap และ navigation บนเว็บ build จริง | เปิดหน้า เปลี่ยนหน้า สลับบัญชี และส่งงบผ่าน HTTP ตรงสำเร็จ |
| เปิดลิงก์ตรงจาก session เดิม | แท็บใหม่เข้าหน้ายื่นงบหลัง Auth/profile/สิทธิ์พร้อมโดยไม่ต้องนำทางซ้ำ |
| Session | ขอ token ใหม่ด้วย `getIdToken(true)` แล้วยัง query ได้; ออกจากระบบข้ามแท็บได้ |
| มือถือและแท็บค้าง | เมนูสัมผัส, ไม่มี overflow, ถอนสิทธิ์แล้วสองแท็บปิดการส่ง/ออกจากหน้า; HTTP token เดิมได้ 403 และไม่เปลี่ยนงบเดิม |
| ผู้ชมและนิสิตไม่มีสิทธิ์ | เข้าข่าวได้ตามสิทธิ์; หน้าฝ่ายอนุมัติและหน้ายื่นงบถูก guard ปฏิเสธ |
| หัวหน้า | สลับโหมดบนมือถือ เปิดหน้าองค์กร/ทำเนียบ/ข่าว/เอกสาร และอนุมัติตัวแทนผ่าน UI จริงได้ |
| สตาฟที่ไม่ใช่หัวหน้า | เข้าหน้าอนุมัติไม่ได้ และ SDK update สถานะตัวแทนถูก rules ปฏิเสธ |
| การตอบกลับล่าช้าหรือเปลี่ยนบัญชี | ผลอนุมัติเก่าไม่เปิด modal ที่ปิดแล้ว/ถูกแทนที่/เปลี่ยนบัญชี และล้างรายละเอียดเมื่อปิดหรือออกจากบัญชี |

แก้ `app.initial-route.js` ให้เก็บลิงก์เริ่มต้น รอข้อมูลบัญชีแล้วเรียก router เดิมอีกครั้ง จึงยังตรวจ permission/mode/consent ตามปกติ หยุดเมื่อผู้ใช้เลือกเมนูเอง เปลี่ยนบัญชี ออกจากระบบ โปรไฟล์ไม่ครบ หรือเกิน 20 วินาที โดยไม่เปิดหน้าที่ไม่มีสิทธิ์

แก้ async callback ของหน้าตัวแทนให้ตรวจ actor, สถานะ modal และ element ที่ยังอยู่ก่อนอัปเดตหน้าต่าง พร้อมล้าง body/request key เมื่อปิด และปิดเมื่อบัญชีเปลี่ยน ปัญหานี้พบจากชุดรวมที่ปิดหน้าระหว่างผลอนุมัติกลับมา

`npm run check` ผ่าน รวม regression ใหม่ `test-initial-route.mjs` และ `test-representative-dialog-session.mjs` ยังไม่ deploy และไม่มี production writes ขอบเขต Emulator ไม่ใช่การรับรอง Google popup, App Check บน production, การรอ token หมดอายุตามเวลาจริง หรือฮาร์ดแวร์ iOS/Android; สิ่งเหล่านี้ไม่ถูกนับว่าทดสอบแล้ว

```sh
node tools/emulator/run-firebase.mjs emulators:exec --only firestore,auth,functions --project demo-organization-rehearsal --config config/firebase/migrations/firebase.budget-runtime-migration-test.json 'node tools/migrations/test-organization-full-site.mjs --group-one'
```

### ทำเนียบรุ่นและแคชผังองค์กร

`test-directory-ui-rehearsal.mjs` ซ้อมกับ rules รวมผ่านเพิ่ม แก้ไข เปลี่ยนเป็น draft เผยแพร่กลับ และเก็บถาวรรายชื่อบน `organizations/main/chartMembers` ตรวจว่าแคช `system/cache/entries/orgStructure` มีเฉพาะรายชื่อเผยแพร่ ผู้ชมอ่านแคชได้ แต่ GET เอกสาร draft ถูกปฏิเสธ ผลอยู่ที่ `.local/organization-rehearsal/directory-result.json` และภาพ `directory*.png` ไม่มี external requests หรือ production writes

พบแคชเดิมเป็น array ซ้อน array ทำให้ Emulator ปฏิเสธด้วย `INVALID_ARGUMENT: Nested arrays are not allowed` ทั้งที่เอกสารรายชื่อเขียนสำเร็จแล้ว จึงแก้ cache writer เป็น `rows: [{values: [...]}, ...]` รวมแถวหัวตาราง และให้ reader รองรับทั้ง row maps กับรูปแบบ array เดิม การเปลี่ยนนี้เป็นข้อมูลแคชที่สร้างใหม่ ไม่เปลี่ยน schema ของเอกสารรายชื่อ ตัวอ่านควรปล่อยพร้อม writer และให้ client เก่า refresh ก่อน cutover

ทดสอบ UI ซ้ำผ่านหลังแก้ พร้อม unit tests รูปแบบเก่า/ใหม่ 7 กรณี, placement/modal tests เดิม และ build ผ่าน ชุด preview เปิด active page/section visibility แทน full navigation; ยังไม่ใช่การตรวจ homepage renderer และ mobile action bar ของทั้งเว็บ และไม่ได้เพิ่ม audit ของทำเนียบในรอบนี้

ภาพมือถือผ่านการตรวจหลังปิด animation: dialog กว้าง 390px อยู่ใน viewport และไม่มี page overflow `npm run build`, organization-layout tests 6 กรณี และ staff-access-catalog tests ผ่านหลังแก้ renderer

```sh
node tools/migrations/prepare-organization-rehearsal.mjs
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-organization-rehearsal --config config/firebase/migrations/firebase.organization-migration-test.json 'node tools/migrations/test-organization-rehearsal.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-organization-rehearsal --config config/firebase/migrations/firebase.organization-migration-test.json 'node tools/migrations/test-organization-budget-rehearsal.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-budget-meeting --config config/firebase/migrations/firebase.organization-migration-test.json 'node tools/tests/test-budget-years-integration.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-organization-rehearsal --config config/firebase/migrations/firebase.organization-migration-test.json 'node tools/migrations/test-organization-ui-rehearsal.mjs'
node tools/migrations/prepare-organization-rehearsal.mjs --with-content
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-organization-rehearsal --config config/firebase/migrations/firebase.combined-migration-test.json 'node tools/migrations/test-directory-ui-rehearsal.mjs'
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-organization-rehearsal --config config/firebase/migrations/firebase.combined-migration-test.json 'node tools/migrations/test-representative-application-rehearsal.mjs'
node tools/migrations/prepare-budget-runtime-rehearsal.mjs
node tools/emulator/run-firebase.mjs emulators:exec --only firestore,auth,functions --project demo-organization-rehearsal --config config/firebase/migrations/firebase.budget-runtime-migration-test.json 'node tools/migrations/test-representative-application-rehearsal.mjs --functions-runtime'
node tools/migrations/prepare-organization-sdk-rehearsal.mjs
node tools/emulator/run-firebase.mjs emulators:exec --only firestore,auth,functions --project demo-organization-rehearsal --config config/firebase/migrations/firebase.budget-runtime-migration-test.json 'node tools/migrations/test-representative-application-rehearsal.mjs --browser-sdk'
```

ตัวสร้าง rules คง predicate สิทธิ์จาก `firestore.rules` แล้วเพิ่มเงื่อนไข layout/freeze ให้แต่ละ operation โดยใช้ marker `system/migrations/layout/organizations` (`activeLayout: legacy | grouped-v1`, `writesPaused: boolean`) ไฟล์ที่สร้างอยู่ใต้ `.local/organization-rehearsal/` และใช้เฉพาะ config ทดสอบ หากระบุ `--with-content` จะสร้าง rules รวมแยกใต้ `.local/combined-rehearsal/` โดยไม่แก้ `firebase.json`

กลุ่มเว็บกลางผ่านเกณฑ์แล้ว งานถัดไปคือกลุ่ม 2 งานบริการ ตามด้วยโครงการ บุคลากร/สิทธิ์ ระบบสนับสนุน และ cutover/rollback จากนั้นซ้อม rules รวมหลายหมวด, retention และการย้อนกลับที่รักษางานหลังสลับ ก่อนผ่านเกณฑ์ production ใน [แบบ cutover](database-cutover-design.md) ขั้นที่ 4 ของแผนรวมยังไม่เสร็จ

HTTP handler มี unit tests เพิ่ม 3 กรณี: preflight/CORS, method/content type/body limit และการซ่อน internal error พร้อมรักษา 401 จาก authentication โดยไม่เปลี่ยน deployment configuration ชุดทดสอบ Functions รวมผ่าน 88 กรณี ข้าม 1 กรณี
