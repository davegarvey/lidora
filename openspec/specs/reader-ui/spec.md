# reader-ui Specification

## Purpose
Defines the reader's list, empty-state, navigation, and article-view behavior across desktop and mobile layouts.

## Requirements

### Requirement: Empty state is shown without hiding the app

When no items match the current view, the river SHALL display a contextual empty state OR a loading state. The loading state takes priority when a visible feed is being fetched or while the app is hydrating feeds/items from IndexedDB on startup. The app SHALL NOT hide navigation or chrome in any empty or loading state.

#### Scenario: Delayed loading message describes the current work
- **WHEN** the river is empty while a visible feed loads or startup hydration runs
- **THEN** the river SHALL show “Fetching your feeds…” during a feed fetch or “Loading…” during startup hydration before a fetch begins
- **AND** the message SHALL fade in gradually after loading has lasted about 500 ms

#### Scenario: Feed being fetched — loading message shown

- **GIVEN** a visible feed has no items in IndexedDB
- **WHEN** that feed is being fetched
- **THEN** the river SHALL display “Fetching your feeds…” instead of an empty state
- **AND** the message SHALL only become visible once the loading has lasted at least ~500ms, fading in gradually

#### Scenario: App is hydrating on startup

- **GIVEN** the app has no visible items in its reactive state yet
- **WHEN** it is still hydrating feeds/items from IndexedDB and no visible feed fetch has begun
- **THEN** the river SHALL display “Loading…” instead of an empty state

#### Scenario: Fetch completes — items replace loading message

- **GIVEN** the loading message is displayed
- **WHEN** the feed fetch completes and items are stored
- **THEN** the message SHALL be replaced by the fetched items within the same rendering frame that items are loaded into the reactive state

#### Scenario: No unread items in Unread mode (no fetch in progress)

- **WHEN** the user is in "Unread" mode and the current feed/tag scope contains no unread items and Starred is inactive
- **AND** no feed fetch is in progress
- **THEN** the river SHALL show “You’re caught up” and a “Show all articles” button that switches to All within the current scope
- **AND** this state SHALL appear only when the scope contains stored articles and has no relevant refresh failure; a scope without stored articles SHALL retain its existing empty or failure feedback

#### Scenario: Zero items in All mode (fresh install, no fetch in progress)

- **WHEN** the user is in "All" mode and IndexedDB contains no items
- **AND** no feed fetch is in progress
- **THEN** the river SHALL retain the existing subscription, empty-scope or failure feedback appropriate to the current selection

### Requirement: Items appear immediately after subscribe fetch

After a user subscribes to a feed, the items SHALL appear in the river as soon as the initial fetch completes, without waiting for the periodic polling interval.

#### Scenario: User subscribes and fetch succeeds

- **WHEN** the user subscribes to a feed
- **AND** the initial feed fetch completes successfully
- **THEN** the items SHALL be loaded into the river within the same tick as the fetch resolution

#### Scenario: User subscribes and fetch fails

- **WHEN** the user subscribes to a feed
- **AND** the initial feed fetch fails
- **THEN** the loading state SHALL be removed
- **AND** the feed SHALL display its error state in the sidebar
- **AND** the river SHALL show the appropriate empty state (feed has no items and fetch failed)

### Requirement: Implicit mark-as-read on open and on scroll
Opening an item SHALL mark it read immediately. The scroll-past auto-mark-read behavior is removed: scrolling an item out of the river viewport SHALL NOT change its `read` state.

#### Scenario: User opens an unread item
- **WHEN** the user opens an unread item into reading view
- **THEN** the item's `read` state is set to true immediately on open

### Requirement: Mobile reading chrome SHALL use a bottom action bar

On mobile viewports (≤768px), reading view SHALL display a fixed bottom action bar containing, in order: back, star, open original, more, prev and next, as adjoining buttons of equal width with 24px icons, each at least 56px high and 50px wide. More SHALL hold the feed's More and Less preferences. The top chrome SHALL NOT be shown on mobile.

#### Scenario: Bottom bar shows on mobile

- **WHEN** the user opens an article in reading view on a viewport ≤768px
- **THEN** a fixed bottom bar is visible with back, star, open, more, prev and next buttons

#### Scenario: Bottom bar not shown on desktop

- **WHEN** the user opens an article in reading view on a viewport >768px
- **THEN** the bottom action bar SHALL NOT be displayed, and the existing desktop chrome and margin chevrons remain

#### Scenario: Prev button ghosted at first item

- **WHEN** the user is reading the first item in the filtered results on mobile
- **THEN** the bottom-bar prev button is disabled and ghosted

#### Scenario: Next button ghosted at last item

- **WHEN** the user is reading the last item in the filtered results on mobile
- **THEN** the bottom-bar next button is disabled and ghosted

#### Scenario: Prev/next hidden for a single item

- **WHEN** the filtered results contain only one article
- **THEN** neither prev nor next SHALL appear in the bottom bar

#### Scenario: Bottom bar does not obscure article content

- **WHEN** the bottom bar is displayed on mobile
- **THEN** the reading body SHALL have sufficient bottom padding that the last paragraph is not permanently covered by the bar

### Requirement: Back CTA remains in the top-left chrome

Reading view SHALL show a back button whenever the article list is not visible: first in the bottom bar on mobile, and leftmost in the top chrome otherwise. When the three-pane desktop reading workspace is visible, reading view SHALL NOT show a back CTA; the user can select another article from the adjacent list. No separate close-article CTA SHALL be shown while the three-pane workspace is visible.

#### Scenario: Desktop focus mode keeps both navigation controls
- **WHEN** the workspace is in desktop focus mode
- **THEN** in desktop focus mode, reading view SHALL show a back button that closes the article and returns to the river, and the focus-mode toggle SHALL remain available to restore the panes.

#### Scenario: Back button in top chrome
- **WHEN** the user is in the single-column mobile reading flow
- **THEN** a back button is displayed at the left of the bottom bar

#### Scenario: Back returns to the river
- **WHEN** the user activates the back button in the mobile reading flow
- **THEN** the app returns to the river view, same as today

#### Scenario: Desktop workspace omits the back CTA
- **WHEN** the desktop reading workspace shows the feed navigation and article list beside the reader
- **THEN** the reading chrome does not display a back CTA
- **AND** selecting another article replaces the current reader content in place

#### Scenario: Focus mode provides a back button and remains reversible
- **WHEN** the user is reading in desktop focus mode
- **THEN** the reading chrome displays a back button
- **AND** the focus-mode toggle restores the feed navigation and article list

#### Scenario: Back button returns to the river from focus mode
- **WHEN** the user activates the back button in desktop focus mode
- **THEN** the app closes the article and returns to the river view
- **AND** the saved focus-mode preference remains enabled

#### Scenario: Compact single-column fallback retains a way back
- **WHEN** the viewport is too narrow to show the article list and reader as separate panes
- **THEN** the single-column reading view displays a back button in the top-left chrome

### Requirement: Mobile swipe navigation between articles

On touch devices, a horizontal swipe in the reading view SHALL navigate between articles: swipe left → next article, swipe right → prev article.

#### Scenario: Only an eligible horizontal swipe can turn the page
- **WHEN** a touch starts in the reading view
- **THEN** the gesture SHALL NOT engage from vertical scrolling (dead zone before any visual shift, axis lock that bails when vertical motion dominates), SHALL NOT capture gestures starting in the screen-edge zones reserved for the browser's native back/forward swipe, SHALL NOT capture touches that begin on interactive or horizontally scrollable elements, and SHALL require the swipe to cross a commit threshold — otherwise the view snaps back without navigating.

#### Scenario: Swipe left opens the next article

- **WHEN** the user swipes left in the reading view past the commit threshold on a touch device
- **THEN** the reading view navigates to the next article

#### Scenario: Swipe right opens the previous article

- **WHEN** the user swipes right in the reading view past the commit threshold on a touch device
- **THEN** the reading view navigates to the previous article

#### Scenario: Sub-threshold swipe snaps back

- **WHEN** the user swipes horizontally in the reading view but releases before the commit threshold
- **THEN** the view snaps back to its resting position and no navigation occurs

#### Scenario: Vertical scroll does not trigger navigation

- **WHEN** the user scrolls the article vertically on a touch device
- **THEN** the gesture bails out before any horizontal displacement and no navigation occurs

#### Scenario: Edge-zone swipes are left to the browser

- **WHEN** a horizontal swipe starts within the screen-edge zones reserved for the browser's native back/forward gesture (left and right ~20-24px)
- **THEN** the reading view SHALL NOT capture the gesture
- **AND** the browser's native back/forward swipe behavior is unaffected

#### Scenario: Interactive elements are exempt

- **WHEN** the touch begins on a link, button, iframe, video, or a horizontally scrollable element (`pre`, overflow-x block)
- **THEN** the swipe gesture SHALL NOT be captured, and the element behaves natively

#### Scenario: Swipe does not navigate at boundaries

- **WHEN** the user is at the first item and swipes right, or at the last item and swipes left
- **THEN** no navigation occurs and the view snaps back

#### Scenario: Single item disables swipe

- **WHEN** the filtered results contain only one article
- **THEN** no swipe navigation is active

### Requirement: River swipe does not engage during vertical scroll
On touch devices, the river swipe-to-reveal gesture SHALL NOT engage as a result of vertical scrolling. The touched row SHALL remain at its resting position while the user scrolls the list, and the swipe-reveal CTA SHALL NOT become visible.

#### Scenario: Vertical scroll does not shift a row
- **WHEN** the user scrolls the river vertically on a touch device
- **THEN** the touched row is not translated horizontally
- **AND** the swipe-reveal CTA is not revealed

#### Scenario: Cancelled gesture leaves no stale state
- **WHEN** the browser takes over a vertical pan and dispatches `pointercancel`
- **THEN** the row's inline transform is cleared
- **AND** the `.swiping` class is removed
- **AND** no portion of the colored swipe-reveal CTA remains visible

#### Scenario: Intentional horizontal swipe still works
- **WHEN** the user begins a gesture with horizontal motion exceeding the swipe dead zone
- **THEN** the row follows the finger horizontally
- **AND** releasing past the trigger displacement still commits the mark-read or star action

### Requirement: Zero-feed welcome state

When the user has no subscriptions and the river has no items, the river SHALL show a welcome that explains Lidora briefly and states that the local library stays in the browser without an account. It SHALL offer three actions: add a feed, subscribe to the curated sample feeds and open Settings for OPML import. Existing readers with subscriptions SHALL never see this welcome state.

#### Scenario: Welcome actions and layout
- **WHEN** the river displays the zero-feed welcome
- **THEN** each action SHALL be a row with an icon and label, with a short note on each desktop row saying when the action applies
- **AND** only the add-feed action SHALL use the accent colour
- **AND** a single line below the actions for readers who already use Lidora in another browser SHALL open Settings to pair a device
- **AND** the welcome SHALL link to About and fill the river, with a left-aligned column centred on desktop and action rows at the bottom of the screen on mobile

#### Scenario: Fresh install

- **WHEN** IndexedDB has no subscribed feeds and the app has hydrated
- **THEN** the river SHALL show the Lidora welcome and the three actions and the pairing line
- **AND** activating Add a feed SHALL open the add-feed modal
- **AND** activating Try sample feeds SHALL subscribe to the curated feeds as ordinary removable subscriptions
- **AND** the About link SHALL open `/about`

#### Scenario: Desktop layout

- **WHEN** the welcome is shown on a desktop-width viewport
- **THEN** it SHALL be vertically centred in the river rather than placed at its top
- **AND** each action row SHALL show a note saying when the action applies

#### Scenario: Mobile layout

- **WHEN** the welcome is shown on a mobile-width viewport
- **THEN** the headline SHALL sit near the top of the river and the action rows near the bottom

#### Scenario: Reader already has subscriptions

- **WHEN** at least one feed is subscribed
- **THEN** the zero-feed welcome SHALL not be shown

#### Scenario: OPML import or device pairing

- **WHEN** the visitor chooses Import OPML or the pairing line
- **THEN** Settings SHALL open with the relevant subscription or sync controls available

### Requirement: Reading star is neutral until starred
The star button in the reading chrome and the mobile bottom action bar SHALL use the neutral icon colour when the article is not starred and the Mauve accent when it is starred. Its Mauve hover wash SHALL apply only when the article is starred.

#### Scenario: Unstarred article
- **WHEN** the open article is not starred
- **THEN** the star button SHALL use the same neutral colour as the neighbouring action buttons

#### Scenario: Starred article
- **WHEN** the open article is starred
- **THEN** the star button SHALL use the Mauve accent and a filled star icon

### Requirement: Identify feeds removed by their publisher

When a feed request receives HTTP 410, the reader SHALL mark the feed as removed, SHALL NOT retry it automatically, and SHALL identify its removed state to the user. The feed editor SHALL explain that the publisher returned HTTP 410 and provide an unsubscribe action. Changing the feed URL SHALL clear the removed state.

#### Scenario: Feed returns 410
- **WHEN** an upstream feed returns HTTP 410
- **THEN** the reader SHALL show that the publisher removed the feed
- **AND** automatic refresh SHALL stop until the URL changes or the user unsubscribes
- **AND** the feed editor SHALL offer unsubscribe

#### Scenario: Removed feed gets a new URL
- **WHEN** the user changes the URL of a feed marked removed
- **THEN** the removed state SHALL clear
- **AND** refresh SHALL resume for the new URL

### Requirement: Mobile bottom bar

On viewports 768px wide or narrower, the list, stats and settings views SHALL show one fixed bottom bar and no fixed top bar. In the list view it SHALL hold, in order, Feeds, Unread, Starred, Search and More, each with a 24px icon and a visible text label. More SHALL open a menu holding article order, refresh, add feed, stats and settings. The bar SHALL NOT be shown on wider viewports.

#### Scenario: Targets fit a finger
- **WHEN** the bar is shown on a viewport at least 320px wide
- **THEN** its buttons SHALL be equal in width, adjoin one another and be at least 56px high and 60px wide

#### Scenario: No feeds
- **WHEN** the reader has no feeds
- **THEN** the bar SHALL omit Unread and Starred

#### Scenario: Return from stats or settings
- **WHEN** stats or settings is shown
- **THEN** an Articles button SHALL replace Unread and Starred
- **AND** pressing it SHALL return to the list

#### Scenario: Filter from the bar
- **WHEN** the reader taps Unread or Starred, at any scroll position
- **THEN** the filter SHALL change in one tap
- **AND** the button SHALL show and expose its pressed state

#### Scenario: Content stays clear of the bar
- **WHEN** the reader scrolls to the end of the list, stats or settings
- **THEN** the last content SHALL be fully visible above the bar

#### Scenario: Wide touch screen
- **WHEN** a touch device is wider than 768px
- **THEN** no space SHALL be reserved for the bar
- **AND** the list and sidebar SHALL start at the top edge and fill the height of the viewport

### Requirement: Action menus

Menus opened from a More button SHALL list actions by name in a modal dialog that closes on selection, on Escape and on a press outside it, and returns focus to the button. The menu SHALL appear beside its button on desktop and as a bottom sheet with rows at least 52px high on mobile. Reading shortcuts SHALL NOT act while a menu is open.

#### Scenario: Dismiss a menu with Escape
- **WHEN** a menu is open over an article and the reader presses Escape
- **THEN** the menu SHALL close
- **AND** the article SHALL stay open

### Requirement: Previous and next follow the open article

Previous and next, by button, margin chevron, swipe or keyboard, SHALL be relative to the open article's position in the list. Pointer movement and list focus SHALL NOT change or disable them while the article is in the list.

#### Scenario: Pointer leaves the list
- **WHEN** the reader opens an article and the pointer then leaves the article list
- **THEN** previous and next SHALL stay available and open the neighbours of the open article

### Requirement: Secondary text is legible
In the standard light and dark themes, article ages, feed names, summaries and read articles in the article list SHALL have a contrast ratio of at least 4.5:1 against the list background. Read articles SHALL remain distinguishable from unread articles by title weight and colour.

#### Scenario: Read article in the light theme
- **WHEN** a read article is shown in the light theme
- **THEN** its title, summary and age each meet 4.5:1
- **AND** its title is lighter in weight and colour than an unread title
