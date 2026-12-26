# Spec Delta

## MODIFIED Requirements

### Requirement: Current user in the header
The header SHALL show the current user's name. Clicking it SHALL list the active employees, with the current one marked, to switch user. Switching to another person while Administrar is open SHALL close Administrar.

#### Scenario: Switch user
- **GIVEN** *Ana* is the current user and PIN login is off
- **WHEN** someone clicks her name and then *Luis*
- **THEN** the header shows *Luis*

#### Scenario: Closing the list
- **WHEN** the list is open and the user presses Esc or clicks outside it
- **THEN** it closes and the current user doesn't change

#### Scenario: Switching from Administrar
- **GIVEN** Administrar is open and the PIN-free mode is off
- **WHEN** someone switches to *Ana*
- **THEN** the order view is shown, and opening Administrar asks for the PIN again

### Requirement: Administrar needs a manager PIN
Opening Administrar SHALL ask for a PIN every time, even when the current user is a manager, unless the PIN-free mode of `pin-free-mode` is on. The PIN of any active manager SHALL open it. Closing Administrar SHALL end the access. Opening it SHALL NOT change the current user.

#### Scenario: Right PIN
- **WHEN** someone clicks **Administrar** and enters an active manager's PIN
- **THEN** Administrar opens

#### Scenario: A receptionist's PIN
- **WHEN** someone enters a receptionist's PIN
- **THEN** it is refused as a wrong PIN

#### Scenario: The current user is a manager
- **GIVEN** a manager is the current user and PIN login is on
- **WHEN** they click **Administrar**
- **THEN** the PIN is asked for

#### Scenario: Opening it again
- **GIVEN** a manager clicked *Volver a pedidos*
- **WHEN** someone clicks **Administrar** right after
- **THEN** the PIN is asked for again

#### Scenario: Cancel
- **WHEN** someone closes the PIN pad with *Cancelar* or Esc
- **THEN** the screen stays as it was and Administrar doesn't open

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** someone clicks **Administrar**
- **THEN** it opens without asking for a PIN

### Requirement: The backend enforces manager access
The backend SHALL refuse with status 403 and code `manage_locked` every request that changes the menu, the employees, the PIN settings or the backup settings, takes or restores a backup, or generates a recovery code, unless it carries the current manager access. Dismissing the restored-data notice has its own rule, and so does the PIN-free mode. Reading data needs no manager access.

#### Scenario: Change without access
- **WHEN** a request with a valid app token but no manager access changes a price
- **THEN** it is refused with `manage_locked` and nothing changes

#### Scenario: Access after closing
- **GIVEN** Administrar was closed or locked
- **WHEN** a request carries the access it had
- **THEN** it is refused with `manage_locked`

#### Scenario: App restarted
- **WHEN** a request carries manager access from before a restart
- **THEN** it is refused with `manage_locked`

#### Scenario: No manager yet
- **GIVEN** there is no active manager
- **WHEN** a request changes the menu without having opened manager access
- **THEN** it is refused with `manage_locked`

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** a request without manager access changes a price
- **THEN** it is saved
- **AND** once the mode is off, the same request is refused with `manage_locked`

### Requirement: Administrar locks when it isn't used
After 5 minutes without a click, a key or scrolling, Administrar SHALL lock: it can't be used until a manager's PIN is entered. What was open or half-typed SHALL still be there afterwards. This applies with PIN login on or off, but not in the PIN-free mode or while there is no active manager.

#### Scenario: Manager walks away
- **GIVEN** a manager is editing an item and has typed a new price
- **WHEN** 5 minutes pass without use
- **THEN** the PIN pad covers Administrar
- **AND** after a manager's PIN the form is as it was, with the typed price, and it can be saved

#### Scenario: Still working
- **GIVEN** 4 minutes passed without use
- **WHEN** the manager presses a key
- **THEN** Administrar locks 5 minutes after that key, not before

#### Scenario: Laptop was asleep
- **GIVEN** Administrar was open when the laptop went to sleep
- **WHEN** it wakes after 5 minutes or more
- **THEN** Administrar is locked before anything in it can be used

#### Scenario: Leaving instead
- **WHEN** Administrar is locked and someone cancels the PIN pad
- **THEN** the order view is shown and what was half-typed is discarded

#### Scenario: Access lost while saving
- **WHEN** a save in Administrar is refused with `manage_locked`
- **THEN** the PIN pad appears, and after the PIN the form still has everything typed

### Requirement: PIN login
*Ajustes* SHALL have *Pedir PIN para usar la aplicación*, off by default. While it is on, becoming the current user SHALL need that employee's PIN, when the app opens and at every switch. Turning it on or off SHALL NOT change the current user. It SHALL NOT be on together with the PIN-free mode: while that is on, turning PIN login on SHALL be refused with `bad_request`.

#### Scenario: Sign in with the PIN
- **GIVEN** PIN login is on
- **WHEN** someone taps *Ana* and enters her PIN
- **THEN** she is the current user

#### Scenario: Another employee's PIN
- **GIVEN** PIN login is on
- **WHEN** someone taps *Ana* and enters *Luis*'s PIN
- **THEN** it is refused and the current user doesn't change

#### Scenario: Request without the PIN
- **GIVEN** PIN login is on
- **WHEN** a request makes *Ana* the current user without a PIN
- **THEN** the backend refuses it with `pin_required`

#### Scenario: Turning it off again
- **GIVEN** employees created PINs while PIN login was on
- **WHEN** a manager turns it off and later on again
- **THEN** the same PINs work

#### Scenario: PIN-free mode is on
- **GIVEN** the PIN-free mode is on
- **WHEN** someone opens *Ajustes*
- **THEN** PIN login is off and its switch can't be used, and a text says that the PIN-free mode has to be turned off first

### Requirement: PIN settings are saved explicitly
Changes to PIN login and the idle lock SHALL be saved only with *Guardar* in *Ajustes*, except that turning on the PIN-free mode turns PIN login off. A failed save SHALL keep what was entered and show the error.

#### Scenario: Not saved
- **WHEN** a manager turns on PIN login and leaves Administrar without clicking *Guardar*
- **THEN** PIN login is still off

#### Scenario: Unsaved when the PIN-free mode is turned on
- **GIVEN** a manager turned on PIN login and hasn't saved it
- **WHEN** they turn on the PIN-free mode
- **THEN** PIN login is off and that unsaved change is discarded

### Requirement: Wrong PINs lock for 30 seconds
After 5 wrong PINs in a row for the same employee, signing in as that employee SHALL be refused with `pin_locked` for 30 seconds, even with the right PIN. The Administrar pad and the recovery code SHALL each have a count of their own. A manager's PIN for an action in the PIN-free mode SHALL count with the Administrar pad. A right entry SHALL set its count back to zero.

#### Scenario: Fifth wrong PIN
- **WHEN** a wrong PIN is entered for *Ana* for the fifth time in a row
- **THEN** the pad says to wait 30 seconds, and her right PIN is refused until they pass

#### Scenario: Other names keep working
- **GIVEN** *Ana* is locked
- **WHEN** *Luis* enters his PIN
- **THEN** he is the current user

#### Scenario: Not in a row
- **WHEN** four wrong PINs are followed by the right one and then by another wrong one
- **THEN** nothing is locked

#### Scenario: After the wait
- **GIVEN** 30 seconds passed since the lock
- **WHEN** the right PIN is entered
- **THEN** it is accepted

#### Scenario: Administrar pad
- **WHEN** five wrong PINs in a row are entered in the Administrar pad
- **THEN** that pad is locked for 30 seconds, and signing in by name still works

#### Scenario: Actions in the PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** wrong PINs are entered five times in a row, for one action or for several
- **THEN** a manager's PIN is refused for 30 seconds for every action, even the right one
- **AND** the actions that need no PIN still work

### Requirement: Reset a manager's PIN with the recovery code
The Administrar pad, and the pad for an action in the PIN-free mode, SHALL offer *Olvidé mi PIN*. With the right recovery code, it SHALL set a new PIN for an active manager and open Administrar. The code SHALL then stop working, and a new one SHALL be shown once. A wrong code SHALL be refused with `recovery_code_wrong` and change nothing.

#### Scenario: Every manager forgot the PIN
- **WHEN** someone enters the recovery code, chooses *Marcelo* and types a new PIN twice
- **THEN** *Marcelo*'s new PIN works, Administrar opens, and a new code is shown

#### Scenario: Used code
- **GIVEN** a recovery code was used
- **WHEN** it is entered again
- **THEN** it is refused with `recovery_code_wrong`

#### Scenario: How it is typed
- **WHEN** the right code is entered in lower case, or without its dashes
- **THEN** it is accepted

#### Scenario: Receptionist chosen
- **WHEN** a request uses the right code for a receptionist or an inactive manager
- **THEN** it is refused, and the code still works

#### Scenario: Before the first manager
- **GIVEN** there is no active manager
- **WHEN** the app is opened
- **THEN** *Olvidé mi PIN* isn't offered, because the setup is shown and no PIN is asked for

#### Scenario: Forgotten in the PIN-free mode
- **GIVEN** the PIN-free mode is on and the pad asks for a manager's PIN to turn it off
- **WHEN** someone uses *Olvidé mi PIN* with the right code and writes the new one down
- **THEN** the pad asks for the PIN again, and with the new one the mode is turned off

### Requirement: Generate a new recovery code
A manager SHALL be able to generate a new recovery code in *Ajustes*, after a confirmation saying that the old one will stop working and, in the PIN-free mode, with a manager's PIN. The new code SHALL be shown once, like the first.

#### Scenario: Lost paper
- **WHEN** a manager generates a new code and confirms
- **THEN** the new code is shown and works, and the old one doesn't

#### Scenario: Cancel
- **WHEN** a manager cancels the confirmation
- **THEN** the old code still works

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** someone confirms, and then cancels the PIN pad
- **THEN** no code is generated and the old one still works
