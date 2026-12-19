# Tasks

## 1. Tier computation

- [x] 1.1 Add `refreshTiersForSelection()` to `src/feeds/scope.ts` returning `{ river, tags, rest }` ID sets per design decision 1, and verify unit tests cover: feed only, tags only, feed within tags, no selection, and a selection resolving to no feeds

## 2. Scheduler ordering and promotion

- [x] 2.1 Add `setRefreshScopeProvider()` to `src/feeds/scheduler.ts` and replace FIFO picking in automatic cycles with current-tier priority picking per design decisions 2–3, keeping concurrency at 4 and the manual path unchanged; verify scheduler tests cover initial tier order and mid-cycle promotion of a pending feed
- [x] 2.2 Verify scheduler tests cover: an in-flight newly selected feed is not duplicated, a failed first-tier feed does not stop remaining feeds, and repeated selection changes fetch each feed at most once per cycle

## 3. Early reconciliation

- [x] 3.1 Invoke `onRefresh` early when the current river tier completes while other cycle work remains (once per distinct river-tier membership), retaining the end-of-cycle notify per design decision 4; verify tests cover early notify after the river tier and that the end-of-cycle notify still fires
- [x] 3.2 Register the scope provider in `src/state.tsx` from the live `riverScope`/`activeTags` state; verify a state-level test shows a restored selection is prioritised on the automatic refresh triggered at boot/foreground return

## 4. Integration checks

- [x] 4.1 Run `npm run typecheck`, `npm run lint` and `npm test`; verify all pass
- [x] 4.2 Check README for refresh-architecture descriptions and update if stale; verify `openspec validate prioritise-river-refresh --strict` passes

## Workflow follow-up

- Archive the change with `openspec archive prioritise-river-refresh --yes` before merging and run `npm run spec:validate`.
- Open the implementing PR (closes #760), wait for CI, then merge.
