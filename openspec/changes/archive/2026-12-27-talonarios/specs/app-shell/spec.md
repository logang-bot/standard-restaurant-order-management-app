# Spec Delta

## MODIFIED Requirements

### Requirement: Manage area
The header SHALL have an **Administrar** button that opens the Manage area in place of the order view. The area SHALL have its own navigation listing its sections, **Productos**, **Categorías**, **Empleados**, **Talonarios**, **Copias de seguridad** and **Ajustes**, and a *Volver a pedidos* button that returns to the order view. Switching sections SHALL keep unsaved input. Every way into the area SHALL ask for the manager PIN first, as `access-control` specifies, unless the PIN-free mode is on.

#### Scenario: Open the Manage area
- **WHEN** the user clicks **Administrar** in the header and enters a manager's PIN
- **THEN** the Manage area opens on its first section, *Productos*, and its navigation shows that section as selected

#### Scenario: Switch section
- **GIVEN** the Manage area is open on *Productos*
- **WHEN** the user clicks *Categorías* in its navigation
- **THEN** the categories are shown and the navigation shows *Categorías* as selected

#### Scenario: Open from the backup warning or the restored-data notice
- **WHEN** the user clicks the backup warning in the header, or *Ver copias de seguridad* in the restored-data notice
- **AND** enters a manager's PIN if the area isn't open
- **THEN** the Manage area shows *Copias de seguridad*, whichever section was open before

#### Scenario: Administrar while the area is open
- **GIVEN** the Manage area is open on *Categorías*
- **WHEN** the user clicks **Administrar**
- **THEN** it stays on *Categorías* and no PIN is asked for

#### Scenario: Unsaved input while switching sections
- **GIVEN** the user is editing the backup settings and hasn't saved
- **WHEN** they open *Productos* and come back to *Copias de seguridad*
- **THEN** what they typed is still there

#### Scenario: Return to the orders
- **GIVEN** the Manage area is open
- **WHEN** the user clicks *Volver a pedidos*
- **THEN** the order view is shown again

#### Scenario: Header stays visible
- **GIVEN** the Manage area is open
- **WHEN** the connection to the backend drops
- **THEN** the header with the connection indicator is still shown and shows *Sin conexión, reintentando…*

#### Scenario: During the setup
- **GIVEN** there is no active manager
- **WHEN** the setup is shown
- **THEN** the header has no **Administrar** button, and it appears once the manager is created

#### Scenario: PIN-free mode
- **GIVEN** the PIN-free mode is on
- **WHEN** the user clicks **Administrar**, the backup warning, or *Ver copias de seguridad* in the restored-data notice
- **THEN** the area opens on the same section as with a PIN, without asking for one

#### Scenario: Chosen day while switching sections
- **GIVEN** *Talonarios* is on a day that the user chose
- **WHEN** they open *Productos* and come back to *Talonarios*
- **THEN** it is still on that day
