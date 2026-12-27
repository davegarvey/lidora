## ADDED Requirements

### Requirement: Estimate each feed's posting rate

The server SHALL keep, per polled URL, a decaying average of new posts per day with a time constant of 14 days, and SHALL shorten the wait in proportion to the square root of that rate. The first parsed body SHALL set the estimate from its entries' dates; when no entry has a date the estimate SHALL be one post per day. Later polls SHALL update it from the new posts they find without reading stored entries.

#### Scenario: Expired entries are stored again
- **WHEN** a poll stores an entry published more than 7 days earlier
- **THEN** the entry SHALL NOT count as a new post or reset the unchanged streak

#### Scenario: Undated entries
- **WHEN** a poll stores several entries without usable dates
- **THEN** together they SHALL count as one new post

#### Scenario: Feed stops posting
- **WHEN** a busy feed publishes nothing for two months
- **THEN** its wait SHALL have lengthened to 6 hours

### Requirement: Wait between successful polls follows the posting rate

The wait after a successful poll SHALL be between 30 minutes and 6 hours. It SHALL be the shorter of a wait based on the feed's estimated posts per day and a limit that starts after a poll finds a new post, at 90 minutes or at 30 minutes when the estimate is at least 12 posts per day, and doubles with each poll that finds none. Upstream freshness hints and retry delays MAY lengthen a wait, up to 24 hours.

#### Scenario: Quiet feed
- **WHEN** a feed that posts once a month has been unchanged for several polls
- **THEN** it SHALL be polled at least every 6 hours unless a failure, retry delay or upstream freshness hint requires longer

#### Scenario: Quiet feed starts posting
- **WHEN** a poll of that feed finds a new post
- **THEN** the next poll SHALL be due in 90 minutes
- **AND** later waits SHALL lengthen to 3 and then 6 hours while no further post appears

#### Scenario: Busy feed
- **WHEN** a feed posts 80 times a day
- **THEN** its wait SHALL be 30 minutes after a poll that finds a post
- **AND** its wait SHALL NOT exceed an hour while it keeps that rate

## MODIFIED Requirements

### Requirement: Bounded, scheduled polling through the shared fetch path

Each run SHALL fetch at most `FEED_POLL_BATCH` URLs (default 50) by due time, leasing them for 30 minutes, grouped by host (one host at a time, 4 concurrent). Fetches SHALL use `/feed` validation, cache, cooldowns, and validators.

#### Scenario: Polling outcome determines the next attempt
- **WHEN** a leased feed is fetched or target validation fails
- **THEN** after a poll that finds a new post the URL SHALL be due again within 90 minutes (or longer when upstream freshness hints or retry delays require it)
- **AND** After an upstream failure it SHALL be due after the larger of the response's `Retry-After` and an exponential backoff starting at 30 minutes, capped at 24 hours
- **AND** When the failure was produced locally by the request governor, an origin cooldown or a recorded URL cooldown, the URL SHALL be due at the indicated retry time (at least one minute later) and its failure count SHALL NOT increase
- **AND** A URL that fails target validation SHALL be due again in 24 hours.

#### Scenario: Unchanged feed
- **WHEN** a poll receives `304`
- **THEN** no items SHALL be written
- **AND** the URL's unchanged streak SHALL increment and its next poll SHALL follow the posting-rate schedule, honoring any larger upstream freshness hint or retry delay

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
- **AND** the URL's unchanged streak SHALL increment and its next poll SHALL follow the posting-rate schedule

#### Scenario: Feed body changes
- **WHEN** a feed returns a body whose hash differs from the recorded hash
- **THEN** the poll SHALL parse the body, store only new GUIDs, and record the new hash
- **AND** if the body holds a new post, the unchanged streak SHALL reset
