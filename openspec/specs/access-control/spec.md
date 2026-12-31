# access-control Specification

## Purpose

Who is using the app at each moment, what needs a manager's PIN, and how a locked or forgotten PIN is recovered, so that actions have a name on them and management stays with the managers.

## Requirements

### Requirement: Ask who is working at start
Every time the app opens, it SHALL ask *¿Quién está atendiendo?* with the active employees' names and roles, before the order view can be used. It SHALL NOT remember the last user. While there is no active manager, it SHALL NOT ask, and the setup is shown instead, as `first-time-setup` specifies.

#### Scenario: Opening in the morning
- **GIVEN** *Ana* was the current user when the app closed last night
- **WHEN** the app opens
- **THEN** it asks who is working, and nobody is the current user until a name is tapped

#### Scenario: PIN login off
- **GIVEN** PIN login is off
- **WHEN** someone taps *Ana*
- **THEN** she is the current user at once, also if she has a PIN

#### Scenario: New database
- **GIVEN** there are no employees
- **WHEN** the app opens
- **THEN** the setup is shown and no name is asked for

#### Scenario: First employee just created
- **GIVEN** the first manager was just created in the setup and nobody is the current user
- **WHEN** they click *Volver a pedidos*
- **THEN** the app asks who is working

#### Scenario: The names can't be loaded
- **WHEN** the employees can't be loaded
- **THEN** the app says so and offers to try again

### Requirement: Administrar can be reached without a current user
The question *¿Quién está atendiendo?* SHALL offer *Administrar*, so a manager can get in when nobody can sign in. The header SHALL stay visible while the question is shown.

#### Scenario: Receptionist forgot the PIN
- **GIVEN** PIN login is on and *Ana* forgot her PIN
- **WHEN** a manager clicks *Administrar* in the question, enters their PIN and gives *Ana* a new one
- **THEN** *Ana* can sign in with it after they leave Administrar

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

### Requirement: Current user deactivated
When the current user is deactivated, they SHALL stop being the current user, and the app SHALL ask who is working as soon as Administrar is closed.

#### Scenario: Deactivated from Administrar
- **GIVEN** *Ana* is the current user and Administrar is open
- **WHEN** a manager deactivates her and clicks *Volver a pedidos*
- **THEN** the app asks who is working and *Ana* is not in the list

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

### Requirement: No PIN until there is a manager
While there is no active manager, the backend SHALL give manager access without a PIN, so that the setup can save its steps. The app SHALL show the setup instead of Administrar. Creating the manager SHALL leave Administrar open with that same access.

#### Scenario: New database
- **GIVEN** there are no employees
- **WHEN** the app opens
- **THEN** the setup is shown and no PIN is asked for

#### Scenario: Manager created
- **WHEN** the first manager is created
- **THEN** Administrar opens without asking for the PIN, and the next time it is opened it asks for it

#### Scenario: Restored backup without employees
- **GIVEN** a backup from before employees existed was restored
- **WHEN** the app restarts
- **THEN** the setup is shown and no PIN is asked for

### Requirement: The backend enforces manager access
The backend SHALL refuse with status 403 and code `manage_locked` every request that changes the menu, the tables, the employees, the PIN settings or the backup settings, takes or restores a backup, generates a recovery code, or reads or exports the sales, unless it carries the current manager access. Dismissing the restored-data notice has its own rule, and so do marking a dish sold out from the order view and the PIN-free mode. Reading any other data needs no manager access.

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

#### Scenario: Sold out from the order view
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** a request of hers without manager access marks an item sold out the way the order view does
- **THEN** it is saved
- **AND** the same request can't change its price, name or anything else

#### Scenario: Tables
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** a request of hers without manager access creates, changes, moves or hides a table
- **THEN** it is refused with `manage_locked` and nothing changes

#### Scenario: Sales
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** a request of hers without manager access reads the sales
- **THEN** it is refused with `manage_locked`
- **AND** the menu, the orders and the reservations can still be read
- **AND** while the PIN-free mode is on, it is refused with `pin_required` until a manager enters their PIN

#### Scenario: Export of the sales
- **GIVEN** *Ana*, a receptionist, is the current user
- **WHEN** a request of hers without manager access exports the sales
- **THEN** it is refused with `manage_locked`, and there is no file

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

### Requirement: Create a PIN on first sign-in
While PIN login is on, an employee without a PIN SHALL be asked to create one, typing it twice, the first time they tap their name. It SHALL then make them the current user. This SHALL NOT be possible for an employee who already has a PIN, or while PIN login is off.

#### Scenario: First time
- **GIVEN** PIN login is on and *Ana* has no PIN
- **WHEN** she taps her name and types the same 4 digits twice
- **THEN** the PIN is saved and she is the current user

#### Scenario: The two entries differ
- **WHEN** the second entry is different
- **THEN** no PIN is saved, the pad says that they don't match, and it starts again

#### Scenario: Employee who already has one
- **GIVEN** *Ana* has a PIN
- **WHEN** a request tries to create one for her this way
- **THEN** it is refused and her PIN doesn't change

### Requirement: Idle lock
While PIN login is on, *Ajustes* SHALL allow locking the app after a number of minutes without use, from 1 to 60, off by default. When it locks, nobody is the current user, Administrar is locked too, and the app asks who is working. What was on screen SHALL be kept. While PIN login is off, the setting SHALL have no effect.

#### Scenario: Unattended laptop
- **GIVEN** PIN login is on with a lock after 10 minutes, and *Ana* is the current user
- **WHEN** 10 minutes pass without a click, a key or scrolling
- **THEN** the app asks who is working, and *Ana*'s PIN is needed to continue as *Ana*

#### Scenario: Work in progress
- **GIVEN** the app locked with something half-done on the order view
- **WHEN** anyone signs in
- **THEN** it is still there

#### Scenario: Locked with Administrar open
- **GIVEN** the app locked while a manager was editing an item
- **WHEN** the same person signs in and then enters a manager PIN, or a manager PIN is entered through *Administrar* in the question
- **THEN** the form is as it was
- **AND** if someone else signs in, the order view is shown instead

#### Scenario: Minutes out of range
- **WHEN** a manager saves 0, 61 or a value that isn't a whole number
- **THEN** it is refused, and the form shows the error at the minutes

#### Scenario: PIN login turned off
- **GIVEN** the idle lock is set to 10 minutes
- **WHEN** PIN login is turned off
- **THEN** the app no longer asks who is working after 10 minutes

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

### Requirement: PIN pad
Signing in and opening Administrar SHALL use the same pad, with on-screen keys that also work from the keyboard. The fourth digit SHALL send it. The result SHALL be shown with text as well as color. A wrong PIN SHALL clear the digits and allow typing at once. With reduced motion, nothing SHALL move or wait.

#### Scenario: Wrong PIN
- **WHEN** a wrong PIN is entered
- **THEN** the pad turns red for a moment, says *PIN incorrecto*, and the next digit starts a new try

#### Scenario: Right PIN
- **WHEN** a right PIN is entered to open Administrar
- **THEN** the pad shows *PIN correcto* for less than a second and Administrar opens

#### Scenario: Keyboard
- **WHEN** someone types 4 digits on the keyboard, correcting one with Backspace
- **THEN** it works like the on-screen keys

#### Scenario: Reduced motion
- **GIVEN** the operating system's reduce-motion setting is on
- **WHEN** a right PIN is entered
- **THEN** Administrar opens at once

#### Scenario: Backend unreachable
- **WHEN** the PIN can't be checked because the connection failed
- **THEN** the pad shows that error, not *PIN incorrecto*, and it doesn't count as a wrong PIN

### Requirement: Recovery code created with the first manager
Creating the first manager SHALL generate a random recovery code and show it once, asking to write it down and keep it away from the laptop. It SHALL stay on screen until someone confirms having written it down. It can't be shown again.

#### Scenario: First manager created
- **WHEN** the first manager is created
- **THEN** the recovery code is shown, and it closes only with *Ya lo anoté*, not with Esc or a click outside

#### Scenario: Second manager
- **WHEN** another manager is created later
- **THEN** no code is shown and the first one still works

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

### Requirement: Orders need a current user
Registering, editing, moving, cancelling and undoing an order, undoing a move, saving a ticket as a PDF, and marking a dish sold out from the order view, SHALL need a current user, whatever their role. Without one, the backend SHALL refuse the request with status 403 and code `session_required`, and change nothing. The app SHALL then ask who is working and keep what is in the order bar. Reading and searching the orders and seeing a ticket SHALL NOT need one.

#### Scenario: Who registered it
- **GIVEN** *Ana* is the current user
- **WHEN** she registers an order
- **THEN** the order says it was registered by *Ana*

#### Scenario: Nobody is working
- **WHEN** a request with a valid app token but no current user registers an order
- **THEN** it is refused with `session_required` and no number is used

#### Scenario: Deactivated meanwhile
- **GIVEN** *Ana* is the current user and a manager deactivates her in another window
- **WHEN** she registers the order in the bar
- **THEN** it is refused, the app asks who is working, and the order is still in the bar

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on and nobody is the current user
- **WHEN** a request registers an order
- **THEN** it is refused with `session_required`

#### Scenario: Who moved or cancelled it
- **GIVEN** *Ana* registered #7 and *Luis*, a receptionist, is the current user
- **WHEN** he moves it to *Preparando* and then cancels it
- **THEN** both are saved without a PIN, and the history says that *Luis* did them

#### Scenario: Nobody is working when it is moved
- **WHEN** a request with a valid app token but no current user moves, cancels or undoes a move of an order
- **THEN** it is refused with `session_required` and the order doesn't change

#### Scenario: Who saved a PDF
- **GIVEN** *Luis*, a receptionist, is the current user
- **WHEN** he saves the ticket of an order that *Ana* registered as a PDF
- **THEN** no PIN is asked for, and the history says that *Luis* did it

#### Scenario: PDF from Administrar with nobody working
- **GIVEN** a manager opened Administrar from *¿Quién está atendiendo?*, so nobody is the current user
- **WHEN** they open a ticket in *Talonarios* and click *Generar PDF*
- **THEN** the ticket is shown, no place to save is asked for, no file is created, and the dialog says to choose who is working first

### Requirement: Reservations need a current user
Taking or changing a reservation, changing its status, undoing that, and changing the hours of one day SHALL need a current user, whatever their role, and no PIN. Without one, the backend SHALL refuse the request with status 403 and code `session_required`, and change nothing. The app SHALL then ask who is working. Reading and searching the reservations, and reading the tables, SHALL NOT need one.

#### Scenario: Who did what
- **GIVEN** *Ana* took a reservation and *Luis*, a receptionist, is the current user
- **WHEN** he marks it *Llegó*
- **THEN** it is saved without a PIN, the reservation still says that *Ana* took it, and the history says that *Luis* marked it

#### Scenario: Nobody is working
- **WHEN** a request with a valid app token but no current user takes, changes, moves or undoes a reservation, or changes the hours of a day
- **THEN** it is refused with `session_required` and nothing changes

#### Scenario: Usual hours and hours of one day
- **GIVEN** *Ana*, a receptionist, is the current user and nobody opened Administrar
- **WHEN** a request of hers changes the hours of 24 December, and another one the usual hours
- **THEN** the first is saved, and the second is refused with `manage_locked`

#### Scenario: The app locks with the form open
- **GIVEN** PIN login is on with an idle lock, and *Ana* left the form of a reservation half filled
- **WHEN** the app locks and *Luis* signs in
- **THEN** the form is as it was, and if he saves it, it says that *Luis* took it

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on and nobody is the current user
- **WHEN** a request takes a reservation
- **THEN** it is refused with `session_required`
