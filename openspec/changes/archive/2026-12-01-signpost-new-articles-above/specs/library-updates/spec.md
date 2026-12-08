## MODIFIED Requirements

### Requirement: Quiet feedback occupies existing chrome
The client SHALL present neutral Header whisper feedback without adding vertical layout, overlaying articles or moving existing header controls. Library activity SHALL appear in existing mobile top-bar or desktop navigation chrome. List actions (the pending Show action and the go-to-top action) SHALL appear in the article list header, between the list title and its toggles. Where the list header scrolls with the list (phone widths), they SHALL instead appear in the top bar's status slot while the list is showing, and SHALL NOT also be exposed in the list header. The reading chrome SHALL NOT show library activity or pending list actions. Passive activity SHALL appear after 300 ms and, once visible, remain at least 300 ms. Completion SHALL clear quietly. The cue SHALL use no Mauve activity accent or percentage progress.

#### Scenario: Fast background operation
- **WHEN** background processing and reconciliation finish within 300 ms
- **THEN** no passive activity cue SHALL flash

#### Scenario: Long background operation
- **WHEN** processing remains active beyond 300 ms
- **THEN** the relevant existing chrome SHALL show one neutral rotating Lucide activity icon, without visible Updating text
- **AND** a collapsed list navigation rail SHALL reuse its existing brand slot for the icon, without adding an action row

#### Scenario: Phone reader hides the list header
- **WHEN** the user reads on a phone or in desktop focus mode while library updates run
- **THEN** no activity cue SHALL be shown
- **AND** list actions SHALL be offered in the top bar upon return to the list

#### Scenario: Compact desktop navigation
- **WHEN** the desktop navigation is collapsed
- **THEN** activity SHALL remain discoverable in the rail's brand slot, including while an article is open
- **AND** a pending Show action SHALL appear in the visible article list header

#### Scenario: Desktop reader and navigation are both visible
- **WHEN** the reader is open while a desktop sidebar or navigation drawer is also visible
- **THEN** the sidebar header SHALL expose activity
- **AND** the reading chrome and per-feed activity indicators SHALL NOT duplicate it

#### Scenario: Reduced motion
- **WHEN** reduced motion is requested and activity is shown
- **THEN** the icon SHALL remain still and retain its accessible Updating articles label

#### Scenario: Activity and pending arrivals coexist
- **WHEN** arrivals are waiting and another operation is active
- **THEN** the Show action SHALL remain still and actionable in the list header while the single activity icon remains in the navigation chrome
- **AND** no visible Updating text SHALL be added
- **AND** the list header toggles SHALL NOT move when the Show action appears or disappears

#### Scenario: Phone list scrolled away from the top
- **WHEN** a list action is available on a phone-width viewport while the list header has scrolled out of view
- **THEN** the action SHALL remain visible in the top bar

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
