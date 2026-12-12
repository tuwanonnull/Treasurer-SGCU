# เอกสาร Treasurer SGCU

จัดระเบียบวันที่ 11 ธันวาคม 2569 เอกสารแบ่งเป็นคู่มือปัจจุบัน เอกสารย้ายฐานข้อมูล และประวัติที่เก็บไว้อ้างอิง

## เริ่มอ่าน

1. [README โปรเจกต์](../README.md): โครงสร้างซอร์ส คำสั่งพัฒนา และพรีวิว
2. [คู่มือส่งต่องาน](maintainer-guide.md): สถานะปัจจุบัน วิธีดูแล และงานติดตาม
3. [แหล่งข้อมูลและโครงสร้างฐานข้อมูล](data-sources-and-schema.md): แหล่งข้อมูลและเส้นทาง grouped-v1

## คู่มือและเอกสารเฉพาะเรื่อง

| เอกสาร | ใช้สำหรับ |
| --- | --- |
| [data-retention.md](data-retention.md) | นโยบายเก็บข้อมูลและ retention |
| [design-system.md](design-system.md) | รูปแบบ UI และธีม |
| [numbering-template-guide.md](numbering-template-guide.md) | เลขเอกสารและ template |
| [monitoring-and-incidents.md](monitoring-and-incidents.md) | Monitoring และ budget alerts |
| [performance-audit-2026-12-12.md](performance-audit-2026-12-12.md) | Phase 1.1 ผลตรวจ Firestore และ Functions พร้อมลำดับแก้และเกณฑ์ทดสอบ |
| [project-management-guide.md](project-management-guide.md) | ระบบจัดการโครงการจริง |
| [project-status-manual.md](project-status-manual.md) | สถานะโครงการจากชีต |
| [project-workbook-column-audit.md](project-workbook-column-audit.md) | ผลตรวจคอลัมน์ workbook โครงการ |
| [web-push-setup.md](web-push-setup.md) | ตั้งค่า Push notifications |

คู่มือเฉพาะเรื่องบางไฟล์ใช้ชื่อ collection เดิมเพื่ออธิบายฟีเจอร์ ให้เทียบเส้นทางกับ [แหล่งข้อมูลและโครงสร้างฐานข้อมูล](data-sources-and-schema.md) ก่อนใช้งานฐานข้อมูลจริง

## การย้ายฐานข้อมูลและประวัติ

- [สารบัญ migration](migrations/README.md): แยกคู่มือเครื่องมือ แผน ผลซ้อม และผล production
- [ประวัติเอกสาร](archive/README.md): คู่มือส่งต่องานและ Data Model ต้นฉบับก่อนจัดระเบียบ
- คู่มือเครื่องมืออยู่ใกล้ซอร์ส: [Project pilot](../tools/project-pilot/README.md), [Full preview](../tools/full-preview/README.md), [Budget codes emulator](../tools/emulator/budget-codes/README.md)

## ข้อมูลใดใช้เป็นหลัก

- สถานะ production ใช้หลักฐาน release/cutover ที่มีวันที่; deployment stage บอกค่าที่ commit ไว้ ไม่ใช่การตรวจคลาวด์สด
- เส้นทางข้อมูลใช้ Data Model และ mapping ในซอร์ส; ไฟล์แผนหรือผลซ้อมไม่ยืนยันว่า deploy แล้ว
- ขั้นตอนเผยแพร่ใช้คู่มือ migration release; คำสั่งในประวัติอาจเลิกใช้แล้ว

เมื่อเปลี่ยนระบบ ให้อัปเดตคู่มือเรื่องนั้นพร้อมโค้ด ระบุวันที่และขอบเขตการตรวจ เก็บบันทึกแต่ละรอบใน PR/release หรือเอกสารหลักฐานเฉพาะเรื่อง เพิ่มลิงก์ในสารบัญเมื่อเพิ่มไฟล์ และตรวจลิงก์อ้างอิงเมื่อย้ายไฟล์ ไม่เก็บข้อมูลผู้ใช้หรือ backup ส่วนตัวในเอกสาร Git

## ขอบเขตการทบทวนเนื้อหา — 11 ธันวาคม 2569

| เรื่อง | หลักฐานที่ใช้ / ขอบเขต |
| --- | --- |
| โครงสร้างข้อมูลและการเผยแพร่ | mapping, deployment stage, release builder/verifier, workflow และบันทึก cutover |
| สิทธิ์โครงการ | authentication, service และทะเบียนแอดมินกลางในซอร์ส |
| Retention | policy/service/cloud และรายการ exports ของ production release; ไม่ถือว่างานลบเปิดอยู่ |
| Push และ monitoring | quota, HTTP validation, allowlist, schedule และ release policy ในซอร์ส |
| Design System | tokens, component CSS และหน้าตัวอย่าง; ประวัติทดลองแยกเก็บใน archive |
| คู่มือ workbook / เลขรัน / column audit | เอกสารอ้างอิง snapshot เดิม ไม่ได้ตรวจ workbook หรือชีตสดซ้ำ; รายการสถานะโครงการตรวจเทียบผ่าน model test |
| คู่มือพรีวิวและเครื่องมือ | ระบุ baseline/fixture และเครื่องมืออ่าน legacy ที่ยังไม่รองรับ snapshot grouped |

รอบนี้ไม่ได้อ่าน configuration/สิทธิ์/ข้อมูลบนคลาวด์สดหรือทดสอบส่ง Push จริง ค่าที่เกี่ยวข้องจึงระบุเป็นหลักฐาน ณ วันที่บันทึกหรือพฤติกรรมตามซอร์ส เอกสาร archive และผลซ้อมยังคงข้อความอดีตไว้โดยระบุขอบเขตชัดเจน
