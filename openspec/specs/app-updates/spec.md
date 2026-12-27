# app-updates Specification

## Purpose
Define how open tabs move to a newly released version, so that tabs never stay on a version that cannot read the library.

## Requirements

### Requirement: Open tabs move to a new version
When a new version of the app has been installed in the browser, it SHALL take over every open tab without waiting for them to close, and those tabs SHALL reload into it. The first installation SHALL NOT reload the page.

#### Scenario: Update with two tabs open
- **GIVEN** two tabs run an earlier version
- **WHEN** a new version finishes installing
- **THEN** both tabs SHALL reload into the new version
- **AND** a tab showing an article SHALL reopen that article

#### Scenario: Database upgraded before another tab updates
- **GIVEN** one tab has upgraded the database and another still runs the earlier version
- **WHEN** the new version finishes installing
- **THEN** the other tab SHALL show the library again without the user closing any tab

#### Scenario: First visit
- **WHEN** the app is installed in the browser for the first time
- **THEN** the page SHALL NOT reload
