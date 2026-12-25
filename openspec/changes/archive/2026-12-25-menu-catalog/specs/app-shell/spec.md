# Spec Delta

## MODIFIED Requirements

### Requirement: Manage area
The header SHALL have an **Administrar** button that opens the Manage area in place of the order view. The area SHALL have its own navigation listing its sections, **Productos**, **Categorías** and **Copias de seguridad**, and a *Volver a pedidos* button that returns to the order view. Switching sections SHALL keep unsaved input. The area opens without a PIN. A later change adds the manager PIN.

#### Scenario: Open the Manage area
- **WHEN** the user clicks **Administrar** in the header
- **THEN** the Manage area opens on its first section, *Productos*, and its navigation shows that section as selected

#### Scenario: Switch section
- **GIVEN** the Manage area is open on *Productos*
- **WHEN** the user clicks *Categorías* in its navigation
- **THEN** the categories are shown and the navigation shows *Categorías* as selected

#### Scenario: Open from the backup warning or the restored-data notice
- **WHEN** the user clicks the backup warning in the header, or *Ver copias de seguridad* in the restored-data notice
- **THEN** the Manage area shows *Copias de seguridad*, whichever section was open before

#### Scenario: Administrar while the area is open
- **GIVEN** the Manage area is open on *Categorías*
- **WHEN** the user clicks **Administrar**
- **THEN** it stays on *Categorías*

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
