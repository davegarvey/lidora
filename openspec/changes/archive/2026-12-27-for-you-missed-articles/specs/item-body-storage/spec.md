## REMOVED Requirements

### Requirement: Version 10 is the schema baseline

**Reason**: Replaced by the version 13 layout.
**Migration**: Databases at versions 9 to 12 are upgraded in place.

## ADDED Requirements

### Requirement: Version 13 is the current schema

`DB_VERSION` SHALL be 13. The upgrade handler SHALL delete every object store and recreate the version 13 layout, empty, for a database older than version 9. The handler SHALL NOT contain upgrade steps for versions 2 to 8, and code outside the upgrade handler SHALL read only the current layout.

#### Scenario: Upgrade supported databases to version 13
- **WHEN** a database is new or is at version 9, 10, 11 or 12
- **THEN** the upgrade handler SHALL create the version 13 layout directly for a new database, migrate version 11 and 12 databases in place by adding the `shownArticles` store and removing any `items.by-feed-created` index, migrate a version 10 database by adding that store and the `items.by-last-seen` index and stamping existing items with the migration time, and retain the version 9 body-splitting path while stamping its items and adding the same store and index.

#### Scenario: New database
- **WHEN** a new database is opened
- **THEN** it SHALL be created at version 13 with the stores `feeds`, `items`, `itemBodies`, `itemFlags`, `meta`, `feedStats`, `readMarkers` and `shownArticles`
- **AND** `items` SHALL have a `by-last-seen` index

#### Scenario: Version 9 database
- **WHEN** a version 9 database is opened
- **THEN** it SHALL be upgraded to version 13 with an empty `itemBodies` store and no `html` or `extractedHtml` on any article record
- **AND** every item SHALL receive `lastSeenAt`
- **AND** `items` SHALL have a `by-last-seen` index and `shownArticles` SHALL be empty
- **AND** article flags, read markers, feed statistics and settings SHALL be unchanged

#### Scenario: Version 10 database
- **WHEN** a version 10 database is opened
- **THEN** its existing stores and records SHALL remain
- **AND** each existing item SHALL receive `lastSeenAt`
- **AND** `items` SHALL have a `by-last-seen` index and `shownArticles` SHALL be empty

#### Scenario: Version 11 or 12 database
- **WHEN** a version 11 or 12 database is opened
- **THEN** its existing stores and item records SHALL remain unchanged
- **AND** an empty `shownArticles` store SHALL be added and `items` SHALL NOT have a `by-feed-created` index

#### Scenario: Database older than version 9
- **WHEN** a database at any version from 1 to 8 is opened
- **THEN** every object store SHALL be deleted and the version 13 layout SHALL be created empty
