# Proposal

## Why

A manual refresh from the top of the list keeps the old first article in place, so the new article it fetched is hidden above with nothing to show it is there. Choosing a feed or tag after scrolling can open the new list part-way down. When a feed supplies only a summary, the reader shows a title and a blank page until the full article arrives.

## What Changes

- An explicit refresh keeps the list at the top when it is already there. Further down it still keeps the visible article in place.
- Changing the feed or tag selection shows the new list from the top.
- The reader shows the stored summary and a loading message while the full article is fetched.
- When the full article cannot be fetched, the notice offers a labelled link to the original site instead of an icon alone.

## Capabilities

### Modified Capabilities

- `library-updates`: list position after explicit actions.
- `article-reader`: loading and failure states for extracted articles.

## Impact

`src/state.tsx`, `src/articles/service.ts`, `src/components/ReadingView.tsx`, `src/styles.css`. No storage, server or sync change.
