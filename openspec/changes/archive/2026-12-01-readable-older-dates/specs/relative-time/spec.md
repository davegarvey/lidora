## ADDED Requirements

### Requirement: Human relative times switch to absolute dates after a week

`humanRelativeTime(date: Date, now?: number): string` SHALL return "unknown" for invalid, non-positive or future timestamps. It SHALL use relative labels before seven rounded days and otherwise show the day and abbreviated English month, with the year if it differs from the current local year.

#### Scenario: Older date in the current year
- **WHEN** `humanRelativeTime` is called with a date 8 days before `now` in the same year
- **THEN** the result SHALL be the day and abbreviated month, such as `"23 Oct"`

#### Scenario: Date in an earlier year
- **WHEN** `humanRelativeTime` is called with 30 December 2025 and `now` in 2026
- **THEN** the result SHALL be `"30 Dec 2025"`

#### Scenario: Recent date under two rounded days
- **WHEN** a valid date is under two rounded days old
- **THEN** the result SHALL be "just now", "{N}m ago", "{N}h ago" or "yesterday"

#### Scenario: Recent date under a week old
- **WHEN** `humanRelativeTime` is called with a date four days before `now`
- **THEN** the result SHALL be that date's weekday name

### Requirement: Reader byline exposes the exact article timestamp

The reading view byline SHALL render a valid, positive article timestamp inside a `<time>` element whose `datetime` attribute is the ISO 8601 timestamp and whose `title` attribute is the full local date and time. The title SHALL identify a first-seen fallback as "First seen". When the timestamp is invalid or non-positive, the byline SHALL show "unknown".

#### Scenario: Hovering the byline date
- **WHEN** the reader shows an article published at 17:56 on 23 October 2026
- **THEN** the byline date SHALL be a `<time>` element with `datetime` set to that instant in ISO 8601 and a `title` containing the full date and time

#### Scenario: Feed supplied no publication timestamp
- **WHEN** the reader shows an article whose date is the first-seen fallback
- **THEN** the byline date tooltip SHALL prefix the exact first-seen date and time with "First seen"

#### Scenario: Invalid stored timestamp
- **WHEN** the reader shows an article with a timestamp outside the supported date range
- **THEN** the article SHALL render with "unknown" in place of the date and without a `<time>` element
