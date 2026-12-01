# Requirements

ใช้โฟลเดอร์ละหนึ่ง requirement ตั้งชื่อแบบ `REQ-<เลข>-<ชื่อสั้น>/`

| ไฟล์ | ใครเขียน | ใช้ทำอะไร |
| --- | --- | --- |
| `requirement.md` | BA/SA เขียนภาษาไทย ตาม [`_template.md`](_template.md) | บอกว่าธุรกิจต้องการอะไร ทั้งกฎ (BR) และเกณฑ์รับงาน (AC) |
| `review.md` | Claude ทำรอบละหนึ่งครั้ง | จุดที่ขาด คำถาม และสถานะ `READY` หรือ `NEEDS-INFO` |

ทุก BR และ AC ต้องชี้กลับไปที่ [product brief](../discovery/product-brief.md) หรือรหัสคำถามใน [ต้นฉบับ intake](../discovery/intake-2026-11-22.md) ได้

## รายการ
ดูรายการตั้งต้นได้ใน product brief ข้อ 11

| ID | เรื่อง | สถานะ |
| --- | --- | --- |
| [REQ-001](REQ-001-org-signup/requirement.md) | สมัครบัญชี เข้าสู่ระบบ และสร้างองค์กรแบบ Trial | v4 · ลงนามแล้ว 2026-11-23 · **G1 ผ่าน** · spec: [`req-001-account-org-signup`](../openspec/changes/archive/2026-11-23-req-001-account-org-signup/proposal.md) อนุมัติแล้ว 2026-11-23 · **G5 ผ่าน** archive แล้ว 2026-11-23 · เสร็จครบทุก gate · **v5 ลงนามใหม่** 2026-11-23 เพิ่มรหัสองค์กร (รอบรีวิวที่ 5–6 มาจาก REQ-004) · โค้ดอยู่ใน change ของ REQ-004 |
| [REQ-002](REQ-002-members-roles/requirement.md) | เชิญสมาชิกเข้าองค์กรและบทบาทในองค์กร (Login ทำไปแล้วใน REQ-001) | v3 · ลงนามแล้ว 2026-11-23 · **G1 ผ่าน** · spec: [`req-002-members-roles`](../openspec/changes/archive/2026-11-23-req-002-members-roles/proposal.md) อนุมัติแล้ว 2026-11-23 · **G5 ผ่าน** archive แล้ว 2026-11-23 · เสร็จครบทุก gate |
| [REQ-003](REQ-003-org-chart/requirement.md) | OrgChart: ทีมหลายชั้น หัวหน้าทีม ใครอยู่ใต้ใคร หัวหน้าเชิญคนเข้าทีม และชั่วโมงทำงานต่อวัน (รับมาจาก REQ-002 ตาม R10-Q1, R11-Q3) | v3 · ลงนามแล้ว 2026-11-23 · **G1 ผ่าน** · spec: [`req-003-org-chart`](../openspec/changes/archive/2026-11-23-req-003-org-chart/proposal.md) อนุมัติแล้ว 2026-11-23 · **G5 ผ่าน** archive แล้ว 2026-11-23 · เสร็จครบทุก gate |
| [REQ-004](REQ-004-projects/requirement.md) | โปรเจกต์และตำแหน่งในโปรเจกต์ | v6 · ลงนามแล้ว 2026-11-23 · **G1 ผ่าน** · spec: [`req-004-projects`](../openspec/changes/archive/2026-11-23-req-004-projects/proposal.md) อนุมัติแล้ว 2026-11-23 · **G5 ผ่าน** archive แล้ว 2026-11-23 · เสร็จครบทุก gate (e2e รันผ่านตอนตรวจรวม 2026-11-29) |
| [REQ-005](REQ-005-tasks-tickets/requirement.md) | Task และ Ticket: เปิดงาน ประเมินเวลา และอนุมัติสองชั้น | v4 · ลงนามแล้ว 2026-11-24 · **G1 ผ่าน** · spec: [`req-005-tasks-tickets`](../openspec/changes/archive/2026-11-24-req-005-tasks-tickets/proposal.md) อนุมัติแล้ว 2026-11-24 · **G2 ผ่าน** · **G3 ผ่าน** (CI เขียวบน develop) · **G4 ผ่าน** (e2e รันผ่านตอนตรวจรวม 2026-11-29) · **G5 ผ่าน** archive แล้ว 2026-11-24 · เสร็จครบทุก gate (e2e รันผ่านตอนตรวจรวม 2026-11-29) · **v5 ลงนามใหม่** 2026-11-24 พร้อม REQ-006 (review รอบ 5: เริ่มงาน, Mark as Done) โค้ดแก้ใน change ของ REQ-006 |
| [REQ-006](REQ-006-work-submit-transfer/requirement.md) | ทำงาน Submit Recheck Done โอนงาน และเพิ่มคนช่วย | v4 · ลงนามแล้ว 2026-11-24 · **G1 ผ่าน** (พร้อม REQ-005 v5) · spec: [`req-006-work-submit-transfer`](../openspec/changes/archive/2026-11-24-req-006-work-submit-transfer/proposal.md) อนุมัติแล้ว 2026-11-24 · **G2 ผ่าน** · **G3 ผ่าน** (CI เขียวบน develop) · **G4 ผ่าน** (e2e รันผ่านตอนตรวจรวม 2026-11-29) · **G5 ผ่าน** archive แล้ว 2026-11-24 · เสร็จครบทุก gate |
| [REQ-007](REQ-007-overload-dashboard/requirement.md) | งานล้น เตือนพนักงาน และ Dashboard | v4 · ลงนามแล้ว 2026-11-24 · **G1 ผ่าน** · spec: [`req-007-overload-dashboard`](../openspec/changes/archive/2026-11-24-req-007-overload-dashboard/proposal.md) อนุมัติแล้ว 2026-11-24 · **G2 ผ่าน** · **G3 ผ่าน** (CI เขียวบน develop) · **G4 ผ่าน** (e2e รันผ่านตอนตรวจรวม 2026-11-29) · **G5 ผ่าน** archive แล้ว 2026-11-24 · เสร็จครบทุก gate |
| [REQ-008](REQ-008-notifications/requirement.md) | แจ้งเตือนในเว็บ | v3 · ลงนามแล้ว 2026-11-24 · **G1 ผ่าน** · spec: [`req-008-notifications`](../openspec/changes/archive/2026-11-24-req-008-notifications/proposal.md) อนุมัติแล้ว 2026-11-24 · **G2 ผ่าน** · **G3 ผ่าน** (CI เขียวบน develop) · **G4 ผ่าน** (e2e รันผ่านตอนตรวจรวม 2026-11-29) · **G5 ผ่าน** archive แล้ว 2026-11-24 · เสร็จครบทุก gate |
| REQ-009 | Archive | ยังไม่เริ่ม |
| REQ-010 | หน้าจอสองภาษา | ยังไม่เริ่ม |
| REQ-011 | แพ็กเกจ ราคา ขีดจำกัด และสิทธิ์หลังหมด Trial (แยกจาก REQ-001 ตาม R6-Q1) | ยังไม่เริ่ม |
| REQ-012 | ระบบส่งอีเมล และลืมรหัสผ่าน (R6-Q6) | ยังไม่เริ่ม |
| REQ-013 | ไฟล์แนบและ Comment ของ Task (แยกจาก REQ-005 ตาม R21-Q10) | ยังไม่เริ่ม · คำตอบที่ได้แล้ว: R20-Q4, R21-Q2, R21-Q6 |
| [REQ-014](REQ-014-loading-states/requirement.md) | หน้าจอแสดงโครงร่างระหว่างโหลดข้อมูล (skeleton loading) จากคำขอของทีม 2026-11-29 | v3 · ลงนามแล้ว 2026-11-29 · **G1 ผ่าน** · spec: [`req-014-loading-states`](../openspec/changes/archive/2026-12-02-req-014-loading-states/proposal.md) อนุมัติแล้ว 2026-12-01 · **G2 ผ่าน** · **G3 ผ่าน** (CI เขียวบน develop 2026-12-02) · **G4** เทสต์ครบทุก AC รัน e2e ของ REQ-014 ผ่าน 11/11 เมื่อ 2026-12-02 รอรันทั้งชุดตอนตรวจรวมก่อน release · **G5 ผ่าน** archive แล้ว 2026-12-02 |
