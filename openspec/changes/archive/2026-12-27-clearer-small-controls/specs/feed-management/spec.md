## ADDED Requirements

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
