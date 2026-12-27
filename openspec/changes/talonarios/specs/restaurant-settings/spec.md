# Spec Delta

## ADDED Requirements

### Requirement: Ticket settings
A manager SHALL be able to set in *Ajustes*, under *Ticket*, the header and the footer text, each of up to 5 lines and 200 characters and empty until changed, and the paper width, 80 or 58 mm, 80 until changed. They SHALL be saved together, only with their own *Guardar*, without saving or discarding other unsaved settings. The backend SHALL refuse the change without manager access, with `manage_locked`, and any other value with `bad_request`.

#### Scenario: Address and phone
- **WHEN** a manager writes the address and the phone on two lines of the header and clicks *Guardar*
- **THEN** a message confirms it, and every ticket has both lines below the restaurant's name

#### Scenario: Text emptied
- **GIVEN** the footer is *Gracias*
- **WHEN** a manager deletes it and clicks *Guardar*
- **THEN** it is saved, and the tickets have no footer

#### Scenario: Limits
- **WHEN** texts of 200 and 201 characters, and of 5 and 6 lines, are saved
- **THEN** those of 200 characters and 5 lines are accepted. The others are refused, the error is shown at the field, and what was saved before stays

#### Scenario: Other widths
- **WHEN** a request saves a paper width of 76, or none
- **THEN** it is refused with `bad_request` and nothing is saved

#### Scenario: The name stays
- **GIVEN** a manager typed another restaurant name without saving it
- **WHEN** they save the ticket settings
- **THEN** the saved name is still the old one, and the new one is still in its field

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** anyone changes the ticket settings
- **THEN** they are saved without asking for a PIN

#### Scenario: Restoring a backup
- **GIVEN** the ticket settings were changed after a backup was taken
- **WHEN** that backup is restored
- **THEN** they are the ones in the backup

## MODIFIED Requirements

### Requirement: Live restaurant changes
After every saved change to the restaurant's name or the ticket settings, the backend SHALL publish a `restaurant.changed` event, and every open window SHALL show the current ones. A refused change SHALL NOT publish it.

#### Scenario: Two windows
- **GIVEN** *Ajustes* is open in two windows
- **WHEN** the name is saved in one
- **THEN** the other shows it without a reload, unless something is half-typed in that field

#### Scenario: Refused change
- **WHEN** a name is refused
- **THEN** no `restaurant.changed` event is published

#### Scenario: Ticket open in another window
- **GIVEN** a ticket is open in one window
- **WHEN** the footer is changed in another
- **THEN** the ticket shows the new footer without a reload
