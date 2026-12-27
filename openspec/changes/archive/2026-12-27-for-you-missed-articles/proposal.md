# Proposal

## Why

For you barely uses feed preferences: each article shown from a feed costs that feed 0.12 points for the rest of the list, while opening 12% of one feed and 1% of another is worth 0.05. It considers only a few dozen of the newest articles per feed, so an article buried by a busy feed cannot come back. It also repeats articles the reader has read or passed over.

## What Changes

- Leave read articles out of For you, except in Starred. An article read during a visit stays in place, dimmed, until the list is rebuilt.
- Record on the device which articles have been on screen, and move an article down each time it is shown without being opened.
- Halve freshness every three days, and express feed preference as a head start in the same unit.
- Limit runs from one feed over the last 10 rows only, instead of accumulating down the list.
- Keep every fifth row for an unseen article, one to seven days old, from a preferred feed.
- Stop background updates reordering a For you list that is already on screen.

## Capabilities

### Modified Capabilities

- `for-you-article-order`
- `unread-article-filter`
- `library-updates`
- `item-body-storage`
- `storage-retention`

## Impact

`src/articles`, `src/db`, `src/state.tsx`, `src/components/River.tsx`. The database moves to version 13: it gains a `shownArticles` store and loses the unused `by-feed-created` index. No server or sync change.
