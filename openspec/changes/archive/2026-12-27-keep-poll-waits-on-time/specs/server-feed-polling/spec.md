## ADDED Requirements

### Requirement: Posting-rate waits allow for run timing

After a successful poll the server SHALL make the URL due one minute before its posting-rate wait ends, so that the time between a run starting and the URL being polled does not delay it by a further run. Upstream freshness hints, retry delays and failure back-off SHALL NOT be shortened.

#### Scenario: Wait is a multiple of the run interval
- **WHEN** a URL with a 30-minute wait is polled one second after its run started
- **THEN** it SHALL be due when the run 30 minutes later starts

#### Scenario: Publisher freshness is longer than the wait
- **WHEN** a feed's freshness period ends after its posting-rate wait
- **THEN** the URL SHALL NOT be due before that period ends
