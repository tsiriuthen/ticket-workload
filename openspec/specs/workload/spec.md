# workload Specification

## Purpose
Shows how much work each person carries so nobody is assigned beyond what they can do. A person's workload is the full estimate of their Tickets in progress, submitted or in Recheck, against their working hours per day. They are overloaded above one working day and nearly overloaded above 80% of it, and a Ticket is over its estimate when it has run longer than estimated. People choosing assignees are warned but not blocked. Heads see their teams on a dashboard, everyone can open a member page with that person's work, and each project page shows its people and Tasks. Introduced by REQ-007.

## Requirements

### Requirement: Workload of a person
A person's workload SHALL be the total estimated hours of the Tickets they are assignee of that are in progress, submitted or in Recheck, using each full estimate. Tickets waiting for approval, waiting to start or waiting for transfer SHALL NOT count. Their days of work SHALL be the workload divided by their working hours per day, shown with one decimal.

#### Scenario: In progress and Recheck count; waiting to start does not
- **GIVEN** Kob works 8 hours a day and has Tickets in progress of 16 hours, in Recheck of 8 hours, and waiting to start of 4 hours
- **THEN** Kob's workload is 24 hours and 3.0 days of work, and Kob is overloaded
- Source: REQ-007 AC-1

#### Scenario: Submitted counts; done does not
- **GIVEN** Khai works 4 hours a day and has a submitted Ticket of 6 hours and a done Ticket of 10 hours
- **THEN** Khai's days of work are 1.5
- Source: REQ-007 AC-2

### Requirement: Overload levels
A person SHALL be overloaded when their workload is more than their working hours of one day, and nearly overloaded when it is more than 80% of one day. Otherwise they SHALL have room. Inactive members SHALL NOT be counted.

#### Scenario: Room, nearly overloaded and overloaded
- **GIVEN** Khai works 8 hours a day
- **THEN** with a workload of 6 hours Khai has room, with 7 hours Khai is nearly overloaded, and with 9 hours Khai is overloaded
- Source: REQ-007 AC-8

### Requirement: Ticket over its estimate
A Ticket that is in progress, submitted or in Recheck SHALL be over its estimate when the clock time since its latest start is longer than its estimate. A done Ticket SHALL be over its estimate when the time from its latest start to done is longer than its estimate.

#### Scenario: A Ticket started longer ago than its estimate
- **GIVEN** a Ticket estimated at 2 hours, started 3 hours ago and still in progress
- **THEN** it is marked over its estimate
- **AND GIVEN** a Ticket estimated at 4 hours, started 1 hour ago
- **THEN** it is not marked
- Source: REQ-007 AC-12

### Requirement: Warning when choosing people
When someone chooses assignees, the system SHALL warn them about every chosen person who is overloaded or nearly overloaded, with that person's days of work. This SHALL apply when opening a Task, adding assignees, changing the assignee and transferring. The warning SHALL NOT block the choice.

#### Scenario: Warned but not blocked
- **GIVEN** Kob is overloaded and Khai is nearly overloaded
- **WHEN** a Requester chooses Kob and Khai as assignees while opening a Task
- **THEN** the system warns that Kob is overloaded and Khai is nearly overloaded, with their days of work, and the Task can still be opened
- Source: REQ-007 AC-9

### Requirement: Team dashboard
A dashboard SHALL show, for each person the viewer may see, the name, team, days of work, working hours per day and level. A head SHALL see the members of their team and of every team under it. Executives and admins SHALL see every active member. An employee SHALL see themself. Inactive members SHALL NOT appear. The figures SHALL be as of the moment of viewing, in the web only.

#### Scenario: A head sees their team and the teams under it
- **GIVEN** the head of "Sales", which has the sub-team "Sales North"
- **WHEN** they open the dashboard
- **THEN** they see the people of both teams and nobody of other teams
- Source: REQ-007 AC-3

#### Scenario: Executives and admins see everyone; an employee sees themself
- **GIVEN** an executive or an admin
- **WHEN** they open the dashboard
- **THEN** they see every active member
- **AND WHEN** an employee opens it
- **THEN** they see only themself
- Source: REQ-007 AC-4

#### Scenario: Inactive members are not on the dashboard
- **GIVEN** Khom was made inactive
- **THEN** Khom is not on the dashboard
- Source: REQ-007 AC-5

#### Scenario: Overloaded and with room
- **GIVEN** Kob is overloaded and Khai has room
- **WHEN** their head opens the dashboard
- **THEN** Kob shows as overloaded with his days of work, and Khai shows as having room
- Source: REQ-007 BR-10

### Requirement: Member page
Each member SHALL have a page of their own, which every active member can open. It SHALL show:
- contact, roles, team and working hours per day
- current workload, with hours, days of work and level
- the Tickets not yet finished
- the done Tickets, with the estimate against the actual time

Editing a member SHALL happen on this page, with the same rights as before.

#### Scenario: An admin edits on the member page
- **GIVEN** an admin on the members page
- **WHEN** they open a member by name
- **THEN** the member page opens and the admin can change the working hours per day there
- Source: REQ-007 AC-6

#### Scenario: An employee sees a colleague's page without editing
- **GIVEN** an employee
- **WHEN** they open a colleague's member page
- **THEN** they see the colleague's workload and no edit actions
- Source: REQ-007 AC-10

#### Scenario: Done Tickets show the estimate against the actual time
- **GIVEN** Kob has one Ticket in progress, and one done Ticket estimated at 4 hours that took 6 hours
- **WHEN** someone opens Kob's member page
- **THEN** they see Kob's contact, roles, team, hours per day, current workload, the Ticket in progress, and the done Ticket with 4 hours estimated against 6 hours actual
- Source: REQ-007 AC-13

### Requirement: Project dashboard
The project page SHALL show the people who have Tickets not yet finished in that project, each with their hours in this project and their overall days of work and level. It SHALL also show the number of the project's Tasks in each Task status. Everyone who can see the project SHALL see this.

#### Scenario: People and Tasks of a project
- **GIVEN** a project with unfinished Tickets of Kob and Khai
- **WHEN** someone opens the project page
- **THEN** they see Kob and Khai with their hours in this project and overall days of work, and the number of Tasks in each status
- Source: REQ-007 AC-11

### Requirement: Isolation of workload
A user SHALL NOT see the workload of members of another organisation.

#### Scenario: Another organisation is not on the dashboard
- **GIVEN** a user in organisation B
- **WHEN** they open the dashboard
- **THEN** nobody of organisation A is on it
- Source: REQ-007 AC-7
