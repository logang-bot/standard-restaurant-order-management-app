# pin-free-mode Specification

## Purpose

Lets a restaurant that trusts everyone at the counter use the whole app without a PIN, while managers keep control of the PINs, the managers themselves, the backups and the mode.

## Requirements

### Requirement: PIN-free mode
The app SHALL have a PIN-free mode, off by default. It SHALL be stored with the restaurant's data, together with the minutes until the screen hides, so a restore brings back the ones in the backup.

#### Scenario: New installation
- **WHEN** the setup ends
- **THEN** the mode is off, and Administrar asks for the PIN the next time it is opened

#### Scenario: Data from an earlier version
- **GIVEN** the data was made by a version without this mode
- **WHEN** the app opens
- **THEN** the mode is off

#### Scenario: App reopened
- **GIVEN** the mode is on
- **WHEN** the app is closed and opened again
- **THEN** it is still on

#### Scenario: Restored backup
- **GIVEN** the mode was on when a backup was taken, and it is off now
- **WHEN** that backup is restored
- **THEN** the mode is on after the restart

### Requirement: Anyone can manage while it is on
While the mode is on, every request SHALL count as having manager access, except for the actions that need a manager's PIN in this specification. Administrar SHALL open without a PIN from every way into it, and SHALL NOT lock when it isn't used.

#### Scenario: Open Administrar
- **GIVEN** the mode is on and *Ana*, a receptionist, is the current user
- **WHEN** she clicks **Administrar**
- **THEN** it opens on *Productos* and no PIN is asked for

#### Scenario: Change a price
- **GIVEN** the mode is on
- **WHEN** a receptionist changes a price in *Productos*
- **THEN** it is saved and no PIN is asked for

#### Scenario: From the question
- **GIVEN** the mode is on and nobody is the current user
- **WHEN** someone clicks *Administrar* in *¿Quién está atendiendo?*
- **THEN** it opens without a PIN

#### Scenario: Backup on demand
- **GIVEN** the mode is on
- **WHEN** anyone clicks *Hacer copia ahora*
- **THEN** the backup is taken and no PIN is asked for

#### Scenario: Administrar left open
- **GIVEN** the mode is on and Administrar is open with a half-typed form
- **WHEN** 5 minutes pass without use
- **THEN** no PIN is asked for, and the form is as it was

### Requirement: A name without a PIN
While the mode is on, the app SHALL still ask who is working when it opens, and SHALL still allow switching user. Neither SHALL need a PIN.

#### Scenario: Opening in the morning
- **GIVEN** the mode is on and *Ana* has a PIN
- **WHEN** the app opens and someone taps *Ana*
- **THEN** she is the current user at once

### Requirement: PINs and managers stay protected
While the mode is on, the backend SHALL need an active manager's PIN to set, change or remove any employee's PIN, to create a manager, and to change the role or the active state of someone who is a manager before or after the change. Without it, the change SHALL be refused with `pin_required` and nothing saved. Other changes to employees SHALL NOT need it.

#### Scenario: Giving oneself a PIN
- **GIVEN** the mode is on
- **WHEN** a request sets a PIN for *Ana*, a receptionist, without a manager's PIN
- **THEN** it is refused with `pin_required` and her PIN doesn't change

#### Scenario: Removing a PIN
- **GIVEN** the mode is on
- **WHEN** a request removes *Ana*'s PIN without a manager's PIN
- **THEN** it is refused with `pin_required`

#### Scenario: Making someone a manager
- **GIVEN** the mode is on and *Ana* already has a PIN
- **WHEN** a request changes her role to *Encargado* without a manager's PIN
- **THEN** it is refused with `pin_required` and she is still *Recepción*

#### Scenario: Creating employees
- **GIVEN** the mode is on
- **WHEN** someone creates a receptionist without a PIN
- **THEN** it is saved without asking for a PIN
- **AND** creating a manager, or a receptionist with a PIN, needs a manager's PIN

#### Scenario: Deactivating and demoting
- **GIVEN** the mode is on, and *Marcelo* and *Rosa* are active managers
- **WHEN** someone deactivates *Rosa* or changes her role to *Recepción*
- **THEN** a manager's PIN is asked for first
- **AND** deactivating or reactivating a receptionist doesn't ask for one

#### Scenario: Reactivating a manager
- **GIVEN** the mode is on and *Rosa* is an inactive manager
- **WHEN** someone reactivates her
- **THEN** a manager's PIN is asked for, and *Rosa*'s own PIN isn't accepted

#### Scenario: Renaming a manager
- **GIVEN** the mode is on
- **WHEN** someone only changes a manager's name
- **THEN** it is saved without asking for a PIN

#### Scenario: Details that don't change
- **GIVEN** the mode is on
- **WHEN** a request renames a manager and repeats the role they already have
- **THEN** it is saved without a PIN

### Requirement: Backups and the recovery code stay protected
While the mode is on, the backend SHALL need an active manager's PIN to generate a new recovery code, to change the backup folder or the days to keep, and to restore a backup. Without it, the request SHALL be refused with `pin_required` and nothing done.

#### Scenario: New recovery code
- **GIVEN** the mode is on
- **WHEN** someone confirms generating a new code
- **THEN** a manager's PIN is asked for, and the old code works until it is entered

#### Scenario: Days to keep
- **GIVEN** the mode is on and the days to keep is 30
- **WHEN** a request changes it to 2 without a manager's PIN
- **THEN** it is refused with `pin_required` and it is still 30

#### Scenario: Backup folder
- **GIVEN** the mode is on
- **WHEN** a request changes the folder without a manager's PIN
- **THEN** it is refused with `pin_required`, the folder is the same, and no file was written to the new one

#### Scenario: Restore
- **GIVEN** the mode is on
- **WHEN** a request restores a backup without a manager's PIN
- **THEN** it is refused with `pin_required`, no *Antes de restaurar* backup is taken and the app doesn't restart

### Requirement: One PIN for one action
A manager's PIN SHALL allow only the action it was entered for. It SHALL be checked by the backend in the same request as the action. The PIN of any active manager SHALL be accepted, whoever the current user is. The PIN for the sales SHALL allow only reading them, for as long as *How long the PIN for the sales lasts* says.

#### Scenario: Two changes in a row
- **GIVEN** the mode is on and a manager entered their PIN to change *Ana*'s PIN
- **WHEN** *Luis*'s PIN is changed right after
- **THEN** the PIN is asked for again

#### Scenario: A receptionist's PIN
- **WHEN** a receptionist's PIN is entered for one of these actions
- **THEN** it is refused as a wrong PIN and nothing changes

#### Scenario: PIN in the wrong form
- **WHEN** a request carries a manager's PIN of 3 digits or with a letter
- **THEN** it is refused with `bad_request`, and the PIN isn't in the log

#### Scenario: Another action while the sales are open
- **GIVEN** the mode is on and a manager entered their PIN to see the sales
- **WHEN** a request generates a new recovery code without a manager's PIN of its own
- **THEN** it is refused with `pin_required`

### Requirement: Asking for the PIN of an action
When an action needs a manager's PIN, the app SHALL ask for it with the pad used to open Administrar, saying that this change needs it. Once it is right, the action SHALL be done without another click. *Cancelar* SHALL do nothing and leave the screen as it was, with everything typed.

#### Scenario: Right PIN
- **GIVEN** the mode is on and someone clicked *Guardar cambios* on a new PIN for *Ana*
- **WHEN** a manager enters their PIN
- **THEN** the change is saved and confirmed as usual

#### Scenario: Cancel
- **GIVEN** the pad is over the form of an employee
- **WHEN** someone clicks *Cancelar* or presses Esc
- **THEN** nothing is saved, and the form is as it was, without an error

#### Scenario: Wrong PIN
- **WHEN** a wrong PIN is entered
- **THEN** the pad says *PIN incorrecto* and allows another try, and nothing changes

#### Scenario: Something else is wrong with the form
- **GIVEN** the mode is on and *Rosa* is active
- **WHEN** someone creates another manager called *Rosa*
- **THEN** the form says that the name is taken, before any PIN is asked for

#### Scenario: The action fails after the PIN
- **GIVEN** a manager's PIN was accepted for a new backup folder
- **WHEN** the folder is refused with `backup_folder_invalid`
- **THEN** the pad closes and the error is shown at the folder, with what was typed

#### Scenario: Restoring
- **GIVEN** the mode is on
- **WHEN** someone confirms a restore and a manager enters their PIN
- **THEN** *Restaurando…* is shown and the app restarts on that backup

### Requirement: Turn the mode on
*Ajustes* SHALL have a button to use the app without a PIN. It SHALL open a dialog that says that anyone can manage, that the screen hides but isn't protected, what still needs a manager's PIN and, if PIN login is on, that it will be turned off. Confirming SHALL ask for a manager's PIN, also with Administrar open. Only then SHALL the mode, with PIN login off, take effect at once.

#### Scenario: Turned on
- **GIVEN** Administrar was opened with a PIN
- **WHEN** a manager clicks *Usar sin PIN*, confirms the dialog and enters their PIN
- **THEN** the mode is on, a message confirms it, and Administrar stays open

#### Scenario: Changed their mind
- **WHEN** a manager cancels the dialog or the pad
- **THEN** the mode is still off

#### Scenario: PIN login was on
- **GIVEN** PIN login is on
- **WHEN** the mode is turned on
- **THEN** the dialog said that PIN login would be turned off, PIN login is off, and the current user is the same

#### Scenario: Without the PIN
- **GIVEN** a request has manager access and the mode is off
- **WHEN** it turns the mode on without a manager's PIN
- **THEN** it is refused with `pin_required` and the mode is still off

### Requirement: Turn the mode off
While the mode is on, *Ajustes* SHALL say so and have a button to ask for a PIN again. It SHALL open a dialog that says that Administrar will ask for a PIN and lock after 5 minutes, and then ask for a manager's PIN. Turning it off SHALL keep Administrar open for that manager, and SHALL end any other access. It SHALL NOT turn PIN login back on.

#### Scenario: Turned off
- **GIVEN** the mode is on and Administrar is open
- **WHEN** someone clicks *Volver a pedir PIN*, confirms and a manager enters their PIN
- **THEN** the mode is off and Administrar stays open, and it locks after 5 minutes without use
- **AND** the next time it is opened it asks for the PIN

#### Scenario: Without the PIN
- **GIVEN** the mode is on
- **WHEN** a request turns it off without a manager's PIN
- **THEN** it is refused with `pin_required` and the mode is still on

#### Scenario: Access from before
- **GIVEN** Administrar was opened without a PIN in another window
- **WHEN** the mode is turned off and a change is saved in that window
- **THEN** it is refused with `manage_locked` and the pad appears

#### Scenario: PIN login had been on
- **GIVEN** turning the mode on turned PIN login off
- **WHEN** the mode is turned off
- **THEN** PIN login is off until a manager turns it on, and the same PINs work then

### Requirement: Hide the screen when nobody uses it
While the mode is on, after a number of minutes without a click, a key or scrolling, the app SHALL cover the whole window, dialogs and header included, and say how to show it again. Nothing SHALL be closed, saved or discarded, and the current user SHALL stay the same. Moving the mouse alone SHALL NOT count as use.

#### Scenario: Nobody at the counter
- **GIVEN** the mode is on with 5 minutes, and *Ana* is the current user
- **WHEN** 5 minutes pass without use
- **THEN** the window shows only *Pantalla oculta* and how to continue

#### Scenario: Still working
- **GIVEN** 4 minutes passed without use
- **WHEN** someone presses a key
- **THEN** the screen hides 5 minutes after that key, not before

#### Scenario: Laptop was asleep
- **GIVEN** the app was in use when the laptop went to sleep
- **WHEN** it wakes after 5 minutes or more
- **THEN** the screen is hidden before anything in it can be used

#### Scenario: Mode off
- **GIVEN** the mode is off
- **WHEN** any time passes without use
- **THEN** the screen isn't hidden

### Requirement: Show the screen again
Any key, click or scrolling SHALL show a hidden screen again exactly as it was, without a PIN. That first key or click SHALL do nothing else.

#### Scenario: Half-typed form
- **GIVEN** the screen was hidden with a half-typed product and the cursor in its price
- **WHEN** someone presses *5*
- **THEN** the form is shown as it was, without that *5*, and the next digit is typed in the price

#### Scenario: Click over a button
- **GIVEN** the screen was hidden with *Guardar* where the pointer is
- **WHEN** someone clicks there
- **THEN** the screen is shown and nothing is saved

#### Scenario: Open confirmation
- **GIVEN** the screen was hidden with a confirmation open
- **WHEN** someone clicks anywhere, or presses Enter or Esc
- **THEN** the confirmation is shown, still open and not confirmed

#### Scenario: Bumped table
- **WHEN** only the mouse moves
- **THEN** the screen stays hidden

### Requirement: Minutes until the screen hides
While the mode is on, *Ajustes* SHALL allow choosing the minutes, a whole number from 1 to 60, saved with their own *Guardar* and without a PIN. The default SHALL be 5. Anything else SHALL be refused with `bad_request` and the previous value kept. The value SHALL be kept while the mode is off.

#### Scenario: Change the minutes
- **GIVEN** the mode is on
- **WHEN** anyone changes the minutes to 10 and clicks *Guardar*
- **THEN** it is saved without a PIN, and the screen hides after 10 minutes without use

#### Scenario: Minutes out of range
- **WHEN** 0, 61, 1.5 or an empty text is saved
- **THEN** nothing is saved and the form shows the error at the minutes

#### Scenario: Mode turned off and on
- **GIVEN** the minutes are 10
- **WHEN** the mode is turned off and on again
- **THEN** the minutes are 10

### Requirement: No effect without a manager
While there is no active manager, the mode SHALL have no effect, whatever was saved: the setup is shown, the screen isn't hidden and no PIN is asked for. The mode SHALL NOT be turned on then; it is refused with `first_manager_needed`. Once there is a manager, a saved mode SHALL work again.

#### Scenario: Repair for a lost PIN
- **GIVEN** the mode was on, and the repair for a lost PIN and code left no active manager
- **WHEN** the new manager is created in the setup
- **THEN** no PIN is asked for to create them, and the mode is on afterwards

#### Scenario: Restored backup without employees
- **GIVEN** the restored data has no employees
- **WHEN** the app restarts
- **THEN** the setup is shown, and the backup folder can be chosen without a PIN

### Requirement: Live changes to the mode
After the mode or its minutes change, the backend SHALL publish an `access.changed` event without details, and every open window SHALL follow the new values. A refused change SHALL NOT publish it.

#### Scenario: Two windows
- **GIVEN** two windows are open
- **WHEN** the mode is turned on in one
- **THEN** **Administrar** opens without a PIN in the other, without a reload

#### Scenario: Hidden in one window
- **GIVEN** the screen is hidden in one window
- **WHEN** the mode is turned off in another
- **THEN** the first one is shown again

#### Scenario: Refused change
- **WHEN** turning the mode on is refused for a wrong PIN
- **THEN** no event is published

### Requirement: The sales stay protected
While the mode is on, the backend SHALL need an active manager's PIN to read the sales, also the list of cancelled orders, and to export them. Without it, the request SHALL be refused with `pin_required` and the answer SHALL have no amounts. The dialog that turns the mode on SHALL list the sales with what still needs a manager's PIN, and *Ajustes* SHALL say it while the mode is on.

#### Scenario: Without the PIN
- **GIVEN** the mode is on and Administrar was opened without a PIN
- **WHEN** a request asks for the sales
- **THEN** it is refused with `pin_required`, without any amount

#### Scenario: A receptionist's PIN
- **GIVEN** the mode is on
- **WHEN** a receptionist's PIN is entered to see the sales
- **THEN** it is refused as a wrong PIN, and the sales can't be read

#### Scenario: What the dialog says
- **WHEN** a manager clicks *Usar sin PIN*
- **THEN** the dialog lists seeing the sales under *Seguirán necesitando el PIN de un encargado*

#### Scenario: What Ajustes says
- **GIVEN** the mode is on
- **WHEN** someone reads *Modo sin PIN* in *Ajustes*
- **THEN** it says that seeing the sales asks for a manager's PIN

#### Scenario: The mode is turned on with Administrar open
- **GIVEN** Administrar was opened with a PIN, and the sales could be read
- **WHEN** a manager turns the mode on
- **THEN** reading the sales needs a manager's PIN again

#### Scenario: The mode is off
- **GIVEN** the mode is off and Administrar was opened with a PIN
- **WHEN** the manager opens *Ventas*
- **THEN** the sales are shown and no other PIN is asked for

#### Scenario: Export without the PIN
- **GIVEN** the mode is on and Administrar was opened without a PIN
- **WHEN** a request exports the sales
- **THEN** it is refused with `pin_required`, and there is no file

#### Scenario: Export after the PIN
- **GIVEN** the mode is on, and a manager entered their PIN to see the sales
- **WHEN** they export them
- **THEN** the file is made without asking for the PIN again

### Requirement: Ventas asks for the PIN
While the mode is on, *Ventas* SHALL open without any figure, say that the sales need a manager's PIN, and have a button that asks for it with the pad used to open Administrar. Once it is right, the sales SHALL be shown without another click. The other sections SHALL go on without a PIN.

#### Scenario: Right PIN
- **GIVEN** the mode is on and *Ventas* is open without figures
- **WHEN** someone clicks *Ver ventas* and a manager enters their PIN
- **THEN** today's sales are shown

#### Scenario: Cancel
- **GIVEN** the pad is over *Ventas*
- **WHEN** someone clicks *Cancelar* or presses Esc
- **THEN** *Ventas* is as it was, without figures and without an error

#### Scenario: Another section
- **GIVEN** the mode is on and *Ventas* asks for a PIN
- **WHEN** a receptionist opens *Productos*
- **THEN** it can be used as before, and no PIN is asked for

### Requirement: How long the PIN for the sales lasts
In the PIN-free mode, the PIN for the sales SHALL last until someone leaves *Ventas*, closes Administrar, or doesn't click, press a key or scroll for 5 minutes. The figures SHALL then leave the page, and reading the sales SHALL need the PIN again. The chosen period SHALL stay while Administrar is open.

#### Scenario: Leaving Ventas
- **GIVEN** the mode is on, and a manager entered their PIN and chose *Mes pasado*
- **WHEN** they open *Productos* and come back to *Ventas*
- **THEN** it asks for the PIN again, and after it *Mes pasado* is in view

#### Scenario: Closing Administrar
- **GIVEN** the mode is on and the sales are in view
- **WHEN** the manager clicks *Volver a pedidos*, and someone opens Administrar and *Ventas*
- **THEN** it asks for the PIN again

#### Scenario: The manager walks away
- **GIVEN** the mode is on and the sales are in view
- **WHEN** 5 minutes pass without use
- **THEN** the figures leave the page, and Administrar stays open without them

#### Scenario: The screen was hidden
- **GIVEN** the mode hides the screen after 1 minute, and the sales were in view when it did
- **WHEN** someone presses a key 6 minutes after the last use
- **THEN** the screen is shown again, and *Ventas* asks for the PIN

#### Scenario: Manager deactivated
- **GIVEN** the sales are in view with *Rosa*'s PIN
- **WHEN** another window deactivates *Rosa*
- **THEN** the next time the sales are read they are refused, and *Ventas* asks for the PIN
