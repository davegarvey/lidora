## ADDED Requirements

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

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: River respects fixed TopBar on mobile
**Reason**: The mobile top bar is replaced by a bottom bar.
**Migration**: See "Mobile bottom bar".
