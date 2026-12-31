# server-feed-polling Specification

## Purpose

This capability lets a Workers deployment poll the feeds that active synced accounts follow, retain new entries for seven days in a separate poll database, and deliver them to devices through sync, so that items published while no device is open are not lost.

## Requirements

### Requirement: Polling is opt-in per deployment
The Worker SHALL poll feeds and serve item sync only when its `FEED_POLLING` variable is `"true"` and a poll database is bound as `POLL_DB`. Node and Bun SHALL poll only when `LIDORA_DATA_DIR` is configured and `FEED_POLLING=true`, using the separate local poll database. Polling state and items SHALL be stored in the poll database, not the sync database. `/sync/capabilities` SHALL report `items: true` only when polling is enabled and the poll database is available.

#### Scenario: Polling disabled
- **WHEN** `FEED_POLLING` is unset
- **THEN** the scheduled handler SHALL NOT fetch any feed
- **AND** `/sync/capabilities` SHALL NOT report `items: true`
- **AND** `GET /sync/items` SHALL return `404`

#### Scenario: Poll database missing
- **WHEN** `FEED_POLLING` is `"true"` and no `POLL_DB` binding exists
- **THEN** polling and item sync SHALL be disabled

#### Scenario: Polling on Node or Bun
- **WHEN** Node or Bun starts with `LIDORA_DATA_DIR` configured and `FEED_POLLING=true`
- **THEN** it SHALL use `sift-poll.sqlite` separately from `sift-sync.sqlite`
- **AND** it SHALL check for due feeds every 10 minutes
- **AND** `/sync/capabilities` SHALL report `items: true`

### Requirement: Registry of URLs to poll

The poll database SHALL hold a registry of feed URLs to poll. When `/sync/push` receives a feed with `deleted: 0` and a URL, and the account's live feed count is at most 500, the server SHALL add the URL to the registry. A failure to register SHALL NOT fail the push. `/sync/pull` SHALL record the account's activity time at most once per hour.

#### Scenario: Daily maintenance rebuilds the polling registry
- **WHEN** a polling run starts more than 24 hours after the last maintenance pass
- **THEN** when more than 24 hours have passed since the last maintenance pass, a polling run SHALL perform maintenance instead of polling. Maintenance SHALL rebuild the registry from the live subscriptions of accounts that are not rotated and have pulled within the previous 14 days, taking at most 500 feeds per account ordered by feed ID; it SHALL add missing URLs, remove URLs no longer wanted and delete items first seen more than 7 days earlier. Maintenance SHALL read accounts in pages so that its cost does not depend on a single large query.

#### Scenario: New subscription
- **WHEN** an active account pushes a new feed
- **THEN** its URL SHALL be due for polling immediately

#### Scenario: Shared subscription
- **WHEN** three active accounts subscribe to the same URL
- **THEN** the registry SHALL contain the URL once
- **AND** a polling run SHALL fetch it at most once

#### Scenario: Inactive account
- **WHEN** the only account subscribing to a URL last pulled 20 days ago
- **THEN** the next maintenance pass SHALL remove the URL from the registry

#### Scenario: Unsubscribed feed
- **WHEN** the last account following a URL unsubscribes
- **THEN** the next maintenance pass SHALL remove the URL from the registry

#### Scenario: Account above the cap
- **WHEN** an account follows 520 feeds
- **THEN** maintenance SHALL register only the 500 with the lowest feed IDs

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

### Requirement: Poll database storage guard

Each run SHALL read the poll database size. When it exceeds `POLL_DB_MAX_BYTES` (default 8 GiB), the run SHALL NOT fetch any feed and SHALL log that storage is full. Maintenance SHALL continue.

#### Scenario: Database full
- **WHEN** the poll database is larger than `POLL_DB_MAX_BYTES`
- **THEN** the run SHALL make no upstream request

### Requirement: Retain new items per feed URL for seven days

The server SHALL parse polled bodies with the client's feed parser and insert each entry, up to 100 per body, keyed by feed URL and guid, without updating existing rows. Items first seen more than 7 days earlier SHALL be deleted by maintenance. For a URL still in the registry, maintenance SHALL keep the feed URL and guid of each deleted item, and polls SHALL NOT store that guid again while the feed continues to list it.

#### Scenario: Stored fields and body limit
- **WHEN** polling inserts a new entry
- **THEN** each row SHALL carry an increasing insertion sequence, title, link, author, published time (null when unusable), excerpt, thumbnail URL, feed HTML when its UTF-8 size is at most 64 KiB (otherwise null), and first-seen time
- **AND** Rows SHALL NOT contain a sync key.

#### Scenario: Entry already stored
- **WHEN** a poll parses an entry whose guid is already stored for the URL
- **THEN** the stored row and its sequence SHALL be unchanged

#### Scenario: Large feed HTML
- **WHEN** an entry's feed HTML exceeds 64 KiB
- **THEN** the item SHALL be stored without HTML

#### Scenario: Expired entry is still listed
- **WHEN** maintenance has deleted an item and a later changed body still lists its guid
- **THEN** the poll SHALL NOT store the item again

#### Scenario: Expired entry leaves the feed
- **WHEN** a changed body with entries no longer lists an expired guid
- **THEN** the server SHALL discard the kept guid

#### Scenario: Expired entries of an unfollowed URL
- **WHEN** a URL leaves the registry
- **THEN** the server SHALL discard its kept guids and SHALL NOT keep any for its remaining items

### Requirement: Paginated items pull

`GET /sync/items?after=<seq>` SHALL accept the same credentials as `/sync/pull`, apply its own per-key rate limit and send `Cache-Control: no-store`. It SHALL return up to 200 items with a sequence greater than `after` that belong to the caller's live subscriptions (limited to the 500 with the lowest feed IDs), each with the caller's `feed_id` and without the feed URL, ordered by sequence, together with `cursor` and `more`.

#### Scenario: Page boundaries and cursor
- **WHEN** the server returns a page of items
- **THEN** when the page is full, `cursor` SHALL be the last returned sequence and `more` SHALL be true
- **AND** Otherwise `cursor` SHALL be the highest sequence that existed when the request started and `more` SHALL be false
- **AND** An item SHALL appear once per page even when the caller has several live feed rows with its URL.

#### Scenario: Final page reports feeds with current polling coverage
- **WHEN** the server returns an items page
- **THEN** when `more` is false, the response SHALL include `covered`: one entry per feed ID among those same subscriptions whose URL the server is polling successfully, with `feed_id`, `polled_at` (the time the last poll outcome was recorded) and `next_poll_at`
- **AND** A feed SHALL be covered only when its polling state has no consecutive failures, its last status is `200` or `304`, and its next poll is no more than 60 minutes overdue
- **AND** Responses with `more` true SHALL NOT include `covered`.

#### Scenario: Items for other accounts' feeds
- **WHEN** new items exist only for feeds the caller does not subscribe to
- **THEN** the response SHALL contain no items
- **AND** `cursor` SHALL advance past them

#### Scenario: Invalid cursor
- **WHEN** `after` is negative or not a number
- **THEN** the server SHALL return `400`

#### Scenario: Successfully polled feed is covered
- **WHEN** the caller subscribes to a feed whose last poll returned `304` with no failures and whose next poll is in the future
- **THEN** the final page SHALL list that feed ID in `covered` with its poll times

#### Scenario: Failing or stalled feed is not covered
- **WHEN** a subscribed feed's last poll failed, was deferred, returned `410`, has never been polled, or is more than 60 minutes overdue
- **THEN** `covered` SHALL NOT list that feed ID

### Requirement: Clients fill gaps from server items

When the server reports `items: true`, the client SHALL pull item pages after each successful sync pull and after first-time setup, until `more` is false or 50 pages have been read, and SHALL persist the cursor locally. The cursor SHALL be cleared whenever the sync cursor is cleared. The client SHALL insert only items it does not already store, for feeds it has locally, preserving synced read and starred flags.

#### Scenario: Apply a pulled page to the library
- **WHEN** the client processes polled items
- **THEN** when the server's published time is null the item SHALL use the server's first-seen time and be marked as date fallback
- **AND** The client SHALL queue feed statistics for affected feeds and refresh the visible lists when items were inserted.

#### Scenario: Failed item pull resumes later
- **WHEN** an item pull fails
- **THEN** the sync pull or first-time setup SHALL continue, and the next item pull SHALL resume from the stored cursor

#### Scenario: Item missed while offline
- **WHEN** a feed published an item and dropped it from its body while no device was open
- **AND** the server polled the feed in between
- **THEN** the next sync pull on any device SHALL insert that item

#### Scenario: Browser copy already present
- **WHEN** a server item has the same ID as a locally stored item
- **THEN** the local item SHALL be unchanged

#### Scenario: Item already read on another device
- **WHEN** a server item arrives for which a synced read flag exists
- **THEN** the inserted item SHALL be read

#### Scenario: Item pull fails during first-time setup
- **WHEN** `/sync/items` returns `500` while a device enables sync
- **THEN** sync SHALL remain enabled
- **AND** the next sync pull SHALL request items again

#### Scenario: Server without item sync
- **WHEN** `/sync/capabilities` does not report `items: true`
- **THEN** the client SHALL NOT request `/sync/items`

### Requirement: Account deletion removes unshared polling state

When polling is enabled and an account is deleted through `DELETE /sync/account`, the server SHALL, after deleting the account, remove from the poll database every URL the account subscribed to (live or tombstoned) that no other live subscription in the sync database references, together with its `polled_feeds` row and its `polled_items` and `expired_items` rows. A URL that another account still subscribes to SHALL keep its registry row and items.

#### Scenario: Maintenance handles deferred polling cleanup
- **WHEN** immediate polling cleanup fails or daily retention deletes the account
- **THEN** failure of immediate polling cleanup SHALL leave the account deletion successful
- **AND** daily maintenance SHALL remove URLs that have lost coverage, using the registry rules for non-rotated accounts that pulled within 14 days
- **AND** items for URLs removed by maintenance SHALL expire after 7 days
- **AND** daily account retention SHALL rely on this maintenance path without running immediate polling cleanup

#### Scenario: Feeds only the deleted account followed
- **WHEN** an account that was the only subscriber to a URL, including a private-feed URL with an embedded token, is deleted
- **THEN** the URL's `polled_feeds`, `polled_items` and `expired_items` rows SHALL be deleted immediately

#### Scenario: Shared subscription
- **WHEN** an account is deleted and another account still has a live feed with the same URL
- **THEN** the registry row and items for that URL SHALL remain

#### Scenario: Other account's tombstone
- **WHEN** the only other row for a URL is a tombstoned feed of another account
- **THEN** the URL SHALL be removed with the deleted account's

#### Scenario: Immediate removal fails
- **WHEN** the poll database cannot be updated during an account deletion
- **THEN** the deletion SHALL still return `204`
- **AND** the next maintenance pass SHALL remove the URLs that no remaining account wants

#### Scenario: Poll database not bound
- **WHEN** polling is disabled for the deployment
- **THEN** account deletion SHALL NOT touch any poll database

### Requirement: Unchanged feed bodies are not reparsed
After storing the items from a `200` poll response, the poller SHALL record a SHA-256 hash of the response body for that URL. When a later `200` response body has the same hash, the poller SHALL NOT parse it or write items, SHALL record the response's validators, and SHALL count the poll as unchanged. A body that fails to parse SHALL NOT replace the recorded hash. When a changed body parses, the poller SHALL insert only GUIDs neither stored nor kept as expired for that URL.

#### Scenario: Feed without validators is unchanged
- **WHEN** a feed without `ETag` or `Last-Modified` returns the same body as its previous successful poll
- **THEN** the poll SHALL NOT parse the body or write items
- **AND** the URL's unchanged streak SHALL increment and its next poll SHALL follow the posting-rate schedule

#### Scenario: Feed body changes
- **WHEN** a feed returns a body whose hash differs from the recorded hash
- **THEN** the poll SHALL parse the body, store only new GUIDs, and record the new hash
- **AND** if the body holds a new post, the unchanged streak SHALL reset

### Requirement: Migrate confirmed permanent feed redirects

When two independent polls of a feed URL follow 301 or 308 responses to the same validated final URL, the server SHALL update live synced subscriptions that still reference the old URL, preserving their feed IDs and using the normal server timestamp for the URL field. It SHALL migrate the poll registry and retained items and expired GUIDs to the new URL without duplicating items. Cache hits SHALL NOT count as independent observations. Temporary redirects SHALL NOT change subscriptions.

#### Scenario: A permanent destination is confirmed
- **WHEN** two independent polls of one URL confirm the same 301 or 308 destination
- **THEN** all live synced subscriptions still using the old URL SHALL be updated
- **AND** the polling registry and retained items and expired GUIDs SHALL use the destination URL

#### Scenario: User changes a URL before redirect confirmation
- **WHEN** a subscription no longer references the old URL by the time the second redirect is confirmed
- **THEN** the server SHALL leave that subscription unchanged

### Requirement: Stop polling feeds removed with HTTP 410

When a poll receives HTTP 410 from the upstream feed, it SHALL record the status and stop scheduling that URL for automatic polling. Daily registry maintenance SHALL NOT reactivate an existing URL marked removed.

#### Scenario: Poll receives 410
- **WHEN** an upstream feed returns HTTP 410
- **THEN** the poller SHALL record status 410
- **AND** SHALL NOT automatically request that URL again

#### Scenario: Maintenance sees a removed feed
- **WHEN** a live subscription still references a URL previously marked 410
- **THEN** maintenance SHALL leave the URL stopped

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

### Requirement: Covered feeds record server poll times

When coverage arrives, the client SHALL set a covered, previously fetched feed's last-fetched and source-fetched times to `polled_at` when that is later than its last-fetched time, and its next-check time to `next_poll_at`. It SHALL NOT change the feed's validators or learned interval.

#### Scenario: Feed editor after server polls
- **WHEN** the server polled a covered feed 5 minutes ago and the browser last fetched it 2 hours ago
- **THEN** the feed SHALL report it was updated 5 minutes ago

#### Scenario: Never-fetched feed listed as covered
- **WHEN** a feed with no local fetch appears in `covered`
- **THEN** its last-fetched time SHALL remain unset so that its first fetch still runs

### Requirement: Scheduled sync pulls while active

While the page is visible and the user is not idle, each scheduler tick SHALL run a sync pull if the last successful pull was at least 15 minutes earlier, and SHALL complete it before choosing which feeds to refresh. Devices without a sync key SHALL make no sync request.

#### Scenario: Long-open active window
- **WHEN** a synced window stays visible and in use for an hour
- **THEN** the client SHALL pull at least every 15 minutes and insert server-polled items without fetching covered feeds

#### Scenario: Local-only device
- **WHEN** no sync key is stored
- **THEN** scheduler ticks SHALL NOT request any `/sync/` route

### Requirement: Combined sync bundle pull

When `/sync/capabilities` advertises `bundle: true`, regular client sync pulls MAY use `GET /sync/bundle` to retrieve feeds, flags, statistics, read markers, and the first page of polled items in a single authenticated request instead of issuing separate requests to `/sync/pull`, `/sync/items`, and `/sync/stats/pull`. If the returned items page has `more: true`, the client SHALL continue paginating via `/sync/items`.

#### Scenario: Regular pull uses combined bundle
- **WHEN** a synced client runs a regular pull against a server reporting `bundle: true`
- **THEN** it SHALL fetch feeds, flags, stats, and the initial items page from `GET /sync/bundle` in one request
- **AND** it SHALL apply the same sync, item, coverage, and statistics updates as separate pulls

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

### Requirement: Posting-rate waits allow for run timing

After a successful poll the server SHALL make the URL due one minute before its posting-rate wait ends, so that the time between a run starting and the URL being polled does not delay it by a further run. Upstream freshness hints, retry delays and failure back-off SHALL NOT be shortened.

#### Scenario: Wait is a multiple of the run interval
- **WHEN** a URL with a 30-minute wait is polled one second after its run started
- **THEN** it SHALL be due when the run 30 minutes later starts

#### Scenario: Publisher freshness is longer than the wait
- **WHEN** a feed's freshness period ends after its posting-rate wait
- **THEN** the URL SHALL NOT be due before that period ends
