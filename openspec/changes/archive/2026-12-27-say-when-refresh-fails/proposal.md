# Proposal

## Why

A refresh that fails looks the same as one that finds nothing new. Pressing Refresh or pulling the list down while offline, or while every feed fails, ends without a word. A request made offline also marks every feed as failed, and after a connection fault a second request does nothing until each feed's retry time passes.

## What Changes

- A refresh the reader asks for says when the device is offline, or when at least half of the requested feeds could not be refreshed. The notice disappears after six seconds.
- Background updates stay silent, and one broken feed among many is still marked only in the feed list.
- A requested refresh made offline contacts nothing and marks no feed as failed.
- After a request that never reached the Lidora server, a requested refresh tries again at once.

## Capabilities

### Modified Capabilities

- `refresh-feedback`: the notice after a requested refresh.
- `upstream-request-governance`: requested refreshes while offline and after connection faults.

## Impact

`src/feeds/refresh-notice.ts`, `src/feeds/scheduler.ts`, `src/state.tsx`, `src/App.tsx`, `src/styles.css`. No stored data, server or sync change.
