## MODIFIED Requirements

### Requirement: Refresh due feeds on arrival

A refresh caused by the reader arriving (launch, return to the page, idle catch-up or reconnection) SHALL fetch every feed whose learned interval has elapsed, and every feed last checked more than an hour ago, without waiting for jitter, using the normal fetch concurrency limit. Overlapping arrival refreshes SHALL NOT fetch a feed twice. A failed feed SHALL still wait for its retry time.

#### Scenario: Launch with overdue feeds
- **WHEN** the app launches with feeds whose learned interval has elapsed
- **THEN** they SHALL start refreshing at once, no more than four at a time
- **AND** feeds checked within the past hour whose learned interval has not elapsed SHALL NOT be fetched

#### Scenario: Return to a quiet feed
- **WHEN** the reader returns and a feed with a 24-hour learned interval was last checked 3 hours ago
- **THEN** the client SHALL request `/feed` for it

#### Scenario: Scheduled run with a quiet feed
- **WHEN** a scheduled refresh runs while the app stays open and the same feed's learned interval has not elapsed
- **THEN** the client SHALL NOT request `/feed` for it
