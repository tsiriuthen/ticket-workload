# notifications Specification

## Purpose
Web notifications for each member of an organisation (REQ-008): who is told when work reaches their step, is cancelled, is reminded or is due, and when their roles, project positions or invitations change; the bell with unread count, read and delete; live updates without reloading; and keeping notifications for 30 days. Invitations follow the account into every organisation; everything else stays in its own organisation.

## Requirements

### Requirement: Notification bell
Notifications SHALL appear in the web app only. A bell in the top bar SHALL show the number of unread notifications and SHALL open a list, newest first. Each notification SHALL say who did what on which Task and when, in the language the user chose. Opening one SHALL mark it read and SHALL go to its Task. A "read all" action SHALL mark every one read.

#### Scenario: A new assignment shows on the bell
- **GIVEN** a Requester opens a Task for Kob
- **WHEN** Kob opens the web app
- **THEN** the bell shows one new notification that the Requester assigned that Task to Kob, and opening it goes to the Task
- Source: REQ-008 AC-1

#### Scenario: Read all clears the count
- **GIVEN** Kob has three unread notifications
- **WHEN** Kob chooses read all
- **THEN** the bell shows no count
- Source: REQ-008 AC-7

### Requirement: Work reaching someone
When a Ticket reaches a step that is someone's turn, that person SHALL be notified. These are the steps of Todo:
- for the assignee: waiting for estimate, Hold, waiting to start, Recheck
- for the Requester: waiting to approve the time, rejected, sent back, submitted, and all work done on the Task
- for the assignee's current head: waiting for head approval, or every active executive when the assignee heads a top-level team
- for the person asked: waiting for transfer

The person who made the step SHALL NOT be notified of it.

#### Scenario: Estimate and approvals notify the next person
- **GIVEN** Kob estimates a Ticket
- **THEN** the Requester is notified that the time waits for approval
- **AND WHEN** the Requester approves the time
- **THEN** Kob's head is notified that the Ticket waits for approval
- Source: REQ-008 AC-2

#### Scenario: Submit and Recheck notify the other side
- **GIVEN** Kob submits a Ticket
- **THEN** the Requester is notified
- **AND WHEN** the Requester returns it as Recheck
- **THEN** Kob is notified
- Source: REQ-008 AC-3

#### Scenario: A transfer request notifies the person asked
- **GIVEN** Kob asks Khai to take a Ticket
- **THEN** Khai is notified that a transfer waits
- Source: REQ-008 AC-4

#### Scenario: No notification for one's own step
- **GIVEN** the head of team B opens a Task for a member and approves the time themself
- **THEN** the head is not notified that the Ticket waits for head approval
- Source: REQ-008 AC-6

### Requirement: Cancelled Tickets
The assignee SHALL be notified when their Ticket is cancelled, whether by the Requester or because the project was closed.

#### Scenario: Cancelled by the Requester or by closing the project
- **GIVEN** a Ticket of Kob that is not finished
- **WHEN** the Requester cancels it, or the project is closed
- **THEN** Kob is notified that the Ticket was cancelled
- Source: REQ-008 AC-5

### Requirement: Other events
A member SHALL be notified when their roles in the organisation change, and when they are set as or removed from a project owner, manager or senior. A person with an account SHALL be notified when an organisation invites them, and they SHALL see that notification whichever organisation they have chosen.

#### Scenario: Roles and positions
- **GIVEN** an admin changes Kob's roles, sets Kob as a Project Manager, or removes Kob from that position
- **THEN** Kob is notified each time
- Source: REQ-008 AC-12

#### Scenario: An invitation reaches an account in another organisation
- **GIVEN** Khai has an account and belongs to organisation A
- **WHEN** organisation B invites Khai
- **THEN** Khai sees the invitation on the bell while A is chosen
- Source: REQ-008 AC-13

### Requirement: Due dates
On the due date of a Task, at 08:00 Thailand time, the assignees of its unfinished Tickets SHALL be notified that the Task is due today. Thirty minutes before the due time, those whose Ticket is still not done SHALL be notified again. No reminder SHALL be sent after the due time, nor for a Task with no unfinished Ticket. Each reminder SHALL be sent once.

#### Scenario: Morning and thirty minutes before
- **GIVEN** a Task due today at 17:00 and Kob's Ticket is in progress
- **THEN** Kob is notified at 08:00 that the Task is due today, and again at 16:30
- **AND GIVEN** a Ticket of the same Task that is done
- **THEN** its assignee is not notified at 16:30
- Source: REQ-008 AC-14

### Requirement: Live updates
New notifications SHALL appear without reloading the page.

#### Scenario: The count rises while the page stays open
- **GIVEN** Kob has the web app open
- **WHEN** someone assigns work to Kob
- **THEN** the bell count rises without Kob reloading the page
- Source: REQ-008 AC-11

### Requirement: Keeping and deleting
Notifications SHALL be kept for 30 days from when they were made and then removed. A user SHALL be able to delete their own notifications.

#### Scenario: Old and deleted notifications are gone
- **GIVEN** a notification made 31 days ago
- **THEN** it is not in the list
- **AND WHEN** Kob deletes one of their notifications
- **THEN** it is gone from the list
- Source: REQ-008 AC-15

### Requirement: Isolation of notifications
A user SHALL see only their own notifications, of the chosen organisation, plus their invitations.

#### Scenario: Another organisation's notifications are not shown
- **GIVEN** a user in organisations A and B
- **WHEN** they choose B
- **THEN** they do not see the notifications of A
- Source: REQ-008 AC-8
