# projects Specification

## Purpose
Projects are shared by the whole organisation, and every Task is opened in one (REQ-005). Executives and admins create them with a name, a start date and a Project Owner; codes are generated from the organisation code and the start-date year when none is typed. Each project has one owner and any number of managers and seniors (information only), moves through the statuses in development, active, on hold and closed, is archived instead of deleted, and keeps a history of every step. Every member sees every project; other organisations see none. Introduced by REQ-004.

## Requirements

### Requirement: Creating a project
Active executives and admins SHALL be able to create a project with a name, a start date and a Project Owner (all required) and, optionally, a description and a project code. A new project SHALL start in the status "in development". Other members SHALL NOT be able to create projects. The system SHALL record who created the project and when.

#### Scenario: Executive creates a project; it starts in development with a generated code
- **GIVEN** an executive of organisation A, whose organisation code is ABC
- **WHEN** they create the project "ระบบคลังสินค้า" with a start date in 2026 and a Project Owner, without a code, and it is the first project of A starting in 2026
- **THEN** the project is in A's project list with the status "in development" and the code ABC-2026-0001
- Source: REQ-004 AC-1

#### Scenario: An admin can create a project; an employee cannot
- **GIVEN** an admin and a member who is only an employee
- **WHEN** each creates a project
- **THEN** the admin's project is created and the employee's request is refused
- Source: REQ-004 AC-2

#### Scenario: Name, start date and owner are required
- **WHEN** someone creates a project without a name, a start date or a Project Owner
- **THEN** the project is not created and they are told which field is missing
- Source: REQ-004 AC-3

### Requirement: Project names and codes
Within an organisation, no two projects SHALL have the same name or the same code. Spaces at the start and end of a name SHALL be removed before it is saved or compared; inside the name, names that differ only in letter case or in spacing are different names. Projects of different organisations MAY share a name or a code. The project code MAY be changed later to a value no other project of the organisation uses. Name and code SHALL be checked both when a project is created and when it is edited.

#### Scenario: Name and code are unique within the organisation
- **GIVEN** organisation A has the project "ระบบคลังสินค้า" with the code ABC-WH
- **WHEN** someone creates or edits another project of A to the name "ระบบคลังสินค้า" or the code ABC-WH
- **THEN** it is refused and they are told whether the name or the code is taken
- **AND WHEN** the name is "ระบบ คลังสินค้า" (with a space)
- **THEN** it is accepted
- **AND WHEN** organisation B creates a project named "ระบบคลังสินค้า"
- **THEN** it is created
- Source: REQ-004 AC-4

#### Scenario: The project code can be changed to an unused value
- **GIVEN** a project with a code
- **WHEN** someone allowed to edit details changes the code to a value no other project of the organisation uses
- **THEN** it is saved
- Source: REQ-004 AC-5

### Requirement: Generated project codes
When a project is created without a code, the system SHALL generate one as the organisation code, a hyphen, the four-digit calendar year of the project's start date, a hyphen and a four-digit number: for example ABC-2026-0001. The number SHALL count from 1 for each combination of organisation code and year, so it restarts at 1 in a new year and after the organisation code changes. Codes already given SHALL NOT change when the organisation code or the start date changes later.

#### Scenario: Generated codes restart after the organisation code changes; old codes stay
- **GIVEN** organisation A, code ABC, has the projects ABC-2026-0001 and ABC-2026-0002
- **WHEN** a project starting in 2026 is created without a code
- **THEN** its code is ABC-2026-0003
- **AND WHEN** an admin changes the organisation code to XYZ and another project starting in 2026 is created without a code
- **THEN** its code is XYZ-2026-0001, and the earlier projects keep their codes
- Source: REQ-004 AC-14

#### Scenario: The year in the generated code comes from the start date
- **GIVEN** organisation A, code ABC, has one project starting in 2026
- **WHEN** a project with a start date in 2027 is created without a code
- **THEN** its code is ABC-2027-0001
- Source: REQ-004 AC-16

### Requirement: Editing project details
The member who created the project, its Project Owner and admins SHALL be able to edit the name, description, start date and code. Other members, including executives who did not create the project and Project Managers, SHALL NOT.

#### Scenario: Creator, owner and admin edit details; other executives and managers cannot
- **GIVEN** a project created by executive X with Y as Project Owner
- **WHEN** X, Y and an admin each change the description
- **THEN** all three changes are saved
- **AND WHEN** another executive or a Project Manager of the project tries
- **THEN** it is refused
- Source: REQ-004 AC-6

### Requirement: Project positions
A project SHALL have exactly one Project Owner while the owner is active, and MAY have any number of Project Managers and Project Seniors. Every person in a position SHALL be an active member of the organisation. The member who created the project, its Project Owner and admins SHALL be able to set and change the positions. Positions SHALL NOT give any extra rights over work in the project; the only rights they give are the project rights in this specification.

#### Scenario: One owner; many managers and seniors
- **GIVEN** a project with a Project Owner
- **WHEN** someone allowed to change positions tries to add a second Project Owner
- **THEN** it is refused
- **AND WHEN** they add several Project Managers and several Project Seniors
- **THEN** all are saved
- Source: REQ-004 AC-7

### Requirement: Inactive members leave positions
When a member is made inactive, they SHALL leave every position in every project of the organisation. A project whose Project Owner left this way SHALL have no owner and SHALL show a warning until a new owner is set. The member who created the project, its Project Owner and admins SHALL be able to set the replacement.

#### Scenario: An inactive owner is removed and the project shows a warning until a new owner is set
- **GIVEN** Z is the Project Owner of a project
- **WHEN** an admin makes Z inactive
- **THEN** the project has no owner and shows a warning
- **AND WHEN** a new owner is set
- **THEN** the warning disappears
- Source: REQ-004 AC-9

### Requirement: Seeing projects
Every active member of the organisation SHALL see every project of the organisation that is not archived, with its status, Project Owner, Project Managers and Project Seniors.

#### Scenario: Every member sees all non-archived projects
- **GIVEN** an ordinary employee of organisation A
- **WHEN** they open the projects page
- **THEN** they see every project of A that is not archived, with its status, owner, managers and seniors
- Source: REQ-004 AC-8

### Requirement: Project statuses
A project SHALL be in one of four statuses: in development, active, on hold, closed. The Project Owner, Project Managers, admins and executives SHALL be able to change the status: Publish makes it active, Hold puts it on hold, Close closes it, each from any status, and Reopen returns a closed project to in development. Every change SHALL be recorded in the project's history.

#### Scenario: A manager changes the status and the history records it
- **GIVEN** a project in development
- **WHEN** one of its Project Managers puts it on hold
- **THEN** its status is on hold and the history records who changed it, from which status to which, and when
- **AND WHEN** an ordinary employee tries to change the status
- **THEN** it is refused
- Source: REQ-004 AC-10

#### Scenario: Reopening a closed project sets it in development
- **GIVEN** a closed project
- **WHEN** someone allowed to change the status reopens it
- **THEN** its status is in development
- Source: REQ-004 AC-11

#### Scenario: Publish, Hold, Close and Reopen move between statuses
- **GIVEN** a project on hold
- **WHEN** a Project Manager presses Publish
- **THEN** it is active
- **AND WHEN** they press Close
- **THEN** it is closed
- **AND WHEN** they reopen it
- **THEN** it is in development, and each step is in the history
- Source: REQ-004 AC-17

### Requirement: Archiving projects
Projects SHALL NOT be deleted. The Project Owner, Project Managers, admins and executives SHALL be able to archive a closed project and to restore an archived one. Archived projects SHALL appear in a separate archive list instead of the project list.

#### Scenario: Only closed projects can be archived; archived projects move to the archive list and can be restored
- **GIVEN** an active project
- **WHEN** someone tries to archive it
- **THEN** it is refused
- **AND WHEN** it is closed and then archived
- **THEN** it moves from the project list to the archive list
- **AND WHEN** it is restored
- **THEN** it is back in the project list
- Source: REQ-004 AC-12

### Requirement: Project history
Each project SHALL keep a history of every step: who created it, edited it, changed its status or positions, archived or restored it, and when. Members who see the project SHALL see its history.

#### Scenario: Status changes appear in the history
- **GIVEN** a project whose status was changed twice
- **WHEN** a member opens its details
- **THEN** the history lists both changes with who made them and when
- Source: REQ-004 BR-18

### Requirement: Isolation of projects
Projects, their positions and their history SHALL be visible and changeable only within their organisation.

#### Scenario: Another organisation's projects cannot be read
- **GIVEN** a member of organisation B
- **WHEN** they request or change a project of organisation A
- **THEN** the request is refused and nothing of A is returned
- Source: REQ-004 AC-13

### Requirement: Closing a project with open Tasks
A Task is open when it is neither done (marked done by its Requester) nor cancelled. When someone closes a project that has open Tasks, the system SHALL warn them first. When they confirm, every Ticket of that project that is neither done nor cancelled SHALL be cancelled, done Tickets SHALL stay done, and each Task's history SHALL record that it was cancelled because the project was closed.

#### Scenario: Closing warns first, then cancels open Tickets
- **GIVEN** a project with one open Task
- **WHEN** someone allowed to change the status closes it
- **THEN** the system warns them first
- **AND WHEN** they confirm
- **THEN** every open Ticket of that Task is cancelled and the Task's history records that it was cancelled because the project was closed
- Source: REQ-005 AC-19

#### Scenario: Done Tickets stay done when the project closes
- **GIVEN** a project with a Task whose Tickets are one done and one in progress
- **WHEN** the project is closed
- **THEN** the one in progress is cancelled and the done one stays done
- Source: REQ-006 AC-18
