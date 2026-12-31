## Why

The server deletes polled entries after 7 days. Many feeds list entries for much longer, so the next changed body stores the deleted ones again, sends them to devices that already hold them, and repeats the cycle every week. Of the 1,534 entries stored in the 3.5 days after v2.19.1, 798 were already more than 7 days old and carried 84% of the stored article text. That count includes the back-catalogues of any newly added feeds.

## What Changes

- Keep the feed URL and GUID of each expired entry, and do not store it again while the feed lists it.
- Discard a kept GUID when the feed drops the entry, and all of a URL's kept GUIDs when nobody follows it.
- Carry kept GUIDs across a confirmed permanent redirect.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `server-feed-polling`: expired entries are not stored again while their feed lists them.

## Impact

- `server/feed-poller.ts`, `server/poll-registry.ts` and poll migration `0006_expired_items.sql`.
- No client, API or dependency changes.
