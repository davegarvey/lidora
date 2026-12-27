## ADDED Requirements

### Requirement: A requested refresh reports failure
When a refresh the user requested ends with at least half of the requested feeds not refreshed, the app SHALL show a short notice that says so and names the feed when only one was requested. The notice SHALL be announced to assistive technology, SHALL disappear after six seconds and SHALL be cleared when another requested refresh starts. Feeds removed by their publisher SHALL not be counted.

#### Scenario: Every feed fails
- **WHEN** the user pulls the list down and no requested feed can be refreshed
- **THEN** a notice says that the feeds could not be refreshed

#### Scenario: One broken feed among many
- **WHEN** the user refreshes ten feeds and one fails
- **THEN** no notice appears

#### Scenario: Background failure
- **WHEN** feeds fail during a background refresh
- **THEN** no notice appears

### Requirement: A requested refresh reports being offline
When the user requests a refresh while the browser reports that it is offline, the app SHALL say that the device is offline and that saved articles are shown.

#### Scenario: Pull to refresh while offline
- **WHEN** the user pulls the list down while offline
- **THEN** a notice says that the device is offline
