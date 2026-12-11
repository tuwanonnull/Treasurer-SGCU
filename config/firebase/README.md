# Firebase configs สำหรับพัฒนาและทดสอบ

| โฟลเดอร์ | ใช้สำหรับ |
| --- | --- |
| `emulators/` | ทดสอบห้องประชุม สิทธิ์ผู้ใช้ และ retention |
| `previews/` | พรีวิว annual และ acceptance |
| `migrations/` | ซ้อมย้ายฐานข้อมูล ทดสอบ runtime และ cutover |

รันคำสั่งจาก root ของโปรเจกต์ คำสั่ง `npm run` เดิมยังใช้ได้ เช่น `npm run meeting:emulators` และ `npm run preview:annual`

ถ้ารันเอง ให้ใช้ตัวเรียกนี้เพื่อให้ Firebase หา rules และ Functions จาก root ได้ถูกต้อง:

```sh
node tools/emulator/run-firebase.mjs emulators:exec --only firestore --project demo-database-transfer --config config/firebase/migrations/firebase.database-migration-test.json 'node tools/migrations/test-transfer-emulator.mjs'
```

เส้นทางภายใน JSON อ้างอิงจาก root ของโปรเจกต์ ตัวเรียกสร้าง config ชั่วคราวที่ root แล้วลบเมื่อจบงาน ไม่ควรส่งไฟล์ในโฟลเดอร์นี้ให้ `firebase --config` โดยตรง เพราะ Firebase จะเปลี่ยนฐานเส้นทางเป็นโฟลเดอร์ของ config

`firebase.json`, `firestore.indexes.json` และ `firestore.grouped.indexes.json` ที่ root เป็น config หลักและข้อมูลสร้าง release ส่วน `package.json`/`package-lock.json` อยู่ตามตำแหน่งที่ npm ใช้งาน ข้อมูลโครงการใน `tools/project-pilot/` และข้อมูลรูปภาพใน `web/img/organizations/` อยู่กับเครื่องมือและ assets ที่ใช้งานไฟล์นั้น
