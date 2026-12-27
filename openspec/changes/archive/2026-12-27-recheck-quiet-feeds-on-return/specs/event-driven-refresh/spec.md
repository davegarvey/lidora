## MODIFIED Requirements

### Requirement: Reconcile stored articles during a cycle
While an automatic refresh cycle is running, the client SHALL reconcile articles stored since the last reconciliation without waiting for pending feeds. The first SHALL start no sooner than 250 milliseconds after the cycle starts, and each later one no sooner than 1 second after the previous one finished. Presentation SHALL follow the library-updates policy.

#### Scenario: Slow feed with All selected
- **WHEN** one feed of an automatic cycle is still pending and other feeds have stored new articles
- **THEN** the client SHALL reconcile the stored articles without waiting for the pending feed

#### Scenario: First articles of a cycle
- **WHEN** a feed stores new articles soon after the cycle starts and other feeds are pending
- **THEN** the client SHALL reconcile them about 250 milliseconds after the cycle started, not after 1 second

#### Scenario: Cycle stores nothing
- **WHEN** no feed in the cycle has stored a new article
- **THEN** no reconciliation for new articles SHALL run during the cycle
