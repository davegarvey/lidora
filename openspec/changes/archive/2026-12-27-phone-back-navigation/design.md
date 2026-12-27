# Design

- History entries carry markers in `history.state`: `readerDepth` for the number of entries between an article and the list below it, `overlay` for an open overlay, and `list` for the selected feed and tags.
- `closeReading` goes back by `readerDepth`. An article loaded from a direct link has no list below it, so its entry is rewritten to `/` as before.
- One effect in the app shell compares the open overlays and the selection with the current entry and corrects the entry. Components only report whether they are open, through `useBackToClose`.
- Navigating from an overlay reuses its entry, so a page opened from the drawer sits directly above the page beneath the drawer.
- Several overlays open together share one entry, and Back closes them all. A confirmation that is still working refuses to close and gets its entry back.
- Selections add entries only on narrow screens, where the list replaces the drawer. Wide screens keep their current behaviour because the feed list stays visible.
- `CloseWatcher` was not used because the iOS edge swipe needs history entries.
