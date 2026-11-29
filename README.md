# ticket-workload (ชื่อชั่วคราว)

> **โปรเจกต์ฝึกสำหรับ portfolio** ลูกค้า คำตอบ intake และข้อมูลทั้งหมดใน `discovery/` และ `requirements/` เป็นข้อมูลสมมติ ไม่ใช่ลูกค้าหรืองานจริง ทำขึ้นเพื่อซ้อม workflow การส่งมอบงานที่มี AI ช่วย ตั้งแต่ requirement ไปจนถึง spec โค้ด และ automated test
>
> *Practice project for a portfolio. The client, intake answers and all data in `discovery/` and `requirements/` are fictional.*

บริการเว็บแบบหลายองค์กร ใช้เปิด Task และ Ticket รายโปรเจกต์ Assign ข้ามทีมได้โดยมีขั้นอนุมัติ เก็บประวัติทุกขั้น และเตือนเมื่อพนักงานงานล้น รายละเอียดอยู่ใน [product brief](discovery/product-brief.md)

โปรเจกต์นี้เริ่มจากแนวคิด แล้วทำทีละ requirement ทุกชิ้นเดินตามลำดับนี้

```
discovery/     ต้นฉบับจากลูกค้า → product brief → คำถามที่ยังเปิด     (G0)
requirements/  แตก brief เป็น REQ ทีละเรื่อง → review → ลงนาม          (G1)
openspec/      spec ของแต่ละ REQ → อนุมัติ                              (G2)
api/, web/     โค้ด API และหน้าเว็บ                                     (G3)
e2e/           Playwright ทุก AC                                        (G4)
openspec/specs/ พฤติกรรมปัจจุบันของระบบ หลัง archive                     (G5)  ← REQ-001 เสร็จครบแล้ว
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

ทุกอย่างอยู่ใน repo เดียว ได้แก่ เอกสาร, spec, โค้ดใน `api/` และ `web/` และ test ใน `e2e/` clone ครั้งเดียวก็ได้ครบ

## เริ่มรันบนเครื่อง (API)
```powershell
# ครั้งแรก: สร้าง role ที่ไม่ใช่ superuser และฐานข้อมูล (ต้องใช้รหัสผ่าน postgres)
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -f "api/db/init.sql"
cd api
copy .env.example .env
npm install
npx prisma generate
npm run db:migrate
npm run db:seed
npm test          # unit + architecture
npm run test:db   # row-level security, lockout, concurrency
npm run dev       # http://localhost:3100
```
