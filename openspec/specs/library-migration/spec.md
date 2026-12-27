# library-migration Specification

## Purpose
Define which records a browser library transfer, backup or restore must preserve, and which inconsistencies it must reject, so that moving a library never loses valid data or leaves the destination partly written.

## Requirements

### Requirement: Valid library transfer

Library transfer SHALL preserve feed statistics even when their feed is no longer subscribed. It SHALL continue to reject article records and article state that refer to missing subscriptions or articles. Invalid transfer data SHALL leave the destination unchanged.

#### Scenario: Move a library with statistics from an unsubscribed feed

- **GIVEN** the source library contains statistics for a feed that is no longer subscribed
- **WHEN** the user moves the library to Lidora
- **THEN** the transfer preserves those statistics and completes without rejecting the library

#### Scenario: Reject article state without its subscription

- **GIVEN** the source library contains an article or article state without its subscription
- **WHEN** the destination validates the transfer
- **THEN** the transfer is rejected and the destination remains unchanged

### Requirement: Restore backups from earlier compatible versions

Restoring a library backup SHALL accept backups made with database version 11 or later, up to the current version. It SHALL refuse any other version and leave the destination unchanged.

#### Scenario: Restore a backup made before an update

- **GIVEN** a library backup made with database version 12
- **WHEN** the user restores it in a release that uses version 13
- **THEN** every backed-up record is restored

#### Scenario: Refuse a backup from a newer version

- **WHEN** the user restores a backup whose database version is newer than the current one
- **THEN** the backup is refused and the destination remains unchanged
