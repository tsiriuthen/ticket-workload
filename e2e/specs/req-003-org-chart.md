# Test plan: REQ-003 OrgChart, team heads and working hours per day

- Source: [requirement](../../requirements/REQ-003-org-chart/requirement.md) (signed) · spec change [`req-003-org-chart`](../../openspec/changes/archive/2026-11-23-req-003-org-chart/proposal.md) (approved)
- Suite: `e2e/tests/req-003-org-chart.spec.ts`, every test tagged `@REQ-003 @AC-n`
- Run: `npx playwright test --grep @REQ-003`. The whole suite (`npx playwright test`) also proves REQ-001 and REQ-002 still work
- Data: each test makes its own organisation, accounts and teams through the API, with a run id in emails and names. The usual tree is Sales (head Somchai) > Sales North (Somying), Sales South (Somsak)
- Expected texts come from `web/src/app/core/messages.ts`

| AC | Scenario (spec) | Steps | Expected | Notes |
| --- | --- | --- | --- | --- |
| AC-1 | Admin or executive creates a team and a sub-team, each with a head | Admin creates "Sales" (head Somchai) and "Sales North" under it (head Somying) with the form; an executive creates a team through the API | "Sales North" shows inside "Sales" with its head; the executive gets 201 | UI + API |
| AC-2 | Employees cannot create teams; a team needs a head | Employee opens the chart and calls the API; admin submits the form without a head | No create form for the employee and 403 `MANAGER_REQUIRED`; "กรุณาตรวจข้อมูลที่กรอก" for the admin, API without a head gives 400 | UI + API |
| AC-3 | A team with members or sub-teams cannot be deleted | Delete "Sales North" with a member, then "Sales" with sub-teams; move the member out; delete again | "ลบไม่ได้ ยังมีสมาชิกหรือทีมย่อยอยู่ ย้ายออกก่อน" twice; then "Sales North" is gone | UI |
| AC-4 | A new head from another team moves to the parent team | Somsri is in "Sales South"; admin makes her head of "Sales North" | She is head of "Sales North" and her team is "Sales" | UI |
| AC-5 | A person can head only one team | Admin makes Somying head of "Sales South" | "คนนี้เป็นหัวหน้าทีมอื่นอยู่แล้ว…"; the head of "Sales South" is unchanged | UI |
| AC-6 | Changing the head keeps the old head in the parent team | Admin makes Sompong head of "Sales North" | Sompong is head; Somying stays in "Sales" without the head badge | UI |
| AC-7 | Top-level head has no team and reports to the executives | Open the chart | Somchai is under "No team yet" with head "ผู้บริหาร (คนใดก็ได้)"; Somying sits in "Sales", whose head is Somchai | UI + API |
| AC-8 | A head cannot be made inactive or moved before a new head | Make Somying inactive on Members; move her to "Sales South" on the chart; set a new head; move again | "คนนี้เป็นหัวหน้าทีม ต้องตั้งหัวหน้าคนใหม่ก่อน" both times; after the new head the move works | UI |
| AC-9 | No team → reports to the inviter until placed | Admin invites Somsri; she accepts; admin places her in "Sales North" | Under "No team yet" with the admin as head; then inside "Sales North" | UI |
| AC-10 | Moving a member to another team changes their head | Move Somsri from "Sales North" to "Sales South" | She is only in "Sales South"; API head is Somsak | UI + API |
| AC-11 | A head invites into their own team, employee only | Somying (employee, head) opens Members, invites; the person accepts; a head invite with admin | Form with the head hint and no role boxes; the newcomer is in "Sales North"; API 403 `HEAD_INVITES_EMPLOYEE_ONLY` | UI + API |
| AC-12 | Inactive leaves the team; reactivated reports to the reactivator | Admin makes Somsri (in "Sales North") inactive; an executive makes her active | She leaves "Sales North"; then she is under "No team yet" with the executive as head | UI |
| AC-13 | Hours per day: default 8, integers 1–24, admins and executives only | New member shows 8; admin saves 6; tries 7.5, 0, 25; employee views Members and calls the API | 6 saved; "ชั่วโมงต่อวันต้องเป็นจำนวนเต็มตั้งแต่ 1 ถึง 24" for each bad value; employee sees text only, API 403 | UI + API |
| AC-14 | Every member sees the whole chart | Plain employee opens the chart | Every team, head and member visible; no management controls | UI |
| AC-15 | Another organisation's teams cannot be read | B reads the chart and changes A's team | No team of A; 404 | API (RLS also proved by DB tests) |
