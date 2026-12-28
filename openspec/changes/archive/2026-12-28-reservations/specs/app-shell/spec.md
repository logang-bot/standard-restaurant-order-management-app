# Spec Delta

## ADDED Requirements

### Requirement: Reservas in the header
The header SHALL have a **Reservas** button that opens the reservations in place of the order view or of the Manage area, without a PIN. The button SHALL say how many reservations of today are still *Reservada*, and keep that number current. *Reservas* SHALL have a *Volver a pedidos* button. The app SHALL always open on the order view.

#### Scenario: Still expected today
- **GIVEN** today has 5 reservations: 2 *Llegó*, 1 *Cancelada* and 2 *Reservada*
- **WHEN** the user looks at the header
- **THEN** *Reservas* says 2, also for a screen reader

#### Scenario: Nobody is expected
- **WHEN** no reservation of today is *Reservada*, or they can't be loaded
- **THEN** the button is there without a number

#### Scenario: Open and return
- **WHEN** the user clicks **Reservas** and then *Volver a pedidos*
- **THEN** the reservations of today were shown, and the order view is shown again

#### Scenario: From Administrar
- **GIVEN** the Manage area is open with a manager's PIN
- **WHEN** the user clicks **Reservas**
- **THEN** the reservations are shown and Administrar is closed, so it asks for the PIN again the next time

#### Scenario: During the setup
- **GIVEN** there is no active manager
- **WHEN** the setup is shown
- **THEN** the header has no **Reservas** button

#### Scenario: Smallest window
- **WHEN** the window is 800 by 600 and the header also has the backup warning
- **THEN** every button of the header can be reached, without sideways scrolling

### Requirement: Mesas in the Manage area
The Manage area SHALL also have the section **Mesas**, between *Categorías* and *Empleados* in its navigation. *Reservas* SHALL be able to open the area on it, under the same rules as every other way in. Opening the area from *Reservas* SHALL close *Reservas*, and *Volver a pedidos* SHALL then return to the order view.

#### Scenario: In the navigation
- **WHEN** a manager opens the Manage area
- **THEN** its navigation has *Productos*, *Categorías*, *Mesas*, *Empleados*, *Talonarios*, *Copias de seguridad* and *Ajustes*, in that order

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
