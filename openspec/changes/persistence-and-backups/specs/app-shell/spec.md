# Spec Delta

## ADDED Requirements

### Requirement: Manage area
The header SHALL have an **Administrar** button that opens the Manage area in place of the order view. The area SHALL have its own navigation listing its sections, and a *Volver a pedidos* button that returns to the order view. In this change the only section is **Copias de seguridad**, and the area opens without a PIN. A later change adds the manager PIN.

#### Scenario: Open the Manage area
- **WHEN** the user clicks **Administrar** in the header
- **THEN** the Manage area opens on its first section, *Copias de seguridad*, and its navigation shows that section as selected

#### Scenario: Return to the orders
- **GIVEN** the Manage area is open
- **WHEN** the user clicks *Volver a pedidos*
- **THEN** the order view is shown again

#### Scenario: Header stays visible
- **GIVEN** the Manage area is open
- **WHEN** the connection to the backend drops
- **THEN** the header with the connection indicator is still shown and shows *Sin conexión, reintentando…*
