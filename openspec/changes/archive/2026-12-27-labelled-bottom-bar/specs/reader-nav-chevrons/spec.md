## MODIFIED Requirements

### Requirement: Desktop chevron navigation
Reading view SHALL display ◀ and ▶ chevrons in the left and right margin gutters respectively when there are prev/next articles available. Chevrons SHALL be vertically centered in the viewport. Chevrons SHALL be non-interactive (ghosted) at the first/last boundary and SHALL NOT appear when there is only one item in results.

#### Scenario: Reader gutter hit zones
- **WHEN** the desktop reader shows navigation chevrons
- **THEN** the margin strip from the reader pane's edge to the content edge SHALL act as the click/tap hit zone. Hit zones SHALL NOT extend beyond the reader pane or intercept input to adjacent panes such as the sidebar or article list, and article text SHALL NOT run beneath them.

#### Scenario: Chevrons appear in margins when prev/next articles exist
- **WHEN** user opens an article in reading view and there are items on both sides in the filtered results
- **THEN** ◀ and ▶ chevrons SHALL be visible as 28px icons at reduced opacity (~60%) in the left and right margin gutters, vertically centered

#### Scenario: Chevrons become fully opaque on hover
- **WHEN** user moves cursor into the margin hit zone
- **THEN** the corresponding chevron SHALL transition to full opacity with a smooth CSS animation

#### Scenario: Left chevron is ghosted at first item
- **WHEN** user is reading the first item in the filtered results
- **THEN** left chevron SHALL appear ghosted (non-interactive, reduced opacity) and SHALL NOT respond to clicks

#### Scenario: Right chevron is ghosted at last item
- **WHEN** user is reading the last item in the filtered results
- **THEN** right chevron SHALL appear ghosted (non-interactive, reduced opacity) and SHALL NOT respond to clicks

#### Scenario: Both chevrons hidden when only one item exists
- **WHEN** the filtered results contain only one article
- **THEN** neither chevron SHALL appear

#### Scenario: Clicking chevron navigates to prev/next article
- **WHEN** user clicks a non-ghosted chevron
- **THEN** the article SHALL navigate to the corresponding prev/next item using the same path as j/k keyboard navigation

#### Scenario: Hit zone stays within the reader in the desktop workspace
- **GIVEN** the sidebar and article list are shown beside the reader
- **WHEN** user clicks or hovers anywhere in the sidebar or article list
- **THEN** the input SHALL reach that pane and SHALL NOT trigger chevron navigation

### Requirement: Chrome simplification
The sticky reading chrome SHALL display only a back arrow (no text) where applicable, the chrome title within a flex spacer, and action buttons that act on the open article or reading layout (focus mode, star, open original, and a More menu holding ranking feedback), as 36px buttons with 20px icons. It SHALL NOT display a keyboard-shortcuts button, library activity or pending list actions. Feed name and relative time SHALL NOT appear in the chrome.

#### Scenario: Chrome shows back arrow only (no "All" text)
- **WHEN** user is in reading view
- **THEN** the leftmost chrome element SHALL be a back arrow icon with no accompanying text label

#### Scenario: No feed name or relative time in chrome
- **WHEN** user is in reading view
- **THEN** the chrome SHALL NOT display the feed name or relative time

#### Scenario: No transient or unrelated controls in chrome
- **WHEN** user is in reading view while library updates run or arrivals are pending
- **THEN** the chrome SHALL NOT display an activity icon, a Show action or a keyboard-shortcuts button

## REMOVED Requirements

### Requirement: Mobile chevron navigation
**Reason**: Previous and next live in the mobile bottom bar, not in the top chrome.
**Migration**: See "Mobile reading chrome SHALL use a bottom action bar" in reader-ui.
