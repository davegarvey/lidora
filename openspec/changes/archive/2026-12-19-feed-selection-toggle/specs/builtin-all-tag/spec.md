## MODIFIED Requirements

### Requirement: River feed and tag filtering

When a feed and one or more tags are selected, the river SHALL contain items only from the selected feed when that feed matches any active tag, and SHALL be empty when it does not. Selecting a feed SHALL preserve the active tags. Clicking the already-selected feed SHALL clear the feed and tag selections and restore items from all feeds. Refresh targets and scope-dependent river status SHALL use the same combined scope.

#### Scenario: Feed selected within a tag
- **GIVEN** one or more tag filters are active
- **WHEN** the reader selects an individual feed matching those tags
- **THEN** the tag filters SHALL remain active
- **AND** the river SHALL contain only items from the selected feed

#### Scenario: Selected feed does not match active tags
- **GIVEN** a feed is selected within one or more active tags
- **WHEN** the feed no longer matches any active tag
- **THEN** the river SHALL contain no items

#### Scenario: Feed selected without tags
- **WHEN** the reader selects a feed while no tag filters are active
- **THEN** the river SHALL contain only items from that feed

#### Scenario: Selected feed clicked again without tags
- **GIVEN** a feed is selected and no tag filters are active
- **WHEN** the reader clicks the selected feed again
- **THEN** the feed selection SHALL be cleared
- **AND** the river SHALL contain items from all feeds

#### Scenario: Tags selected without a feed
- **WHEN** the reader selects one or more tags without a feed scope
- **THEN** the river SHALL contain items from all feeds matching any active tag

#### Scenario: All selected with a combined scope
- **GIVEN** a feed and one or more tags are selected
- **WHEN** the reader selects `all`
- **THEN** the feed and tag selections SHALL be cleared
- **AND** the river SHALL contain items from all feeds

#### Scenario: Selected feed clicked again with a combined scope
- **GIVEN** a feed and one or more tags are selected
- **WHEN** the reader clicks the selected feed again
- **THEN** the feed and tag selections SHALL be cleared
- **AND** the river SHALL contain items from all feeds

#### Scenario: Refresh with a combined scope
- **GIVEN** a feed and one or more tags are selected and the feed matches those tags
- **WHEN** the reader refreshes the current scope
- **THEN** only the selected feed SHALL be refreshed
