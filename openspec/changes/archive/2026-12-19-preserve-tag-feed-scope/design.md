# Design

## Context

`setRiverScope` currently clears `activeTags` for every feed-scope change, while `refreshTargetForSelection` gives a non-null feed scope unconditional precedence over tags. The same calculator already feeds article queries, refresh targets, and most river status decisions; the unread empty state has a separate error-scope expression. See `proposal.md` for motivation and the delta spec for the required behavior.

## Goals / Non-Goals

**Goals:**

- Make feed and tag state composable without changing the persisted model.
- Keep all scope consumers on one intersection calculation.
- Exercise the real provider action as well as the pure scope calculation.

**Non-Goals:**

- Change tag-chip toggling, header titling, feed-list filtering, or unrelated navigation behavior.
- Add a new selection API or persisted preference.
- Change refresh labels or introduce a new empty-state design.

## Decisions

1. **Preserve tags only for a non-null feed selection.** `setRiverScope(feedId)` will retain `activeTags` when `feedId` is non-null and clear them when it is null. Existing null callers therefore retain their current reset-to-All behavior, including the sidebar's `all` chip. A separate `showAll` action was considered but rejected as a broader API change for no new capability.
2. **Calculate a combined scope as an intersection.** When both selections exist, `refreshTargetForSelection` will return the selected feed only if it occurs in `feedsMatchingTags`; otherwise it will return an empty set. Feed precedence alone would make the preserved tags meaningless, while tag precedence alone would ignore the selected feed.
3. **Reuse the calculator for unread error status.** The empty state's `caughtUp` check will test feed errors against the calculated scope instead of maintaining separate feed/tag precedence. This also keeps case-normalized tag matching consistent with article queries.
4. **Test at two levels.** Unit cases will cover matching, non-matching, feed-only, tag-only, and refresh-target behavior. An `AppProvider` integration test with fake IndexedDB will select a tag, select one of its feeds, and verify that the tag remains active while the river narrows, then verify that null scope resets both. A pure transition-helper test was considered but rejected because it would not catch wiring regressions in the actual action.

## Risks / Trade-offs

- [A selected feed can stop matching its tags after metadata edits] → Return an intentional empty scope and use that same scope for status and refresh behavior.
- [Null scope callers could unexpectedly retain tags] → Keep null as the explicit reset-to-All transition and cover it in the provider test.
- [Asynchronous article reloads could publish a stale combined scope] → Retain the existing revision checks, which already compare both feed scope and ordered tags.

## Migration Plan

No data or schema migration is required. Deploy the normal browser bundle; rollback to the previous bundle restores the previous selection behavior. After implementation and validation, archive the OpenSpec change so its delta replaces the obsolete precedence requirement in the main spec.
