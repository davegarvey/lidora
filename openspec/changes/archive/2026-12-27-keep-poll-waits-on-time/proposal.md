## Why

Polling runs start every 10 minutes, but a feed's next poll is timed from the moment it was polled, slightly after its run started. A wait that is a multiple of 10 minutes therefore often comes due just after the run it was meant for and is delayed until the next one. A 30-minute wait can become 40. This was seen in production: a feed due at 22:30:40 missed the run at 22:30:39.

## What Changes

- Make a feed due one minute before its chosen wait ends, so that it is ready when the intended run starts.
- Leave upstream freshness hints, retry delays and failure back-off exact.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `server-feed-polling`: waits chosen from the posting rate allow for the time between a run starting and a feed being polled.

## Impact

- `server/feed-poller.ts` and its tests. No migration, client, API or dependency changes.
