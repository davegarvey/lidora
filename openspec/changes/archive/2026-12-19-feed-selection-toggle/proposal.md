# Proposal

## Why

Clicking the already-selected feed currently reapplies the same scope, so readers cannot use the feed row itself to return to the full river. Feed selection should behave like a toggle rather than requiring a separate trip to the `all` chip.

## What Changes

- Make clicking an unselected feed narrow the river to that feed as it does today.
- Make clicking the selected feed again clear the feed and active tag selections and restore items from all feeds.
- Preserve the existing settings update, item reload, and mobile navigation behavior for both directions.
- Update the reader documentation and add sidebar interaction coverage.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `builtin-all-tag`: Add toggle-off behavior to the existing river feed and tag filtering requirement.

## Impact

- `src/components/Sidebar.tsx`: Feed-row click handling.
- `tests/river-selection.test.tsx` and `tests/navigation.test.tsx`: Interaction, navigation, and river-result coverage.
- `README.md`: Combined feed and tag filter documentation.
- `openspec/specs/builtin-all-tag/spec.md`: Updated selection behavior after archival.
- No API, storage, or dependency changes.
