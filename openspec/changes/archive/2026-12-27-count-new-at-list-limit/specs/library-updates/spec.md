## MODIFIED Requirements

### Requirement: Pending actions describe the active result
For additions alone, the action SHALL read `Show N new` and count distinct eligible IDs in the latest candidate result absent from the presented list, respecting feed/tag/read/star predicates and the existing result limit. Mixed or other deferred changes SHALL use `Show updates`. Pending state SHALL be recomputed rather than accumulated blindly and SHALL clear when no difference remains. Pending presentation state SHALL be ephemeral across full app loads.

#### Scenario: Duplicate and out-of-scope arrivals
- **WHEN** another batch contains duplicate IDs or articles excluded from the current result
- **THEN** those articles SHALL NOT increase the displayed count

#### Scenario: Result limit
- **WHEN** arrivals include eligible articles outside the current result limit
- **THEN** the action SHALL count only additions to the candidate result that Show would publish

#### Scenario: Further arrivals while Show is available
- **WHEN** additional matching results finish processing
- **THEN** the pending candidate and count SHALL update without moving displayed rows
- **AND** any continuing activity SHALL be conveyed without hiding or stealing focus from the Show action

#### Scenario: Additions to a full list
- **WHEN** one new article arrives while the list holds the maximum number of articles, pushing the last one past the limit
- **THEN** the action SHALL read `Show 1 new`

#### Scenario: Full list loses another article
- **WHEN** a new article arrives and an article elsewhere in the full list is no longer eligible
- **THEN** the action SHALL read `Show updates`
