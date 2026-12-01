## MODIFIED Requirements

### Requirement: Automatic arrivals preserve reading position
When the `New articles` preference is `Add` or `Go to top`, background results SHALL publish automatically. If the list is scrolled away from the top, publication SHALL preserve the first visible article's ID and pixel offset and the keyboard-focused article's identity where they remain eligible; if removed, the nearest surviving neighbour SHALL be used. If the list is at the top, newly added articles SHALL appear in view. These modes SHALL NOT interrupt the open article.

#### Scenario: Automatic insertion above the viewport
- **WHEN** new articles are inserted above the visible anchor while the list is scrolled away from the top
- **THEN** the same article SHALL remain at the same viewport offset where possible
- **AND** keyboard focus SHALL remain on the same article by ID

#### Scenario: Automatic arrivals with the list at the top
- **WHEN** new articles are published while the list is scrolled to the top
- **THEN** the list SHALL remain at the top with the new articles visible

## ADDED Requirements

### Requirement: Automatic arrivals above the viewport are signposted
When automatic publication adds articles that are above the list viewport, the article list header SHALL offer a go-to-top action in the slot used by the pending Show action. It SHALL read `N new above`, counting added articles wholly above the viewport that have not yet been within it, and SHALL follow the Show action's styling, touch-target and announcement rules. No other persistent go-to-top control SHALL be added to the list.

#### Scenario: Labels
- **WHEN** the action is shown
- **THEN** its accessible name SHALL be `N new articles above, go to top`
- **AND** a count above 99 MAY read `New above`
- **AND** it SHALL NOT appear in the reading chrome

#### Scenario: Further arrivals and resets
- **WHEN** another publication adds articles above the viewport before earlier ones are seen
- **THEN** the count SHALL include both
- **AND** explicit refresh, Show, and scope or filter changes SHALL clear it

#### Scenario: Articles arrive above the reader
- **WHEN** an automatic publication inserts three articles above the viewport
- **THEN** the list header SHALL show `3 new above`
- **AND** the list SHALL NOT move

#### Scenario: Reader scrolls up past the arrivals
- **WHEN** the reader scrolls until some of those articles have entered the viewport
- **THEN** the count SHALL fall by the number seen
- **AND** the action SHALL disappear when none remain above the viewport

#### Scenario: Reader activates the action
- **WHEN** the reader activates `N new above`
- **THEN** the list SHALL be revealed from the top without smooth scrolling
- **AND** keyboard focus SHALL move to the first available article control
- **AND** the action SHALL disappear

#### Scenario: Arrivals land below the reader
- **WHEN** `For you` order places all added articles below the viewport
- **THEN** no go-to-top action SHALL be shown

### Requirement: Go to top mode returns to new arrivals when the reader pauses
When the preference is `Go to top` and an automatic publication leaves added articles above the viewport, the client SHALL scroll the list to the top once the list view is showing, the document is visible, and the list has received no scroll, wheel, pointer, touch or keyboard input for three seconds. Input SHALL restart the wait. Time the document spends hidden SHALL count as time without input.

#### Scenario: The scroll happens
- **WHEN** the pending scroll runs
- **THEN** it SHALL be instant
- **AND** it SHALL NOT move keyboard focus
- **AND** it SHALL clear the go-to-top action

#### Scenario: Reader is scrolling when articles arrive
- **WHEN** articles arrive above the viewport while the reader is scrolling
- **THEN** the list SHALL stay in place and show `N new above`
- **AND** the list SHALL scroll to the top three seconds after the last input

#### Scenario: Reader returns to the app
- **WHEN** a publication on return from an absence adds articles above the viewport
- **THEN** the list SHALL scroll to the top without waiting

#### Scenario: Article is open
- **WHEN** articles arrive while an article is open
- **THEN** the article SHALL NOT be interrupted
- **AND** the pending scroll SHALL be cancelled, so the list SHALL NOT scroll to the top on return
- **AND** the go-to-top action SHALL be available in the list header
