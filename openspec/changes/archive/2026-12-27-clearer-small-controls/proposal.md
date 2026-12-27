# Proposal

## Why

Article ages, read articles and several small labels fall below the 4.5:1 contrast that small text needs, with article ages at 1.6:1 in the light theme. Search is called "Palette" in the sidebar, returns matches grouped by feed address rather than by relevance or date, and shows nothing when no article matches. Starred articles look the same as the rest in the phone list. Adding a feed rejects an address typed without `https://` and shows an error on the first keystroke.

## What Changes

- Secondary text and read articles meet 4.5:1 on the article list in both standard themes. Read articles keep their lighter title weight and colour.
- The interface says "Search" throughout. Title matches come first, newest first, then summary matches. A search with no matches says so.
- Starred articles show a small star beside their age in the list.
- Add Feed accepts an address without a scheme and reports a problem only when the address is submitted.

## Capabilities

### Modified Capabilities

- `search-performance`: result order and the message for a search with no matches.
- `starred-filter`: the star shown on a starred row.
- `feed-management`: address entry and errors.
- `reader-ui`: contrast of secondary text and read articles.

## Impact

`src/styles.css`, `src/components/River.tsx`, `src/components/CommandPalette.tsx`, `src/components/Sidebar.tsx`, `src/components/ShortcutsOverlay.tsx`, `src/components/AddFeedModal.tsx`, `src/db/items.ts`, `src/feeds/discover.ts`, `index.html`, `public/pages.css`. No stored data, server or sync change.
