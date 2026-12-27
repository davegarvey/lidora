## ADDED Requirements

### Requirement: Restore backups from earlier compatible versions

Restoring a library backup SHALL accept backups made with database version 11 or later, up to the current version. It SHALL refuse any other version and leave the destination unchanged.

#### Scenario: Restore a backup made before an update

- **GIVEN** a library backup made with database version 12
- **WHEN** the user restores it in a release that uses version 13
- **THEN** every backed-up record is restored

#### Scenario: Refuse a backup from a newer version

- **WHEN** the user restores a backup whose database version is newer than the current one
- **THEN** the backup is refused and the destination remains unchanged
