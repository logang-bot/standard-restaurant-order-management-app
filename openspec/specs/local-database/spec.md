# local-database Specification

## Purpose

Where the restaurant's data lives on the laptop and how its structure is upgraded safely from one app version to the next, so no data is lost on crashes, updates or uninstalls.

## Requirements

### Requirement: Database in the app-data folder
In release builds the backend SHALL keep the database as a single SQLite file inside the operating system's per-user application data folder (on Windows under `%APPDATA%`, on Linux under `$XDG_DATA_HOME` or `~/.local/share`), never inside the installation folder. Development builds SHALL use a folder inside the project instead. The folder and file SHALL be created on first launch.

#### Scenario: First launch
- **GIVEN** the app-data folder does not exist
- **WHEN** the application starts
- **THEN** the folder and the database file are created there and the app starts normally

#### Scenario: Later launch
- **GIVEN** a database file from an earlier launch exists
- **WHEN** the application starts
- **THEN** it opens that same file, and earlier data is still there

#### Scenario: Development build
- **GIVEN** an installed release of the app with its database in the app-data folder
- **WHEN** a development build of the app is started on the same machine
- **THEN** it creates and uses its own database in a folder inside the project, and the installed app's database is not opened or modified

#### Scenario: User folder with spaces or accents
- **GIVEN** the user's home or profile folder name contains spaces or non-ASCII characters (for example `C:\Users\José Pérez`)
- **WHEN** the application starts
- **THEN** the database is created and opened in the app-data folder normally, on both Linux and Windows

### Requirement: Crash-safe write mode
The database SHALL run in write-ahead-log mode with durable commits, so that a crash or power cut never leaves a half-written transaction.

#### Scenario: Power cut during a write
- **GIVEN** a transaction is being written
- **WHEN** the process is killed before the commit completes
- **THEN** on the next launch the database opens without errors and contains either all of that transaction's changes or none of them

### Requirement: Versioned migrations at startup
The database structure SHALL be defined by numbered migrations shipped inside the app. At startup, the backend SHALL apply, in order, every migration newer than the database's current schema version, each in its own transaction, before serving any request. This change ships one baseline migration with no domain tables.

#### Scenario: New database
- **WHEN** the app starts with a new, empty database
- **THEN** all shipped migrations are applied and the schema version equals the number of the latest migration

#### Scenario: Up-to-date database
- **WHEN** the app starts with a database already at the latest schema version
- **THEN** no migration runs and the data is unchanged

#### Scenario: Older database after an app update
- **GIVEN** a database at schema version N and an app that ships migrations up to N+2
- **WHEN** the app starts
- **THEN** migrations N+1 and N+2 are applied in order and existing data is kept

### Requirement: Failed migration leaves the database unchanged
If a migration fails, the backend SHALL roll back that migration, SHALL leave the database at the last successfully applied version, and SHALL NOT serve requests. The app SHALL show a Spanish error message instead of starting.

#### Scenario: Migration fails
- **GIVEN** a database at version N and a migration N+1 that fails partway
- **WHEN** the app starts
- **THEN** the database is still at version N with none of migration N+1's changes, and the window shows the startup error message

### Requirement: Newer databases are refused
If the database's schema version is higher than the latest migration the app knows, the backend SHALL refuse to open it for use and SHALL NOT modify it. The app SHALL show a Spanish error message saying the data was created by a newer version of the app.

#### Scenario: Older app opens a newer database
- **GIVEN** a database at a schema version higher than the app's latest migration (for example, after downgrading the app)
- **WHEN** the app starts
- **THEN** the database file is not modified, no request is served, and the window shows the "newer version" error message

### Requirement: Only the backend opens the database
The backend SHALL be the only component that opens the database file. The UI SHALL NOT read or write it directly and SHALL reach data only through the HTTP API.

#### Scenario: UI needs data
- **WHEN** the UI needs any stored data
- **THEN** it requests it from the HTTP API, and no UI code opens the database file or runs SQL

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
