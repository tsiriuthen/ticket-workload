# ticket-workload (ชื่อชั่วคราว)

บริการเว็บแบบหลายองค์กร ใช้เปิด Task และ Ticket รายโปรเจกต์ Assign ข้ามทีมได้โดยมีขั้นอนุมัติ เก็บประวัติทุกขั้น และเตือนเมื่อพนักงานงานล้น รายละเอียดอยู่ใน [product brief](discovery/product-brief.md)

โปรเจกต์นี้เริ่มจากแนวคิด ยังไม่มีโค้ด งานแต่ละชิ้นเดินตามลำดับนี้

```
discovery/     ต้นฉบับจากลูกค้า → product brief → คำถามที่ยังเปิด     (G0)
requirements/  แตก brief เป็น REQ ทีละเรื่อง → review → ลงนาม          (G1)
openspec/      spec ของแต่ละ REQ → อนุมัติ                              (G2)
(repo แยก)     ../ticket-workload-api, ../ticket-workload-web           (G3)  ← REQ-001 อยู่ตรงนี้
e2e/           Playwright ทุก AC                                        (G4)
```
กฎทำงานทั้งหมดอยู่ใน [CLAUDE.md](CLAUDE.md)

| โฟลเดอร์หรือไฟล์ | เนื้อหา |
| --- | --- |
| [`discovery/intake-2026-11-22.md`](discovery/intake-2026-11-22.md) | คำตอบลูกค้าทุกรอบ เป็นต้นฉบับที่ห้ามแก้ |
| [`discovery/product-brief.md`](discovery/product-brief.md) | ระบบคืออะไร ใครใช้ แก้ปัญหาอะไร และกฎหลัก ทุกข้ออ้างรหัสคำถามในต้นฉบับ |
| [`discovery/open-questions.md`](discovery/open-questions.md) | คำถามที่ยังรอคำตอบ และบอกว่าข้อไหนขวาง REQ ไหน |
| [`requirements/`](requirements) | requirement ทีละเรื่อง พร้อม template |

## กฎของโปรเจกต์ (ฉบับเริ่มต้น)
1. **ต้นฉบับห้ามแก้** ถ้าลูกค้าตอบเพิ่มหรือเปลี่ยนใจ ให้บันทึกเป็นรอบใหม่
2. **ทุกข้อต้องอ้างที่มา** brief และ requirement ต้องชี้กลับไปที่รหัสคำถามในต้นฉบับได้ ข้อที่ทีมสรุปเองต้องติดป้ายว่าเป็นข้อสรุปของทีม
3. **ห้ามเดา** ถ้าลูกค้าไม่ได้บอก ให้เพิ่มเป็นคำถามใน `open-questions.md` ห้ามคิดตัวเลขหรือกฎขึ้นมาเอง

repo โค้ด (`ticket-workload-api`, `ticket-workload-web`) จะสร้างหลังจาก change แรกได้รับอนุมัติ
