## MODIFIED Requirements

### Requirement: Chrome title visibility

On viewports wider than 768px, when the article title has scrolled past the sticky chrome, the chrome SHALL display the article title in its spacer area so the user retains reading context.

#### Scenario: Title appears on scroll

- **WHEN** the user scrolls the article body so that the `<h1>` top edge is above the bottom of the sticky chrome
- **THEN** the chrome SHALL show the article title in the spacer area

#### Scenario: Title hides when at top

- **WHEN** the user scrolls the article body so that the `<h1>` top edge is at or below the bottom of the sticky chrome
- **THEN** the chrome SHALL NOT show the article title in the spacer area

#### Scenario: Fade transition

- **WHEN** the chrome title visibility changes
- **THEN** the transition SHALL use a 150ms opacity fade

### Requirement: Chrome column alignment

On desktop, the chrome's content area SHALL align to the same column width and left edge as the article body (`--measure: 65ch` plus space for the margin chevrons), ensuring the title in the chrome shares the same x-position as the `<h1>` in the body.

#### Scenario: Desktop alignment

- **WHEN** the viewport width is greater than `65ch + 48px` (column + padding)
- **THEN** the chrome's inner content SHALL be constrained to the article body's maximum width and centered, matching the article body

#### Scenario: Mobile fill

- **WHEN** the viewport width is less than or equal to `65ch + 48px`
- **THEN** the chrome's inner content SHALL fill the full chrome width
