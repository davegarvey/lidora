# Design

## Context

`src/feeds/scheduler.ts` runs automatic refreshes: `refreshStaleFeeds()` filters stale feeds, then `runRefresh()` processes them through `mapConcurrent(..., 4)` in `listFeeds()` order and invokes `onRefresh` only after every feed settles. `src/feeds/scope.ts` already computes the river scope via `refreshTargetForSelection()` (updated by #761 so feeds and tags combine), and `src/state.tsx` owns the live selection (`riverScope`, `activeTags`) and wires scheduler callbacks (`setOnRefresh`, `setOnScheduledSync`). See proposal.md for motivation and the spec deltas for required behaviour.

## Goals / Non-Goals

**Goals:**
- Automatic cycles fetch in three tiers: river scope, remaining tag-matched feeds, everything else.
- Early `onRefresh` once river-scope feeds have been processed; end-of-cycle notify unchanged.
- Mid-cycle selection changes reorder pending feeds using the live selection; no cancellation, no duplicate fetches.

**Non-Goals:**
- Per-feed reconciliation for every feed (explored and declined: client CPU cost, modest gain).
- Any change to the library-updates presentation policy, fetch concurrency (stays 4), cadence, eligibility, backoff, sync, server polling, or the manual refresh path.

## Decisions

### 1. Tier computation lives in `scope.ts`
Add `refreshTiersForSelection(feeds, riverScope, activeTags)` returning `{ river, tags, rest }` ID sets: `river` = the existing `refreshTargetForSelection()` result intersected with the cycle's feeds; `tags` = `feedsMatchingTags()` minus `river`; `rest` = all feed IDs minus both. With no feed or tag selection, `river` and `tags` are empty and every feed is in `rest`, preserving normal order and the single end-of-cycle reconcile in All mode. One module owns scope semantics, and the helper is unit-testable without the scheduler.

*Alternative:* compute tiers inside the scheduler from raw state — rejected; splits scope logic across modules.

### 2. Scheduler pulls the live selection through a provider callback
Add `setRefreshScopeProvider(() => { riverScope, activeTags })`, registered once in `AppProvider`, mirroring the existing `setOnRefresh` pattern. The scheduler queries it when a cycle starts (initial tier order) and each time a worker picks its next pending feed (promotion). Pull-based, so promotion needs no extra event wiring and cannot go stale between events.

*Alternative:* push notifications on every selection change — rejected; more wiring, easy to miss a path, duplicates state.

### 3. Priority-aware pending queue replaces FIFO picking for automatic cycles
Pending feeds are kept as a list; each pick chooses the highest-priority pending feed by *current* tier (river < tags < rest), stable within a tier. This single mechanism covers both initial ordering and mid-cycle promotion. Concurrency stays 4, in-flight feeds are untouched, and the `feedRefreshes` dedup map is unchanged. Manual refreshes (`target`/`forceAll`) bypass tiering entirely and keep current behaviour.

*Alternative:* sequential tier batches (await tier 1, reconcile, then run the rest) — rejected as the sole mechanism; a running batch cannot be reordered, so promotion would need a second mechanism anyway.

### 4. Early reconcile when the current river tier completes
The cycle tracks which of its feeds are still unfinished. After each feed settles, the scheduler recomputes tiers from the live selection; when the current river tier is non-empty, all its feeds in this cycle have settled, and other cycle work remains, it invokes `onRefresh` once per distinct river-tier membership (tracked by a sorted ID key, so a mid-cycle promotion that forms a new river tier triggers exactly one further early reconcile). Existing guards in `state.tsx` — idle, manual-refresh depth, migration state — still apply, and the end-of-cycle `onRefresh` still runs. `reloadItems` coalesces overlapping reconciles, so repeated triggers are safe. An empty river tier (no selection, or selection outside the cycle's stale feeds) never triggers early reconcile.

*Alternative:* reconcile after every feed completion — rejected; unnecessary client work for tiers 2–3 and noisier than the spec requires.

### 5. Empty river tier needs no special case
Set arithmetic yields an empty `river` set; picking and early-reconcile logic simply skip it and proceed to the next tier.

## Risks / Trade-offs

- [Early reconciles add client work on large libraries] → Mitigation: limited to river-tier completions; `reloadItems` coalesces, preserves scroll anchor/focus, and existing large-library responsiveness requirements are unchanged.
- [Missed provider registration would silently disable prioritisation] → Mitigation: single registration point at boot in `AppProvider`; scheduler tests inject a provider directly; a state-level test covers wiring.
- [Repeated selection changes could reorder pending feeds excessively] → Mitigation: each feed appears once in the cycle's pending list and is removed when picked; the queue is finite, so overtaking is bounded and no feed is fetched twice.
- [Early `onRefresh` firing during a manual refresh] → Mitigation: the existing `manualRefreshDepth` guard in `state.tsx` suppresses scheduler callbacks then; automatic tiering never applies to the manual path.

## Migration Plan

No persisted-data or API changes; the PWA updates automatically. Rollback is a plain revert.

## Open Questions

- Whether tiers 2–3 should later get throttled intermediate reconciles can be evaluated from real-world measurements; this design keeps their existing end-of-cycle reconcile.
