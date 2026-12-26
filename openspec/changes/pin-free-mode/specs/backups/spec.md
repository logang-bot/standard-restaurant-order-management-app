# Spec Delta

## MODIFIED Requirements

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
