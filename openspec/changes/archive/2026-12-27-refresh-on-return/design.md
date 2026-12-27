## Context

`scheduledFeedDueAt` adds a stable jitter of 0 to 15 minutes to every feed that has been fetched before, and floors it at the scheduler's start time. `refreshStaleFeeds` used it for every automatic run, including the one at launch. `isIdle()` depends on input events, and hiding the page resets its state so that no catch-up fires on return.

## Decisions

### Arrival refreshes skip jitter

`refreshStaleFeeds({ catchUp: true })` selects feeds by learned cadence and retry time alone. Launch, return, idle catch-up and reconnection use it. Upstream load stays bounded by the limit of four concurrent fetches, the server's shared cache and the origin governor. Learned intervals are still respected, so a feed is fetched no more often than before.

Alternative: shorten the jitter window. Rejected, because any visible delay on arrival is the fault being fixed, and the jitter still helps while a window stays open.

### Returning is activity

Becoming visible records activity without firing the idle catch-up, because the return path does the same work. This lets results be reconciled before the first input. Absence is measured from the last input if the reader was idle at hide, so a long idle spell followed by a brief hide still refreshes. The earlier rule that suppressed the pull after an idle hide saved at most one sync pull per return.

### Reconcile about once a second during a cycle

`2026-12-19-prioritise-river-refresh` declined per-feed reconciliation on cost grounds and left throttled reconciliation open. A timer now runs one if new articles have been stored since the last, no sooner than one second after the last one finished. The gap grows to four times the duration of the last reconcile, so on a slow device with a large library, where one can take over a second, reconciling uses at most about a fifth of the cycle. Cycles that store nothing add no reconciles. It is a timer rather than a check after each feed because a cycle may be waiting on a single slow feed.

### Overlapping arrival refreshes

Waking a device can fire both a visibility change and a reconnection. Each cycle skips a feed whose fetch began after that cycle started, so no feed is fetched twice.

### Unreachable server

A rejected `fetch` to the Lidora proxy says nothing about the feed, so its backoff starts at 1 minute, doubles up to the existing 6-hour ceiling, and carries no jitter. While `navigator.onLine` is false, automatic refreshes do not start.

## Risks / Trade-offs

- Arrival produces a burst of feed requests rather than a trickle over 15 minutes. The number of requests is unchanged and concurrency remains four.
- The `Show N new` count can change about once a second during a cycle. Screen readers still hear one announcement per pending episode.
- This change leaves feeds covered by server polling unfetched on return, although the server may have last polled a quiet feed up to 12 hours earlier. `recheck-covered-feeds-on-return` addresses that.
