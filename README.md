# Ticket Workload

บริการเว็บแบบหลายองค์กร ใช้เปิด Task และ Ticket รายโปรเจกต์ Assign ข้ามทีมได้โดยมีขั้นอนุมัติ เก็บประวัติทุกขั้น และเตือนเมื่อพนักงานงานล้น รายละเอียดอยู่ใน [product brief](discovery/product-brief.md)

## รันบนเครื่อง

ต้องมี Node.js 22.18 ขึ้นไป และ PostgreSQL 16

### API (http://localhost:3100)

```powershell
# ครั้งแรก: สร้าง role ที่ไม่ใช่ superuser และฐานข้อมูล (ต้องใช้รหัสผ่าน postgres)
& "C:\Program Files\PostgreSQL\16\bin\psql.exe" -U postgres -f "api/db/init.sql"
cd api
copy .env.example .env
npm install
npx prisma generate
npm run db:migrate
npm run db:seed
npm run dev
```

บัญชีสำหรับลองบนเครื่อง: เปิด API ไว้ แล้วรัน `npm run db:seed:dev` ใน `api/` จะได้ `test@test.com` เป็นแอดมินขององค์กร "Test Org" รหัสผ่านอยู่ใน [`api/prisma/seed-dev.ts`](api/prisma/seed-dev.ts)

### เว็บ (http://localhost:4300)

```powershell
cd web
npm install
npm start      # ส่งต่อ /api ไปที่ API บนพอร์ต 3100
```

### ทดสอบ

| ส่วน | คำสั่ง |
| --- | --- |
| API | `npm test` และ `npm run typecheck` ใน `api/` |
| ฐานข้อมูล | `npm run test:db` ใน `api/` (row-level security, lockout, concurrency) |
| เว็บ | `npm run build` ใน `web/` |
| E2E | `npx playwright test` ใน `e2e/` เปิด API และเว็บให้เองถ้ายังไม่ได้รัน ต้องมีฐานข้อมูลที่ migrate และ seed แล้ว |
