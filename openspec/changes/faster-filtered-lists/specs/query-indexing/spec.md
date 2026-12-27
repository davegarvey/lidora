## ADDED Requirements

### Requirement: Article lists avoid scanning the whole library
Once article flags are reconciled, unread and starred article lists SHALL be read through the flag indexes when the number of matching articles is small enough for that to be cheaper than a newest-first scan. Lists scoped to some of the feeds SHALL read only those feeds' articles. Results, ordering and limits SHALL be the same whichever path is used.

#### Scenario: Few unread articles in a large library
- **WHEN** the library holds 20,000 articles of which 200 are unread
- **THEN** the unread list SHALL load only the unread article records

#### Scenario: Quiet feed
- **WHEN** the reader selects a feed whose few articles are the oldest in the library
- **THEN** the list SHALL NOT read other feeds' articles

#### Scenario: Many matches
- **WHEN** thousands of articles match the filter
- **THEN** the list SHALL contain the newest matches up to the limit

### Requirement: Article records agree with their flags
Before flag indexes are used for article lists, the client SHALL once align each article record's read and starred state with its flag and create any missing flag. Until then, lists SHALL use the article records. A transferred or restored library SHALL be aligned again.

#### Scenario: Record left behind by an earlier version
- **WHEN** a flag marks an article read and its record says unread
- **THEN** the record SHALL become read

#### Scenario: Missing flag
- **WHEN** an unread article has no flag
- **THEN** a flag SHALL be created and the article SHALL remain in the unread list
