# Test plan: REQ-001 account sign-up, login and organisation creation with a trial

- Source: [requirement](../../requirements/REQ-001-org-signup/requirement.md) (signed) · spec change [`req-001-account-org-signup`](../../openspec/changes/archive/2026-11-23-req-001-account-org-signup/proposal.md) (approved)
- Suite: `e2e/tests/req-001-account-org-signup.spec.ts`, every test tagged `@REQ-001 @AC-n`
- Run: `npx playwright test --grep @REQ-001` (starts the API on 3100 and the web app on 4300 if they are not running)
- Data: each test creates its own accounts and organisations through the API, with a run id in emails and names
- Time zone: the browser runs in Asia/Bangkok, so day counts are stable (SA decision S1)

| AC | Scenario (spec) | Steps | Expected | Notes |
| --- | --- | --- | --- | --- |
| AC-1 | Visitor signs up and lands on the no-organisation screen | Fill name, email, valid password, phone; tick consent; sign up | No-organisation screen with create button and wait-for-invite note | UI |
| AC-2 | Password checklist updates on every keystroke | Type `abcdefg`, then add `A`, `1`, `!` | Only lowercase passes at first; each rule turns green as it is met | UI |
| AC-3 | Password with a non-English letter or a space is rejected | Sign up with `Abcd123!ก`, then `Abcd 123!` | Password error "ตัวอักษรที่ใช้ไม่ได้", still on sign-up | UI |
| AC-4 | Phone number is validated for the chosen country code | +66 with `08123`; then Japan with `090-1234-5678` | Invalid phone error for TH; JP number accepted | UI |
| AC-5 | Sign-up without a required field or policy consent is rejected | Leave name empty and consent unticked | Errors under name and consent; no account | UI |
| AC-6 | Sign-up with an existing email is rejected | Sign up again with an email that has an account | "อีเมลนี้มีบัญชีอยู่แล้ว กรุณาเข้าสู่ระบบแทน" | UI |
| AC-7 | Wrong email or password shows one generic message | Wrong password; then unknown email | Both show "ไม่สำเร็จ อีเมลหรือรหัสผ่านไม่ถูกต้อง" | UI |
| AC-8 | Fifth consecutive wrong password locks the account for 5 minutes | 5 wrong passwords, then the right one | Right password refused with the same message | UI. The 5-minute expiry is proved by unit test `lockout.test.ts` and DB test `[AC-8]`, since e2e cannot move the server clock |
| AC-9 | Successful login resets the failed-attempt counter | 4 wrong, right, log out, 4 wrong, right | Last login succeeds | UI |
| AC-10 | User in two organisations must choose one and can switch | Account with 2 organisations logs in; tries /status; chooses A; switches to B | Sent to choose screen; A's status; then B's status | UI |
| AC-11 | User without an organisation sees create or wait-for-invite | Account with no organisation logs in; tries /status | No-organisation screen; /status redirects away | UI |
| AC-12 | First organisation starts a 90-day trial with the chosen package from day 91 | Create organisation, no description, choose Sample Medium | Status shows 90 days and Sample Medium for day 91 | UI |
| AC-13 | Second organisation has no trial and its package starts at once | Account that used its trial creates another organisation | "องค์กรนี้ไม่มี Trial", package shown as current; no payment fields | UI |
| AC-14 | Exact duplicate name rejected; case or spacing difference allowed | Create "ABC Co <run>" twice, then "abc co <run>", then " ABC Co <run> " | Second and fourth refused as taken; lower-case one created | UI + S2 trimming |
| AC-15 | Data of another organisation cannot be read | B's admin requests A by id; choose A without membership | 403 for both | API |
| AC-16 | Trial status shows days left and the package for day 91 | Browser clock set 10 days after creation | 80 days left and the day-91 package | UI with Playwright clock |
| AC-17 | Changing package during trial keeps the trial and moves the start to day 91 | Change to Sample Large | Days left and end date unchanged; next package Sample Large | UI |
| AC-18 | Sign-up, login and organisation screens switch between Thai and English | Switch to EN on sign-up, login, choose, create | English titles, rules and error; switch back to Thai | UI |
| BR-19 | Package page never asks for payment details | Create-organisation page | No card, bank or payment inputs | Covered inside AC-13 |
