Source: REQ-006 ([requirement](../../../../requirements/REQ-006-work-submit-transfer/requirement.md), review status READY in round 4, signed 2026-11-24) and REQ-005 v5 ([requirement](../../../../requirements/REQ-005-tasks-tickets/requirement.md), review round 5 READY, re-signed 2026-11-24)

# Proposal: start work, submit, recheck, done, transfer, more Tickets and Mark as Done

## Why
REQ-005 takes a Ticket as far as approval, but nobody can yet say when work started, show the solution, accept it or close the Task. The client wants:
- a start time and a finish time for every Ticket (B1, R24-Q1)
- a solution the Requester accepts instead of a comment thread (B2, R1-Q8)
- a way to hand work to a teammate (R3-Q4)
- a way to add people to a Task (R2-Q9)
- an explicit Mark as Done for the whole Task (R23-Q10)

Two of these change REQ-005, which was re-signed as v5 together with REQ-006.

## What Changes
- **Tasks (modified capability `tasks`):**
  - **Start work (REQ-005 v5 BR-16):** approval now leads to "waiting to start" instead of "in progress". The assignee presses Start, which records the start time.
  - **Submit:** the assignee submits with a solution (text, 1–500 characters).
  - **Review:** the Requester accepts, which makes the Ticket done and records the finish time. Or the Requester returns it as Recheck with a note (1–500 characters), any number of times.
  - **Recheck:** the assignee restarts from Recheck; that is a new start.
  - **Done is final** for that Ticket.
  - **Transfer:**
    - an assignee transfers to an active member of the same team, from waiting for estimate, waiting to start, in progress or Recheck
    - the Ticket waits for the transfer until the new person accepts
    - the new person may decline, and the assignee may cancel it
    - on accept, the estimate stays, no head approval is needed, and the new person starts again
  - **More Tickets:** the Requester adds Tickets to a Task that is not done or cancelled, in a project that opens Tasks. They go through estimate and approval like the first ones, and a person whose Ticket is done may get a new one.
  - **Mark as Done (REQ-005 v5 BR-22):** when every Ticket that is not cancelled is done, the Task shows "all work done". The Requester alone presses Mark as Done, and it cannot be reopened.
  - **Task status** gets the new order, Todo and Follow up get the new steps, and the history records every new step.
- **Projects (modified):** closing a project cancels Tickets that are neither done nor cancelled. Done Tickets stay done, and an open Task means one not marked done and not cancelled (REQ-005 v5 BR-27).
- **Organisations (contracts only):** a lookup for "same team" (REQ-006 BR-10).

## Coverage of the requirements

### REQ-006 v4
| Item | Covered by (capability: requirement → scenario) |
| --- | --- |
| BR-1, BR-2 waiting to start, Start | tasks: Head approval (modified) → AC-1, AC-2; Starting work → AC-1 |
| BR-3 start and finish times, restart counts anew | tasks: Starting work → AC-1; Reviewing work → AC-4; Recheck → AC-6; Transferring → AC-8 |
| BR-4 submit with a solution | tasks: Submitting work → AC-3 |
| BR-5, BR-6 Requester reviews; accept → done, finish time | tasks: Reviewing work → AC-4 |
| BR-7 Recheck with a note, unlimited | tasks: Reviewing work → AC-5; Recheck → AC-6 |
| BR-8 restart from Recheck | tasks: Recheck → AC-6 |
| BR-9 done is final | tasks: Done is final → AC-7 |
| BR-10 same team only; no team cannot transfer | tasks: Transferring a Ticket → AC-11 |
| BR-11 which steps can transfer; no second live Ticket | tasks: Transferring a Ticket → AC-12 |
| BR-12 waiting for transfer; accept, decline, cancel | tasks: Transferring a Ticket → AC-8, AC-9, AC-10 |
| BR-13, BR-14 estimate stays, no head or Requester approval | tasks: Transferring a Ticket → AC-8 |
| BR-15 reading during and after a transfer | tasks: Who can open a Task (modified) → AC-8 |
| BR-16 to BR-19 more Tickets | tasks: Adding Tickets to a Task → AC-7, AC-13 |
| BR-20 all work done; Mark as Done | tasks: Mark as Done → AC-14 |
| BR-21 Task status order | tasks: Task status (modified) → AC-14 |
| BR-22 closing a project | projects: Closing a project with open Tasks (modified) → AC-18 |
| BR-23 Ticket statuses | tasks: Ticket statuses (modified) |
| BR-24 cancel the new steps | tasks: Cancelling a Ticket (modified) → AC-15 |
| BR-25 Todo and Follow up | tasks: Todo and Follow up (modified) → AC-16 |
| BR-26 history | tasks: Task history (modified) → AC-17 |
| AC-1 … AC-18 | one scenario each, marked `Source: REQ-006 AC-n` |

### REQ-005 v5 (changed rules)
| Item | Covered by |
| --- | --- |
| BR-16 waiting to start | tasks: Head approval (modified) → REQ-005 AC-11, AC-13 |
| BR-21 Ticket statuses | tasks: Ticket statuses (modified) |
| BR-22 Task status with Mark as Done | tasks: Task status (modified) → REQ-005 AC-18 |
| BR-23 Todo with waiting to start | tasks: Todo and Follow up (modified) → REQ-005 AC-22 |
| BR-27 open Task, done Tickets stay | projects: Closing a project with open Tasks (modified) → REQ-005 AC-19 |

## Impact
- **api/:**
  - `tasks`: new Ticket statuses and columns, Task "marked done", the wider state machine, routes for start, submit, accept, return, restart, transfer (request, accept, decline, cancel), add Tickets and Mark as Done, new Todo rows
  - the live-Ticket index changes so a done Ticket no longer blocks a new one for the same person
  - the project-close subscriber now leaves done Tickets alone
  - `organizations/contracts.ts`: `sameTeam`
  - additive migration, apart from replacing that index (design T2)
- **web/:**
  - Task details: the new buttons and dialogs, start and finish times, Mark as Done, add Tickets
  - Todo and Follow up: the new steps and a row for Tasks to mark done
- **e2e/:**
  - `req-006-work-submit-transfer.spec.ts` with a test plan
  - REQ-005 tests updated where approval now leads to waiting to start
  - written per AC, run at final verification (CLAUDE.md G4)

## Out of scope (from the requirement)
- Overload warnings when adding Tickets or transferring, and the Dashboard → REQ-007
- Web notifications (submit, transfer requests) → REQ-008
- Archiving Tasks that are done or cancelled → REQ-009
- Attachments in solutions and comments → REQ-013
- Counting actual time in working hours only (R25-Q2: start and finish times only)

Approved-by: Tarathep Siriuthen (SA, Tech lead) 2026-11-24
