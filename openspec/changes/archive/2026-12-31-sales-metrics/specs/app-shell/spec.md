# Spec Delta

## ADDED Requirements

### Requirement: Ventas in the Manage area
The Manage area SHALL also have the section **Ventas**, between *Empleados* and *Talonarios* in its navigation, under the same rules as the other sections, except for the PIN that `pin-free-mode` asks for. The area SHALL still open on *Productos*.

#### Scenario: Open it
- **GIVEN** a manager opened the Manage area with their PIN
- **WHEN** they click *Ventas* in its navigation
- **THEN** the sales are shown and the navigation shows *Ventas* as selected

#### Scenario: Nothing of it before the PIN
- **WHEN** a receptionist uses the app, with the PIN-free mode on or off, without a manager entering their PIN
- **THEN** no screen shows the sales or a sum of them

#### Scenario: Smallest window
- **WHEN** the window is 800 by 600
- **THEN** every section of the navigation can be reached, and *Ventas* has no sideways scrolling

## MODIFIED Requirements

### Requirement: Mesas in the Manage area
The Manage area SHALL also have the section **Mesas**, between *Categorías* and *Empleados* in its navigation. *Reservas* SHALL be able to open the area on it, under the same rules as every other way in. Opening the area from *Reservas* SHALL close *Reservas*, and *Volver a pedidos* SHALL then return to the order view.

#### Scenario: In the navigation
- **WHEN** a manager opens the Manage area
- **THEN** its navigation has *Productos*, *Categorías*, *Mesas*, *Empleados*, *Ventas*, *Talonarios*, *Copias de seguridad* and *Ajustes*, in that order

#### Scenario: Open from Reservas without tables
- **GIVEN** the restaurant has no tables and *Reservas* is open
- **WHEN** the user clicks the button to add them and enters a manager's PIN
- **THEN** the Manage area shows *Mesas*, whichever section was open before

#### Scenario: PIN pad cancelled
- **GIVEN** *Reservas* is open
- **WHEN** the user clicks **Administrar** and closes the PIN pad without a PIN
- **THEN** *Reservas* is still there

#### Scenario: Unsaved input
- **GIVEN** the form of a table is half filled and Administrar locks
- **WHEN** a manager enters their PIN
- **THEN** the form is as it was
