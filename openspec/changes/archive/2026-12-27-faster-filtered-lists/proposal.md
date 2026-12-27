# Proposal

## Why

Unread, starred and feed-scoped lists scan the library newest first until they find 500 matches. With 20,000 synthetic articles the unread list took about 600 ms on a desktop-class machine and about 1,100 ms at 4× CPU slowdown, and the scan repeats after each read action in the unread view. Separately, the list view cancels every Enter keypress, so Enter does not activate a focused button or link.

## What Changes

- Read unread and starred lists through the existing flag indexes, and read lists scoped to some feeds through the existing per-feed index.
- Align article records with their flags once per library before using the flag indexes. Synced read and star changes previously reached the record only for the newest 500 articles.
- Apply synced flags to the article record at any age, and keep flags attached to GUIDs containing `::` when a feed is rekeyed.
- Let Enter activate a focused button or link. Moving the selection with `j`, `k` or the arrow keys releases that focus, so Enter then opens the selected article.

## Capabilities

### Modified Capabilities

- `query-indexing`: indexed lookups for the article list and one-time flag reconciliation.
- `device-sync`: synced flags reach the article record regardless of age.
- `river-focus-restore`: Enter respects the focused control.

## Impact

`src/db/items.ts`, `src/db/flags.ts`, `src/db/feeds.ts`, `src/db/library-transfer.ts`, `src/sync/apply.ts`, `src/state.tsx`, `src/App.tsx`. No database version, server or sync protocol change. On synced libraries, older articles already read or starred elsewhere will change state once.
