# phone-gestures Specification

## Purpose

Support the touch gestures phone readers expect in the article list and feed drawer.

## Requirements

### Requirement: Pull to refresh
On touch input, pulling the article list down from its top SHALL refresh the selected feeds when the pull passes the commit distance and is released. The Refresh action SHALL remain available without the gesture.

#### Scenario: Full pull
- **WHEN** the list is at its top and the reader pulls down past the commit distance and releases
- **THEN** the selected feeds SHALL refresh and an indicator SHALL confirm it

#### Scenario: Other drags
- **WHEN** the pull is too short, is mainly sideways, or starts below the top of the list
- **THEN** no refresh SHALL start

### Requirement: Swipe closes the drawer
While the phone feed drawer is open, a leftward swipe on the drawer or its backdrop SHALL close it past the commit distance and otherwise return it to rest. A rightward swipe from the screen edge SHALL NOT open the drawer.

#### Scenario: Swipe left
- **WHEN** the reader swipes left on the open drawer past the commit distance
- **THEN** the drawer SHALL close

#### Scenario: Scrolling the feed list
- **WHEN** the reader drags mainly vertically in the drawer
- **THEN** the drawer SHALL stay open
