Source: REQ-001 ([requirement](../../../requirements/REQ-001-org-signup/requirement.md), review status READY in round 4, signed 2026-11-23)

# Proposal: account sign-up, login and organisation creation with a trial

## Why
Nothing in ticket-workload works without an account and an organisation. The client wants people to sign up on their own, belong to several organisations with one account, and start a 90-day trial without talking to anyone. Payment is simulated in this release.

## What Changes
This is the first change, so all three capabilities are new and the API and web repositories are created.
- **Accounts:** sign-up with name, email, password and phone. Password rules come with a live checklist. Login uses one generic failure message, and the account locks for 5 minutes after 5 wrong passwords in a row.
- **Organisations:** after login the user must choose an organisation and can switch without logging in again. A user without one can create an organisation or wait for an invite. The creator becomes its first admin. Names must be unique, compared exactly as typed. Data is isolated per organisation.
- **Trial:** each account gets one 90-day trial, on its first organisation. The chosen package takes effect on day 91. A later organisation has no trial, and its package takes effect at once. The package page never asks for payment details.
- **Language:** every screen in this change is available in Thai and English.

## Coverage of the requirement

| Item | Covered by (capability: requirement → scenario) |
| --- | --- |
| BR-1 one account per email, one password | accounts: Account sign-up → AC-6 · organizations: Choosing an organisation → AC-10 |
| BR-2 sign-up fields, all required | accounts: Account sign-up → AC-1, AC-5 |
| BR-3 phone with country code, validated per country | accounts: Account sign-up → AC-4 |
| BR-4 password rules | accounts: Password rules → AC-2, AC-3 |
| BR-5 live checklist with green tick / red cross | accounts: Password rules → AC-2 |
| BR-6 consent checkbox, sample text | accounts: Account sign-up → AC-1, AC-5 |
| BR-7 one login failure message, Thai and English | accounts: Login → AC-7 · accounts: Screens in Thai and English → AC-18 |
| BR-8 5 wrong in a row → locked 5 min, reset on success | accounts: Login lockout → AC-8, AC-9 |
| BR-9 no email verification, no forgot password | out of scope (below) |
| BR-10 choose an organisation before work features, switch | organizations: Choosing an organisation → AC-10 |
| BR-11 no organisation → create or wait for invite | organizations: Users without an organisation → AC-1, AC-11 |
| BR-12 organisation name required, description optional, package required | organizations: Creating an organisation → AC-12 |
| BR-13 creator becomes first admin | organizations: Creating an organisation → AC-12 |
| BR-14 exact-match unique names | organizations: Organisation names → AC-14 |
| BR-15 data isolation | organizations: Data isolation → AC-10, AC-15 |
| BR-16 one trial per account, 90 days from creation | trial: Trial for the first organisation → AC-12, AC-13, AC-16 |
| BR-17 trial feature set, package from day 91, change during trial | trial: Trial for the first organisation → AC-12, AC-16 · trial: Changing package during the trial → AC-17 |
| BR-18 later organisation: no trial, package at once | trial: Organisations after the trial is used → AC-13 |
| BR-19 package page from REQ-011, no payment details | trial: Package selection → AC-13 |
| BR-20 Thai and English screens | accounts: Screens in Thai and English → AC-18 |
| AC-1 … AC-18 | one scenario each, marked `Source: REQ-001 AC-n` |

## Impact
> Amended after approval (2026-11-23, tech lead): the API and web app are folders `api/` and `web/` in this repository, not separate repositories (design.md, I1). Behaviour is unchanged.

- **ticket-workload-api (new repository)**
  - modules `accounts`, `organizations` and `subscriptions`
  - first migrations with row-level security
  - architecture test
- **ticket-workload-web (new repository):** sign-up, login, choose organisation, create organisation and trial status pages, with Thai and English text
- **e2e (new folder in this repository):** `req-001-account-org-signup.spec.ts`

## Out of scope (from the requirement)
- Email verification, forgot password and sending any email → REQ-012
- Real payment
- Package details, the trial feature set, enforcing limits and what happens when the trial ends → REQ-011
- Inviting people, adding users and roles → REQ-002/003
- Notifications by email, LINE or SMS

Approved-by: Tarathep Siriuthen (SA, Tech lead) 2026-11-23
