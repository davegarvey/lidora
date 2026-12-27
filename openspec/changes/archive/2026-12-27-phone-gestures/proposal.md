# Proposal

## Why

Phone readers expect to refresh a list by pulling it down and to close a drawer by swiping it away. Lidora supported neither.

## What Changes

- Pulling the article list down from its top refreshes the selected feeds, as the Refresh action does.
- Swiping left on the open drawer or its backdrop closes it.
- Back closes the More menus.

An edge swipe to open the drawer is left out because it would compete with the phone's own Back swipe.

## Capabilities

### New Capabilities

- `phone-gestures`: pull to refresh and closing the drawer by swipe.

### Modified Capabilities

- `back-navigation`: Back closes the More menus.

## Impact

`src/components/PullToRefresh.tsx`, `src/util/drawerSwipe.ts`, `src/util/swipe.ts`, `src/components/River.tsx`, `src/components/ActionMenu.tsx`, `src/components/BottomBar.tsx`, `src/App.tsx` and styles. No stored data, server or sync change.
