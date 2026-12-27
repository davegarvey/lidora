## ADDED Requirements

### Requirement: Shown-article records expire
Each cleanup pass SHALL delete records of shown articles last shown at least 60 days ago.

#### Scenario: Old record
- **WHEN** an article was last on screen 60 days ago
- **THEN** its shown record SHALL be deleted
- **AND** the article itself SHALL be unaffected
