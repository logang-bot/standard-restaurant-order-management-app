# Spec Delta

## ADDED Requirements

### Requirement: Restore confirmation without data
While the app holds no restaurant data, the restore confirmation SHALL state the date and time of the backup, that getting into Administrar will need a manager's PIN or the recovery code from that backup, and that the app will restart. It SHALL NOT mention current data or the *Antes de restaurar* copy.

#### Scenario: Restoring during the setup
- **GIVEN** the app holds no restaurant data
- **WHEN** someone chooses the backup of 24 December 22:05 in the setup
- **THEN** the confirmation names 24 December 22:05, the PIN or recovery code that will be needed, and the restart, and says nothing about replacing data

#### Scenario: With data
- **GIVEN** the app holds a menu
- **WHEN** a manager restores a backup from *Copias de seguridad*
- **THEN** the confirmation says that the current data will be replaced and saved first

### Requirement: Empty copies never displace data
A backup of a database without restaurant data SHALL NOT delete any other backup, whether it is taken on demand, automatically or before a restore. When old backups are deleted, it SHALL never count as the latest backup of its day.

#### Scenario: Restoring on a new laptop
- **GIVEN** a folder holds backups of the last 90 days, made on a laptop that kept 90 days
- **WHEN** one of them is restored on a new laptop without data
- **THEN** every backup in the folder is still there after the restart

#### Scenario: Closing the app during the setup
- **GIVEN** the setup was given a folder with backups older than 30 days, and no data was entered yet
- **WHEN** the app is closed and its backup succeeds
- **THEN** no backup in the folder is deleted

#### Scenario: Empty copy later on the same day
- **GIVEN** a day five days ago has a backup with data at 12:10 and an empty one at 22:05
- **WHEN** a new backup of a database with data succeeds
- **THEN** the 12:10 backup is kept and the 22:05 one is deleted

## MODIFIED Requirements

### Requirement: Keep backups by days
After each successful backup of a database that holds restaurant data, the backend SHALL delete backups in the current folder according to the days to keep (N):
- every backup from the last 48 hours is kept;
- for older days within the last N days, only the latest backup of each day is kept;
- every *Antes de restaurar* backup within the last N days is kept;
- backups older than N days are deleted.

The backup just written SHALL never be deleted. Only listed backups SHALL be counted or deleted.

#### Scenario: Many closes a day still keep a month
- **GIVEN** the days to keep is 30 and the app was closed five times a day for 40 days
- **WHEN** a new backup succeeds
- **THEN** the folder holds every backup from the last 48 hours, one backup for each earlier day back to 30 days ago, and nothing older

#### Scenario: Two backups on an older day
- **GIVEN** a day five days ago has backups at 12:10 and 22:05
- **WHEN** a new backup succeeds
- **THEN** the 22:05 backup is kept and the 12:10 backup is deleted

#### Scenario: Before-restore backup is protected
- **GIVEN** an *Antes de restaurar* backup from ten days ago, and a later regular backup from that same day
- **WHEN** a new backup succeeds
- **THEN** both are kept

#### Scenario: Lowering the days to keep
- **GIVEN** the folder holds backups from the last 30 days
- **WHEN** a manager sets the days to keep to 10 and the next backup succeeds
- **THEN** no backup older than 10 days remains

#### Scenario: Other files in the folder
- **GIVEN** the backup folder also contains other files (for example `fotos.zip`, or `pedidos-copia.db` renamed by hand)
- **WHEN** backups are deleted to follow the days to keep
- **THEN** those other files are never deleted

#### Scenario: Failed backup deletes nothing
- **WHEN** a backup fails
- **THEN** no existing backup file is deleted

#### Scenario: Laptop clock set back
- **GIVEN** the laptop's clock was set back by a year
- **WHEN** a backup succeeds
- **THEN** the backup just written is kept even though it appears older than the others

### Requirement: Restore keeps the backup settings
A restore SHALL keep the backup folder, the days to keep and the backup status that were in effect before it, instead of the values stored in the restored backup. If nobody has set the days to keep on this laptop, the ones in the backup SHALL be used.

#### Scenario: Restoring a backup made before the folder changed
- **GIVEN** a backup made while the folder was A, and the current folder is B
- **WHEN** a manager restores that backup
- **THEN** after the restart the backup folder is still B, and new backups are written to B

#### Scenario: Status after a restore
- **WHEN** a manager restores a backup from a week ago
- **THEN** after the restart the last successful backup shown is the *Antes de restaurar* backup taken just before the restore, and the header shows no "old backup" warning

#### Scenario: Days to keep on a new laptop
- **GIVEN** a backup made while the days to keep were 90, and a new laptop where only the folder was chosen
- **WHEN** that backup is restored
- **THEN** after the restart the days to keep are 90

#### Scenario: Days to keep changed on this laptop
- **GIVEN** a manager set the days to keep to 60 on this laptop
- **WHEN** a backup made while they were 90 is restored
- **THEN** after the restart the days to keep are 60

### Requirement: Restore confirmation explains the change
Before replacing restaurant data, the confirmation SHALL state:
- the date and time of the backup to be restored;
- that the current data will be replaced, and that anything entered after that date and time will not be in the app;
- that the employees, their PINs and the recovery code will also be the ones in that backup;
- that a copy of the current data will be saved first (*Antes de restaurar*), from which the restore can be undone;
- that the app will restart.

#### Scenario: Confirmation content
- **WHEN** a manager chooses to restore the backup of 18 December 14:30
- **THEN** the confirmation names 18 December 14:30, says the current data will be replaced and saved first as *Antes de restaurar*, says the PINs will be the ones from that backup, and says the app will restart

#### Scenario: PIN changed after the backup
- **GIVEN** a manager's PIN was changed after the backup was taken
- **WHEN** that backup is restored
- **THEN** Administrar opens with the PIN from the backup and not with the newer one

### Requirement: Backup warning in the header
The header SHALL show a visible warning when no backup folder is set, or when the last successful backup is more than 48 hours old (or none has ever succeeded). It SHALL be shown to every user, whatever their role, but not during the setup of `first-time-setup`. Clicking it SHALL open the Backups screen, after the manager PIN.

#### Scenario: No folder set
- **WHEN** no backup folder is set
- **THEN** the header shows the warning that backups are not configured

#### Scenario: Old backup
- **GIVEN** a folder is set and the last successful backup is 49 hours old
- **WHEN** the header is shown
- **THEN** it shows the warning that the last backup is old

#### Scenario: Backup just under the limit
- **GIVEN** the last successful backup is 47 hours old
- **WHEN** the header is shown
- **THEN** no backup warning is shown

#### Scenario: Warning clears live
- **GIVEN** the header shows the backup warning
- **WHEN** a backup succeeds
- **THEN** the warning disappears without reloading the app

#### Scenario: Opening the Backups screen from the warning
- **WHEN** the user clicks the backup warning and enters a manager's PIN
- **THEN** the Manage area opens on the Backups screen

#### Scenario: Receptionist sees the warning
- **GIVEN** a receptionist is the current user and the last successful backup is 49 hours old
- **WHEN** the header is shown
- **THEN** it shows the warning, and clicking it asks for a manager's PIN

#### Scenario: During the setup
- **GIVEN** no backup folder is set and there is no active manager
- **WHEN** the setup is shown
- **THEN** the header shows no backup warning

### Requirement: Who sees and dismisses the restored-data notice
The restored-data notice SHALL be shown only while the current user is a manager or while Administrar is open, and not during the setup. The backend SHALL accept dismissing it only in those cases or while there is no active manager, and SHALL refuse it with `manage_locked` otherwise.

#### Scenario: Receptionist is the current user
- **GIVEN** a backup was restored and nobody has dismissed the notice
- **WHEN** a receptionist is the current user and Administrar is closed
- **THEN** the notice isn't shown, and it appears when a manager becomes the current user or opens Administrar

#### Scenario: Dismissing without being a manager
- **WHEN** a request dismisses the notice while the current user is a receptionist and it carries no manager access
- **THEN** it is refused with `manage_locked` and the notice stays

#### Scenario: Restored data has no manager
- **GIVEN** the restored backup has no active manager
- **WHEN** the app restarts
- **THEN** the setup is shown without the notice, and the notice appears when the manager is created and Administrar opens
