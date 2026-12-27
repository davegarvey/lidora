## MODIFIED Requirements

### Requirement: Pause automatic refreshes while idle

The scheduler SHALL NOT start automatic feed refreshes or scheduled sync pulls while the user is idle or the page is hidden. Returning to the page SHALL count as activity. Returning after more than 5 minutes away SHALL pull if stale and then refresh due feeds, once per return.

#### Scenario: Window left open overnight
- **WHEN** a visible window receives no interaction for 5 minutes
- **THEN** later scheduler ticks and due timers SHALL make no `/feed` or `/sync/` requests until the user interacts again

#### Scenario: Return after a break
- **WHEN** the user interacts after an idle period during which feeds became due
- **THEN** the catch-up SHALL refresh those feeds

#### Scenario: Return without input
- **WHEN** the page becomes visible after a long absence and the user has not yet interacted
- **THEN** `isIdle()` SHALL return `false` and refreshed articles SHALL be reconciled
- **AND** the first interaction SHALL NOT trigger a second catch-up
