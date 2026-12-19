# Design

## Context

`Sidebar.tsx` owns feed-row clicks and already has a `selectAll` path that clears the river scope and saved feed URL before reloading items. `setRiverScope(null)` also clears active tags. The existing state and filtering logic therefore provide the desired toggle-off behavior without changes to storage or item queries.

## Goals / Non-Goals

**Goals:**
- Reuse the existing clear-selection path when the clicked feed is already selected.
- Keep feed selection, settings persistence, reloading, and mobile navigation consistent in both directions.
- Verify the behavior through rendered sidebar clicks and resulting river items.

**Non-Goals:**
- No changes to `AppContext`, `AppState`, IndexedDB, or item-filtering queries.
- No change to selecting a different feed or to the explicit `all` chip.
- No new control, styling, or dependency.

## Decisions

### Reuse `selectAll` for toggle-off

The feed click handler will compare the feed ID with `state.riverScope`. A match will delegate to `selectAll`; otherwise the existing feed-selection path will run. This keeps clearing behavior identical to the `all` chip, including active-tag cleanup and `lastFeedUrl`, rather than duplicating a partial reset.

The alternative of changing `setRiverScope` itself was rejected because that context method is also used by boot, unsubscribe, and other non-click flows; this requirement is specific to sidebar feed-row activation.

## Risks / Trade-offs

- Async settings writes and item reloads are already fire-and-forget from the click handler. The interaction test will wait for observable state and items rather than introducing a new awaiting contract.
- Reusing `selectAll` intentionally clears active tags on toggle-off, matching the existing explicit `all` behavior and the updated specification.

## Migration Plan

This is a forward-facing UI-only change with no persisted-data migration. Roll back by reverting the sidebar handler; existing saved feed scopes remain valid.
