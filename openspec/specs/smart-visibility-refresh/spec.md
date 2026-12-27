# smart-visibility-refresh Specification

## Purpose
Avoid unnecessary refreshes when the tab regains visibility or the network reconnects, refreshing only after a meaningful absence and throttling repeated online events.

## Requirements

### Requirement: Gate visibilitychange refresh behind absence duration

The system SHALL refresh on return to the page only after an absence of more than 5 minutes. Absence SHALL be measured from the time the page was hidden, or from the last activity if the user was already idle then. The refresh SHALL reload local data, run `pullIfStale(30_000)` and then refresh due feeds. A failed pull SHALL NOT prevent the feed refresh.

#### Scenario: Tab hidden for less than 5 minutes
- **WHEN** an active user hides the tab and returns less than 5 minutes later
- **THEN** no IDB reload, D1 pull, or UI update SHALL occur

#### Scenario: Tab hidden for 5+ minutes, user was active
- **WHEN** the tab becomes visible after being hidden for more than 5 minutes
- **AND** the user was not idle when the tab was hidden
- **THEN** the system SHALL call `reloadFeeds()`, `reloadItems()` and `pullIfStale(30_000)`, and refresh due feeds
- **AND** new articles SHALL be offered without waiting for input

#### Scenario: Tab hidden for 5+ minutes, user was idle
- **WHEN** the tab becomes visible after being hidden for more than 5 minutes
- **AND** the user was idle when the tab was hidden
- **THEN** the system SHALL refresh exactly as it does for a user who was active

#### Scenario: Idle spell followed by a brief hide
- **WHEN** the user was idle for 20 minutes, the tab was then hidden for 1 minute, and it becomes visible
- **THEN** the system SHALL refresh as for any absence of more than 5 minutes

#### Scenario: Sync pull fails on return
- **WHEN** the pull on return fails
- **THEN** due feeds SHALL still be refreshed

### Requirement: Throttle online event pulls

The `online` event listener SHALL use `pullIfStale` with a 2-minute threshold instead of `pullNow()` to avoid D1 request bursts during network flapping. If the page is visible and the user is not idle, it SHALL then refresh due feeds.

#### Scenario: Network returns after brief outage
- **WHEN** the `online` event fires
- **AND** the last D1 pull was less than 2 minutes ago
- **THEN** the system SHALL skip the D1 pull

#### Scenario: Network returns while the reader is present
- **WHEN** the `online` event fires on a visible page and the user is not idle
- **THEN** due feeds SHALL be refreshed

#### Scenario: Network returns to an unattended page
- **WHEN** the `online` event fires while the page is hidden or the user is idle
- **THEN** no feed SHALL be refreshed
