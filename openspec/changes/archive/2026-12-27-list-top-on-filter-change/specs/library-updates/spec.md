## MODIFIED Requirements

### Requirement: Explicit actions leave the list in a predictable position
Explicit refresh SHALL keep the list at the top when it is already there, and SHALL otherwise preserve the visible article anchor, falling back to the nearest surviving neighbour. A new feed or tag selection, or a change to the Unread filter, the Starred filter or the article order, SHALL show the list from the top.

#### Scenario: Explicit refresh from the top finds new articles
- **WHEN** an explicit refresh completes while the list is at the top
- **THEN** the list SHALL remain at the top with the new articles visible

#### Scenario: Feed or tag selection changes after scrolling
- **WHEN** the user scrolls the list and then selects another feed, tag or `all`
- **THEN** the new list SHALL be shown from the top without smooth scrolling

#### Scenario: Filter or order changes after scrolling
- **WHEN** the user scrolls the list and then turns the Unread or Starred filter on or off, or switches between newest first and For you
- **THEN** the resulting list SHALL be shown from the top without smooth scrolling
