# backups Specification

## Purpose

Copies of the restaurant's database kept outside the laptop's own data folder (on a USB stick, a second drive or a cloud-synced folder), taken automatically and restorable, so a dead disk, a stolen laptop or a bad edit never loses the restaurant's data.

## Requirements

### Requirement: Backup folder setting
A manager SHALL be able to choose the folder where backups are written. The backend SHALL save the folder only if it exists and the app can create and remove a file in it. Otherwise the request SHALL be rejected with error code `backup_folder_invalid` and the previous setting kept. The setting SHALL be stored in the database. No folder is set until a manager sets one.

#### Scenario: Valid folder
- **WHEN** a manager chooses an existing folder the app can write to and saves
- **THEN** the folder is saved and the Backups screen shows it

#### Scenario: Folder that does not exist
- **WHEN** the folder sent to the backend does not exist
- **THEN** the request is rejected with `backup_folder_invalid`, the previous folder (or none) stays set, and the screen shows the Spanish error text for that code

#### Scenario: Read-only folder
- **WHEN** the chosen folder exists but the app cannot create a file in it
- **THEN** the request is rejected with `backup_folder_invalid` and no file is left behind in that folder

#### Scenario: Folder path with spaces or accents
- **WHEN** a manager chooses a folder whose path contains spaces or non-ASCII characters (for example `D:\Copias José`), on Linux or on Windows
- **THEN** the folder is saved and later backups are written there

#### Scenario: Changing the folder
- **GIVEN** backups already exist in folder A
- **WHEN** a manager changes the backup folder to folder B
- **THEN** the files in folder A are neither moved nor deleted, new backups are written to folder B, and the Backups screen lists the backups in folder B

#### Scenario: Restoring onto a new laptop
- **GIVEN** a newly installed app with no data, and a drive holding backups made on another laptop
- **WHEN** a manager sets the backup folder to the folder on that drive
- **THEN** the Backups screen lists those backups newest first, each with the date and time recorded in it, and any of them can be restored

### Requirement: Days of backups to keep
A manager SHALL be able to set how many days of backups are kept, as a whole number from 2 to 365. The default SHALL be 30. A value outside that range SHALL be rejected with error code `bad_request` and the previous value kept.

#### Scenario: Default value
- **WHEN** no value has been set
- **THEN** the Backups screen shows that backups from the last 30 days are kept

#### Scenario: Value out of range
- **WHEN** a manager tries to save 1, 366, or a value that is not a whole number
- **THEN** the request is rejected with `bad_request` and the previous value stays in effect

### Requirement: Backup settings are changed explicitly
The Backups screen SHALL show the folder and the days to keep as read-only values with a *Cambiar* button. *Cambiar* SHALL make them editable and show *Guardar* and *Cancelar*. *Guardar* SHALL save both, show *Cambios guardados* and return to read-only. *Cancelar* SHALL discard the edits without saving. Lowering the days to keep SHALL ask for confirmation before saving. In the PIN-free mode, saving SHALL also need a manager's PIN.

#### Scenario: Save a change
- **GIVEN** the settings are shown read-only
- **WHEN** a manager clicks *Cambiar*, changes the days from 30 to 90 and clicks *Guardar*
- **THEN** the value is saved, *Cambios guardados* is shown, and the settings are read-only again showing 90

#### Scenario: Cancel a change
- **GIVEN** a manager clicked *Cambiar* and edited the folder or the days
- **WHEN** they click *Cancelar*
- **THEN** nothing is sent to the backend and the previous values are shown read-only

#### Scenario: Days that aren't valid
- **GIVEN** a manager clicked *Cambiar*
- **WHEN** they leave the days empty, or enter anything but a whole number from 2 to 365, and click *Guardar*
- **THEN** the error is shown at that field, no confirmation opens and nothing is saved

#### Scenario: Opening Administrar again while editing
- **GIVEN** a manager is editing the settings
- **WHEN** they click *Administrar*, the backup warning or a button of the restored-data notice
- **THEN** what they typed is still there

#### Scenario: Lowering the days asks first
- **GIVEN** the days to keep is 30
- **WHEN** a manager changes it to 10 and clicks *Guardar*
- **THEN** a confirmation explains that backups older than 10 days will be deleted at the next backup, and the value is saved only if the manager confirms

#### Scenario: Save rejected
- **WHEN** the backend rejects the save (for example with `backup_folder_invalid`)
- **THEN** the fields stay editable with the manager's input, and the Spanish text for the error is shown

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** someone changes the days from 30 to 10, clicks *Guardar* and confirms
- **THEN** a manager's PIN is asked for, and the value is saved only once it is entered

#### Scenario: PIN cancelled
- **GIVEN** the PIN-free mode is on and the pad asks for a manager's PIN for a new folder
- **WHEN** someone cancels it
- **THEN** nothing is saved, and the fields stay editable with what was typed

### Requirement: Guidance on the Backups screen
The Backups screen SHALL show, next to the folder, a hint that backups must be kept off the laptop (a cloud-synced folder, or a USB stick that does not stay plugged into the laptop). Next to the restore action it SHALL state that restoring is for lost data or a lost laptop, and that orders are corrected from the order screen.

#### Scenario: Hints shown
- **WHEN** the Backups screen is opened
- **THEN** it shows the hint about keeping backups off the laptop next to the folder, and the note about when to restore next to the list of backups

### Requirement: Consistent backup copy
Each backup SHALL be a complete, consistent copy of the database at one moment, taken while the app keeps working. The file SHALL appear in the backup folder under its final name only once it is fully written, and an interrupted backup SHALL NOT leave a file with a final backup name.

#### Scenario: Backup while orders are being written
- **GIVEN** the app is writing to the database
- **WHEN** a backup is taken
- **THEN** the writes succeed, and the backup file opens as a valid database that passes SQLite's integrity check and contains every transaction committed before the copy started, with none half-applied

#### Scenario: Folder disappears during a backup
- **WHEN** the backup folder becomes unreachable while a backup is being written (for example, the USB stick is pulled out)
- **THEN** the backup is recorded as failed, no file with a final backup name is left in the folder, and the app keeps working normally

### Requirement: Backup details recorded inside the copy
Each backup SHALL record inside the file:
- the moment it was taken;
- its kind: a regular backup, or one taken just before a restore (*Antes de restaurar*), together with the date of the backup being restored;
- whether the copied database held no restaurant data.

The app SHALL show these details, not ones derived from the file name. If they cannot be read, the time in the file name SHALL be shown instead.

#### Scenario: Renamed file keeps its date
- **GIVEN** a backup taken on 20 December at 14:30
- **WHEN** its file is renamed to another valid backup name with a different date
- **THEN** the Backups screen still shows it as taken on 20 December at 14:30

#### Scenario: Before-restore copy is labelled
- **WHEN** a backup is taken just before restoring the copy of 18 December 14:30
- **THEN** the Backups screen shows it with the label *Antes de restaurar* and the note that it holds the data from before restoring the copy of 18 December 14:30

### Requirement: Backup file names
Backup files SHALL be named `pedidos-YYYY-MM-DD_HHMMSS.db` with the laptop's local date and time when the backup was taken. If a file with that name already exists, a numeric suffix SHALL be added (`pedidos-YYYY-MM-DD_HHMMSS-2.db`). An existing file SHALL never be overwritten. Only files with names of this form are listed as backups.

#### Scenario: Normal name
- **WHEN** a backup is taken at 14:30:05 local time on 25 December 2026
- **THEN** its file is named `pedidos-2026-12-25_143005.db`

#### Scenario: Two backups in the same second
- **GIVEN** `pedidos-2026-12-25_143005.db` already exists in the backup folder
- **WHEN** another backup is taken in that same second
- **THEN** it is named `pedidos-2026-12-25_143005-2.db` and the first file is unchanged

#### Scenario: Other files are not listed
- **GIVEN** the folder also contains `fotos.zip` and a sync tool's conflict copy `pedidos-2026-12-25_143005 (1).db`
- **WHEN** the Backups screen lists the backups
- **THEN** neither file is listed

### Requirement: Development builds keep their backups apart
Development builds SHALL name their backups `pedidos-dev-YYYY-MM-DD_HHMMSS.db` (with the same `-N` suffix rule). They SHALL list, restore and delete only backups with that prefix. Release builds SHALL ignore files with the `dev-` prefix. A development build and the installed app SHALL never see or delete each other's backups, even when both use the same folder.

#### Scenario: Shared folder
- **GIVEN** the installed app and a development build use the same backup folder, holding `pedidos-2026-12-20_220500.db` and `pedidos-dev-2026-12-21_101500.db`
- **WHEN** each opens its Backups screen
- **THEN** the installed app lists only `pedidos-2026-12-20_220500.db`, and the development build lists only `pedidos-dev-2026-12-21_101500.db`

#### Scenario: Retention in a development build
- **GIVEN** a development build uses a folder that also holds the installed app's backups
- **WHEN** it deletes old backups after a successful backup
- **THEN** none of the installed app's backups is deleted

#### Scenario: Testing a real backup in development
- **GIVEN** a copy of an installed app's backup renamed to `pedidos-dev-2026-12-20_220500.db`
- **WHEN** a development build lists the folder
- **THEN** that copy is listed and can be restored into the development database only

### Requirement: Automatic backup when the app closes
When the app is closed normally, a backup SHALL be taken before it exits, as long as a backup folder is set. Closing SHALL never wait more than 15 seconds for this backup. If it doesn't finish in time or fails, the app SHALL still close and the failure SHALL be recorded.

#### Scenario: Normal close
- **GIVEN** a backup folder is set and reachable
- **WHEN** the user closes the app
- **THEN** a new backup file appears in the folder and the app exits

#### Scenario: Close with the folder unreachable
- **GIVEN** the backup folder is set but unreachable
- **WHEN** the user closes the app
- **THEN** the app exits without waiting more than 15 seconds, and the next launch shows the failure as the last backup error

#### Scenario: Close with no folder set
- **GIVEN** no backup folder is set
- **WHEN** the user closes the app
- **THEN** no backup is attempted and the app exits at once

### Requirement: Daily automatic backup while running
While the app is running and a backup folder is set, the backend SHALL take a backup whenever 24 hours or more have passed since the last successful backup, or no backup has ever succeeded. It SHALL check about one minute after startup and then at least once an hour. Any successful backup counts, including one taken at close or on demand.

#### Scenario: App left running all day
- **GIVEN** the last successful backup was 24 hours ago and the app is running
- **WHEN** the next hourly check runs
- **THEN** a backup is taken

#### Scenario: Recent backup
- **GIVEN** the last successful backup was 23 hours ago
- **WHEN** a check runs
- **THEN** no backup is taken

#### Scenario: Day missed because of a power cut
- **GIVEN** the laptop lost power, so no close backup was taken, and the last successful backup is 30 hours old
- **WHEN** the app is started again
- **THEN** a backup is taken within about a minute of startup

#### Scenario: Failure is retried
- **GIVEN** a daily backup failed because the folder was unreachable
- **WHEN** the folder becomes reachable again and the next hourly check runs
- **THEN** a backup is taken

### Requirement: Back up on demand
The Backups screen SHALL offer *Hacer copia ahora*, which takes a backup immediately and shows whether it succeeded. Only one backup or restore SHALL run at a time. A request made while one is running SHALL be rejected with error code `backup_in_progress`. With no folder set, the request SHALL be rejected with `backup_folder_unavailable`.

#### Scenario: Successful backup now
- **GIVEN** a backup folder is set and reachable
- **WHEN** a manager clicks *Hacer copia ahora*
- **THEN** a new backup appears at the top of the list, the last successful backup shows *hace un momento*, and a Spanish success message is shown

#### Scenario: Double click
- **WHEN** a manager clicks *Hacer copia ahora* twice quickly
- **THEN** the button is disabled while the first backup runs, and exactly one new backup file is created

#### Scenario: Request while another backup runs
- **GIVEN** a backup is in progress (for example the daily one)
- **WHEN** another backup request reaches the backend
- **THEN** it is rejected with `backup_in_progress`, and the running backup completes normally

#### Scenario: Folder unreachable
- **GIVEN** the backup folder is set but unreachable
- **WHEN** a manager clicks *Hacer copia ahora*
- **THEN** the screen shows the Spanish error text for `backup_folder_unavailable`, and the failure is recorded as the last backup error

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

### Requirement: Unreadable backups never displace readable ones
When old backups are deleted, a backup whose recorded details can't be read SHALL be kept within the last N days, and SHALL never count as the latest backup of its day.

#### Scenario: Damaged backup on an older day
- **GIVEN** a day five days ago has a readable backup at 12:10 and an unreadable one at 22:05
- **WHEN** a new backup succeeds
- **THEN** the 12:10 backup is kept

### Requirement: Backup status
The backend SHALL record the time of the last successful backup and the time and error code of the last failed one. The Backups screen SHALL show:
- the folder and the days to keep;
- the last successful backup as a relative time;
- the last error, if it is newer than the last success;
- the backups in the folder, newest first, each with its date, time, size and, for *Antes de restaurar* backups, that label.

#### Scenario: Status after a success
- **WHEN** a backup succeeds
- **THEN** the screen shows the last successful backup as *hace un momento* and no error

#### Scenario: Error after the last success
- **GIVEN** the last backup failed after an earlier success
- **WHEN** the Backups screen is shown
- **THEN** it shows both the time of the last success and the Spanish text for the last error

#### Scenario: Folder unreachable while viewing
- **GIVEN** the backup folder is set but unreachable
- **WHEN** the Backups screen is opened
- **THEN** it shows that the folder can't be reached, shows the last recorded status, and offers no backups to restore

### Requirement: Backup warning in the header
The header SHALL show a visible warning when no backup folder is set, or when the last successful backup is more than 48 hours old (or none has ever succeeded). It SHALL be shown to every user, whatever their role, but not during the setup of `first-time-setup`. Clicking it SHALL open the Backups screen, after the manager PIN unless the PIN-free mode is on.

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

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on and the last successful backup is 49 hours old
- **WHEN** a receptionist clicks the warning and then *Hacer copia ahora*
- **THEN** no PIN is asked for, the backup is taken and the warning disappears

### Requirement: Backup status event
Whenever the backup settings, the backup status or the restored-data notice change, the backend SHALL publish a `backups.status_changed` event on the live event channel. Its data SHALL carry the same status the Backups screen, the header warning and the notice use.

#### Scenario: Event after a backup
- **GIVEN** a client is connected to the event channel
- **WHEN** a backup succeeds
- **THEN** the client receives a `backups.status_changed` event whose data shows the new last-success time and no warning

### Requirement: Restore a backup
A manager SHALL be able to choose one of the backups listed in the current folder and restore it after a confirmation and, in the PIN-free mode, with a manager's PIN. The app SHALL then restart and show the restored data. Only backups listed in the configured folder can be restored. Any other name SHALL be rejected with error code `backup_not_found`. A restore SHALL replace all current data with the backup's data; it never merges them.

#### Scenario: Successful restore
- **GIVEN** the folder holds a valid backup from 20 December
- **WHEN** a manager chooses it and confirms
- **THEN** the app restarts, and the data shown is exactly the data from that backup

#### Scenario: Data entered after the backup
- **GIVEN** orders were entered on 21 and 22 December
- **WHEN** a manager restores the backup from 20 December
- **THEN** those orders are not in the app after the restart, and they remain only in the *Antes de restaurar* backup

#### Scenario: Cancel the confirmation
- **WHEN** a manager chooses a backup and then cancels the confirmation
- **THEN** nothing is restored and no backup is taken

#### Scenario: Name that is not a listed backup
- **WHEN** a restore request names a file that is not a backup in the folder, or contains a path (for example `../pedidos.db`)
- **THEN** it is rejected with `backup_not_found` and nothing changes

#### Scenario: Same backup restored twice
- **GIVEN** a backup was restored
- **WHEN** a manager restores the same backup again
- **THEN** it succeeds the same way, and the data is again that backup's data

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** someone confirms a restore and cancels the PIN pad
- **THEN** nothing is restored and no backup is taken

### Requirement: Restore confirmation explains the change
Before replacing restaurant data, the confirmation SHALL state:
- the date and time of the backup to be restored;
- that the current data will be replaced, and that anything entered after that date and time will not be in the app;
- that the employees, their PINs, the PIN settings and the recovery code will also be the ones in that backup;
- that a copy of the current data will be saved first (*Antes de restaurar*), from which the restore can be undone;
- that the app will restart.

#### Scenario: Confirmation content
- **WHEN** a manager chooses to restore the backup of 18 December 14:30
- **THEN** the confirmation names 18 December 14:30, says the current data will be replaced and saved first as *Antes de restaurar*, says the PINs will be the ones from that backup, and says the app will restart

#### Scenario: PIN changed after the backup
- **GIVEN** a manager's PIN was changed after the backup was taken
- **WHEN** that backup is restored
- **THEN** Administrar opens with the PIN from the backup and not with the newer one

#### Scenario: PIN-free mode in the backup
- **GIVEN** the PIN-free mode was on when the backup was taken, and it is off now
- **WHEN** a manager chooses to restore it
- **THEN** the confirmation says that the PIN settings will also be the ones from that backup

### Requirement: Restore checks the backup first
Before changing anything, the backend SHALL check that the chosen backup:
- opens as a database and passes SQLite's integrity check (otherwise it rejects the restore with `backup_invalid`);
- is not at a schema version newer than the app supports (otherwise `backup_too_new`).

A backup at an older schema version SHALL be accepted and migrated at the restart like any older database.

#### Scenario: Damaged backup
- **WHEN** a manager restores a backup file that is damaged or is not a database
- **THEN** the restore is rejected with `backup_invalid`, the current data is unchanged, and the app does not restart

#### Scenario: Backup from a newer app version
- **WHEN** a manager restores a backup whose schema version is newer than the app's latest migration
- **THEN** the restore is rejected with `backup_too_new` and the current data is unchanged

#### Scenario: Backup from an older app version
- **GIVEN** a backup made by an earlier version of the app, at an older schema version
- **WHEN** a manager restores it
- **THEN** the app restarts, the pending migrations are applied, and the restored data is available

### Requirement: Current data is backed up before a restore
Before replacing the current database, the backend SHALL take an *Antes de restaurar* backup of it into the backup folder. If that backup fails, the restore SHALL be refused with error code `restore_failed` and the current data left unchanged.

#### Scenario: Safety backup taken
- **WHEN** a manager restores a backup
- **THEN** a new *Antes de restaurar* backup of the data as it was just before the restore appears in the backup folder

#### Scenario: Undo a restore
- **GIVEN** a manager restored the wrong backup
- **WHEN** they restore the *Antes de restaurar* backup taken by that restore
- **THEN** the data is again exactly what it was before the first restore

#### Scenario: Safety backup fails
- **GIVEN** the safety backup cannot be written
- **WHEN** a manager confirms a restore
- **THEN** the restore is refused with `restore_failed`, the current data is unchanged, and the app does not restart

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

### Requirement: Restored-data notice
After a restore, every screen SHALL show managers a notice until a manager clicks *Seguir con estos datos*. The notice states the date of the restored backup and, if a backup with newer data exists in the folder, that backup's date. Its actions are *Seguir con estos datos*, *Ver copias de seguridad*, and, when a newer backup exists, *Restaurar la copia más reciente*. It SHALL never block or interrupt order entry.

#### Scenario: Notice after a restore
- **WHEN** the app restarts after restoring the backup of 18 December 14:30 and a manager becomes the current user
- **THEN** every screen shows the notice naming 18 December 14:30, and order entry works as usual

#### Scenario: Newer backup in the folder
- **GIVEN** the folder also holds a backup from 24 December 22:05
- **WHEN** the notice is shown
- **THEN** it names 24 December 22:05 as a newer backup and offers *Restaurar la copia más reciente*

#### Scenario: Restored the newest backup
- **GIVEN** no backup in the folder holds newer data than the restored one
- **WHEN** the notice is shown
- **THEN** it names only the restored backup's date and does not offer *Restaurar la copia más reciente*

#### Scenario: Notice survives a restart
- **GIVEN** the notice is shown and nobody has clicked *Seguir con estos datos*
- **WHEN** the app is closed and opened again, and a manager becomes the current user
- **THEN** the notice is still shown

#### Scenario: Continue with the restored data
- **WHEN** a manager clicks *Seguir con estos datos*
- **THEN** the notice disappears on every screen, and the time of that decision and the manager who made it are recorded

### Requirement: Restore the most recent backup from the notice
*Restaurar la copia más reciente* SHALL open the Backups screen through the Manage area's normal entry, with the backup holding the newest data selected and its restore confirmation open. The newest data is the backup with the latest recorded time, ignoring backups of a database that held no restaurant data. Confirming SHALL work as any other restore.

#### Scenario: Undo through the notice on the same laptop
- **GIVEN** a manager restored the backup of 18 December 14:30, so an *Antes de restaurar* backup of the data up to 25 December 18:30 exists
- **WHEN** they click *Restaurar la copia más reciente*
- **THEN** the Backups screen opens with that *Antes de restaurar* backup selected and the confirmation for it open

#### Scenario: New laptop
- **GIVEN** on a new laptop with no data, a manager restored the backup of 18 December while the folder also holds one from 24 December
- **WHEN** they click *Restaurar la copia más reciente*
- **THEN** the backup of 24 December is selected, not the *Antes de restaurar* backup of the empty database

#### Scenario: Confirming from the notice
- **WHEN** the manager confirms the restore opened from the notice
- **THEN** a new *Antes de restaurar* backup of the current data is taken, the app restarts on the selected backup, and the notice then names that backup

### Requirement: Who sees and dismisses the restored-data notice
The restored-data notice SHALL be shown only while the current user is a manager or while Administrar is open, and not during the setup. The backend SHALL accept dismissing it only in those cases, in the PIN-free mode or while there is no active manager, and SHALL refuse it with `manage_locked` otherwise. In the PIN-free mode, the current user SHALL be recorded as who dismissed it.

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

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on, a backup was restored and *Ana*, a receptionist, is the current user
- **WHEN** she opens Administrar and clicks *Seguir con estos datos*
- **THEN** the notice disappears and she is recorded as who dismissed it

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
