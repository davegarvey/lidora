# Spec Delta

## REMOVED Requirements

### Requirement: River visibleItems logic (unchanged)

**Reason**: Feed and tag selections now compose instead of using tag-only precedence, so the previous precedence contract is obsolete.

**Migration**: No persisted-data migration is needed. Feed-only, tag-only, and `all` behavior remain available with the composition rules below.

## ADDED Requirements

### Requirement: River feed and tag filtering

When a feed and one or more tags are selected, the river SHALL contain items only from the selected feed when that feed matches any active tag, and SHALL be empty when it does not. Selecting a feed SHALL preserve the active tags. Refresh targets and scope-dependent river status SHALL use the same combined scope.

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

#### Scenario: Tags selected without a feed
- **WHEN** the reader selects one or more tags without a feed scope
- **THEN** the river SHALL contain items from all feeds matching any active tag

#### Scenario: All selected with a combined scope
- **GIVEN** a feed and one or more tags are selected
- **WHEN** the reader selects `all`
- **THEN** the feed and tag selections SHALL be cleared
- **AND** the river SHALL contain items from all feeds

#### Scenario: Refresh with a combined scope
- **GIVEN** a feed and one or more tags are selected and the feed matches those tags
- **WHEN** the reader refreshes the current scope
- **THEN** only the selected feed SHALL be refreshed
