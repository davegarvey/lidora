## ADDED Requirements

### Requirement: Mobile drawer

On mobile viewports the drawer SHALL sit above the bottom bar, which stays visible and operable, and SHALL omit the stats, palette and settings actions that the bottom bar offers. On coarse-pointer devices, each feed's edit button SHALL have a hit area of at least 44 × 44 CSS px, and tag chips SHALL be at least 40 px high and 8 px apart.

#### Scenario: Edit a feed on a phone
- **WHEN** the reader taps within 22 px of the centre of a feed's edit button
- **THEN** the feed editor SHALL open and the feed SHALL NOT be selected

## MODIFIED Requirements

### Requirement: Heading row compact actions

The sidebar SHALL render the Add feed and Refresh actions as compact icon buttons inside the Feeds heading row when at least one feed is subscribed. The buttons SHALL have accessible labels and SHALL behave identically to the current full-width actions. On coarse-pointer devices, each button SHALL provide a hit area at least 44 × 44 CSS px while retaining a 20 px icon.

#### Scenario: Feeds heading shows compact actions
- **WHEN** the sidebar is expanded and at least one feed is subscribed
- **THEN** the Feeds heading row shows an add-feed icon button and a refresh icon button next to the heading text

#### Scenario: Adding a feed from the heading
- **WHEN** the user activates the add-feed icon button in the Feeds heading
- **THEN** the add-feed modal opens

#### Scenario: Refreshing all feeds from the heading
- **WHEN** the user activates the refresh icon button in the Feeds heading
- **THEN** all feeds are refreshed when All is selected
- **AND** only the selected feed is refreshed when a feed is selected
- **AND** only feeds matching the selected tags are refreshed when one or more tags are selected

#### Scenario: Refresh in progress
- **WHEN** a manual refresh is in progress
- **THEN** the refresh button is disabled and its icon remains still while the shared header cue reports ongoing activity

#### Scenario: Buttons are accessible
- **WHEN** the heading action buttons are rendered
- **THEN** each button exposes an accessible name describing its action and current refresh scope

#### Scenario: Touch targets fit a finger
- **WHEN** the sidebar heading actions are shown on a coarse-pointer device
- **THEN** each button provides a hit area at least 44 × 44 CSS px
- **AND** its Lucide icon remains 20 px
