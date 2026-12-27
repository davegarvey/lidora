## MODIFIED Requirements

### Requirement: Scheduler callback triggers UI refresh
The scheduler SHALL notify after a refresh cycle processes at least one stale feed, and early once its river-scope tier finishes. For active users the client SHALL reconcile feed/item data through the shared update coordinator, publishing only when the library-updates policy permits, otherwise preparing pending results. Idle users SHALL retain stored changes for permitted catch-up. Cycle activity SHALL include its reconciliation.

#### Scenario: Scheduler fetches new RSS items while user is active
- **WHEN** background feed processing completes while the user is active
- **THEN** the client SHALL reconcile the affected data
- **AND** a non-empty list with automatic arrivals off SHALL retain its displayed membership/order and offer Show

#### Scenario: Scheduler fetches new items while user is idle
- **WHEN** background feed processing completes while the user is idle
- **THEN** immediate UI reconciliation SHALL be deferred until permitted catch-up
- **AND** received items SHALL remain persisted

#### Scenario: Scheduler tick with no stale feeds
- **WHEN** the scheduler processes no stale feeds
- **THEN** it SHALL NOT trigger a redundant list reload

#### Scenario: River-scope tier finishes before remaining feeds
- **WHEN** the prioritised river-scope feeds of a background cycle have been processed while other feeds are still pending
- **THEN** the client SHALL reconcile the affected data without waiting for the remaining feeds
- **AND** presentation SHALL still follow the library-updates policy

## ADDED Requirements

### Requirement: Reconcile stored articles during a cycle
While an automatic refresh cycle is running, the client SHALL reconcile articles stored since the last reconciliation without waiting for pending feeds. Each such reconciliation SHALL start no sooner than 1 second after the previous one finished. Presentation SHALL follow the library-updates policy.

#### Scenario: Slow feed with All selected
- **WHEN** one feed of an automatic cycle is still pending and other feeds have stored new articles
- **THEN** the client SHALL reconcile the stored articles without waiting for the pending feed

#### Scenario: Cycle stores nothing
- **WHEN** no feed in the cycle has stored a new article
- **THEN** no reconciliation for new articles SHALL run during the cycle
