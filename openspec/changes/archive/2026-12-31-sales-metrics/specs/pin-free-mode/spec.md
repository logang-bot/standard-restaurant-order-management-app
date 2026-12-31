# Spec Delta

## ADDED Requirements

### Requirement: The sales stay protected
While the mode is on, the backend SHALL need an active manager's PIN to read the sales, also the list of cancelled orders. Without it, the request SHALL be refused with `pin_required` and the answer SHALL have no amounts. The dialog that turns the mode on SHALL list the sales with what still needs a manager's PIN, and *Ajustes* SHALL say it while the mode is on.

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

## MODIFIED Requirements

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
