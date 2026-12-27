## MODIFIED Requirements

### Requirement: List header filter control
The control SHALL be a single icon toggle (Lucide `CircleDot`) beside Starred: in the article list header on desktop, and in the bottom bar with a visible label on mobile. Pressed SHALL mean Unread; unpressed SHALL mean All. The toggle SHALL have an accessible name, expose its pressed state and support keyboard and touch activation.

#### Scenario: Browse the article list
- **WHEN** the article list is visible on desktop or mobile
- **THEN** the Unread toggle SHALL appear in the article list header on desktop or the bottom bar on mobile
- **AND** it SHALL NOT appear among the sidebar tag chips, in the mobile sidebar drawer or in the collapsed desktop rail

#### Scenario: Starred active
- **WHEN** Starred is active
- **THEN** the Unread toggle SHALL be disabled and not highlighted, and SHALL retain the remembered mode for when Starred is disabled
