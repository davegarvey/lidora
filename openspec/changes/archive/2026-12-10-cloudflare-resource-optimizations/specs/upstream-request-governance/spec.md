## MODIFIED Requirements

### Requirement: Learn refresh cadence from newly observed items

The browser refresh scheduler SHALL calculate learned cadence using only newly observed items and elapsed time, never snapshot size or item age alone. Refreshes after the learned interval that observe zero new items (including `304`) MAY lengthen the interval up to `24h`, returning toward `60m` when new items arrive.

#### Scenario: Large unchanged snapshot does not accelerate polling

- **WHEN** a feed returns many items that are already stored
- **THEN** the scheduler SHALL treat the refresh as having observed no new items
- **AND** the learned interval SHALL NOT be shortened because of the snapshot size

#### Scenario: Quiet feed backs off gradually

- **WHEN** a previously fetched feed returns `304` or zero new items after its learned interval has elapsed
- **THEN** its learned interval SHALL lengthen up to the configured maximum interval (`24h`)
- **AND** when a later refresh observes new items, the interval SHALL return toward the default (`60m`) or shorten if high-volume

#### Scenario: New entries are measured across observations

- **WHEN** a successful refresh discovers new item IDs
- **THEN** cadence learning SHALL use those newly discovered IDs and the elapsed time since the prior successful observation
- **AND** the next automatic refresh SHALL not occur before the configured minimum interval

### Requirement: Govern every Lidora upstream request by origin

Every upstream HTTP request initiated by Lidora through feed, article, image, discovery, and MCP functionality SHALL use the same origin-scoped request policy. The policy key SHALL consist of the normalized scheme, hostname, and effective port, independent of path and query. Every redirect destination SHALL pass through the policy for its destination origin.

#### Scenario: Shared origin budget, coalescing and queue bound
- **WHEN** upstream requests compete for slots
- **THEN** the policy SHALL enforce a configured minimum spacing between request starts and a bounded in-flight request limit within each runtime isolate, and share `419`/`429` cooldowns across isolates when D1 is available
- **AND** Concurrent requests for the same complete URL SHALL be coalesced where their request semantics match
- **AND** If a request cannot obtain a slot within the configured queue bound, Lidora SHALL return a local `429` response with `Retry-After` and SHALL not contact the upstream origin.

#### Scenario: Different feed paths share one origin budget

- **WHEN** requests target different paths or query strings on the same origin
- **THEN** all requests SHALL consume the same origin request budget
- **AND** the budget SHALL not be reset by changing the feed URL path or query

#### Scenario: Redirect reaches another origin

- **WHEN** an upstream response redirects to a different origin
- **THEN** the redirect destination request SHALL acquire a slot from that destination origin's policy

#### Scenario: Origin queue is full

- **WHEN** an upstream request cannot obtain an origin slot within the configured queue bound
- **THEN** Lidora SHALL return a local `429` response with `Retry-After` and request-source diagnostics
- **AND** Lidora SHALL not send that request upstream
