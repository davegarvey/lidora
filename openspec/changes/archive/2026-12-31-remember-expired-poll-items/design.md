## Context

Maintenance deletes entries by the time they were first seen. A poll of a changed body then compares its GUIDs only with those still stored, so expired entries look new.

## Decisions

### Keep GUIDs rather than filter by date

Skipping entries published more than 7 days ago needs no storage, but it loses new entries that carry an old date and cannot handle undated ones. Those would never reach a device whose feeds the server covers. A separate table holds only the feed URL and GUID, so queries that read entries need no extra condition.

### Discard GUIDs the feed no longer lists

Each changed body that has entries removes the kept GUIDs it does not list, so the table stays close to the size of the feeds themselves. A body with no entries leaves them in place, since it is more likely a fault than a real change.

### Keep nothing for unfollowed URLs

GUIDs and URLs of private feeds can be sensitive, so kept GUIDs are removed with the registry row, and entries that expire afterwards leave none behind.

## Risks and trade-offs

- An entry that leaves a feed and later returns is stored once more, as now.
- Entries that expired before this change have no kept GUID, so those still listed are stored one last time.
- A newly added device still loads a feed's older entries through its own first fetch, which this does not affect.

## Migration

`0006_expired_items.sql` adds an empty table. It runs before the Worker deploys, and the previous Worker ignores it.
