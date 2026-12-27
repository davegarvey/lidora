# refresh-feedback Specification

## Purpose

Acknowledge manual refresh immediately with a still, disabled action while the shared header activity icon covers work through visible reconciliation.

## Requirements

### Requirement: Optimistic visual feedback on refresh-all click

When the user triggers a manual refresh of the current feed selection, the UI SHALL provide immediate visual confirmation that the click was received, before any async work begins. Background feed fetches SHALL not activate this manual-refresh feedback. The shared header activity cue SHALL report ongoing work after its existing delay; the manual action SHALL expose its busy state accessibly without rotating.

#### Scenario: Refresh button shows spinning icon on click
- **WHEN** the user clicks the Refresh button, presses `r`, triggers refresh through the command palette, or activates the empty-state refresh link
- **THEN** the refresh icon SHALL remain still and the button SHALL become disabled synchronously, before any network or IndexedDB operation has completed
- **AND** the accessible name SHALL describe whether the action refreshes all feeds, one feed, or the selected tag feeds

#### Scenario: Visual feedback persists through fetch cycle
- **WHEN** manually refreshing a selected feed scope
- **THEN** the button SHALL remain disabled and its icon SHALL remain still from the moment of the action until sync ingestion, targeted feed processing, relevant storage cleanup, final list reconciliation and a visible rendering opportunity complete, with no gap where the button reverts to its idle state

#### Scenario: Error during refresh does not leave button stuck
- **WHEN** a manual refresh action encounters an error, including a sync server failure, feed fetch failure, or IndexedDB error
- **THEN** the manual activity state SHALL be released in a `finally` block after necessary reconciliation attempts so the button and icon return to their idle state regardless of error

### Requirement: Background auto-refresh does not show optimistic feedback
The background tick SHALL NOT trigger optimistic visual feedback, since there is no user action to acknowledge.

#### Scenario: Background tick does not disable button
- **WHEN** the periodic auto-refresh tick runs
- **THEN** the refresh button SHALL remain enabled unless a manual refresh is in progress, and its icon SHALL remain still

### Requirement: A requested refresh reports failure
When a refresh the user requested ends with at least half of the requested feeds not refreshed, the app SHALL show a short notice that says so and names the feed when only one was requested. The notice SHALL be announced to assistive technology, SHALL disappear after six seconds and SHALL be cleared when another requested refresh starts. Feeds removed by their publisher SHALL not be counted.

#### Scenario: Every feed fails
- **WHEN** the user pulls the list down and no requested feed can be refreshed
- **THEN** a notice says that the feeds could not be refreshed

#### Scenario: One broken feed among many
- **WHEN** the user refreshes ten feeds and one fails
- **THEN** no notice appears

#### Scenario: Background failure
- **WHEN** feeds fail during a background refresh
- **THEN** no notice appears

### Requirement: A requested refresh reports being offline
When the user requests a refresh while the browser reports that it is offline, the app SHALL say that the device is offline and that saved articles are shown.

#### Scenario: Pull to refresh while offline
- **WHEN** the user pulls the list down while offline
- **THEN** a notice says that the device is offline
