# Proposal

## Why

Icons are drawn at 16px and are hard to tell apart and to tap. On a phone the list stacks two bars of mostly unlabelled icons at the top of the screen, out of easy reach. The Edit feed button is 20px inside a 44px row, so a near miss selects the feed. An article shows the feed preference buttons twice. Previous and next also switch off when the pointer leaves the list, which some taps on a phone trigger as well.

## What Changes

- Replace the mobile top bar and list toggles with one labelled bottom bar: Feeds, Unread, Starred, Search and More.
- Use one bottom bar in mobile articles: back, star, open original, more, previous and next.
- Move article order, refresh, add feed, stats and settings into the mobile More menu, and the feed preferences into a More menu in the article at every width.
- Enlarge desktop icons to 20px in 28 to 36px buttons, and make the previous and next chevrons visible.
- Work out previous and next from the open article rather than list focus.
- Stop reserving 44px for the mobile bar on wide touch screens.

## Capabilities

### Modified Capabilities

- `river-list-header`
- `reader-ui`
- `reader-nav-chevrons`
- `sidebar-layout`
- `library-updates`
- `unread-article-filter`
- `for-you-article-order`
- `reading-font-preference`
- `reading-chrome-title`

## Impact

`src/components`, `src/readerNavigation.ts`, `src/state.tsx`, `src/App.tsx`, `src/styles.css`. No storage, server or sync change.
