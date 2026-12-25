# Spec Delta

## MODIFIED Requirements

### Requirement: Backup warning in the header
The header SHALL show a visible warning when no backup folder is set, or when the last successful backup is more than 48 hours old (or none has ever succeeded). It SHALL be shown to every user, whatever their role. Clicking it SHALL open the Backups screen, after the manager PIN.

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

### Requirement: Restore confirmation explains the change
Before restoring, the confirmation SHALL state:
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

## ADDED Requirements

### Requirement: Who sees and dismisses the restored-data notice
The restored-data notice SHALL be shown only while the current user is a manager, while Administrar is open, or while there is no active manager. The backend SHALL accept dismissing it only in those same cases, and SHALL refuse it with `manage_locked` otherwise.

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
- **THEN** the notice is shown to everyone and anyone can dismiss it
