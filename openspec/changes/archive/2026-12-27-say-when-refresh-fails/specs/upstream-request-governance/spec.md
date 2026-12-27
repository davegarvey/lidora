## ADDED Requirements

### Requirement: Requested refreshes after connection faults
A refresh of the current selection requested while the browser reports that it is offline SHALL request no feed and SHALL mark no feed as failed. When a feed's last request could not reach the Lidora server, a requested refresh SHALL try that feed again before its retry time. Retry times set after a response from the server SHALL still apply.

#### Scenario: Requested while offline
- **WHEN** the user requests a refresh while offline
- **THEN** no feed is requested or marked as failed

#### Scenario: Connection returns
- **WHEN** a refresh failed to reach the server and the user requests another within a minute
- **THEN** the feeds are requested again
