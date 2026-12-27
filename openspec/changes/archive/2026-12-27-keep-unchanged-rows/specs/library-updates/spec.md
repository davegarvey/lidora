## ADDED Requirements

### Requirement: Long lists redraw only what changed
When a reload returns an article whose presented content is unchanged, the client SHALL keep its existing row. Browsers that support scroll anchoring SHALL skip layout and painting of rows away from the viewport. Neither behaviour SHALL alter the article shown on return from reading, the reader's scroll position or the position of the keyboard selection.

#### Scenario: One article changes
- **WHEN** the reader stars one article in a list of 500
- **THEN** only that article's row SHALL be rebuilt

#### Scenario: Return to a distant article
- **WHEN** the reader returns from an article far down a long list
- **THEN** that article SHALL be centred in the list

#### Scenario: Repeated keyboard moves
- **WHEN** the reader moves the selection through many articles in quick succession
- **THEN** the selected article SHALL be centred once scrolling stops

#### Scenario: Article ages
- **WHEN** a list stays open without its rows being rebuilt
- **THEN** displayed article ages SHALL stay current to within about a minute
