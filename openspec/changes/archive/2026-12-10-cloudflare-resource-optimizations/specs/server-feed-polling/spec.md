## MODIFIED Requirements

### Requirement: Bounded, scheduled polling through the shared fetch path

Each run SHALL fetch at most `FEED_POLL_BATCH` URLs (default 50) by due time, leasing them for 30 minutes, grouped by host (one host at a time, 4 concurrent). Fetches SHALL use `/feed` validation, cache, cooldowns, and validators. New-item polls SHALL reset `unchanged_streak` (30m); consecutive unchanged polls SHALL back off exponentially up to 12 hours (`30m`–`12h`), honoring upstream freshness hints and retry delays.

#### Scenario: Polling outcome determines the next attempt
- **WHEN** a leased feed is fetched or target validation fails
- **THEN** after a poll that inserts new items the URL SHALL be due again in 30 minutes (or longer when upstream freshness hints or retry delays require it)
- **AND** After an upstream failure it SHALL be due after the larger of the response's `Retry-After` and an exponential backoff starting at 30 minutes, capped at 24 hours
- **AND** When the failure was produced locally by the request governor, an origin cooldown or a recorded URL cooldown, the URL SHALL be due at the indicated retry time (at least one minute later) and its failure count SHALL NOT increase
- **AND** A URL that fails target validation SHALL be due again in 24 hours.

#### Scenario: Unchanged feed
- **WHEN** a poll receives `304`
- **THEN** no items SHALL be written
- **AND** the URL's unchanged streak SHALL increment and its next poll SHALL follow the adaptive backoff schedule (30 minutes up to 12 hours), honoring any larger upstream freshness hint or retry delay

#### Scenario: Rate-limited feed
- **WHEN** a poll receives `429` with `Retry-After: 7200` from the upstream
- **THEN** the URL SHALL NOT be polled again for two hours

#### Scenario: Shared cooldown
- **WHEN** a URL cooldown recorded by an earlier request is still active
- **THEN** the poll SHALL NOT contact the upstream
- **AND** the URL's failure count SHALL be unchanged

#### Scenario: Many feeds on one host
- **WHEN** a run selects eight feeds on the same host
- **THEN** it SHALL fetch them one after another and record each result

#### Scenario: Run interrupted
- **WHEN** a polling run selects a URL and stops before recording the result
- **THEN** the URL SHALL NOT be due again for 30 minutes

#### Scenario: Cached copy is fresh
- **WHEN** a browser fetched the URL through `/feed` five minutes before the poll
- **THEN** the poll SHALL be served from the shared cache without an upstream request

### Requirement: Unchanged feed bodies are not reparsed
After storing the items from a `200` poll response, the poller SHALL record a SHA-256 hash of the response body for that URL. When a later `200` response body has the same hash, the poller SHALL NOT parse it or write items, SHALL record the response's validators, and SHALL count the poll as unchanged. A body that fails to parse SHALL NOT replace the recorded hash. When a changed body parses, the poller SHALL insert only GUIDs not already stored for that URL.

#### Scenario: Feed without validators is unchanged
- **WHEN** a feed without `ETag` or `Last-Modified` returns the same body as its previous successful poll
- **THEN** the poll SHALL NOT parse the body or write items
- **AND** the URL's unchanged streak SHALL increment and its next poll SHALL follow the adaptive backoff schedule

#### Scenario: Feed body changes
- **WHEN** a feed returns a body whose hash differs from the recorded hash
- **THEN** the poll SHALL parse the body, store only new GUIDs, and record the new hash
- **AND** if one or more new items were inserted, the unchanged streak SHALL reset so the next poll is scheduled in 30 minutes (or any larger freshness hint)

### Requirement: Browsers defer automatic refreshes to server polling

The client SHALL record `covered` from the latest items pull in memory for 45 minutes. Synced clients SHALL complete startup sync before starting automatic refreshes so coverage suppresses redundant `/feed` fetches on boot. Automatic refreshes SHALL skip covered previously fetched feeds; manual and first fetches SHALL always run.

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

## ADDED Requirements

### Requirement: Combined sync bundle pull

When `/sync/capabilities` advertises `bundle: true`, regular client sync pulls MAY use `GET /sync/bundle` to retrieve feeds, flags, statistics, read markers, and the first page of polled items in a single authenticated request instead of issuing separate requests to `/sync/pull`, `/sync/items`, and `/sync/stats/pull`. If the returned items page has `more: true`, the client SHALL continue paginating via `/sync/items`.

#### Scenario: Regular pull uses combined bundle
- **WHEN** a synced client runs a regular pull against a server reporting `bundle: true`
- **THEN** it SHALL fetch feeds, flags, stats, and the initial items page from `GET /sync/bundle` in one request
- **AND** it SHALL apply the same sync, item, coverage, and statistics updates as separate pulls
