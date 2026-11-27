# tasks Specification

## Purpose
Work is opened as a Task in a project and fans out into one Ticket per assignee. The assignee estimates the time, which accepts the work; the Requester approves the time, then the assignee's head approves, unless the Requester is that direct head. Tasks keep revisions, show a single status worked out from their Tickets, and appear in each person's Todo or Follow up. Only the people involved can open a Task, and every step is recorded. Introduced by REQ-005. REQ-006 (with REQ-005 v5) adds starting work, submitting with a solution, review with Recheck, done Tickets with start and finish times, transfers within a team, adding Tickets to a Task, and Mark as Done for the whole Task.

## Requirements

### Requirement: Opening a Task
Any active member SHALL be able to open a Task in a project that is in development or active, and SHALL become its Requester. A Task SHALL have at least one assignee. Each assignee SHALL be an active member of the organisation and SHALL NOT be the Requester, and each SHALL get their own Ticket in "waiting for estimate". Opening a Task in a project on hold or closed SHALL be refused.

#### Scenario: An employee opens a Task for two assignees
- **GIVEN** a project that is active
- **WHEN** an employee opens a Task with a title and details, no due date, and two assignees
- **THEN** one Task exists with priority normal and two Tickets in "waiting for estimate", one per assignee, and the employee is its Requester
- Source: REQ-005 AC-1

#### Scenario: A project on hold or closed refuses new Tasks
- **GIVEN** a project that is on hold, and another that is closed
- **WHEN** someone opens a Task in either
- **THEN** it is refused
- Source: REQ-005 AC-4

#### Scenario: The Requester or an inactive member cannot be an assignee
- **GIVEN** a Requester opening a Task
- **WHEN** they put themselves as an assignee, or an inactive member
- **THEN** it is refused
- Source: REQ-005 AC-5

### Requirement: Task fields
A Task SHALL have a title, details and a priority, all required, and MAY have a due date. Priority SHALL be one of low, normal, high, urgent, and SHALL default to normal. The due date SHALL be a date with a time and SHALL be later than the moment it is saved, so it may be today if the time has not passed.

#### Scenario: Title and details are required
- **GIVEN** someone opening a Task
- **WHEN** they leave the title or the details empty
- **THEN** the Task is not created and the empty field is shown as required
- Source: REQ-005 AC-2

#### Scenario: The due date must be in the future
- **GIVEN** it is 2026-11-24 10:00
- **WHEN** someone sets the due date to 2026-11-24 09:00
- **THEN** it is refused
- **AND WHEN** they set it to 2026-11-24 15:00
- **THEN** it is saved
- Source: REQ-005 AC-3

### Requirement: Editing a Task and revisions
The Requester SHALL be able to edit the title, details, priority and due date while no assignee has estimated. The Requester SHALL also be able to edit them while resending a rejected or sent-back Ticket, even when other Tickets of the Task are in progress. Every edit SHALL create a new revision of the Task, and old revisions SHALL stay readable. Each Ticket SHALL record the revision it was estimated against. An edit made while resending SHALL change the status of the resent Ticket only. An assignee SHALL see when the Task has a newer revision than the one they estimated.

#### Scenario: Editing before anyone estimates, and not after
- **GIVEN** a Task whose Tickets are all waiting for estimate
- **WHEN** the Requester changes the title
- **THEN** it is saved and the history records it
- **AND WHEN** one assignee estimates and the Requester tries to edit again
- **THEN** it is refused
- Source: REQ-005 AC-6

#### Scenario: Resending with an edit makes a new revision and leaves other Tickets alone
- **GIVEN** a Task where Kob's Ticket is in progress and Khai's Ticket was rejected
- **WHEN** the Requester edits the details and resends Khai's Ticket
- **THEN** the Task is at revision 2, Khai's Ticket is waiting for estimate, Kob's Ticket is still in progress, Kob sees that a newer revision exists, and revision 1 can still be read in the history
- Source: REQ-005 AC-21

### Requirement: Estimating
The assignee SHALL estimate the time in whole hours and whole minutes, with minutes from 0 to 59, no maximum, and a total above zero. An estimate SHALL count as accepting the work, with no separate accept step. The assignee MAY instead reject the Ticket and SHALL give a reason.

#### Scenario: An estimate accepts the work; invalid estimates are refused
- **GIVEN** a Ticket waiting for estimate
- **WHEN** the assignee estimates 12 hours 30 minutes
- **THEN** the Ticket is waiting for the Requester to approve the time, with no separate accept step
- **AND WHEN** an assignee estimates 1.5 hours, 70 minutes, or 0 hours 0 minutes
- **THEN** it is refused
- Source: REQ-005 AC-7

#### Scenario: Rejecting needs a reason
- **GIVEN** a Ticket waiting for estimate
- **WHEN** the assignee rejects it without a reason
- **THEN** it is refused
- **AND WHEN** they reject it with a reason
- **THEN** the Ticket is rejected and the Requester sees the reason
- Source: REQ-005 AC-8

### Requirement: Requester approves the time
The Requester SHALL approve the estimated time or decline it. Declining SHALL put the Ticket on Hold. From Hold the assignee SHALL be able to send a new estimate, which waits for the Requester again.

#### Scenario: Declined time goes on Hold and comes back with a new estimate
- **GIVEN** a Ticket waiting for the Requester to approve the time
- **WHEN** the Requester declines
- **THEN** the Ticket is on Hold
- **AND WHEN** the assignee changes the estimate to 8 hours and sends it
- **THEN** it waits for the Requester to approve again
- Source: REQ-005 AC-9

### Requirement: Head approval
After the Requester approves the time, the assignee's head SHALL approve. Only the person who is the assignee's head at that moment, from the organisation chart, SHALL be able to decide. When the assignee heads a top-level team, any active executive SHALL be able to decide, and the first decision SHALL count. The head step SHALL be skipped only when the Requester is the assignee's direct head. When the Requester is a head further up, the assignee's direct head SHALL still approve. An approved Ticket SHALL wait to start.

#### Scenario: Only the assignee's head approves
- **GIVEN** a Requester in team A and an assignee in team B
- **WHEN** the Requester approves the time
- **THEN** the Ticket waits for head approval; the head of team B can approve it and the head of team A cannot
- Source: REQ-005 AC-10

#### Scenario: A direct head as Requester skips the head step
- **GIVEN** the head of team B opens a Task for a member of team B
- **WHEN** the member estimates and the head approves the time
- **THEN** the Ticket waits to start at once
- Source: REQ-005 AC-11, REQ-006 AC-2

#### Scenario: A head further up does not skip the direct head
- **GIVEN** the head of "Sales" opens a Task for a member of the sub-team "Sales North"
- **WHEN** the Requester approves the time
- **THEN** the Ticket still waits for the head of "Sales North" to approve
- Source: REQ-005 AC-12

#### Scenario: The first executive decides
- **GIVEN** the assignee heads a top-level team and the organisation has two executives
- **WHEN** one executive approves
- **THEN** the Ticket waits to start, and the other executive can no longer approve or decline it
- Source: REQ-005 AC-13

#### Scenario: After a move the new head approves
- **GIVEN** a Ticket waiting for head approval, and its assignee is moved from team B to team C
- **WHEN** the head of team B tries to approve
- **THEN** it is refused, and the head of team C can approve
- Source: REQ-005 AC-14

### Requirement: Rejection, send-back and resending
A head who declines SHALL send the Ticket back to the Requester. After a rejection or a send-back, the Requester SHALL be able to edit and resend, to change the assignee, or to cancel. A resent Ticket SHALL go back to waiting for estimate and SHALL need a new estimate. A Ticket given to a new assignee SHALL start again at waiting for estimate with that person.

#### Scenario: A sent-back Ticket is resent and needs a new estimate
- **GIVEN** a Ticket waiting for head approval
- **WHEN** the head declines
- **THEN** the Ticket is sent back
- **AND WHEN** the Requester edits and resends it
- **THEN** the Ticket is waiting for estimate and the assignee must estimate again
- Source: REQ-005 AC-15

#### Scenario: A rejected Ticket goes to a new assignee
- **GIVEN** a rejected Ticket
- **WHEN** the Requester changes the assignee to someone else
- **THEN** the Ticket is waiting for estimate with the new assignee
- Source: REQ-005 AC-16

### Requirement: Cancelling a Ticket
The Requester SHALL be able to cancel a Ticket at any step before it is done, including waiting to start, submitted, Recheck and waiting for transfer. Cancelling SHALL be recorded in the history.

#### Scenario: Cancelling at any step
- **GIVEN** a Ticket at any step before done
- **WHEN** the Requester cancels it
- **THEN** the Ticket is cancelled and the history records it
- Source: REQ-005 AC-17

#### Scenario: Cancelling the new steps
- **GIVEN** a Ticket waiting to start, submitted, in Recheck or waiting for transfer
- **WHEN** the Requester cancels it
- **THEN** it is cancelled
- Source: REQ-006 AC-15

### Requirement: Ticket statuses
A Ticket SHALL be in one of these statuses: waiting for estimate, rejected, waiting for the Requester to approve the time, Hold, waiting for head approval, sent back, waiting to start, in progress, submitted, Recheck, done, waiting for transfer, cancelled.

#### Scenario: Each step moves the Ticket to the named status
- **GIVEN** the steps in the scenarios of Estimating, Requester approves the time, Head approval, Rejection, send-back and resending, Starting work, Submitting work, Reviewing work, Recheck, Transferring a Ticket and Cancelling a Ticket
- **THEN** the Ticket shows the status each of them names
- Source: REQ-005 BR-21, REQ-006 BR-23

### Requirement: Task status
A Task SHALL show a single status, and each of its Tickets SHALL still show its own status. The first rule that matches SHALL decide the Task status:
1. cancelled, when every Ticket is cancelled
2. done, when the Requester has pressed Mark as Done
3. all work done, when every Ticket that is not cancelled is done
4. in progress, when any Ticket waits to start, is in progress, is submitted or is in Recheck
5. waiting for approval, when every Ticket that is neither cancelled nor done waits for the Requester or a head to approve
6. pending, in every other case

#### Scenario: The Task status follows its three Tickets
- **GIVEN** a Task with three Tickets
- **THEN** its status is:
  - in progress, when one Ticket is in progress and two wait for estimate
  - in progress, when one waits to start and two wait for estimate
  - waiting for approval, when all three wait for head approval, or two do and one is cancelled
  - pending, when one waits for head approval and another waits for estimate
  - cancelled, when all three are cancelled
- Source: REQ-005 AC-18

#### Scenario: Done, submitted and Recheck in the Task status
- **GIVEN** a Task with three Tickets
- **THEN** its status is:
  - in progress, when one is done, one submitted and one in Recheck
  - waiting for approval, when one is done and two wait for head approval
  - all work done, when two are done and one is cancelled
  - done, after the Requester presses Mark as Done
- Source: REQ-006 AC-14

### Requirement: Todo and Follow up
Each user SHALL have a Todo list of Tickets that wait for them:
- for the assignee: waiting for estimate, Hold, waiting to start, in progress, Recheck
- for the Requester: waiting for the Requester to approve the time, rejected, sent back, submitted
- for the assignee's current head: waiting for head approval
- for the person asked to take a Ticket: waiting for transfer

The Requester's Todo SHALL also hold each of their Tasks that shows all work done, to press Mark as Done.

Each user SHALL have a Follow up list of the Tickets they are involved in as Requester, assignee or a head who decided, when the Ticket is not in their Todo. A Ticket SHALL leave both lists when it is done or cancelled.

#### Scenario: A Ticket moves between Todo and Follow up as it goes
- **GIVEN** a Requester opens a Task for Kob, who is in another team
- **THEN** as the Ticket moves:
  - waiting for estimate: in Kob's Todo, in the Requester's Follow up
  - waiting for the Requester to approve the time: in the Requester's Todo, in Kob's Follow up
  - waiting for head approval: in the Todo of Kob's head, in the Follow up of the Requester and Kob
  - waiting to start and in progress: in Kob's Todo, in the Follow up of the Requester and the head
  - cancelled: in nobody's Todo or Follow up
- Source: REQ-005 AC-22

#### Scenario: Rejected, sent back and Hold are in the right Todo
- **GIVEN** a Ticket that is rejected or sent back
- **THEN** it is in the Requester's Todo
- **AND GIVEN** a Ticket on Hold
- **THEN** it is in the assignee's Todo
- Source: REQ-005 AC-23

#### Scenario: Submitted, Recheck, done and all work done
- **GIVEN** a Ticket that moves from start through submit, return, restart and accept
- **THEN** submitted is in the Requester's Todo and the assignee's Follow up
- **AND** Recheck is in the assignee's Todo and the Requester's Follow up
- **AND** done is in nobody's list
- **AND** the Task, now all work done, is in the Requester's Todo
- Source: REQ-006 AC-16

### Requirement: Who can open a Task
Only the people involved SHALL be able to open a Task:
- the Requester
- the assignees
- the heads who decided on one of its Tickets, and the head a Ticket is waiting for
- the person asked to take a Ticket, while the transfer waits

An assignee who was replaced, who transferred their Ticket, or whose Ticket was cancelled SHALL still be able to read the Task but SHALL NOT act on it. Everyone else in the organisation, including admins and project positions, SHALL NOT be able to open it.

#### Scenario: Others cannot open the Task; a replaced assignee can only read it
- **GIVEN** a Task with a Requester, the assignee Kob and Kob's head
- **WHEN** another employee of the same organisation, or an admin, opens that Task
- **THEN** it is refused
- **AND WHEN** the Requester changes the assignee from Kob to Khai
- **THEN** Kob can still open the Task but cannot act on it
- Source: REQ-005 AC-24

### Requirement: Task history
The system SHALL record every step of a Task and its Tickets, with who did it and when: who opened, edited, estimated, approved, declined, rejected, sent back, resent, changed the assignee, started, submitted (with the solution), accepted, returned (with the note), restarted, asked for, accepted, declined or cancelled a transfer, added Tickets, marked the Task done, or cancelled.

#### Scenario: Steps appear in the history
- **GIVEN** a Task whose title was edited and one of whose Tickets was cancelled
- **THEN** its history shows both steps with who did them and when
- Source: REQ-005 AC-6, AC-17

#### Scenario: The work steps appear with the solution and the note
- **GIVEN** a Ticket that was started, submitted, returned, restarted and accepted
- **THEN** the history shows every step with who and when, the solution and the note
- Source: REQ-006 AC-17

### Requirement: Isolation of Tasks
A user SHALL NOT be able to read or change Tasks or Tickets of another organisation.

#### Scenario: Another organisation cannot read a Task
- **GIVEN** a user in organisation B
- **WHEN** they ask for a Task of organisation A
- **THEN** it is refused and nothing of it is returned
- Source: REQ-005 AC-20

### Requirement: Starting work
An approved Ticket SHALL wait to start until its assignee presses Start. Starting SHALL make the Ticket in progress and SHALL record the start time. Every new start, after a Recheck or after a transfer, SHALL record a new start time; the Ticket SHALL show the latest one and the history SHALL keep every one.

#### Scenario: The assignee starts an approved Ticket
- **GIVEN** a head approves a Ticket
- **THEN** it waits to start
- **WHEN** the assignee presses Start
- **THEN** it is in progress and the start time is recorded
- Source: REQ-006 AC-1

### Requirement: Submitting work
The assignee SHALL be able to submit a Ticket that is in progress, with a solution of 1 to 500 characters of text. The Ticket SHALL then be submitted, and the Requester SHALL see the solution.

#### Scenario: A solution is required and at most 500 characters
- **GIVEN** a Ticket in progress
- **WHEN** the assignee submits without a solution, or with one of 501 characters
- **THEN** it is refused
- **AND WHEN** they submit with a solution
- **THEN** the Ticket is submitted and the Requester sees the solution
- Source: REQ-006 AC-3

### Requirement: Reviewing work
The Requester SHALL review a submitted Ticket. Accepting SHALL make it done and SHALL record the finish time as the moment of accepting. Returning SHALL need a note of 1 to 500 characters and SHALL make the Ticket Recheck; a Ticket MAY be returned any number of times. The Ticket SHALL show its start time, its finish time and the time between them.

#### Scenario: Accepting makes the Ticket done with its times
- **GIVEN** a submitted Ticket
- **WHEN** the Requester accepts it
- **THEN** it is done and shows its start time, its finish time and the time between them
- Source: REQ-006 AC-4

#### Scenario: Returning needs a note
- **GIVEN** a submitted Ticket
- **WHEN** the Requester returns it without a note
- **THEN** it is refused
- **AND WHEN** they return it with a note
- **THEN** it is Recheck and the assignee sees the note
- Source: REQ-006 AC-5

### Requirement: Recheck
From Recheck the assignee SHALL be able to restart, which SHALL make the Ticket in progress at once with the same estimate and no new approval, and SHALL count as a new start.

#### Scenario: Restarting after Recheck, more than once
- **GIVEN** a Ticket in Recheck
- **WHEN** the assignee restarts it
- **THEN** it is in progress at once, the estimate is unchanged and the start time is the moment of restarting
- **AND** it can be submitted and returned again, a second and a third time
- Source: REQ-006 AC-6

### Requirement: Done is final
A done Ticket SHALL NOT change any more. To change work that is done, the Requester SHALL add a new Ticket to the Task, which MAY go to the same person.

#### Scenario: A done Ticket stays done; a new Ticket goes to the same person
- **GIVEN** a done Ticket
- **THEN** the Requester can do nothing more with it
- **WHEN** the Requester adds a Ticket for the same assignee
- **THEN** a new Ticket waits for estimate
- Source: REQ-006 AC-7

### Requirement: Transferring a Ticket
The assignee SHALL be able to transfer a Ticket that waits for estimate, waits to start, is in progress or is in Recheck, to an active member of the same team. A team head belongs to the parent team and SHALL NOT count as the same team, and a member without a team SHALL NOT be able to transfer. The new person SHALL NOT already have a Ticket in that Task that is neither done nor cancelled. The Ticket SHALL wait for the transfer, and the current assignee SHALL keep it until the new person accepts.

When the new person accepts, the Ticket SHALL become theirs with the same estimate and no new approval by the head or the Requester. Its step SHALL then be:
- waiting for estimate stays waiting for estimate, and the new person estimates and goes through approval
- waiting to start or in progress becomes waiting to start, and the new person presses Start
- Recheck stays Recheck, and the new person sees the note

When the new person declines, or the assignee cancels the transfer, the Ticket SHALL go back to its step with the current assignee.

#### Scenario: A transfer to a teammate is accepted
- **GIVEN** Kob and Khai are in team B and Kob's Ticket is in progress
- **WHEN** Kob transfers it to Khai
- **THEN** it waits for the transfer and is still Kob's
- **WHEN** Khai accepts
- **THEN** it is Khai's and waits to start, with the same estimate and no head approval, and Kob can only read the Task
- **WHEN** Khai presses Start
- **THEN** the start time is Khai's
- Source: REQ-006 AC-8

#### Scenario: Waiting for estimate and Recheck keep their step after a transfer
- **GIVEN** Kob's Ticket waits for estimate
- **WHEN** Kob transfers it to Khai and Khai accepts
- **THEN** it still waits for estimate, now with Khai
- **AND GIVEN** Kob's Ticket is in Recheck
- **WHEN** it is transferred to Khai and Khai accepts
- **THEN** it is still Recheck and Khai sees the note
- Source: REQ-006 AC-9

#### Scenario: A transfer is declined or cancelled
- **GIVEN** a Ticket waiting for transfer from Kob to Khai
- **WHEN** Khai declines
- **THEN** it is Kob's again at its earlier step
- **AND WHEN** Kob asks again and then cancels the transfer
- **THEN** it is back at its earlier step as well
- Source: REQ-006 AC-10

#### Scenario: Only the same team, and not without a team
- **GIVEN** Kob is in team B
- **WHEN** Kob transfers to someone in team C, or to the head of team B
- **THEN** it is refused
- **AND WHEN** a member without a team transfers
- **THEN** it is refused
- Source: REQ-006 AC-11

#### Scenario: Only some steps can be transferred
- **GIVEN** a Ticket waiting for the Requester to approve the time, or submitted
- **WHEN** the assignee transfers it
- **THEN** it is refused
- **AND GIVEN** a Ticket waiting for estimate, waiting to start or in Recheck
- **THEN** it can be transferred
- Source: REQ-006 AC-12

### Requirement: Adding Tickets to a Task
The Requester SHALL be able to add Tickets to a Task that is neither done nor cancelled, in a project that is in development or active. Each new assignee SHALL be an active member, SHALL NOT be the Requester, and SHALL NOT already have a Ticket in that Task that is neither done nor cancelled. A new Ticket SHALL wait for estimate and go through the approvals like the first ones.

#### Scenario: Adding an assignee; not to a done Task or in a project on hold
- **GIVEN** a Task with Kob's Ticket
- **WHEN** the Requester adds Khai
- **THEN** the Task has a new Ticket for Khai waiting for estimate
- **AND WHEN** the Task is done, or its project is on hold
- **THEN** adding a Ticket is refused
- Source: REQ-006 AC-13

### Requirement: Mark as Done
When every Ticket that is not cancelled is done, the Task SHALL show all work done. Only the Requester SHALL be able to press Mark as Done, which SHALL make the Task done. A done Task SHALL NOT be reopened.

#### Scenario: Only the Requester marks a Task done, once
- **GIVEN** a Task whose Tickets are two done and one cancelled
- **THEN** it shows all work done
- **WHEN** an assignee tries Mark as Done
- **THEN** it is refused
- **WHEN** the Requester presses Mark as Done
- **THEN** the Task is done and cannot be reopened
- Source: REQ-006 AC-14

### Requirement: Reminding
The Requester SHALL be able to remind the assignee while a Ticket waits for estimate, and to remind the assignee's head while it waits for head approval. A reminder SHALL notify that person again. The same Ticket SHALL NOT be reminded again within 24 hours of its last reminder.

#### Scenario: Reminding the assignee, once a day
- **GIVEN** Kob's Ticket waits for estimate
- **WHEN** the Requester reminds Kob
- **THEN** Kob is notified
- **AND WHEN** the Requester reminds again within 24 hours
- **THEN** it is refused
- **AND GIVEN** the Ticket is in progress
- **THEN** there is no reminder for the assignee
- Source: REQ-008 AC-9

#### Scenario: Reminding the head
- **GIVEN** a Ticket waiting for head approval
- **WHEN** the Requester reminds
- **THEN** the assignee's head is notified
- Source: REQ-008 AC-10
