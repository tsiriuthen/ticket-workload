# trial Specification

## Purpose
Trial and package timing: each account gets one 90-day trial on its first organisation, the chosen package takes effect when the trial ends, later organisations start their package at once, and no payment details are collected while billing is simulated. Package contents and limits belong to REQ-011. Introduced by REQ-001.

## Requirements

### Requirement: Trial for the first organisation
Each account SHALL get one trial, on the first organisation it creates. The trial SHALL last 90 days from the day the organisation is created. During the trial the organisation uses the trial feature set defined by REQ-011; the package chosen at creation SHALL take effect on day 91. The organisation's status page SHALL show the days left and the package that takes effect on day 91.

#### Scenario: Trial status shows days left and the package for day 91
- **GIVEN** an organisation created 10 days ago with a trial
- **WHEN** its admin opens the status page
- **THEN** it shows 80 days left in the trial and the package that takes effect on day 91
- Source: REQ-001 AC-16

### Requirement: Changing package during the trial
During the trial, an admin SHALL be able to choose a different package. The trial length SHALL NOT change, and the new package SHALL take effect on day 91.

#### Scenario: Changing package during trial keeps the trial and moves the start to day 91
- **GIVEN** an organisation in trial
- **WHEN** the admin chooses another package and confirms
- **THEN** the days left are unchanged and the new package is the one that takes effect on day 91
- Source: REQ-001 AC-17

### Requirement: Organisations after the trial is used
An account that has already used its trial SHALL still be able to create organisations. Those organisations SHALL have no trial, and the chosen package SHALL take effect at once, with simulated billing.

#### Scenario: Second organisation has no trial and its package starts at once
- **GIVEN** a user whose first organisation used the trial
- **WHEN** they create a second organisation and choose a package
- **THEN** the organisation is created with no trial and the chosen package in effect immediately
- **AND** no payment details are asked for at any step
- Source: REQ-001 AC-13

### Requirement: Package selection
The package page SHALL list the packages defined by REQ-011 and SHALL NOT ask for or store payment details at any step. Until REQ-011 is signed, a sample package list is used for development and testing.

#### Scenario: Package page never asks for payment details
- **GIVEN** the package page during organisation creation or during the trial
- **WHEN** the user chooses a package and confirms
- **THEN** no step asks for card, bank or other payment details
- Source: REQ-001 BR-19
