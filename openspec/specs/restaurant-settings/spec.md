# restaurant-settings Specification

## Purpose

What the restaurant tells the app about itself, kept with its data, and where a manager changes it. It starts with the restaurant's name.

## Requirements

### Requirement: Restaurant name
The app SHALL store the restaurant's name with the restaurant's data. A name SHALL have 1 to 60 characters, without counting spaces at its ends. Anything else SHALL be refused with `bad_request` and the previous name kept. Until one is saved, there is none.

#### Scenario: Spaces at the ends
- **WHEN** the name *"  Pensión Doña Rosa  "* is saved
- **THEN** it is stored as *Pensión Doña Rosa*

#### Scenario: Length limits
- **WHEN** names of 0, 1, 60 and 61 characters are saved, some with accents
- **THEN** those of 1 and 60 are accepted and those of 0 and 61 are refused

#### Scenario: Restoring a backup
- **GIVEN** the name was changed after a backup was taken
- **WHEN** that backup is restored
- **THEN** the name is the one in the backup

#### Scenario: Name and nothing else
- **GIVEN** a database with only a restaurant name and a backup folder
- **WHEN** a backup is taken
- **THEN** the backup records that it holds no restaurant data

### Requirement: Change the restaurant name
A manager SHALL be able to change the name in *Ajustes*, saved only with its own *Guardar*. The backend SHALL refuse the change without manager access, with `manage_locked`. Saving it SHALL NOT save or discard other unsaved settings.

#### Scenario: Correcting a typo
- **WHEN** a manager changes the name and clicks *Guardar*
- **THEN** the new name is saved and a message confirms it

#### Scenario: Data from an earlier version
- **GIVEN** the data has a manager and no restaurant name
- **WHEN** a manager opens *Ajustes*
- **THEN** the field is empty and a name can be saved

#### Scenario: Empty name
- **WHEN** a manager clears the name and clicks *Guardar*
- **THEN** nothing is saved, the error is shown at the field, and the previous name stays

#### Scenario: Unsaved PIN settings
- **GIVEN** a manager turned on PIN login and hasn't saved it
- **WHEN** they save the restaurant's name
- **THEN** PIN login is still off, and the change is still in the form

### Requirement: Live restaurant changes
After every saved change to the restaurant's name, the backend SHALL publish a `restaurant.changed` event, and every open window SHALL show the current name. A refused change SHALL NOT publish it.

#### Scenario: Two windows
- **GIVEN** *Ajustes* is open in two windows
- **WHEN** the name is saved in one
- **THEN** the other shows it without a reload, unless something is half-typed in that field

#### Scenario: Refused change
- **WHEN** a name is refused
- **THEN** no `restaurant.changed` event is published

### Requirement: Duplicate-check window
A manager SHALL be able to set in *Ajustes* for how many minutes a registered order counts for the duplicate warning: a whole number from 1 to 60, 15 until changed. It SHALL be saved only with its own *Guardar*, without saving or discarding other unsaved settings. The backend SHALL refuse the change without manager access, with `manage_locked`, and any other value with `bad_request`.

#### Scenario: Shorter window
- **GIVEN** #8 was registered for *Carla* 12 minutes ago
- **WHEN** a manager changes the window from 15 to 10 minutes, and another order for *Carla* is registered
- **THEN** it is saved without a warning

#### Scenario: Out of range
- **WHEN** a manager saves 0, 61, 1,5, a text or nothing
- **THEN** nothing is saved, and the error is shown at the field

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** anyone changes the window
- **THEN** it is saved without asking for a PIN

#### Scenario: Restoring a backup
- **GIVEN** the window was changed after a backup was taken
- **WHEN** that backup is restored
- **THEN** the window is the one in the backup

### Requirement: Queue order
A manager SHALL be able to choose in *Ajustes*, under *Orden de los pedidos*, how `order-queue` groups the active orders: *Listos primero*, until changed, or *Nuevos primero*. Each choice SHALL show its order of statuses. It SHALL be saved only with its own *Guardar*, without saving or discarding other unsaved settings. The backend SHALL refuse the change without manager access, with `manage_locked`, and any other value with `bad_request`.

#### Scenario: Nobody chose
- **WHEN** the setting was never saved, or what is saved can't be understood
- **THEN** the queue order is *Listos primero*

#### Scenario: New first
- **WHEN** a manager chooses *Nuevos primero*, clicks *Guardar* and goes back to the orders
- **THEN** a message confirmed it, and the *Nuevo* orders are on top

#### Scenario: Not saved
- **WHEN** a manager chooses *Nuevos primero* and leaves without *Guardar*
- **THEN** the queue order is still *Listos primero*

#### Scenario: The duplicate window stays
- **GIVEN** the duplicate window is 10 minutes, and a manager typed 20 without saving it
- **WHEN** they save the queue order
- **THEN** the window is still 10 minutes, and the 20 is still in its field

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** anyone changes the queue order
- **THEN** it is saved without asking for a PIN

#### Scenario: Restoring a backup
- **GIVEN** the queue order was changed after a backup was taken
- **WHEN** that backup is restored
- **THEN** the queue order is the one in the backup
