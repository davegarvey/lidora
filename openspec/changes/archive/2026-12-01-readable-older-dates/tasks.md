## Implementation
- [x] Replace the month buckets in `humanRelativeTime` with day-and-month labels, adding the year outside the current year.
- [x] Add `fullTimestamp` and render the reader byline date as `<time datetime title>`.

- [x] Handle invalid stored dates and identify first-seen dates in the tooltip.

## Validation
- [x] Add unit tests for the weekday, current-year, earlier-year and 7–59 day cases.
- [x] Run typecheck, lint, unit tests and strict OpenSpec validation; check the byline in the browser.
- [x] Cover the invalid date and first-seen cases in the reader tests.
