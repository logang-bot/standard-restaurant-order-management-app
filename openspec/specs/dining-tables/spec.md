# dining-tables Specification

## Purpose

The tables of the restaurant that can be reserved: their names, their seats, the order they are shown in, and how one stops being offered without losing the reservations it had.

## Requirements

### Requirement: Create and edit tables
*Administrar → Mesas* SHALL let a manager create a table with a name and a number of seats, and change both later. The name SHALL be required and have up to 20 characters, without counting spaces around it. The seats SHALL be a whole number from 1 to 50.

#### Scenario: New table
- **WHEN** a manager creates *Mesa 4* with 6 seats
- **THEN** it is in the list with *6 lugares*, and it can be reserved

#### Scenario: Without a name
- **WHEN** a manager saves a table with an empty name, or one of only spaces
- **THEN** nothing is saved and the error is at the name field

#### Scenario: Seats out of range
- **WHEN** a manager saves a table with 0 seats, 51 seats, or something that isn't a whole number
- **THEN** nothing is saved and the error at the field says that it goes from 1 to 50

#### Scenario: Fewer seats than a reservation needs
- **GIVEN** *Mesa 4* is reserved tomorrow for 6 people
- **WHEN** a manager changes its seats to 4
- **THEN** it is saved, and the reservation keeps its table

#### Scenario: Renamed table
- **GIVEN** *Mesa 4* has reservations of last week and of tomorrow
- **WHEN** a manager renames it to *Terraza*
- **THEN** all of them say *Terraza*

### Requirement: Unique table names
Two visible tables SHALL NOT have the same name, ignoring case, accents and extra spaces. The check SHALL apply when a table is created, renamed or shown again, and a refusal SHALL have the code `table_name_taken`.

#### Scenario: Same name in capitals
- **GIVEN** there is a table *Terraza*
- **WHEN** a manager creates *TERRAZA*
- **THEN** it is refused with `table_name_taken`, and the error is at the name field

#### Scenario: Name of a hidden table
- **GIVEN** *Mesa 9* is hidden
- **WHEN** a manager creates another *Mesa 9*
- **THEN** it is created
- **AND** the hidden one can't be shown again until one of the two has another name

### Requirement: Hide and show tables
A table SHALL be hidden instead of deleted, and SHALL be able to be shown again. A hidden one SHALL NOT be offered for reservations, and its past reservations SHALL still name it. Hiding one that a reservation of today or later holds SHALL be refused with `table_has_reservations`.

#### Scenario: Hidden table
- **GIVEN** *Mesa 9* only had reservations on past days
- **WHEN** a manager hides it
- **THEN** the list shows it with *Oculta*, the form of a reservation doesn't offer it, and its past reservations still say *Mesa 9*

#### Scenario: Reserved for later
- **GIVEN** *Mesa 4* is reserved on 26 December and on later days
- **WHEN** a manager hides it on the 21st
- **THEN** it is refused with `table_has_reservations`, and the form says that it is reserved on *sáb 26 dic* and that its reservations have to be changed first

#### Scenario: Only cancelled reservations ahead
- **GIVEN** the only reservation of *Mesa 4* from today on was cancelled
- **WHEN** a manager hides it
- **THEN** it is hidden

#### Scenario: Start of the business day
- **GIVEN** *Mesa 4* has one reservation, of the business day of 20 December
- **WHEN** a manager hides it at 03:59 on 21 December, and again at 04:00
- **THEN** the first request is refused and the second one is saved

### Requirement: Order of the tables
Tables SHALL have an order, and a new one SHALL go last. A manager SHALL be able to change it by dragging a handle or with the keyboard. It SHALL be saved on drop, and if it can't be saved the previous order SHALL come back with an error message. The form of a reservation SHALL offer the tables in that order.

#### Scenario: Reordered
- **WHEN** a manager drags *Terraza* above *Mesa 1* and drops it
- **THEN** it is above *Mesa 1* in *Mesas* and in the form of a reservation, also after restarting the app

#### Scenario: Saving fails
- **WHEN** a table is dropped in another place and the backend can't be reached
- **THEN** the list goes back to the previous order and an error message is shown

### Requirement: No tables yet
While there are no tables, *Mesas* SHALL say so, say what they are for, and offer to create the first one.

#### Scenario: First time
- **GIVEN** no table was ever created
- **WHEN** a manager opens *Mesas*
- **THEN** it says that there are no tables, that they are needed to take reservations, and has *Nueva mesa*

### Requirement: Forms of a table keep what was typed
The form of a table SHALL keep what was typed when a save is refused or fails, and SHALL show the error at its field, or in the form when it belongs to none. Clicking outside SHALL NOT close it. A double click on its button SHALL save once.

#### Scenario: Refused by the backend
- **WHEN** a save is refused because the name is taken
- **THEN** the form is still open with everything typed

#### Scenario: Double click
- **WHEN** a manager double-clicks *Crear mesa*
- **THEN** exactly one table is created

### Requirement: Read the tables
The backend SHALL give every table in its order, hidden ones included, with its name, its seats and whether it is hidden. Reading them SHALL NOT need manager access or a current user.

#### Scenario: List
- **GIVEN** there are *Mesa 1*, *Mesa 2* hidden, and *Terraza*
- **WHEN** a request with a valid app token reads the tables
- **THEN** it gets the three in that order, and which one is hidden

### Requirement: Live table changes
After every saved change to the tables, the backend SHALL publish one `tables.changed` event, and every open window SHALL then show them as they are. A refused change SHALL NOT publish it.

#### Scenario: Two windows
- **GIVEN** a window has the form of a new reservation open
- **WHEN** a manager creates a table in another window
- **THEN** the form offers it without a reload, and what was typed is still there

#### Scenario: Refused change
- **WHEN** a change is refused
- **THEN** no `tables.changed` event is published

### Requirement: Unknown table
A request to change, move or hide a table that doesn't exist SHALL be refused with status 404 and code `table_not_found`, and SHALL change nothing.

#### Scenario: Table that doesn't exist
- **WHEN** a request changes the table with ID 999 and there is none
- **THEN** the response is 404 with `table_not_found`
