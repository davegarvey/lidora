## MODIFIED Requirements

### Requirement: Browsers defer automatic refreshes to server polling

The client SHALL record `covered` from the latest items pull in memory for 45 minutes. Synced clients SHALL complete startup sync before starting automatic refreshes so coverage suppresses redundant `/feed` fetches on boot. Scheduled refreshes SHALL skip covered previously fetched feeds; manual and first fetches SHALL always run. Refreshes caused by the reader arriving SHALL skip a covered feed only if it was last checked within the past hour.

#### Scenario: Covered feed becomes due
- **WHEN** a previously fetched feed reaches its automatic refresh time
- **AND** the latest items pull, received 10 minutes ago, lists it as covered
- **THEN** the scheduler SHALL NOT request `/feed` for it

#### Scenario: Startup sync runs before automatic feed refresh
- **WHEN** a synced browser boots with a stored sync key
- **THEN** it SHALL complete startup sync before the automatic refresh scheduler evaluates previously fetched feeds

#### Scenario: Coverage lapses
- **WHEN** no items pull has succeeded for more than 45 minutes
- **THEN** the scheduler SHALL refresh due feeds as if no coverage had been reported

#### Scenario: Feed not covered
- **WHEN** a due feed is absent from the latest `covered` list
- **THEN** the scheduler SHALL refresh it automatically as before

#### Scenario: Manual refresh of a covered feed
- **WHEN** the user refreshes a covered feed manually
- **THEN** the client SHALL fetch it through `/feed`

#### Scenario: Server without item sync
- **WHEN** `/sync/capabilities` does not report `items: true`
- **THEN** no feed SHALL be treated as covered

#### Scenario: Reader arrives with an old server poll
- **WHEN** the reader launches or returns to the app and a covered feed was last checked 3 hours ago
- **THEN** the client SHALL request `/feed` for it

#### Scenario: Reader arrives soon after a check
- **WHEN** the reader launches or returns to the app and a covered feed was last checked 20 minutes ago
- **THEN** the client SHALL NOT request `/feed` for it
