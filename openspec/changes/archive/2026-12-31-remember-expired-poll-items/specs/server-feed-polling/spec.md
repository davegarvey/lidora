## MODIFIED Requirements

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
