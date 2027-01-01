# การย้ายฐานข้อมูล

สถานะอ้างอิงวันที่ 11 ธันวาคม 2569: grouped-v1 / epoch 2 ตาม [ผล production cutover](production-migration-report-2026-12-11.md) เหลือทบทวน legacy cleanup ตามเงื่อนไขในบันทึกดังกล่าว ไม่มีงานลบอัตโนมัติ

กลับไป [สารบัญเอกสาร](../README.md) · [แหล่งข้อมูลและโครงสร้างปัจจุบัน](../data/data-sources-and-schema.md)

เอกสารแต่ละไฟล์มีขอบเขตต่างกัน ผลซ้อมยืนยันเฉพาะการซ้อมในรอบนั้น แผนออกแบบและข้อความ “ยังไม่ deploy” ที่บันทึกไว้ในอดีตไม่ใช่สถานะ production ล่าสุด

## หลักฐาน production และคู่มือเครื่องมือ

- [การย้ายและสลับ Firestore production — 11 ธันวาคม 2569](production-migration-report-2026-12-11.md)
- [คู่มือ release สำหรับ grouped production](production-release-guide.md)
- [เตรียมย้ายฐานจริง — ขั้น 5](database-production-preparation.md)
- [เครื่องมือสำรองและซ้อมย้ายฐานข้อมูล](database-transfer-tooling.md)

## แผนและผลสำรวจก่อน cutover

- [แผนจัดหมวดหมู่ฐานข้อมูล](database-organization-plan.md)
- [แบบย้ายฐานข้อมูลรุ่น 1: จัดหมวดก่อนเปลี่ยนโมเดล](database-cutover-design.md)
- [ผลสำรวจฐานข้อมูลก่อนจัดหมวดหมู่](database-inventory-2026-12-10.md)

## หลักฐานการซ้อม

- [การซ้อม rules ร่วมกัน: เนื้อหาและองค์กร](database-combined-rehearsal.md)
- [ผลซ้อมย้ายหมวดข่าวและเอกสาร](database-content-rehearsal.md)
- [การซ้อมสลับใช้งานและกู้คืนหลังมีงานเขียนใหม่](database-cutover-rehearsal.md)
- [การซ้อมหมวดองค์กร](database-organization-rehearsal.md)
- [การซ้อมหมวดบุคลากร บัญชี และสิทธิ์](database-people-rehearsal.md)
- [การซ้อมหมวดโครงการ](database-projects-rehearsal.md)
- [Retention ของหมวดองค์กรระหว่างย้าย](database-retention-rehearsal.md)
- [การซ้อมหมวดบริการ](database-services-rehearsal.md)
- [การซ้อมหมวดระบบสนับสนุนและงานอัตโนมัติ](database-system-rehearsal.md)

## แผน migration อื่นและประวัติโมเดล

- [Sheets to Firestore Migration Plan](migration-plan.md)
- [Staff accounts by UID](staff-account-migration.md)
