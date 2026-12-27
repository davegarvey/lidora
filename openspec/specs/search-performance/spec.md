# search-performance Specification

## Purpose
Keep command-palette search and background polling responsive with large libraries by debouncing and cancelling searches, ignoring very short queries, using constant-time feed lookups and pausing polling while the tab is hidden.

## Requirements

### Requirement: Command palette search is debounced
The command palette SHALL debounce search queries so that a full IndexedDB scan does not fire on every keystroke. In-flight searches SHALL be cancellable via AbortController when a new query arrives before the previous one completes. The scan SHALL read article records only, without `html` or `extractedHtml`, and SHALL match the query as a substring of the title or excerpt.

#### Scenario: Rapid keystrokes produce one search
- **WHEN** the user types three characters within 200ms
- **THEN** only one search query is dispatched (after the debounce window expires)

#### Scenario: Subsequent keystroke cancels in-flight search
- **WHEN** a search is in-flight (scanning items) and the user types an additional character
- **THEN** the in-flight search SHALL be aborted via AbortController

#### Scenario: Search matches metadata and loads no bodies
- **WHEN** a search runs over articles that have stored bodies
- **THEN** results SHALL be the articles whose title or excerpt contains the query
- **AND** the returned records SHALL contain neither `html` nor `extractedHtml`

### Requirement: Aborted searches must not overwrite newer results
The aborted search's promise MUST NOT call `setResults()` after a newer search has already written results. A generation counter SHALL be incremented on each new search dispatch; the old search's completion handler SHALL check its generation against the current value before calling `setResults()`.

#### Scenario: Aborted search discards its results
- **WHEN** search A is in-flight, search B starts (incrementing the counter), then search A's cursor completes
- **THEN** search A SHALL detect that its generation is stale and SHALL NOT call `setResults()`

#### Scenario: Empty or whitespace query aborts in-flight search
- **WHEN** a search is in-flight and the user backspaces to an empty query
- **THEN** the in-flight search SHALL be aborted and results SHALL be cleared

### Requirement: Query shorter than 2 characters is ignored
The system SHALL ignore search queries shorter than 2 characters; no search SHALL be dispatched for such queries.

#### Scenario: Single-character query
- **WHEN** the query is a single character
- **THEN** no search SHALL be dispatched

### Requirement: Feed title lookup uses a hash map
The river SHALL resolve feed titles via a `Map<string, Feed>` rather than calling `Array.find()` on every rendered item. The map SHALL be derived from the feeds signal via a memoized computation.

#### Scenario: River renders feed title from map
- **WHEN** the river renders an item
- **THEN** the feed title SHALL be resolved via `feedMap.get(item.feedUrl)?.title`

#### Scenario: Map updates when feeds change
- **WHEN** the feeds array changes (e.g., after adding a feed)
- **THEN** the feed map SHALL update reactively on the next render

### Requirement: Polling pauses when tab is hidden
The 30-second polling interval SHALL skip `reloadFeeds()` and `reloadItems()` when the document is not visible (`document.visibilityState === 'hidden'`). The interval timer SHALL remain active and resume normal execution when the tab becomes visible.

#### Scenario: Polling skipped on hidden tab
- **WHEN** the document visibility is 'hidden' at the moment a poll tick fires
- **THEN** `reloadFeeds()` and `reloadItems()` SHALL NOT be called

#### Scenario: Polling resumes when tab is visible again
- **WHEN** the document visibility changes from 'hidden' to 'visible'
- **THEN** the next poll tick SHALL run normally, including a fresh `reloadFeeds()` + `reloadItems()`

### Requirement: Immediate refresh on tab return
In addition to skipping work while hidden, the app SHALL listen for `visibilitychange` events. When the document transitions from 'hidden' to 'visible', a feed refresh SHALL be triggered immediately (not waiting for the next 30-second tick).

#### Scenario: Refresh fires on tab return
- **WHEN** the document visibility changes from 'hidden' to 'visible'
- **THEN** `reloadFeeds()` and `reloadItems()` SHALL be called within 1 second

#### Scenario: Visibility refresh does not fire on initial page load
- **WHEN** the page loads for the first time (visibility was never explicitly 'hidden')
- **THEN** the `visibilitychange` handler SHALL NOT trigger a duplicate initial refresh

### Requirement: Title matches come first
Search results SHALL list articles whose title matches before articles where only the summary matches. Each group SHALL be ordered from newest to oldest across all feeds, and the result limit SHALL apply after this ordering.

#### Scenario: Older title match
- **WHEN** an older article matches in its title and a newer article matches only in its summary
- **THEN** the older article is listed first

#### Scenario: Matches from several feeds
- **WHEN** articles from several feeds match in their titles
- **THEN** they are listed from newest to oldest regardless of feed

### Requirement: Search reports when nothing matches
When a completed search finds no articles, the search dialog SHALL say so, name the query and state that titles and summaries were searched. The message SHALL be announced to assistive technology and SHALL be removed when the query changes.

#### Scenario: No matching article
- **WHEN** a search completes without a match
- **THEN** a "No results" message naming the query appears

#### Scenario: Query edited after no match
- **WHEN** the user edits the query while the message is shown
- **THEN** the message is removed until the next search completes
