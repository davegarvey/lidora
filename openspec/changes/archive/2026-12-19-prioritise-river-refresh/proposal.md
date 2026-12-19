# Proposal

## Why

Background refreshes currently fetch stale feeds in arbitrary order and only update the UI after the entire cycle finishes, so the feed the reader is looking at waits behind every other subscription. Prioritising the visible scope reduces perceived refresh latency without increasing refresh frequency or upstream load. (GitHub issue #760.)

## What Changes

- Automatic refreshes (launch, foreground return, idle catch-up, scheduled tick/due timer) order stale feeds in three tiers: the current river scope first, then the remaining feeds matching any active tags, then all other subscriptions.
- The UI is reconciled as soon as the river-scope tier finishes, instead of only after the whole cycle; the existing library-updates presentation policy still decides what becomes visible (no change to the no-jump behaviour).
- Changing the selection during an ongoing refresh promotes the newly visible scope among pending feeds; in-flight fetches are never cancelled and per-feed deduplication is preserved.
- Refresh eligibility, learned intervals, error backoff, rate limits, server-polling coverage and the manual refresh path are unchanged. An empty river scope (no visible feeds) simply skips the first tier.

## Capabilities

### New Capabilities

- `river-refresh-priority`: ordering of automatic background refreshes around the reader's current scope (river tier, tag-context tier, remaining feeds), mid-cycle promotion, and early reconciliation of the river tier.

### Modified Capabilities

- `event-driven-refresh`: the scheduler callback requirement gains early notification once the prioritised river-scope feeds have been processed, while the existing end-of-cycle notification and presentation-policy behaviour are preserved.

## Impact

- Code: `src/feeds/scheduler.ts` (refresh ordering, early callback), `src/feeds/scope.ts` (tier computation from the existing selection scope), `src/state.tsx` (wiring the current selection into the scheduler).
- Specs: new `river-refresh-priority` capability; delta against `event-driven-refresh`.
- No changes to fetch concurrency, upstream request governance, sync, server polling, or the manual refresh path. No new dependencies.
- Cloudflare resource consumption is unchanged: the same feeds are fetched at the same cadence, only the order differs, and UI reconciliation happens entirely in the browser.
