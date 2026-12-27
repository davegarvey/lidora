## ADDED Requirements

### Requirement: Background updates do not reorder For you
Background updates SHALL NOT reorder a For you list that is on screen or remove articles read since it was built, except where a filter excludes them. Only articles that joined the library after the list was built SHALL count as new. With automatic arrivals off they SHALL be held behind the Show action; otherwise they SHALL be inserted at their ranked positions without moving the other articles past one another.

#### Scenario: Only the ranking has changed
- **WHEN** a background reload finds no new articles but would now rank the existing ones differently
- **THEN** the list SHALL keep its order
- **AND** no Show action SHALL appear

#### Scenario: Articles arrive while the list waits
- **WHEN** two new articles arrive and automatic arrivals are off
- **THEN** the action SHALL read `Show 2 new`
- **AND** activating it SHALL rebuild the list
