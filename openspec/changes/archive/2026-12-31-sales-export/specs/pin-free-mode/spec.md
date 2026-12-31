# Spec Delta

## MODIFIED Requirements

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
