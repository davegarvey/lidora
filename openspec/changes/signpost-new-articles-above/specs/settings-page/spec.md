## MODIFIED Requirements

### Requirement: Automatic article arrivals preference
Appearance SHALL contain one immediately applied, locally persisted segmented control labelled `New articles` with the options `Wait`, `Add` and `Go to top`, described as `Wait holds new articles until you ask. Add puts them in the list and keeps your place. Go to top also returns you to them when you pause.` It SHALL default to `Wait` when absent, use existing accessible segmented-control conventions and SHALL NOT sync between devices. A stored boolean automatic-arrival value SHALL be read as `Add` when true and `Wait` otherwise. The preference SHALL govern background presentation, not data ingestion, explicit refresh, scope/filter changes, initial hydration or empty-list filling.

#### Scenario: Existing installation has no preference
- **WHEN** settings are loaded without a new-articles value
- **THEN** `Wait` SHALL be selected and background presentation changes SHALL wait for Show

#### Scenario: Existing installation has automatic arrivals on
- **WHEN** settings are loaded with the earlier automatic-arrival value set to true
- **THEN** `Add` SHALL be selected

#### Scenario: Enable with pending updates
- **WHEN** the user selects `Add` or `Go to top` with held results
- **THEN** the preference SHALL persist on this device
- **AND** held results SHALL apply on the next list presentation with anchor preservation
- **AND** an open article SHALL NOT be interrupted

#### Scenario: Disable automatic arrivals
- **WHEN** the user selects `Wait`
- **THEN** the currently presented sequence SHALL become the held baseline
- **AND** subsequent background membership/order changes SHALL wait for Show
- **AND** any go-to-top action or pending scroll SHALL be cleared

#### Scenario: Persistence fails
- **WHEN** the preference cannot be saved
- **THEN** Settings SHALL show an actionable inline failure
- **AND** SHALL NOT imply the preference was successfully persisted
