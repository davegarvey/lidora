# for-you-article-order Specification

## Purpose
Let readers optionally reorder the articles already eligible in their selected scope using recent feed reading patterns, recency and direct feed preferences.

## Requirements

### Requirement: Optional For you article order

The app SHALL offer Latest and For you ordering for the current article list. Latest SHALL remain the default and SHALL preserve newest-first order. The selected order SHALL persist locally on this device and SHALL be independent of the active feed, tag, read and starred filters.

#### Scenario: Latest is the default
- **WHEN** no article order preference has been saved
- **THEN** eligible articles SHALL appear newest first

#### Scenario: For you selection survives scope changes
- **WHEN** the reader selects For you and changes the active feed, tags, read mode or starred filter
- **THEN** For you SHALL remain selected and SHALL order only articles that match the new scope

#### Scenario: Article order is local to this device
- **WHEN** the reader changes the article order while sync is enabled
- **THEN** the preference SHALL be saved on this device
- **AND** it SHALL NOT be sent to or read from the sync service

### Requirement: Quiet ordering control

The Latest and For you control SHALL be a single icon toggle in the article list header on desktop, and a named row in the bottom bar's More menu, showing the current order, on mobile. It SHALL use the Lucide `Lightbulb` icon at 20 px in both states. Its accessible name SHALL state the current order, and the desktop toggle SHALL be pressed for For you. It SHALL be accessible by pointer, keyboard and touch.

#### Scenario: Choose an order without obscuring articles
- **WHEN** the article list is shown on desktop or mobile
- **THEN** the reader SHALL be able to switch between Latest and For you from the list header or the More menu
- **AND** the control SHALL NOT appear among the sidebar tag chips, in the mobile sidebar drawer or in the collapsed desktop rail

#### Scenario: Selected order is announced
- **WHEN** a screen reader focuses the ordering control
- **THEN** it SHALL announce that the control sets the article order and whether For you is selected

### Requirement: Recent feed reading preference

For you SHALL estimate feed preference from how often the reader opened each feed's articles from the last 60 days, relative to the average across subscribed feeds and smoothed toward that average when the sample is small. The estimate SHALL use rates rather than raw article or read counts, SHALL give recent articles more weight and SHALL be bounded.

#### Scenario: Compare feeds with different volumes
- **WHEN** a high-volume feed has a lower open rate than a quieter feed
- **THEN** high volume alone SHALL NOT give it a higher feed preference

#### Scenario: Small recent cohort
- **WHEN** a feed has too few articles to estimate a stable rate
- **THEN** its estimate SHALL be pulled toward the average rather than treated as an extreme preference

#### Scenario: New articles have time to be read
- **WHEN** an unopened article has been in the library for less than two days
- **THEN** it SHALL NOT count against its feed

#### Scenario: New subscription with a back catalogue
- **WHEN** a feed is added and its first refresh includes articles more than a week old
- **THEN** those articles SHALL NOT count against the feed while unopened

### Requirement: Recency-aware, feed-balanced ordering

For you SHALL order only eligible articles. It SHALL balance recency, feed preference and how often an article has been shown, with freshness halving every three days. It SHALL limit runs from one feed by considering the previous 10 rows, so a prolific feed cannot occupy the list solely through volume and is not held back further down the list for its earlier rows. Direct feed preference SHALL have a bounded effect and SHALL NOT make old articles remain prominent indefinitely.

#### Scenario: Less frequent preferred feed remains visible
- **GIVEN** a quiet feed has a stronger reading preference than a prolific feed
- **WHEN** both feeds have eligible recent articles
- **THEN** For you SHALL give the quiet feed meaningful representation near the top of the list
- **AND** it SHALL not simply sort all articles by publication date

#### Scenario: Per-feed chronology is preserved
- **WHEN** a feed has several unshown eligible articles outside the reserved rows
- **THEN** its newer article SHALL appear before its older article

#### Scenario: Recency limits old articles
- **WHEN** an eligible article is substantially older than other eligible articles
- **THEN** feed preference SHALL NOT keep it near the top indefinitely

### Requirement: Feed-level thumb feedback

Thumb controls in an open article's More menu SHALL set a direct preference for that article's feed, not a rating or visibility state for that article alone. The controls SHALL be labelled More from [feed] and Less from [feed], SHALL affect For you only, and SHALL leave Latest and article eligibility unchanged. Selecting an active preference again SHALL clear it.

#### Scenario: Prefer a feed from one of its articles
- **WHEN** the reader selects the thumbs-up control on an article
- **THEN** the feed SHALL receive the More preference
- **AND** the control's accessible label SHALL identify that feed

#### Scenario: De-emphasize a feed from one of its articles
- **WHEN** the reader selects the thumbs-down control on an article
- **THEN** the feed SHALL receive the Less preference
- **AND** its eligible articles SHALL remain available in Latest

#### Scenario: Clear a feed preference
- **WHEN** the reader activates the currently selected thumbs-up or thumbs-down control for a feed
- **THEN** that feed's direct preference SHALL return to neutral

#### Scenario: Feed preference is consistent across articles
- **WHEN** a direct preference exists for a feed
- **THEN** its selected state SHALL be represented consistently in the More menu of every article from that feed

#### Scenario: Feed feedback is local
- **WHEN** the reader sets a direct feed preference while sync is enabled
- **THEN** it SHALL be saved on this device
- **AND** it SHALL NOT be sent to or read from the sync service

### Requirement: For you works with limited reading history

When recent reading history is unavailable or insufficient, For you SHALL remain usable by falling back toward Latest ordering. It SHALL NOT require a network request to rank the local library.

#### Scenario: New reader selects For you
- **WHEN** the reader selects For you before enough reading history exists
- **THEN** eligible articles SHALL remain available
- **AND** the order SHALL be close to Latest until a preference signal is available

#### Scenario: Offline ranking
- **WHEN** the reader selects For you while offline
- **THEN** the order SHALL be calculated from locally available article and preference data
- **AND** no network request SHALL be required

### Requirement: Read articles are left out of For you

For you SHALL leave out read articles, except when Starred is active. An article read while the list is on screen SHALL keep its row and position, shown as read, until the list is rebuilt. When Unread is also active, the Unread filter's own rules for releasing a read row SHALL apply. When every article in the selection has been read, the empty list SHALL offer to show all articles in Latest.

#### Scenario: Return from an article
- **WHEN** the reader opens an article in For you and returns to the list
- **THEN** the article SHALL be in the same position, shown as read
- **AND** the rest of the list SHALL be unchanged

#### Scenario: List is rebuilt
- **WHEN** the reader refreshes, activates Show, changes a filter or order, sets More or Less for a feed, or reopens the app
- **THEN** articles read since the list was last built SHALL be left out

#### Scenario: Starred articles
- **WHEN** Starred is active with For you
- **THEN** read and unread starred articles SHALL both be listed

#### Scenario: Everything has been read
- **WHEN** no unread article remains in the selection
- **THEN** the list SHALL offer an action that switches to Latest with All articles

### Requirement: Record of shown articles

The app SHALL record on this device which articles have been on screen in the article list, in either order. A row SHALL count as shown once at least half of it has been visible for one second while the page is visible, and SHALL count at most once an hour. For you SHALL move an unopened article down for each time it has been shown. Records SHALL NOT be synced. Marking an article unread SHALL clear its record.

#### Scenario: Passed over
- **WHEN** an article has been on screen without being opened and the list is rebuilt
- **THEN** For you SHALL rank it below an otherwise equal article that has not been shown

#### Scenario: Scrolled past quickly
- **WHEN** a row is visible for less than a second
- **THEN** it SHALL NOT count as shown

#### Scenario: Back and forth in one visit
- **WHEN** the reader scrolls past the same row several times within an hour
- **THEN** it SHALL count as shown once

### Requirement: Rows for missed articles

For you SHALL keep every fifth row for an unread article that has not been recorded as shown, is between one and seven days old, and comes from a feed the reader prefers. When there is no such article, the row SHALL follow the normal order.

#### Scenario: Article buried by a busy feed
- **GIVEN** a preferred feed published an article three days ago that has not been on screen
- **WHEN** newer articles from other feeds would fill the top of the list
- **THEN** the article SHALL be eligible for a reserved row

#### Scenario: No preferred feeds yet
- **WHEN** no feed is preferred
- **THEN** no rows SHALL be reserved

### Requirement: Candidates for For you

Unless Starred is active, For you SHALL rank every unread article in the selection published in the last 14 days. When there are fewer of these than the result limit, it SHALL also rank older unread articles, newest first up to that limit.

#### Scenario: Quiet library
- **WHEN** the selection has few recent unread articles
- **THEN** older unread articles SHALL remain available further down the list
