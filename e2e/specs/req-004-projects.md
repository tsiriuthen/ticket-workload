# Test plan: REQ-004 projects, positions and the organisation code

- Source: [requirement](../../requirements/REQ-004-projects/requirement.md) (v6, signed) and [REQ-001 v5](../../requirements/REQ-001-org-signup/requirement.md) · spec change [`req-004-projects`](../../openspec/changes/archive/2026-11-23-req-004-projects/proposal.md) (approved)
- Suite: `e2e/tests/req-004-projects.spec.ts`, every test tagged `@REQ-004 @AC-n`; organisation code tests for REQ-001 are in `req-001-account-org-signup.spec.ts` (`@AC-12`, `@AC-14`, `@AC-19`)
- Run: **written now, run at the final verification before release** (CLAUDE.md G4): `npx playwright test --grep @REQ-004`
- Data: each test makes its own organisation (code ABC unless stated), members and projects through the API, with a run id in emails and names
- Expected texts come from `web/src/app/core/messages.ts`

| AC | Scenario (spec) | Steps | Expected | Notes |
| --- | --- | --- | --- | --- |
| AC-1 | Executive creates a project; it starts in development with a generated code | Executive opens Projects, New project, fills name, start date 2026-03-01, owner, no code | Row `ABC-2026-0001` with status "กำลังพัฒนา" and the owner's name | UI |
| AC-2 | Admin can create; employee cannot | Employee opens Projects; API create as employee | No "New project" button; 403 `PROJECT_FORBIDDEN` | UI + API |
| AC-3 | Name, start date and owner are required | Open New project, submit empty | Field errors under name, start date and owner | UI |
| AC-4 | Name and code unique in the organisation | Create "ระบบคลังสินค้า" code ABC-WH; try the same name; same code; "ระบบ คลังสินค้า"; organisation B same name | "ชื่อโปรเจกต์นี้มีในองค์กรแล้ว", "รหัสโปรเจกต์นี้มีในองค์กรแล้ว"; the spaced name and B's project are created | UI + API |
| AC-5 | Code can be changed to an unused value | Edit details, change the code | Saved; the details show the new code | UI |
| AC-6 | Creator, owner and admin edit details; others cannot | API PATCH as creator, owner, admin, another executive, a manager | 200 × 3, 403 × 2; Edit button visible only to the first three | API + UI |
| AC-7 | One owner; many managers and seniors | Edit positions: change owner, choose two managers and two seniors | Details show one owner and both lists | UI |
| AC-8 | Every member sees all non-archived projects | Employee opens Projects | Both projects listed with status and owner | UI |
| AC-9 | Inactive owner leaves; warning until a new owner | Admin makes the owner inactive (Members dialog); open the project; set a new owner | Warning "ยังไม่มี Project Owner" in the list and details; gone after the new owner | UI |
| AC-10 | Manager changes status; history records it; employee cannot | Manager presses Hold; employee opens the project | Status "พักไว้" and a history line; no status buttons for the employee | UI |
| AC-11 | Reopen a closed project → in development | Close, then Reopen | "กำลังพัฒนา" | UI |
| AC-12 | Archive only closed; archive list; restore | Archive button only after Close; archive; open Archive tab; restore | Moves between tabs | UI |
| AC-13 | Other organisation cannot read or change | B calls GET and PATCH on A's project | 404, nothing returned | API (RLS also proved by DB tests) |
| AC-14 | Codes restart after the organisation code changes | Two projects without codes; admin changes the code to XYZ in Organisation settings; another project | ABC-2026-0001, ABC-2026-0002, then XYZ-2026-0001; old codes unchanged | UI + API |
| AC-15 | Organisation code 3–5 letters (REQ-001 v5) | Organisation settings: save "AB"; save "xyz" | Field error; then saved as XYZ | UI |
| AC-16 | Year from the start date | Project starting 2027-01-05 without a code | ABC-2027-0001 | API |
| AC-17 | Publish, Hold, Close, Reopen | From on hold: Publish, Close, Reopen | "กำลังใช้งาน" → "ปิดแล้ว" → "กำลังพัฒนา"; three history lines | UI |
