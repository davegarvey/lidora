## MODIFIED Requirements

### Requirement: Back closes an open overlay
While the feed drawer, a modal, a More menu or the QR scanner is open, the browser's Back SHALL close it and keep the page beneath. Closing the overlay inside the app SHALL remove its history entry.

#### Scenario: Back with the drawer open
- **WHEN** the drawer is open over the list and the reader goes back
- **THEN** the drawer SHALL close and the list SHALL remain

#### Scenario: Page opened from an overlay
- **WHEN** the reader opens a page or article from an overlay and then goes back
- **THEN** the page beneath the overlay SHALL appear with the overlay closed

#### Scenario: Confirmation still working
- **WHEN** a confirmed action is still running and the reader goes back
- **THEN** the confirmation SHALL stay open

