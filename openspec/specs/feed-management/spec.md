# feed-management Specification

## Purpose
Make adding a feed quick by starting feed discovery as soon as a URL is pasted into the Add Feed input.

## Requirements

### Requirement: Pasting into the Add Feed input SHALL trigger discovery

The Add Feed modal SHALL auto-trigger feed discovery when the user pastes content into the URL input. This replaces the previous behavior of proactively reading the clipboard on mount. The modal SHALL focus the input immediately on open so the user can paste without clicking.

#### Scenario: User pastes a feed URL into the input

- **WHEN** the user opens the Add Feed modal and pastes a URL into the input
- **THEN** the input is focused
- **AND** feed discovery fires automatically with no additional user action

#### Scenario: User pastes a non-URL into the input

- **WHEN** the user pastes content that is not a discoverable feed URL
- **THEN** discovery fires automatically
- **AND** the existing discovery error state is shown (same as pressing Enter on a bad URL)

### Requirement: Addresses without a scheme are accepted
The Add Feed modal SHALL accept a site or feed address without a scheme and SHALL look it up over `https://`. An address with `http://` or `https://` SHALL be used as entered. Other schemes SHALL be rejected.

#### Scenario: Site name only
- **WHEN** the user submits `example.com`
- **THEN** discovery runs for `https://example.com`

### Requirement: Address errors appear on submission
The Add Feed modal SHALL show an address error only after the user submits or pastes an address, and SHALL remove it when the address is edited. When no feed is found, the modal SHALL offer one control to try again and one to cancel.

#### Scenario: Typing an address
- **WHEN** the user has typed part of an address and has not submitted it
- **THEN** no error is shown

#### Scenario: No feed found
- **WHEN** discovery finds no feed
- **THEN** the error explains what to check, and the modal shows one "Try again" button and one "Cancel" button
