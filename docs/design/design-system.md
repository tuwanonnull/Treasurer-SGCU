# SGCU Design System

ชุดพื้นฐานและคอมโพเนนต์กลางของเว็บฝ่ายเหรัญญิก ใช้ CSS/HTML เดิมโดยไม่เพิ่ม framework
ตรวจซอร์สวันที่ 11 ธันวาคม 2569: tokens และ UI กลางอยู่ในไฟล์ด้านล่าง CSS รายหน้ายังมีรูปแบบเฉพาะ หน้านี้อธิบายซอร์ส ไม่ใช่หลักฐานว่า deploy หรือผ่าน accessibility audit ทั้งเว็บแล้ว

## เปิดดูตัวอย่าง

รัน `npm run build` แล้ว `npm run serve:dist` เปิด http://localhost:4173/design-system.html
หน้าตัวอย่างใช้ CSS จริง สลับธีมสว่าง/มืด/ตามระบบได้ มีปุ่ม สถานะ ตัวอักษร ระยะห่าง และ panel
ไม่โหลด Firebase ไม่บันทึกข้อมูลหรือเปลี่ยนธีมที่ผู้ใช้บันทึกไว้ในแอป
หน้านี้อยู่ใน build แต่ไม่เพิ่มในเมนูหลัก และกำหนด noindex (ไม่ใช่การควบคุมสิทธิ์เข้าถึง)

## แหล่งข้อมูลหลัก

| ไฟล์ | หน้าที่ |
| --- | --- |
| `web/css/core/tokens.css` | สีแบรนด์ motion ฟอนต์ ขนาด ระยะห่าง มุมโค้ง และสีตามหน้าที่ |
| `web/css/core/base.css` | โหลด tokens, reset, typography และ keyboard focus |
| `web/css/components/ui.css` | ปุ่ม badge pill tab card panel และ UI กลาง |
| `web/css/components/theme-preview.css` | กฎธีมเดิม รวมถึง dark mode ของคอมโพเนนต์เดิม |
| `web/js/core/app.theme.js` | การเลือกธีมและบันทึกค่าของแอปจริง |
| `web/design-system.html` | ตัวอย่างการใช้คอมโพเนนต์ |

## เลือก token

- สีแบรนด์: `--theme-pink-50` ถึง `--theme-pink-800`; gradient, shadow, focus ใช้ชื่อเดิม
- สีตามหน้าที่: `--color-surface`, `--color-surface-muted`, `--color-text`, `--color-text-muted`, `--color-border`, `--color-accent` เปลี่ยนตาม `html[data-theme="dark"]` และประกาศบน body
- ระยะห่าง: `--space-1/2/3/4/5/6/8` = 4/8/12/16/20/24/32px
- มุมโค้ง: `--radius-sm/md/lg/pill` = 8/12/20/999px
- ฟอนต์: `--font-body`; `--text-xs/sm/md/body/title` = 11/12/13/16/20px
- แอนิเมชัน: `--motion-fast`, `--motion-medium`, `--motion-ease`

ขนาดเดิมคงไว้เพื่อทยอยย้าย UI ได้โดยไม่เปลี่ยน layout ทุกหน้าในครั้งเดียว
หน้าที่สร้างใหม่ควรใช้เนื้อหา 16px และ label อย่างน้อย 14px ขนาดเล็กสงวนสำหรับข้อมูลรอง
อย่าเปลี่ยน token ที่มีผู้ใช้ร่วมหลายหน้าสำหรับแก้ปัญหาหน้าเดียว
อย่าสร้างตัวแปรใหม่สำหรับทุกตัวเลข เลือกค่าจาก scale ก่อน หากจำเป็นให้ตั้งค่าระดับคอมโพเนนต์พร้อมเหตุผล

```css
.feature-summary {
  padding: var(--space-4);
  border: 1px solid var(--color-border);
  border-radius: var(--radius-md);
  background: var(--color-surface);
  color: var(--color-text);
}
```

## ใช้คอมโพเนนต์

| งาน | Class / รูปแบบ |
| --- | --- |
| งานหลัก | `btn-primary` โดยมีงานหลักที่เด่นชัดหนึ่งงานต่อกลุ่ม |
| งานรอง | `btn-secondary` หรือ `btn-ghost` |
| สถานะ | `badge` พร้อม `badge-draft/pending/reviewing/approved/rejected/warning` |
| กล่องข้อมูล | `card` หรือ `panel` ตามโครงเดิม |
| หัวข้อหน้า | `page-title`, `page-subtitle`, `page-meta` |

```html
<button class="btn-primary" type="submit">บันทึกข้อมูล</button>
<button class="btn-secondary" type="button">ยกเลิก</button>
<span class="badge badge-approved">อนุมัติแล้ว</span>
```

ใช้ button สำหรับการกระทำ และ a สำหรับการนำทาง ระบุ type ของ button ใน form เสมอ
การปิดปุ่มใช้ native disabled; แจ้งเหตุผลใกล้ปุ่มเมื่อจำเป็น
มีข้อความสถานะควบคู่สี ใช้ label ที่เชื่อมกับ input และ aria-describedby สำหรับคำแนะนำ/ข้อผิดพลาด
คลาส tabs เป็นเพียงสไตล์ ผู้พัฒนาต้องเพิ่ม semantics และ keyboard behavior ให้เหมาะกับการใช้งานจริง

## ขั้นตอนเพิ่มหรือแก้ UI

1. ตรวจคอมโพเนนต์และ token เดิมก่อนเพิ่มของใหม่
2. ใช้ CSS กลางสำหรับรูปแบบที่ใช้ซ้ำ และ CSS รายหน้าสำหรับ layout เฉพาะ
3. เพิ่มตัวอย่างใน catalog เมื่อเพิ่มคอมโพเนนต์หรือสถานะใหม่
4. ตรวจสว่าง/มืด มือถือ/เดสก์ท็อป ข้อความไทยยาว focus ด้วย Tab และ disabled
5. รัน `npm run test:build` และ tests ของฟีเจอร์ที่แก้ก่อนส่งงาน

## งานต่อยอด

ทยอยย้ายสีที่ hardcode ใน CSS รายหน้าเข้าสีตามหน้าที่ ตรวจ contrast ของแต่ละสถานะ
รวมรูปแบบ form และข้อความ validation ที่ใช้งานจริงก่อนสร้างคอมโพเนนต์ใหม่
รวบรวมกฎ dark mode เดิมเข้าคอมโพเนนต์เมื่อมีการตรวจ regression ครบ
รุ่นนี้ยังไม่ถือเป็นการรับรอง accessibility ของทั้งเว็บ

## หน้าทดลองในซอร์สปัจจุบัน

หน้าทดลองใช้ข้อมูลตัวอย่าง แยกจากหน้าที่เชื่อมข้อมูลจริง เปิดหลัง build:

| หน้า | ซอร์ส |
| --- | --- |
| สารบัญ Design System | [design-system.html](../../web/design-system.html) |
| พื้นฐาน | [design-system-foundations.html](../../web/design-system-foundations.html) |
| ตารางและตัวอย่างโครงการ | [design-system-table.html](../../web/design-system-table.html) |
| Layout | [design-system-layouts.html](../../web/design-system-layouts.html) |
| Forms | [design-system-forms.html](../../web/design-system-forms.html) |
| Feedback | [design-system-feedback.html](../../web/design-system-feedback.html) |

ใช้ HTML/CSS/JavaScript ของหน้าทดลองเป็นหลักเมื่อดูพฤติกรรมปัจจุบัน ไม่ถือว่าร่างทุกตัวถูกนำไปใช้กับหน้าหลักแล้ว สำหรับหน้าสถานะโครงการ ตรวจ [CSS ที่ใช้งาน](../../web/css/pages/project-status-design.css) และ [partial จริง](../../web/partials/project-status.html) ร่วมกัน

[ประวัติการทดลองและข้อเสนอแนะ](../archive/design-system-history.md) เก็บการทดลองที่เคยเพิ่มแล้วถอนกลับ รวมถึงจุดพักงานเดิม ข้อความ “ยังไม่ได้ deploy” ในประวัติเป็นสถานะ ณ รอบนั้น ไม่ใช่งานค้างที่ยืนยันในปัจจุบัน
