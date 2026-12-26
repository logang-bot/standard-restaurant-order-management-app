# first-time-setup Specification

## Purpose

Guides the first start of the app, on a new or a replacement laptop, so that the restaurant begins with its data, a backup folder and a manager who can get into Administrar.

## Requirements

### Requirement: Setup until there is a manager
While there is no active manager, the app SHALL show the setup in place of the order view and Administrar. Once there is one, it SHALL NOT be shown again. The header SHALL stay visible, with only the application name and version, the connection warning and the theme control.

#### Scenario: New installation
- **GIVEN** the app was just installed and has no data
- **WHEN** it opens
- **THEN** the setup is shown, and there is no way to the order view or Administrar until it is finished

#### Scenario: Manager without a restaurant name
- **GIVEN** the data has an active manager and no restaurant name, as in a backup made by an earlier version
- **WHEN** the app opens
- **THEN** the setup is not shown and the app asks who is working

#### Scenario: Receptionists but no manager
- **GIVEN** every manager was deactivated by the repair for a lost PIN and code, and *Ana* is an active receptionist
- **WHEN** the app opens
- **THEN** the setup is shown instead of *¿Quién está atendiendo?*

#### Scenario: Connection lost
- **WHEN** the connection to the backend drops during the setup
- **THEN** the header shows *Sin conexión, reintentando…* and what was typed is kept

#### Scenario: Data can't be loaded
- **WHEN** what the setup needs can't be loaded
- **THEN** the app says so and offers to try again

### Requirement: Start fresh or restore
While the database holds no restaurant data, the setup SHALL begin by offering *Empezar de cero* and *Restaurar una copia*. When it holds any, that choice SHALL NOT be offered. A restaurant name or a backup folder alone SHALL NOT count as data.

#### Scenario: Start fresh
- **WHEN** someone clicks *Empezar de cero*
- **THEN** the setup asks for the restaurant's name

#### Scenario: Data without a manager
- **GIVEN** the database has a menu and no employees
- **WHEN** the app opens
- **THEN** the setup starts at the first missing step, without offering to restore, and the menu is still there afterwards

#### Scenario: Changing one's mind
- **GIVEN** the name was saved after *Empezar de cero*
- **WHEN** someone goes back with *Atrás* to the first choice
- **THEN** *Restaurar una copia* is still offered

### Requirement: Restore a copy during setup
*Restaurar una copia* SHALL ask for the folder with the backups, which becomes the backup folder. It SHALL suggest the backup with the latest recorded time, leaving out unreadable ones and ones without restaurant data, and SHALL let the person choose another. Confirming SHALL work as any other restore.

#### Scenario: Replacement laptop
- **GIVEN** a folder holds backups from 18 December and 24 December 22:05, made on another laptop
- **WHEN** someone chooses that folder
- **THEN** the backup of 24 December 22:05 is suggested, with its date and time

#### Scenario: After the restore
- **WHEN** someone confirms the suggested backup
- **THEN** the app restarts with its data, including the restaurant's name, asks who is working, and new backups go to that folder

#### Scenario: Another backup
- **WHEN** someone clicks *Elegir otra copia*
- **THEN** the backups with data are listed newest first, and any readable one can be restored

#### Scenario: Newest copy is empty
- **GIVEN** the newest backup in the folder was taken before any data was entered
- **WHEN** the folder is chosen
- **THEN** the newest backup with data is suggested, and the empty one isn't offered

#### Scenario: Nothing to restore in the folder
- **WHEN** the chosen folder has no backups with data
- **THEN** the setup says so and offers to choose another folder or start fresh

#### Scenario: Backup that can't be restored
- **WHEN** the chosen backup is damaged or from a newer version of the app
- **THEN** the setup shows the Spanish text for that error, nothing changes, and another backup can be chosen

#### Scenario: Restored data has no manager
- **GIVEN** the restored backup is from before employees existed
- **WHEN** the app restarts
- **THEN** the setup continues at the first missing step, without offering to restore again

### Requirement: Restaurant name step
The setup SHALL ask for the restaurant's name and SHALL NOT continue without a valid one, as `restaurant-settings` defines it.

#### Scenario: Name entered
- **WHEN** someone types *Pensión Doña Rosa* and continues
- **THEN** the name is saved and the setup asks for the backup folder

#### Scenario: Empty name
- **WHEN** someone continues with the name empty or only spaces
- **THEN** nothing is saved and the error is shown at the field

### Requirement: Backup folder step
The setup SHALL ask for the backup folder, with the hint to keep it off the laptop, and SHALL allow leaving it for later. If the chosen folder already holds backups with data and the database has none, it SHALL say so and offer to restore them.

#### Scenario: Folder chosen
- **WHEN** someone chooses a folder the app can write to
- **THEN** it is saved and the setup can continue to the manager

#### Scenario: Left for later
- **WHEN** someone clicks *Elegir más tarde*
- **THEN** the setup continues without a folder, and once it ends the header warns that backups are not configured

#### Scenario: Folder that can't be used
- **WHEN** the chosen folder can't be written to
- **THEN** the Spanish text for `backup_folder_invalid` is shown and another one can be chosen

#### Scenario: Folder of the old laptop
- **GIVEN** someone clicked *Empezar de cero* on a replacement laptop
- **WHEN** they choose the folder with the old laptop's backups
- **THEN** the setup names the date of the newest one and offers to restore it, and continuing without restoring is still possible

### Requirement: First manager step
The last step SHALL ask for the manager's name and a PIN typed twice, with the rules in `employees`. Creating them SHALL show the recovery code once, as `access-control` specifies.

#### Scenario: Manager created
- **WHEN** someone enters *Marcelo* and the same 4 digits twice
- **THEN** he is created as *Encargado* and the recovery code is shown

#### Scenario: PINs that differ
- **WHEN** the repeated PIN is different from the first
- **THEN** nothing is saved, the form says that they don't match, and the name is kept

#### Scenario: Double click
- **WHEN** someone double-clicks the button that creates the manager
- **THEN** exactly one manager is created

#### Scenario: Only the manager is missing
- **GIVEN** the data has a restaurant name and a backup folder, and no active manager
- **WHEN** the app opens
- **THEN** the setup shows only this step and says that there is no active manager

### Requirement: Continue an interrupted setup
Each completed step SHALL be saved at once. When the app opens again before there is a manager, the setup SHALL continue at the first step whose data is missing.

#### Scenario: Closed after the name
- **GIVEN** the name was saved and the app was closed
- **WHEN** it opens again
- **THEN** the setup is at the backup folder, and *Atrás* leads to the saved name

#### Scenario: Folder left for later, then closed
- **GIVEN** someone clicked *Elegir más tarde* and closed the app before creating the manager
- **WHEN** it opens again
- **THEN** the setup is at the backup folder again, which can be left for later again

#### Scenario: Closed before the first choice
- **WHEN** the app is closed at the first choice and opened again
- **THEN** the first choice is shown

### Requirement: End of the setup
Once the manager is created, the app SHALL open Administrar on *Productos* without asking for the new PIN. If a backup folder is set, a backup SHALL be taken at once. A failed backup SHALL NOT undo or hold up the setup.

#### Scenario: Entering the menu
- **WHEN** the manager confirms having written down the recovery code
- **THEN** Administrar is open on *Productos*, and with no categories yet it leads to *Categorías*

#### Scenario: First backup
- **GIVEN** a backup folder was chosen in the setup
- **WHEN** the manager is created
- **THEN** a backup that includes the manager appears in the folder and the header shows no backup warning

#### Scenario: First backup fails
- **GIVEN** the USB stick with the folder was unplugged after choosing it
- **WHEN** the manager is created
- **THEN** Administrar opens as usual, and the header shows the backup warning

#### Scenario: To the orders
- **WHEN** the manager clicks *Volver a pedidos*
- **THEN** the app asks who is working, and Administrar asks for the PIN from then on
