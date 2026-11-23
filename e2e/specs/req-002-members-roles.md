# Test plan: REQ-002 invite members, roles and inactive members

- Source: [requirement](../../requirements/REQ-002-members-roles/requirement.md) (signed) · spec change [`req-002-members-roles`](../../openspec/changes/archive/2026-11-23-req-002-members-roles/proposal.md) (approved)
- Suite: `e2e/tests/req-002-members-roles.spec.ts`, every test tagged `@REQ-002 @AC-n`
- Run: `npx playwright test --grep @REQ-002`. The whole suite (`npx playwright test`) also proves REQ-001 still works
- Data: each test makes its own organisation, accounts and invitations through the API, with a run id in emails and names
- Expected texts come from `web/src/app/core/messages.ts`

| AC | Scenario (spec) | Steps | Expected | Notes |
| --- | --- | --- | --- | --- |
| AC-1 | Admin invites by email with the default employee role | Admin opens Members, invites an email with no extra role | Pending row with the email and only "พนักงาน"; the "no email sent" note is shown | UI |
| AC-2 | New user signs up with the invited email and accepts | Invite by API; sign up in the UI with that email; accept; choose | Invitation on the welcome screen; organisation on the choose screen; status page opens | UI |
| AC-3 | Existing user sees the invitation after logging in | Account exists; invite; log in | Invitation shown on the welcome screen | UI |
| AC-4 | Declined invitation gives no membership | Decline in the UI | Invitation gone for the invitee and the admin; no organisations | UI + API |
| AC-5 | Invitation expires at 72 hours | Invite; read the invitation | `expiresAt − createdAt` is exactly 72 h, and the expiry date shows on the pending row | API + UI. Accepting at 71 h and refusing at 72 h is proved by unit and database tests, since e2e cannot move the server clock |
| AC-6 | Admin or executive cancels a pending invitation | Admin cancels in the UI | The invitee no longer sees it | UI + API |
| AC-7 | Executive can invite; a plain employee cannot | Executive and employee call invite; employee opens Members | 201 for the executive; 403 `MANAGER_REQUIRED` for the employee, and no invite form for them | API + UI |
| AC-8 | Inviting an active member is refused | Admin invites an active member's email in the UI | "คนนี้เป็นสมาชิกขององค์กรอยู่แล้ว" | UI |
| AC-9 | Inviting an inactive member is refused with a hint | Make a member inactive; invite their email | "คนนี้เป็นสมาชิก Inactive ให้ทำให้กลับมา Active แทนการเชิญ" | UI |
| AC-10 | Re-inviting replaces the pending invitation | Pending as employee; invite again with executive | One pending row, now with "ผู้บริหาร"; a later expiry | UI |
| AC-11 | Added role takes effect on the next organisation choice | Employee logged in (no invite form); admin ticks executive; employee switches organisation | Notice for the admin; the employee sees the invite form only after choosing again | UI |
| AC-12 | Executive can grant the admin role | Executive sets admin on a member | 200, member is admin | API |
| AC-13 | Last active admin cannot lose the role or be made inactive | Only admin unticks own admin, then presses make inactive | "ต้องมีแอดมินที่ Active อย่างน้อยหนึ่งคน" both times; still admin | UI |
| AC-14 | One of two active admins can lose the role | Two admins; untick one | Saved; that row no longer shows "แอดมินองค์กร" | UI |
| AC-15 | Employee role cannot be removed | Members page; PATCH employee:false | Employee checkbox checked and disabled; API 400 `EMPLOYEE_ROLE_REQUIRED` | UI + API |
| AC-16 | Inactive member stays listed and can do nothing | Admin makes an executive inactive; that member chooses the organisation | Row shows Inactive; member lands on the inactive page, /members sends them back, invite refused with `MEMBER_INACTIVE` | UI + API |
| AC-17 | Reactivated member gets the previous roles back | Another executive makes them active; member chooses again | Status page opens; invite form visible on Members | UI |
| AC-18 | Every member sees name, roles, email, phone and status | Employee opens Members | Both rows with name, roles, email, `+66812345678`, Active | UI |
| AC-19 | Members and invitations of another organisation cannot be read | B asks for members, invitations, cancels A's invitation | Only B's member; no invitations; cancel refused | API (RLS also proved by DB tests) |
