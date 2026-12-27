## MODIFIED Requirements

### Requirement: Stagger automatic refreshes

The scheduler SHALL distribute scheduled feed refreshes over time using a stable per-feed jitter while the app stays open. Jitter SHALL NOT cause a feed to be refreshed before its learned interval has elapsed. A feed that has never been fetched and has no pending retry SHALL be due immediately, without jitter.

#### Scenario: Several feeds become due together

- **WHEN** multiple feeds reach their learned refresh time together while the app stays open
- **THEN** their automatic requests SHALL be spread across the configured jitter window
- **AND** each feed SHALL remain no earlier than its learned interval

#### Scenario: Feed never fetched

- **WHEN** the scheduler evaluates a feed with no last-fetched time and no pending retry
- **THEN** the feed SHALL be due at once, regardless of its jitter

## ADDED Requirements

### Requirement: Refresh due feeds on arrival

A refresh caused by the reader arriving (launch, return to the page, idle catch-up or reconnection) SHALL fetch every feed whose learned interval has elapsed without waiting for jitter, using the normal fetch concurrency limit. Overlapping arrival refreshes SHALL NOT fetch a feed twice.

#### Scenario: Launch with overdue feeds
- **WHEN** the app launches with feeds whose learned interval has elapsed
- **THEN** they SHALL start refreshing at once, no more than four at a time
- **AND** feeds whose learned interval has not elapsed SHALL NOT be fetched

### Requirement: Retry soon when the Lidora server is unreachable

Automatic refreshes SHALL NOT start while the browser reports that it is offline. When a feed request cannot reach the Lidora server, the client SHALL retry after 1 minute, doubling on repeated failures up to the existing ceiling, without jitter. Failures reported by the server SHALL keep their existing backoff.

#### Scenario: Device wakes before its network is ready
- **WHEN** an automatic refresh would start while the browser is offline
- **THEN** no feed SHALL be requested or marked as failed

#### Scenario: Request does not reach the server
- **WHEN** a feed request is rejected by the network
- **THEN** the feed's first retry SHALL be due 1 minute later
