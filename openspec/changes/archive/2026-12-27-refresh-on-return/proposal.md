## Why

A reader who comes back to Lidora often sees no new articles for minutes, although nothing is slow at the source. In a browser test with 40 overdue feeds, launching the app made no feed request in the first 20 seconds. Four causes were found:

- At launch, every overdue feed waits for its scheduling jitter, which is up to 15 minutes. The jitter exists to spread requests while the app stays open.
- If the reader was idle when the page was hidden, returning refreshes nothing, and the next interaction does not trigger the idle catch-up either. The next scheduler tick, up to 5 minutes away, is the first to act.
- If the reader was active when the page was hidden, returning does fetch feeds. The page still counts as idle until the first input, so the results are stored but not offered.
- With All selected, the list is reconciled only after the whole cycle, so one slow feed holds back every other feed's articles.

A failed sync pull on return also skips the feed refresh, and a request that never reaches the Lidora server backs the feed off for at least 30 minutes.

## What Changes

- Launch, return, idle catch-up and reconnection fetch every feed whose learned interval has elapsed, without jitter. Scheduled refreshes while the app stays open keep their jitter.
- Returning to the page counts as activity, and refreshes after more than 5 minutes away whether or not the reader was idle at hide. Absence is measured from the last activity if the reader was already idle.
- During an automatic cycle, newly stored articles are reconciled at most about once a second instead of only at the end.
- A failed sync pull no longer prevents the feed refresh.
- Automatic refreshes do not run while the browser is offline, reconnecting refreshes due feeds, and a request that cannot reach the Lidora server is first retried after 1 minute.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `smart-visibility-refresh`: return and reconnection behaviour.
- `upstream-request-governance`: jitter applies to scheduled refreshes only; retry delay when the Lidora server is unreachable.
- `event-driven-refresh`: periodic reconciliation during a cycle.
- `user-idle-detection`: returning counts as activity.

## Impact

- `src/feeds/scheduler.ts`, `src/state.tsx`, `src/util/idle.ts`, `src/db/types.ts`, their tests and the README.
- Learned intervals, fetch concurrency, server-polling coverage and the `Show N new` policy are unchanged. No server changes, migrations or dependencies.
