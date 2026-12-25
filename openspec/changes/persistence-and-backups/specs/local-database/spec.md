# Spec Delta

## ADDED Requirements

### Requirement: Pending restore applied at startup
When a restore has been staged, the backend SHALL, at the next startup and before checking the schema version or applying migrations, replace the database file with the staged copy. It SHALL keep the replaced database next to it as `pedidos.before-restore.db`, replacing any earlier one. If the app stops partway through, the next startup SHALL finish the same replacement. Startup SHALL never open a mix of the old and restored files.

#### Scenario: Restart after a restore
- **GIVEN** a restore of a valid backup was staged and the app restarted
- **WHEN** the backend starts
- **THEN** it opens the restored data, and the previous database is kept as `pedidos.before-restore.db` in the data folder

#### Scenario: Crash during the replacement
- **GIVEN** the app stopped after the old database was moved aside but before the restored copy took its place
- **WHEN** the app is started again
- **THEN** the replacement is completed, the restored data is opened, and the moved-aside database is still kept as `pedidos.before-restore.db`

#### Scenario: Restored backup needs migrations
- **GIVEN** the staged copy is at an older schema version
- **WHEN** the backend starts
- **THEN** the replacement happens first and the pending migrations are then applied to the restored data

#### Scenario: No restore staged
- **WHEN** the backend starts and no restore is staged
- **THEN** the database opens as usual and no file in the data folder is moved or replaced

### Requirement: Data survives uninstall and reinstall
Uninstalling the app with the installer's default options SHALL leave the app-data folder and its database in place, on Windows and on Linux. Installing the app again SHALL open that same data.

#### Scenario: Uninstall on Windows
- **GIVEN** the app was installed with its Windows installer and has data
- **WHEN** it is uninstalled without changing the uninstaller's default options
- **THEN** the folder `%APPDATA%\bo.restaurante.pedidos\` and its database are still there

#### Scenario: Uninstall on Linux
- **GIVEN** the app was installed from its Linux package and has data
- **WHEN** the package is removed
- **THEN** the app-data folder under `~/.local/share/` and its database are still there

#### Scenario: Reinstall
- **GIVEN** the app was uninstalled and its app-data folder kept
- **WHEN** the same or a newer version is installed and started
- **THEN** it opens the existing database and the earlier data is shown
