## MODIFIED Requirements

### Requirement: Quiet ordering control

The Latest and For you control SHALL be a single icon toggle in the article list header on desktop, and a named row in the bottom bar's More menu, showing the current order, on mobile. It SHALL use the Lucide `Lightbulb` icon at 20 px in both states. Its accessible name SHALL state the current order, and the desktop toggle SHALL be pressed for For you. It SHALL be accessible by pointer, keyboard and touch.

#### Scenario: Choose an order without obscuring articles
- **WHEN** the article list is shown on desktop or mobile
- **THEN** the reader SHALL be able to switch between Latest and For you from the list header or the More menu
- **AND** the control SHALL NOT appear among the sidebar tag chips, in the mobile sidebar drawer or in the collapsed desktop rail

#### Scenario: Selected order is announced
- **WHEN** a screen reader focuses the ordering control
- **THEN** it SHALL announce that the control sets the article order and whether For you is selected

### Requirement: Feed-level thumb feedback

Thumb controls in an open article's More menu SHALL set a direct preference for that article's feed, not a rating or visibility state for that article alone. The controls SHALL be labelled More from [feed] and Less from [feed], SHALL affect For you only, and SHALL leave Latest and article eligibility unchanged. Selecting an active preference again SHALL clear it.

#### Scenario: Prefer a feed from one of its articles
- **WHEN** the reader selects the thumbs-up control on an article
- **THEN** the feed SHALL receive the More preference
- **AND** the control's accessible label SHALL identify that feed

#### Scenario: De-emphasize a feed from one of its articles
- **WHEN** the reader selects the thumbs-down control on an article
- **THEN** the feed SHALL receive the Less preference
- **AND** its eligible articles SHALL remain available in Latest

#### Scenario: Clear a feed preference
- **WHEN** the reader activates the currently selected thumbs-up or thumbs-down control for a feed
- **THEN** that feed's direct preference SHALL return to neutral

#### Scenario: Feed preference is consistent across articles
- **WHEN** a direct preference exists for a feed
- **THEN** its selected state SHALL be represented consistently in the More menu of every article from that feed

#### Scenario: Feed feedback is local
- **WHEN** the reader sets a direct feed preference while sync is enabled
- **THEN** it SHALL be saved on this device
- **AND** it SHALL NOT be sent to or read from the sync service
