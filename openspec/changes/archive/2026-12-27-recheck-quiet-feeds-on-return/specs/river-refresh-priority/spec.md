## MODIFIED Requirements

### Requirement: River scope is refreshed first
Automatic background refreshes SHALL process stale feeds in tiered order: the current river scope first, then remaining feeds matching any active tags, then all other subscriptions. Within a tier, feeds SHALL be fetched in descending order of time since the last check divided by learned interval, with never-fetched feeds first. Refresh eligibility, learned cadence, error backoff and server-polling coverage SHALL be unchanged.

#### Scenario: Single feed selected
- **WHEN** a background refresh is due and a single feed is selected
- **THEN** that feed SHALL be fetched in the first tier
- **AND** all other stale feeds SHALL follow in later tiers

#### Scenario: Tags selected without a feed
- **WHEN** one or more tags are active and no feed is selected
- **THEN** all feeds matching any active tag SHALL form the first tier
- **AND** all other stale feeds SHALL form the last tier

#### Scenario: Feed selected within tags
- **WHEN** a feed matching the active tags is selected
- **THEN** that feed SHALL be the first tier
- **AND** the other tag-matching feeds SHALL form the second tier
- **AND** all remaining feeds SHALL form the last tier

#### Scenario: Launch or foreground return with restored selection
- **WHEN** an automatic refresh runs on app launch or return to the foreground with a restored feed or tag selection
- **THEN** the restored river scope SHALL be fetched first

#### Scenario: No selection
- **WHEN** no feed or tag is selected
- **THEN** all stale feeds SHALL form one tier
- **AND** a feed that posts often SHALL be fetched before a quiet feed last checked at the same time

#### Scenario: Selection resolves to no feeds
- **WHEN** the current selection resolves to an empty river scope
- **THEN** the first tier SHALL be skipped
- **AND** the remaining tiers SHALL proceed normally
