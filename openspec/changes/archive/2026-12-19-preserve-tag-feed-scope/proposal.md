# Proposal

## Why

Selecting a feed currently clears the active tag filters, so readers lose their tag context when narrowing the river to one feed. Preserving that context lets readers move between a tag's feeds without reconstructing the filter each time.

## What Changes

- Preserve active tag filters when the reader selects an individual feed.
- Narrow the river to the selected feed within those tags, using the same combined scope for article loading, refresh targets, and loading or empty states.
- Keep feed-only and tag-only filtering unchanged, and keep the `all` chip clearing both feed and tag selections.
- Add regression coverage for combined feed-and-tag selection and update the README's filtering description.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `builtin-all-tag`: Define how feed and tag selections compose, including the selected-feed-within-tags river scope and the unchanged `all` reset behavior.

## Impact

Affected code includes the selection actions in `src/state.tsx`, shared scope calculation in `src/feeds/scope.ts`, and their sidebar, river, and refresh consumers. Regression tests and the README filtering description will be updated. No external APIs, persisted data, or dependencies change.
