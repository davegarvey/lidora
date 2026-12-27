# river-refresh-priority Specification

## Purpose

Orders automatic background feed refreshes around the reader's current scope so visible content is fetched and reconciled first, without changing refresh frequency, fetch concurrency or presentation policy.

## Requirements

### Requirement: River scope is refreshed first
Automatic background refreshes SHALL process stale feeds in tiered order: the current river scope first, then remaining feeds matching any active tags, then all other subscriptions. Within a tier, feeds SHALL be fetched in descending order of time since the last check divided by learned interval, with never-fetched feeds first. Refresh eligibility, learned cadence, error backoff and server-polling coverage SHALL be unchanged.

#### Scenario: Single feed selected
- **WHEN** a background refresh is due and a single feed is selected
- **THEN** that feed SHALL be fetched in the first tier
- **AND** all other stale feeds SHALL follow in later tiers

#### Scenario: Tags selected without a feed
- **WHEN** one or more tags are active and no feed is selected
- **THEN** all feeds matching any active tag SHALL form the first tier
- **AND** all other stale feeds SHALL form the last tier

#### Scenario: Feed selected within tags
- **WHEN** a feed matching the active tags is selected
- **THEN** that feed SHALL be the first tier
- **AND** the other tag-matching feeds SHALL form the second tier
- **AND** all remaining feeds SHALL form the last tier

#### Scenario: Launch or foreground return with restored selection
- **WHEN** an automatic refresh runs on app launch or return to the foreground with a restored feed or tag selection
- **THEN** the restored river scope SHALL be fetched first

#### Scenario: No selection
- **WHEN** no feed or tag is selected
- **THEN** all stale feeds SHALL form one tier
- **AND** a feed that posts often SHALL be fetched before a quiet feed last checked at the same time

#### Scenario: Selection resolves to no feeds
- **WHEN** the current selection resolves to an empty river scope
- **THEN** the first tier SHALL be skipped
- **AND** the remaining tiers SHALL proceed normally

### Requirement: River scope reconciles before the cycle ends
Once the river-scope tier of an automatic refresh has been processed, the client SHALL reconcile feed and item data without waiting for the remaining tiers. Presentation SHALL continue to follow the library-updates policy, and the normal end-of-cycle reconciliation SHALL still occur.

#### Scenario: River tier finishes while other feeds are pending
- **WHEN** the river-scope tier finishes while other feeds are still refreshing
- **THEN** the client SHALL reconcile the affected data early
- **AND** a non-empty list with automatic arrivals off SHALL retain its displayed membership and order and offer Show

#### Scenario: Prioritised feed fails
- **WHEN** a first-tier feed fails or times out
- **THEN** the remaining feeds SHALL still be refreshed
- **AND** the failure SHALL follow the existing per-feed error handling and backoff

### Requirement: Selection changes promote pending feeds
When the reader changes the selection during an automatic refresh, pending feeds SHALL be reordered so the newly visible scope is fetched ahead of unrelated pending feeds. In-flight fetches SHALL NOT be cancelled and no feed SHALL be fetched twice concurrently.

#### Scenario: Switch to a pending feed
- **WHEN** the reader selects a feed whose refresh has not started
- **THEN** that feed SHALL be promoted ahead of unrelated pending feeds

#### Scenario: Switch within the same tag context
- **WHEN** the reader moves between feeds matching the same active tags
- **THEN** the previously selected feed SHALL remain ahead of feeds outside the tag context

#### Scenario: Newly selected feed is already in flight
- **WHEN** the newly selected feed is already being fetched
- **THEN** the in-flight request SHALL continue
- **AND** no duplicate request SHALL start

#### Scenario: Repeated selection changes
- **WHEN** the selection changes repeatedly during one cycle
- **THEN** each feed SHALL still be fetched at most once per cycle
- **AND** pending feeds SHALL NOT be starved indefinitely
