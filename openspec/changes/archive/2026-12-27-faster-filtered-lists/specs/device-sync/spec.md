## ADDED Requirements

### Requirement: Synced flags reach articles of any age
When a pull changes an article's read or starred state, the client SHALL update the stored flag and the article record together, regardless of the article's age or position in the library.

#### Scenario: Old article read on another device
- **WHEN** another device marks read an article older than the newest 500 here
- **THEN** that article SHALL become read here
