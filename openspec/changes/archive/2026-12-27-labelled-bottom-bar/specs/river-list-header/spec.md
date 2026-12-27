## MODIFIED Requirements

### Requirement: Article list header

The river view SHALL show a header at the top of the article list containing a scope title and, on desktop, the Starred, Unread and For you toggles. The header SHALL be 48px high on desktop, matching the reading pane chrome, and SHALL use the article list background with no bottom border until the list has scrolled. It SHALL NOT appear in the stats or settings views or in the zero-feed welcome state, and SHALL NOT hold controls other than these three toggles and the list actions.

#### Scenario: Desktop three-pane layout
- **WHEN** an article is open in the desktop three-pane layout
- **THEN** the list header and the reading pane chrome SHALL share the same height and top edge

#### Scenario: Header scrolls into a bordered state
- **WHEN** the reader scrolls the article list on desktop
- **THEN** the header SHALL remain at the top of the list pane
- **AND** it SHALL show a bottom border while the list is scrolled

#### Scenario: Header is not shown outside the river
- **WHEN** the stats view, settings view or zero-feed welcome state is shown
- **THEN** no list header SHALL be displayed

### Requirement: Independent list toggles

On desktop viewports the header SHALL present Starred, Unread and For you as separate 36px square icon buttons with 20px icons, each with an accessible name, a tooltip and an exposed pressed state, operable by pointer, keyboard and touch. They SHALL NOT be presented as a joined single-choice control. They SHALL call the existing starred, read-mode and article-order actions and SHALL NOT change their behaviour.

#### Scenario: Toggles compose
- **WHEN** Unread and For you are both pressed
- **THEN** both buttons SHALL show their pressed state
- **AND** the list SHALL show unread articles in For you order

#### Scenario: Touch targets on mobile
- **WHEN** the header is shown on a touch device wider than 768px
- **THEN** each toggle SHALL have a hit area of at least 44 by 44 CSS pixels

### Requirement: Mobile list header placement

On mobile viewports the header SHALL be the first element inside the scrolling article list, SHALL show the scope title and the Lidora wordmark, and SHALL scroll away with the list. The Starred, Unread and For you controls SHALL be offered by the bottom bar instead of the header.

#### Scenario: Scroll the mobile list
- **WHEN** the reader scrolls down the article list on mobile
- **THEN** the header SHALL scroll out of view with the list
- **AND** only the bottom bar SHALL remain fixed

#### Scenario: Toggle without opening the drawer
- **WHEN** the reader is anywhere in the article list on mobile
- **THEN** Unread and Starred SHALL be operable from the bottom bar and article order from its More menu, without opening the sidebar drawer
