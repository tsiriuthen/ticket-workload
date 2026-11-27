## ADDED Requirements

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
