## ADDED Requirements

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
