# library-updates Specification

## Purpose
Define how Lidora reports ongoing library work and presents background article changes without disrupting the reader's place.

## Requirements

### Requirement: Activity covers the complete library update
The client SHALL track work that may affect the selected list from fetch/sync or local reload through parsing, sanitisation, storage, relevant cleanup, querying, and visible publication or pending-result preparation. Overlapping operations SHALL remain active until all relevant work and reconciliation settle. For a visible publication, activity SHALL remain through a browser rendering opportunity; hidden tabs SHALL NOT wait indefinitely for animation frames.

#### Scenario: Unrelated background work
- **WHEN** only upload queue flushing, unrelated statistics or retry backoff remains
- **THEN** library activity SHALL NOT remain active for that work

#### Scenario: Download completes before processing
- **WHEN** feed download completes but parsing, sanitising, saving or querying is still in progress
- **THEN** the operation SHALL remain active
- **AND** activity SHALL NOT finish merely because network requests have finished

#### Scenario: Multiple sources overlap
- **WHEN** an automatic refresh and sync ingestion overlap and both invalidate the selected list
- **THEN** activity SHALL continue until both and their resulting reconciliation settle

#### Scenario: Processing fails
- **WHEN** any update stage fails or is cancelled
- **THEN** its activity token SHALL be released after necessary reconciliation attempts
- **AND** existing actionable error feedback SHALL remain available
- **AND** failure SHALL NOT produce a successful-update message

#### Scenario: Pending results finish processing
- **WHEN** a background candidate is ready but deliberately held from the visible list
- **THEN** processing activity SHALL be allowed to end
- **AND** the pending Show action SHALL remain available

### Requirement: Quiet feedback occupies existing chrome
The client SHALL present neutral Header whisper feedback without adding vertical layout or moving existing header controls. Library activity SHALL appear in existing mobile bottom-bar or desktop navigation chrome. List actions (the pending Show action and the go-to-top action) SHALL appear in the article list header, between the list title and its toggles; on mobile they SHALL float above the bottom bar. The reading chrome SHALL NOT show library activity or pending list actions.

#### Scenario: List header scrolls with the list
- **WHEN** the list header is not sticky (phone widths) and the list is showing
- **THEN** list actions SHALL float above the bottom bar
- **AND** they SHALL NOT also be exposed in the list header

#### Scenario: Passive activity timing and appearance
- **WHEN** a background library operation starts
- **THEN** passive activity SHALL appear after 300 ms and, once visible, remain at least 300 ms. Completion SHALL clear quietly
- **AND** The cue SHALL use no Mauve activity accent or percentage progress.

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
- **AND** list actions SHALL be offered above the bottom bar upon return to the list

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
- **THEN** the action SHALL remain visible above the bottom bar

### Requirement: Background list changes wait for reader intent by default
After a non-empty list has been presented, the client SHALL persist background data immediately but defer changes to list membership and ordering while automatic arrivals are off. Resume and idle catch-up SHALL follow this policy. Own read/star actions SHALL apply immediately without admitting unrelated held arrivals. Feed removal, identity changes and missing records SHALL be reconciled safely without leaving stale actionable entries.

#### Scenario: Background articles arrive during browsing
- **WHEN** background refresh or sync introduces eligible articles while a non-empty list is displayed and automatic arrivals are off
- **THEN** the current article order, scroll anchor and focused article SHALL remain stable
- **AND** the client SHALL offer an explicit Show action

#### Scenario: Changes synced from another device
- **WHEN** remote changes would remove or reorder displayed rows
- **THEN** those presentation changes SHALL be deferred
- **AND** the action SHALL read `Show updates` if an additions-only label would be incomplete

#### Scenario: Local action while arrivals wait
- **WHEN** the user marks an article read or changes its star state while background arrivals are pending
- **THEN** the user's action and filter consequences SHALL apply immediately
- **AND** unrelated held arrivals SHALL remain held unless the resulting list is empty

#### Scenario: Return after suspension
- **WHEN** an existing session resumes and a permitted local reload or sync finds new articles
- **THEN** the existing non-empty presentation SHALL remain stable with a Show action
- **AND** existing absence/idle/network gates SHALL remain in force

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

### Requirement: Automatic arrivals preserve reading position
When the `New articles` preference is `Add` or `Go to top`, background results SHALL publish automatically. If the list is scrolled away from the top, publication SHALL preserve the first visible article's ID and pixel offset and the keyboard-focused article's identity where they remain eligible; if removed, the nearest surviving neighbour SHALL be used. If the list is at the top, newly added articles SHALL appear in view. These modes SHALL NOT interrupt the open article.

#### Scenario: Automatic insertion above the viewport
- **WHEN** new articles are inserted above the visible anchor while the list is scrolled away from the top
- **THEN** the same article SHALL remain at the same viewport offset where possible
- **AND** keyboard focus SHALL remain on the same article by ID

#### Scenario: Automatic arrivals with the list at the top
- **WHEN** new articles are published while the list is scrolled to the top
- **THEN** the list SHALL remain at the top with the new articles visible

### Requirement: Update controls remain accessible and quiet
The activity icon SHALL be noninteractive with an accessible Updating articles label. Show actions SHALL be visibly underlined native buttons with descriptive accessible names, keyboard focus styles and at least 44px effective touch targets. Controls SHALL fit a 320px viewport and enlarged text without overlap or added rows. An unusually large count MAY use visible `Show new` with an exact-count accessible name.

#### Scenario: Mobile user recognises the action
- **WHEN** matching articles are waiting on a narrow viewport
- **THEN** a visible verb and underline SHALL distinguish the Show action from the activity icon without requiring hover

### Requirement: Status announcements avoid interruption
The client SHALL use one polite live-announcement source and announce availability once per pending episode rather than every count increment. Reduced motion SHALL remain understandable.

#### Scenario: Several mounted chrome surfaces
- **WHEN** responsive layout mounts multiple possible status locations
- **THEN** only the relevant operative action SHALL be exposed for the visible list
- **AND** assistive technology SHALL NOT receive duplicate status announcements

### Requirement: Large-library updates remain responsive
The implementation SHALL measure parsing, sanitisation, writes, queries, publication and browser rendering with 1,000- and 5,000-article fixtures, reduce identified long synchronous processing, and allow input/rendering opportunities during bulk work. It SHALL preserve sanitisation, identity, read/star merge and database transaction guarantees. Validation SHALL include CPU-throttled browser checks and a real mobile-device check; emulation alone SHALL NOT be reported as real-device validation.

#### Scenario: Large ingestion during interaction
- **WHEN** a large feed or sync batch is processed while the user scrolls or activates a control
- **THEN** processing SHALL yield or run off the UI thread so input and rendering can progress
- **AND** the activity lifecycle SHALL remain accurate through final presentation

#### Scenario: Batched HTML processing
- **WHEN** sanitisation is broken into batches
- **THEN** all stored HTML SHALL still pass the existing sanitiser
- **AND** scheduling SHALL NOT accidentally close live IndexedDB write transactions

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

### Requirement: Explicit actions leave the list in a predictable position
Explicit refresh SHALL keep the list at the top when it is already there, and SHALL otherwise preserve the visible article anchor, falling back to the nearest surviving neighbour. A new feed or tag selection, or a change to the Unread filter, the Starred filter or the article order, SHALL show the list from the top.

#### Scenario: Explicit refresh from the top finds new articles
- **WHEN** an explicit refresh completes while the list is at the top
- **THEN** the list SHALL remain at the top with the new articles visible

#### Scenario: Feed or tag selection changes after scrolling
- **WHEN** the user scrolls the list and then selects another feed, tag or `all`
- **THEN** the new list SHALL be shown from the top without smooth scrolling

#### Scenario: Filter or order changes after scrolling
- **WHEN** the user scrolls the list and then turns the Unread or Starred filter on or off, or switches between newest first and For you
- **THEN** the resulting list SHALL be shown from the top without smooth scrolling

### Requirement: Long lists redraw only what changed
When a reload returns an article whose presented content is unchanged, the client SHALL keep its existing row. Browsers that support scroll anchoring SHALL skip layout and painting of rows away from the viewport. Neither behaviour SHALL alter the article shown on return from reading, the reader's scroll position or the position of the keyboard selection.

#### Scenario: One article changes
- **WHEN** the reader stars one article in a list of 500
- **THEN** only that article's row SHALL be rebuilt

#### Scenario: Return to a distant article
- **WHEN** the reader returns from an article far down a long list
- **THEN** that article SHALL be centred in the list

#### Scenario: Repeated keyboard moves
- **WHEN** the reader moves the selection through many articles in quick succession
- **THEN** the selected article SHALL be centred once scrolling stops

#### Scenario: Article ages
- **WHEN** a list stays open without its rows being rebuilt
- **THEN** displayed article ages SHALL stay current to within about a minute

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
