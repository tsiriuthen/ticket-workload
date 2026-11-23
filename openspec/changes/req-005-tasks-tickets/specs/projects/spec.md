## ADDED Requirements

### Requirement: Closing a project with open Tasks
A Task is open when its status is neither done nor cancelled. When someone closes a project that has open Tasks, the system SHALL warn them first. When they confirm, every Ticket of that project that is not done or cancelled SHALL be cancelled, and each Task's history SHALL record that it was cancelled because the project was closed.

#### Scenario: Closing warns first, then cancels open Tickets
- **GIVEN** a project with one open Task
- **WHEN** someone allowed to change the status closes it
- **THEN** the system warns them first
- **AND WHEN** they confirm
- **THEN** every open Ticket of that Task is cancelled and the Task's history records that it was cancelled because the project was closed
- Source: REQ-005 AC-19
