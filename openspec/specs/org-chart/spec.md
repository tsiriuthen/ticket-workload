# org-chart Specification

## Purpose
The structure of an organisation and who reports to whom: teams in any number of levels, each with exactly one head chosen when the team is created; a head is an ordinary member of the parent team (or of no team at the top level, reporting to the executives); members without a team report to whoever invited or reactivated them; admins and executives manage teams, heads and team membership; every member has working hours per day (1 to 24, default 8); and every member can see the whole chart of their organisation. Introduced by REQ-003.

## Requirements

### Requirement: Teams
An organisation SHALL have any number of teams, and a team SHALL be able to contain sub-teams to any depth. Only active admins and executives SHALL create, rename, move and delete teams. Every team SHALL have a head, chosen when the team is created. A team SHALL be deleted only when it has no members and no sub-teams. A team SHALL NOT be moved under itself or under one of its own sub-teams.

#### Scenario: Admin or executive creates a team and a sub-team, each with a head
- **GIVEN** an admin or an executive
- **WHEN** they create the team "Sales" with Somchai as head, then the team "Sales North" under "Sales" with Somying as head
- **THEN** the chart shows "Sales North" one level under "Sales"
- Source: REQ-003 AC-1

#### Scenario: Employees cannot create teams; a team needs a head
- **WHEN** a member who is neither admin nor executive tries to create a team
- **THEN** the request is refused
- **AND WHEN** an admin tries to create a team without a head
- **THEN** the request is refused
- Source: REQ-003 AC-2

#### Scenario: A team with members or sub-teams cannot be deleted
- **GIVEN** "Sales North" still has members or sub-teams
- **WHEN** an admin deletes it
- **THEN** the request is refused with a message to move them out first
- **AND WHEN** the team is empty
- **THEN** it can be deleted
- Source: REQ-003 AC-3

### Requirement: Team heads
A team SHALL have exactly one head and a person SHALL head at most one team. Active admins and executives SHALL set or change a team's head. A head SHALL be an ordinary member of the parent team, or of no team when the team is top-level. When the chosen head is in another team, they SHALL be moved to the parent team automatically. When a head is replaced, the previous head SHALL stay an ordinary member of the parent team.

#### Scenario: A new head from another team moves to the parent team automatically
- **GIVEN** Somying is a member of "Sales South"
- **WHEN** she is made head of "Sales North" (under "Sales")
- **THEN** she is moved to "Sales" and becomes the head of everyone in "Sales North"
- Source: REQ-003 AC-4

#### Scenario: A person can head only one team
- **GIVEN** Somying already heads "Sales North"
- **WHEN** she is made head of another team
- **THEN** the request is refused
- Source: REQ-003 AC-5

#### Scenario: Changing the head keeps the old head in the parent team
- **GIVEN** Somying heads "Sales North"
- **WHEN** Sompong is made its head
- **THEN** Sompong is the head, and Somying stays an ordinary member of "Sales"
- Source: REQ-003 AC-6

### Requirement: Who reports to whom
The system SHALL determine each active member's head:
- a member of a team reports to that team's head
- a team head reports to the head of the parent team
- the head of a top-level team reports to every active executive, any of whom counts as their head
- a member without a team reports to the person who invited them, or who last made them active

When a member without a team is placed in a team, their head SHALL become that team's head.

#### Scenario: The head of a top-level team has no team and reports to the executives
- **GIVEN** Somchai heads the top-level team "Sales" and Somying heads "Sales North" under it
- **THEN** Somchai belongs to no team and every active executive counts as his head, and Somying's head is Somchai
- Source: REQ-003 AC-7

#### Scenario: A member without a team reports to the inviter until placed in a team
- **GIVEN** an admin invites Somsri without a team and she accepts
- **THEN** she has no team and her head is that admin
- **AND WHEN** the admin places her in "Sales North"
- **THEN** her head is Somying
- Source: REQ-003 AC-9

### Requirement: Team membership
A member SHALL belong to at most one team. Active admins and executives SHALL move a member to another team or out of any team. Work the member already has in progress SHALL keep its state when they move.

#### Scenario: Moving a member to another team changes their head
- **GIVEN** Somsri is in "Sales North"
- **WHEN** an admin moves her to "Sales South"
- **THEN** she is only in "Sales South" and her head is the head of "Sales South"
- Source: REQ-003 AC-10

### Requirement: Heads stay until replaced
A team head SHALL NOT be made inactive, or moved to a team other than the parent team, until another person has been made head of that team.

#### Scenario: A head cannot be made inactive or moved before a new head is set
- **GIVEN** Somying heads "Sales North"
- **WHEN** someone makes her inactive or moves her to another team before a new head is set
- **THEN** the request is refused
- **AND WHEN** Sompong has been made head
- **THEN** she can be made inactive or moved
- Source: REQ-003 AC-8

### Requirement: Inactive members leave their team
A member made inactive SHALL leave their team. When made active again they SHALL have no team until an admin or executive places them, and meanwhile SHALL report to the person who made them active.

#### Scenario: An inactive member leaves the team; when reactivated, they report to the reactivator
- **GIVEN** Somsri is in "Sales North"
- **WHEN** she is made inactive
- **THEN** she is no longer in "Sales North"
- **AND WHEN** an executive makes her active again
- **THEN** she has no team and her head is that executive
- Source: REQ-003 AC-12

### Requirement: Working hours per day
Each member SHALL have working hours per day, an integer from 1 to 24, which is 8 when they join. Only active admins and executives SHALL change it.

#### Scenario: Hours per day: default 8, integers 1 to 24, set by admins and executives
- **GIVEN** Somsri has just joined
- **THEN** her hours per day are 8
- **AND WHEN** an admin sets them to 6
- **THEN** they are 6
- **AND WHEN** someone enters 7.5, 0 or 25, or an employee tries to change them
- **THEN** the request is refused
- Source: REQ-003 AC-13

### Requirement: Chart for everyone
Every active member SHALL see the whole chart of the chosen organisation: every team, its head and its members, and the members without a team with their head.

#### Scenario: Every member sees the whole chart
- **GIVEN** an ordinary employee
- **WHEN** they open the chart
- **THEN** they see every team, its head and its members in the organisation
- Source: REQ-003 AC-14

### Requirement: Isolation of the chart
Teams and the chart SHALL be visible only within their organisation.

#### Scenario: Another organisation's teams cannot be read
- **GIVEN** a member of organisation B
- **WHEN** they request the teams of organisation A
- **THEN** the request is refused and nothing of A is returned
- Source: REQ-003 AC-15
