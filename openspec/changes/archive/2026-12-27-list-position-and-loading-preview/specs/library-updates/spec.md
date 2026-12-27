# library-updates Delta

## MODIFIED Requirements

### Requirement: Explicit actions publish current results
Explicit refresh, a new feed/filter selection, initial hydration and an empty list SHALL publish current results regardless of the automatic-arrival preference. Show SHALL publish the newest complete candidate, reveal the list from the top without smooth scrolling, and preserve later in-flight invalidations. Explicit refresh SHALL preserve keyboard focus by ID where eligible, falling back to the nearest surviving neighbour.

#### Scenario: User selects Show
- **WHEN** the user activates `Show N new` or `Show updates`
- **THEN** the latest complete candidate SHALL become visible from the top
- **AND** disappearing-button keyboard focus SHALL move to the first available article control or the empty-state control
- **AND** the action SHALL NOT initiate an upstream refresh

#### Scenario: New work arrives during Show
- **WHEN** an update completes while Show is committing an earlier candidate
- **THEN** the later revision SHALL NOT be lost or falsely treated as already shown
- **AND** activity or a pending action SHALL reflect the outstanding work

#### Scenario: User explicitly refreshes
- **WHEN** an explicit refresh completes
- **THEN** its final result SHALL be published without a second Show action
- **AND** the visible anchor, if the list is scrolled away from the top, and the keyboard-focused article SHALL be preserved where eligible

#### Scenario: Empty list or new selection
- **WHEN** an empty list receives eligible data or the user changes feed or filters
- **THEN** the latest matching result SHALL be shown automatically
- **AND** pending state from the previous presentation SHALL NOT leak into the new selection

#### Scenario: Open article during arrivals
- **WHEN** library changes arrive while an article is open
- **THEN** the open article SHALL NOT be replaced, navigated or scrolled by those changes
- **AND** returning to the list in manual-arrival mode SHALL preserve its snapshot subject to local actions and existing return-to-item/neighbour rules

## ADDED Requirements

### Requirement: Explicit actions leave the list in a predictable position
Explicit refresh SHALL keep the list at the top when it is already there, and SHALL otherwise preserve the visible article anchor, falling back to the nearest surviving neighbour. A new feed or tag selection SHALL show its list from the top.

#### Scenario: Explicit refresh from the top finds new articles
- **WHEN** an explicit refresh completes while the list is at the top
- **THEN** the list SHALL remain at the top with the new articles visible

#### Scenario: Feed or tag selection changes after scrolling
- **WHEN** the user scrolls the list and then selects another feed, tag or `all`
- **THEN** the new list SHALL be shown from the top without smooth scrolling
