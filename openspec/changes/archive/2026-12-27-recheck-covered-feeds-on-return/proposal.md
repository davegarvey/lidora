## Why

Synced browsers skip feeds that the server polls. Since `2026-12-10-cloudflare-resource-optimizations`, the server polls a quiet feed as rarely as every 12 hours, so a reader returning to the app can miss a new article for that long.

## What Changes

- When the reader arrives (launch, return, idle catch-up or reconnection), the browser also fetches covered feeds last checked more than an hour ago, by either the server or this browser.
- Scheduled refreshes while the app stays open still skip covered feeds.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `server-feed-polling`: covered feeds may be fetched on arrival.

## Impact

- `src/feeds/scheduler.ts`, its tests and the README. The server is unchanged.
- Adds at most one `/feed` request per covered feed per device per hour, and only when the reader arrives.
