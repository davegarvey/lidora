# Design

## Flags are authoritative

`itemFlags` and the article record both hold read and star state. Sync wrote every flag but updated records only among the newest 500, so the two can disagree. Retention already prefers the flag. A one-time pass copies flags to records, creates missing flags and sets a marker in `meta`, all in one transaction. Lists scan as before until the marker is present. Transferred and restored libraries drop the marker and are checked again.

`bulkSetFlags` now writes the flag and the record in one transaction, which keeps them aligned afterwards.

## Choosing a read path

- Unread or starred: use the flag index when at most 2,000 articles match. Above that, a newest-first scan usually fills the list quickly and avoids loading every match.
- Some feeds selected: merge one newest-first cursor per feed.
- All feeds, unfiltered: keep the `by-published` scan, which already stops after 500.

A database version with a dedicated compound index was rejected: it needs a migration of every article record for little further gain.

## Enter

Ignoring Enter on focused controls alone would break clicking a feed and then pressing `j` and Enter, because the feed button keeps focus. Selection keys therefore blur the control first. List reconciliation returns focus to a row's control only if a row control had focus.

## Risks

The one-time pass reads all records and flags in a write transaction, which briefly delays other writes on a large library. It runs after the first list is shown.
