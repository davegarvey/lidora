# back-navigation Specification

## Purpose

Make the browser's Back, including phone back buttons and gestures, close what is open or return to the previous screen.

## Requirements

### Requirement: Closing an article leaves no spare history entry
When an article was opened from the article list, closing it inside the app SHALL return to the list's existing history entry. When no list entry lies below the article, closing it SHALL replace the article's entry with the list.

#### Scenario: Several articles read in turn
- **WHEN** the reader opens and closes three articles from the list with the in-app back button
- **THEN** the browser's Back SHALL behave as it did before the first article was opened

#### Scenario: Article loaded from a direct link
- **WHEN** the reader closes an article loaded directly from its URL
- **THEN** the app SHALL show the list and replace the article's history entry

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

### Requirement: Back returns to the previous selection on narrow screens
On narrow screens, choosing a different feed or set of tags in the list SHALL add one history entry, and the browser's Back SHALL restore the previous selection. Tags changed while the drawer is open SHALL count as one choice. On wide screens, choosing a feed or tag in the list SHALL NOT add a history entry.

#### Scenario: Back after choosing a feed
- **WHEN** the reader chooses a feed from the drawer on a narrow screen and goes back
- **THEN** the previously selected list SHALL be shown
